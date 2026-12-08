import type {
  AbilityKey,
  CharacterSheet,
  ComputedAbility,
  ComputedCharacter,
  ComputedSkill,
  ComputedStat,
  ModifierTarget,
  ProficiencyTier,
  RuleModifier,
  Ruleset,
  SkillId,
} from '../types/codex';

export const ABILITY_DEFINITIONS: Array<{
  key: AbilityKey;
  label: string;
  short: string;
  tagline: string;
}> = [
  { key: 'str', label: 'Strength', short: 'STR', tagline: 'Might & physical force' },
  { key: 'dex', label: 'Dexterity', short: 'DEX', tagline: 'Agility, reflexes & poise' },
  { key: 'con', label: 'Constitution', short: 'CON', tagline: 'Endurance & vitality' },
  { key: 'int', label: 'Intelligence', short: 'INT', tagline: 'Lore, logic & memory' },
  { key: 'wis', label: 'Wisdom', short: 'WIS', tagline: 'Perception & willpower' },
  { key: 'cha', label: 'Charisma', short: 'CHA', tagline: 'Presence & persuasion' },
];

export const SKILL_DEFINITIONS: Array<{
  id: SkillId;
  name: string;
  ability: AbilityKey;
}> = [
  { id: 'acrobatics', name: 'Acrobatics', ability: 'dex' },
  { id: 'animal_handling', name: 'Animal Handling', ability: 'wis' },
  { id: 'arcana', name: 'Arcana', ability: 'int' },
  { id: 'athletics', name: 'Athletics', ability: 'str' },
  { id: 'deception', name: 'Deception', ability: 'cha' },
  { id: 'history', name: 'History', ability: 'int' },
  { id: 'insight', name: 'Insight', ability: 'wis' },
  { id: 'intimidation', name: 'Intimidation', ability: 'cha' },
  { id: 'investigation', name: 'Investigation', ability: 'int' },
  { id: 'medicine', name: 'Medicine', ability: 'wis' },
  { id: 'nature', name: 'Nature', ability: 'int' },
  { id: 'perception', name: 'Perception', ability: 'wis' },
  { id: 'performance', name: 'Performance', ability: 'cha' },
  { id: 'persuasion', name: 'Persuasion', ability: 'cha' },
  { id: 'religion', name: 'Religion', ability: 'int' },
  { id: 'sleight_of_hand', name: 'Sleight of Hand', ability: 'dex' },
  { id: 'stealth', name: 'Stealth', ability: 'dex' },
  { id: 'survival', name: 'Survival', ability: 'wis' },
];

export function formatSigned(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function levelProficiencyBonus(level: number): number {
  const clamped = Math.max(1, Math.min(20, Math.trunc(level || 1)));
  return Math.ceil(clamped / 4) + 1;
}

export function proficiencyMultiplier(tier: ProficiencyTier): number {
  switch (tier) {
    case 'half':
      return 0.5;
    case 'proficient':
      return 1;
    case 'expertise':
      return 2;
    default:
      return 0;
  }
}

function applyTargetModifiers(
  baseParts: Array<{ label: string; value: number }>,
  modifiers: RuleModifier[],
  target: ModifierTarget,
  manualOverride: number | null,
): ComputedStat {
  const breakdown: string[] = [];
  let total = 0;

  for (const part of baseParts) {
    total += part.value;
    breakdown.push(`${part.label}: ${part.value}`);
  }

  const relevant = modifiers.filter((m) => m.active && m.target === target);
  let setFloorOrValue: { source: string; value: number } | null = null;

  for (const mod of relevant) {
    if (mod.mode === 'set') {
      setFloorOrValue = { source: mod.source || 'Effect', value: mod.value };
    } else if (mod.value !== 0) {
      total += mod.value;
      breakdown.push(`${mod.source || 'Modifier'}: ${formatSigned(mod.value)}`);
    }
  }

  if (setFloorOrValue !== null) {
    total = setFloorOrValue.value;
    breakdown.push(`Set by ${setFloorOrValue.source}: ${setFloorOrValue.value}`);
  }

  if (manualOverride !== null && Number.isFinite(manualOverride)) {
    return {
      total: Math.trunc(manualOverride),
      overridden: true,
      breakdown: [...breakdown, `DM/Manual Override: ${Math.trunc(manualOverride)}`],
    };
  }

  return {
    total,
    overridden: false,
    breakdown,
  };
}

export function computeCharacterSheet(sheet: CharacterSheet): ComputedCharacter {
  const modifiers = Array.isArray(sheet.modifiers) ? sheet.modifiers : [];
  const level = Math.max(1, Math.trunc(sheet.identity.level || 1));

  // 1. Proficiency Bonus
  const baseProf = levelProficiencyBonus(level);
  const proficiencyBonus = applyTargetModifiers(
    [{ label: `Level ${level} Prof`, value: baseProf }],
    modifiers,
    'proficiency',
    sheet.combat.proficiencyOverride,
  );

  // 2. Ability Scores & Modifiers
  const abilities = {} as Record<AbilityKey, ComputedAbility>;
  for (const def of ABILITY_DEFINITIONS) {
    const entry = sheet.abilities[def.key] ?? { base: 10, bonus: 0, override: null };
    const parts: Array<{ label: string; value: number }> = [{ label: 'Base', value: entry.base }];
    if (entry.bonus !== 0) {
      parts.push({ label: 'Bonus', value: entry.bonus });
    }
    const computed = applyTargetModifiers(
      parts,
      modifiers,
      `ability:${def.key}`,
      entry.override,
    );
    abilities[def.key] = {
      ...computed,
      key: def.key,
      modifier: abilityModifier(computed.total),
    };
  }

  // 3. Saving Throws
  const savingThrows = {} as Record<AbilityKey, ComputedStat & { proficient: boolean }>;
  for (const def of ABILITY_DEFINITIONS) {
    const save = sheet.savingThrows[def.key] ?? { proficient: false, bonus: 0, override: null };
    const parts: Array<{ label: string; value: number }> = [
      { label: `${def.short} Mod`, value: abilities[def.key].modifier },
    ];
    if (save.proficient) {
      parts.push({ label: 'Proficiency', value: proficiencyBonus.total });
    }
    if (save.bonus !== 0) {
      parts.push({ label: 'Bonus', value: save.bonus });
    }
    const computed = applyTargetModifiers(
      parts,
      modifiers,
      `save:${def.key}`,
      save.override,
    );
    savingThrows[def.key] = {
      ...computed,
      proficient: save.proficient,
    };
  }

  // 4. All 18 Skills
  const skills = {} as Record<SkillId, ComputedSkill>;
  for (const def of SKILL_DEFINITIONS) {
    const sk = sheet.skills[def.id] ?? {
      ability: def.ability,
      proficiency: 'none' as ProficiencyTier,
      bonus: 0,
      override: null,
    };
    const abilityKey = sk.ability ?? def.ability;
    const abilityMod = abilities[abilityKey].modifier;
    const profAdd = Math.floor(proficiencyBonus.total * proficiencyMultiplier(sk.proficiency));
    const parts: Array<{ label: string; value: number }> = [
      { label: `${abilityKey.toUpperCase()} Mod`, value: abilityMod },
    ];
    if (profAdd !== 0) {
      parts.push({
        label:
          sk.proficiency === 'expertise'
            ? 'Expertise (2x)'
            : sk.proficiency === 'half'
              ? 'Half Prof'
              : 'Proficiency',
        value: profAdd,
      });
    }
    if (sk.bonus !== 0) {
      parts.push({ label: 'Bonus', value: sk.bonus });
    }

    const computed = applyTargetModifiers(parts, modifiers, `skill:${def.id}`, sk.override);
    skills[def.id] = {
      ...computed,
      id: def.id,
      name: def.name,
      ability: abilityKey,
      proficiency: sk.proficiency,
    };
  }

  // 5. Combat Stats
  const acParts: Array<{ label: string; value: number }> = [
    { label: 'Unarmored Base', value: 10 },
    { label: 'DEX Mod', value: abilities.dex.modifier },
  ];
  if (sheet.combat.acBonus !== 0) {
    acParts.push({ label: 'Armor / Bonus', value: sheet.combat.acBonus });
  }
  const ac = applyTargetModifiers(acParts, modifiers, 'ac', sheet.combat.acOverride);

  const initParts: Array<{ label: string; value: number }> = [
    { label: 'DEX Mod', value: abilities.dex.modifier },
  ];
  if (sheet.combat.initiativeBonus !== 0) {
    initParts.push({ label: 'Bonus', value: sheet.combat.initiativeBonus });
  }
  const initiative = applyTargetModifiers(
    initParts,
    modifiers,
    'initiative',
    sheet.combat.initiativeOverride,
  );

  const speed = applyTargetModifiers(
    [{ label: 'Base Walk', value: sheet.combat.speedWalk }],
    modifiers,
    'speed',
    sheet.combat.speedOverride,
  );

  const hpParts: Array<{ label: string; value: number }> = [
    { label: 'Base Max HP', value: sheet.combat.hpMaxBase },
  ];
  if (sheet.combat.hpMaxBonus !== 0) {
    hpParts.push({ label: 'Bonus', value: sheet.combat.hpMaxBonus });
  }
  const hpMax = applyTargetModifiers(hpParts, modifiers, 'hp_max', sheet.combat.hpMaxOverride);

  return {
    proficiencyBonus,
    abilities,
    savingThrows,
    skills,
    ac,
    initiative,
    speed,
    hpMax,
    passives: {
      perception: 10 + skills.perception.total,
      investigation: 10 + skills.investigation.total,
      insight: 10 + skills.insight.total,
    },
  };
}

export function createDefaultSheet(name: string, ruleset: Ruleset = '2014'): CharacterSheet {
  const skills = {} as CharacterSheet['skills'];
  for (const def of SKILL_DEFINITIONS) {
    skills[def.id] = {
      ability: def.ability,
      proficiency: 'none',
      bonus: 0,
      override: null,
    };
  }

  return {
    identity: {
      name,
      race: 'Human',
      classSummary: 'Adventurer',
      subclass: '',
      background: 'Wanderer',
      level: 1,
      alignment: 'Neutral',
      crest: 'd20',
      portraitUrl: '',
      experience: 0,
      milestoneMode: true,
    },
    abilities: {
      str: { base: 10, bonus: 0, override: null },
      dex: { base: 12, bonus: 0, override: null },
      con: { base: 12, bonus: 0, override: null },
      int: { base: 10, bonus: 0, override: null },
      wis: { base: 10, bonus: 0, override: null },
      cha: { base: 10, bonus: 0, override: null },
    },
    savingThrows: {
      str: { proficient: false, bonus: 0, override: null },
      dex: { proficient: false, bonus: 0, override: null },
      con: { proficient: false, bonus: 0, override: null },
      int: { proficient: false, bonus: 0, override: null },
      wis: { proficient: false, bonus: 0, override: null },
      cha: { proficient: false, bonus: 0, override: null },
    },
    skills,
    combat: {
      acOverride: null,
      acBonus: 0,
      initiativeBonus: 0,
      initiativeOverride: null,
      speedWalk: 30,
      speedOverride: null,
      proficiencyOverride: null,
      hpCurrent: 10,
      hpMaxBase: 10,
      hpMaxBonus: 0,
      hpMaxOverride: null,
      hpTemp: 0,
      hitDice: '1d8',
      deathSaves: { successes: 0, failures: 0 },
      inspiration: false,
    },
    modifiers: [],
    conditions: [],
    notes: {
      backstory: '',
      sessionNotes: '',
    },
    meta: {
      ruleset,
    },
  };
}
