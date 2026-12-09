import type {
  AbilityKey,
  CharacterAction,
  CharacterSheet,
  CompanionControlRules,
  CompanionCreature,
  ComputedAbility,
  ComputedCharacter,
  ComputedSkill,
  ComputedStat,
  ModifierTarget,
  ProficiencyTier,
  RuleModifier,
  Ruleset,
  SkillId,
  SpellcastingState,
  SummonControlRules,
  SummonCreature,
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

export const STANDARD_CONDITIONS = [
  'Blinded',
  'Charmed',
  'Deafened',
  'Frightened',
  'Grappled',
  'Incapacitated',
  'Invisible',
  'Paralyzed',
  'Petrified',
  'Poisoned',
  'Prone',
  'Restrained',
  'Stunned',
  'Unconscious',
] as const;

export const EXHAUSTION_2014_EFFECTS = [
  'None',
  'Disadvantage on ability checks',
  'Speed halved',
  'Disadvantage on attack rolls & saving throws',
  'Hit point maximum halved',
  'Speed reduced to 0',
  'Death',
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

export function createDefaultCompanionControlRules(): CompanionControlRules {
  return {
    summonAction: null,
    commandAction: null,
    initiativeRule: null,
    duration: null,
    scaling: null,
    recoveryRule: null,
    notes: '',
  };
}

export function normalizeCompanion(raw: Partial<CompanionCreature>): CompanionCreature {
  const hpMax = Math.max(1, Math.trunc(raw.hpMax ?? 10));
  const hpCurrent = Math.max(0, Math.min(hpMax, Math.trunc(raw.hpCurrent ?? hpMax)));
  const walkSpeed =
    raw.speeds?.walk ??
    (typeof raw.speed === 'string' ? Math.trunc(Number(raw.speed.match(/\d+/)?.[0] ?? 30)) : 30);

  return {
    id: raw.id || crypto.randomUUID(),
    name: raw.name || 'Unnamed Companion',
    subtitle: raw.subtitle,
    statBlockName: raw.statBlockName,
    kind: raw.kind || 'companion',
    size: raw.size,
    creatureType: raw.creatureType || 'Beast',
    alignment: raw.alignment,
    ac: Math.max(1, Math.trunc(raw.ac ?? 10)),
    acLabel: raw.acLabel,
    hpCurrent,
    hpMax,
    hpTemp: Math.max(0, Math.trunc(raw.hpTemp ?? 0)),
    hitDice: raw.hitDice,
    initiative: raw.initiative ?? null,
    initiativeScore: raw.initiativeScore ?? null,
    challengeRating: raw.challengeRating ?? null,
    proficiencyBonus: raw.proficiencyBonus ?? null,
    xp: raw.xp ?? null,
    speed: raw.speed || `${walkSpeed} ft`,
    speeds: raw.speeds ?? {
      walk: walkSpeed,
      fly: 0,
      climb: 0,
      swim: 0,
      hover: false,
    },
    abilities: raw.abilities,
    savingThrows: raw.savingThrows ?? {},
    skills: raw.skills ?? {},
    senses: raw.senses ?? {},
    languages: Array.isArray(raw.languages) ? raw.languages : [],
    damageVulnerabilities: Array.isArray(raw.damageVulnerabilities)
      ? raw.damageVulnerabilities
      : [],
    damageResistances: Array.isArray(raw.damageResistances) ? raw.damageResistances : [],
    damageImmunities: Array.isArray(raw.damageImmunities) ? raw.damageImmunities : [],
    conditionImmunities: Array.isArray(raw.conditionImmunities) ? raw.conditionImmunities : [],
    conditions: Array.isArray(raw.conditions) ? raw.conditions : [],
    traits: Array.isArray(raw.traits) ? raw.traits : [],
    actions: Array.isArray(raw.actions) ? raw.actions : [],
    bonusActions: Array.isArray(raw.bonusActions) ? raw.bonusActions : [],
    reactions: Array.isArray(raw.reactions) ? raw.reactions : [],
    controlRules: raw.controlRules
      ? { ...createDefaultCompanionControlRules(), ...raw.controlRules }
      : null,
    assets: raw.assets ?? {},
    sourceReference: raw.sourceReference,
    importNotes: Array.isArray(raw.importNotes) ? raw.importNotes : [],
    attackSummary: raw.attackSummary ?? '',
    notes: raw.notes ?? '',
    active: raw.active !== false,
  };
}

export function applyDamageOrHealToCompanion(
  comp: CompanionCreature,
  kind: 'damage' | 'heal',
  amount: number,
): CompanionCreature {
  const cleanAmount = Math.max(0, Math.trunc(amount));
  if (cleanAmount <= 0) return comp;
  let hpCurrent = comp.hpCurrent;
  let hpTemp = Math.max(0, comp.hpTemp ?? 0);
  if (kind === 'damage') {
    const absorbed = Math.min(hpTemp, cleanAmount);
    hpTemp -= absorbed;
    hpCurrent = Math.max(0, hpCurrent - (cleanAmount - absorbed));
  } else {
    hpCurrent = Math.min(comp.hpMax, hpCurrent + cleanAmount);
  }
  return { ...comp, hpCurrent, hpTemp };
}

export function createDefaultSummonControlRules(): SummonControlRules {
  return {
    summonAction: 'bonus_action',
    commandAction: 'bonus_action',
    simultaneousLimit: null,
    duration: null,
    cost: null,
    initiativeRule: null,
    dismissalAction: null,
    notes: '',
  };
}

export function normalizeSummon(raw: Partial<SummonCreature>): SummonCreature {
  const defaultAbilities: SummonCreature['abilities'] = {
    str: { score: 10, modifier: 0 },
    dex: { score: 10, modifier: 0 },
    con: { score: 10, modifier: 0 },
    int: { score: 10, modifier: 0 },
    wis: { score: 10, modifier: 0 },
    cha: { score: 10, modifier: 0 },
  };
  const abilities = { ...defaultAbilities };
  for (const key of ['str', 'dex', 'con', 'int', 'wis', 'cha'] as AbilityKey[]) {
    const entry = raw.abilities?.[key];
    if (entry && typeof entry.score === 'number') {
      abilities[key] = {
        score: entry.score,
        modifier:
          typeof entry.modifier === 'number' ? entry.modifier : abilityModifier(entry.score),
      };
    }
  }

  const hpMax = Math.max(1, Math.trunc(raw.hpMax ?? 10));
  const hpCurrent = Math.max(0, Math.min(hpMax, Math.trunc(raw.hpCurrent ?? hpMax)));

  return {
    id: raw.id || crypto.randomUUID(),
    name: raw.name || 'Unnamed Summon',
    size: raw.size || 'Medium',
    creatureType: raw.creatureType || 'Undead',
    alignment: raw.alignment || 'Neutral',
    ac: Math.max(1, Math.trunc(raw.ac ?? 10)),
    acLabel: raw.acLabel || String(raw.ac ?? 10),
    hpCurrent,
    hpMax,
    hpTemp: Math.max(0, Math.trunc(raw.hpTemp ?? 0)),
    hitDice: raw.hitDice || '1d8',
    speeds: {
      walk: raw.speeds?.walk ?? 30,
      fly: raw.speeds?.fly ?? 0,
      climb: raw.speeds?.climb ?? 0,
      swim: raw.speeds?.swim ?? 0,
      hover: Boolean(raw.speeds?.hover),
    },
    abilities,
    savingThrows: raw.savingThrows ?? {},
    skills: raw.skills ?? {},
    damageVulnerabilities: Array.isArray(raw.damageVulnerabilities)
      ? raw.damageVulnerabilities
      : [],
    damageResistances: Array.isArray(raw.damageResistances) ? raw.damageResistances : [],
    damageImmunities: Array.isArray(raw.damageImmunities) ? raw.damageImmunities : [],
    conditionImmunities: Array.isArray(raw.conditionImmunities) ? raw.conditionImmunities : [],
    conditions: Array.isArray(raw.conditions) ? raw.conditions : [],
    senses: raw.senses ?? {},
    languages: Array.isArray(raw.languages) ? raw.languages : [],
    challengeRating: raw.challengeRating ?? null,
    proficiencyBonus: raw.proficiencyBonus ?? null,
    traits: Array.isArray(raw.traits) ? raw.traits : [],
    actions: Array.isArray(raw.actions) ? raw.actions : [],
    bonusActions: Array.isArray(raw.bonusActions) ? raw.bonusActions : [],
    reactions: Array.isArray(raw.reactions) ? raw.reactions : [],
    summoning: {
      summonAction: raw.summoning?.summonAction ?? 'bonus_action',
      commandAction: raw.summoning?.commandAction ?? 'bonus_action',
      duration: raw.summoning?.duration ?? null,
      cost: raw.summoning?.cost ?? null,
      dismissalAction: raw.summoning?.dismissalAction ?? null,
      initiativeRule: raw.summoning?.initiativeRule ?? null,
      initiativeRoll: raw.summoning?.initiativeRoll ?? null,
      active: Boolean(raw.summoning?.active),
    },
    appearance: raw.appearance === 'living' ? 'living' : 'undead',
    assets: raw.assets ?? {},
    importNotes: Array.isArray(raw.importNotes) ? raw.importNotes : [],
  };
}

export function applyDamageOrHealToSummon(
  summon: SummonCreature,
  kind: 'damage' | 'heal',
  amount: number,
): SummonCreature {
  const cleanAmount = Math.max(0, Math.trunc(amount));
  if (cleanAmount <= 0) return summon;

  let hpCurrent = summon.hpCurrent;
  let hpTemp = summon.hpTemp;
  if (kind === 'damage') {
    const absorbed = Math.min(hpTemp, cleanAmount);
    hpTemp -= absorbed;
    hpCurrent = Math.max(0, hpCurrent - (cleanAmount - absorbed));
  } else {
    hpCurrent = Math.min(summon.hpMax, hpCurrent + cleanAmount);
  }
  return { ...summon, hpCurrent, hpTemp };
}

export function createEmptySpellcasting(): SpellcastingState {
  const slots: SpellcastingState['slots'] = {};
  for (let lvl = 1; lvl <= 9; lvl++) {
    slots[String(lvl)] = { used: 0, max: 0 };
  }
  return {
    enabled: false,
    ability: 'int',
    attackBonus: 0,
    attackOverride: null,
    saveDcBonus: 0,
    saveDcOverride: null,
    concentratingOn: '',
    slots,
    pactSlots: { level: 1, used: 0, max: 0 },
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
      classes: [],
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
      initiativeAdvantage: false,
      speedWalk: 30,
      speedFly: 0,
      speedClimb: 0,
      speedSwim: 0,
      speedOverride: null,
      proficiencyOverride: null,
      hpCurrent: 10,
      hpMaxBase: 10,
      hpMaxBonus: 0,
      hpMaxOverride: null,
      hpTemp: 0,
      hitDice: '1d8',
      vision: '',
      resistances: '',
      equippedArmor: '',
      attackActionText: '',
      deathSaves: { successes: 0, failures: 0 },
      inspiration: false,
      exhaustion: 0,
    },
    proficienciesText: '',
    modifiers: [],
    conditions: [],
    resources: [],
    actions: [],
    spellcasting: createEmptySpellcasting(),
    spells: [],
    inventory: [],
    currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    attunementMaxOverride: null,
    features: [],
    companions: [],
    summons: [],
    summonControlRules: null,
    forms: [],
    activeFormId: null,
    notes: {
      backstory: '',
      sessionNotes: '',
    },
    meta: {
      ruleset,
    },
  };
}

/**
 * Safely upgrades any Phase 1 or partial sheet JSON into a complete Phase 2 CharacterSheet.
 */
export function normalizeSheet(
  raw: Partial<CharacterSheet> | null | undefined,
  fallbackName = 'Adventurer',
  fallbackRuleset: Ruleset = '2014',
): CharacterSheet {
  const base = createDefaultSheet(fallbackName, fallbackRuleset);
  if (!raw || typeof raw !== 'object') return base;

  const defaultSpells = createEmptySpellcasting();
  const rawSpellcasting = raw.spellcasting ?? defaultSpells;
  const mergedSlots: SpellcastingState['slots'] = { ...defaultSpells.slots };
  for (let lvl = 1; lvl <= 9; lvl++) {
    const key = String(lvl);
    if (rawSpellcasting.slots?.[key]) {
      mergedSlots[key] = {
        used: Math.max(0, Math.trunc(rawSpellcasting.slots[key].used ?? 0)),
        max: Math.max(0, Math.trunc(rawSpellcasting.slots[key].max ?? 0)),
      };
    }
  }

  return {
    identity: {
      ...base.identity,
      ...(raw.identity ?? {}),
      classes: Array.isArray(raw.identity?.classes) ? raw.identity.classes : [],
    },
    abilities: { ...base.abilities, ...(raw.abilities ?? {}) },
    savingThrows: { ...base.savingThrows, ...(raw.savingThrows ?? {}) },
    skills: { ...base.skills, ...(raw.skills ?? {}) },
    combat: {
      ...base.combat,
      ...(raw.combat ?? {}),
      deathSaves: {
        ...base.combat.deathSaves,
        ...(raw.combat?.deathSaves ?? {}),
      },
      exhaustion: Math.max(0, Math.min(6, Math.trunc(raw.combat?.exhaustion ?? 0))),
    },
    proficienciesText: typeof raw.proficienciesText === 'string' ? raw.proficienciesText : '',
    modifiers: Array.isArray(raw.modifiers) ? raw.modifiers : [],
    conditions: Array.isArray(raw.conditions) ? raw.conditions : [],
    resources: Array.isArray(raw.resources) ? raw.resources : [],
    actions: Array.isArray(raw.actions) ? raw.actions : [],
    spellcasting: {
      ...defaultSpells,
      ...rawSpellcasting,
      slots: mergedSlots,
      pactSlots: {
        ...defaultSpells.pactSlots,
        ...(rawSpellcasting.pactSlots ?? {}),
      },
      sources: Array.isArray(rawSpellcasting.sources) ? rawSpellcasting.sources : undefined,
    },
    spells: Array.isArray(raw.spells) ? raw.spells : [],
    inventory: Array.isArray(raw.inventory) ? raw.inventory : [],
    currency: { ...base.currency, ...(raw.currency ?? {}) },
    attunementMaxOverride: raw.attunementMaxOverride ?? null,
    features: Array.isArray(raw.features) ? raw.features : [],
    companions: Array.isArray(raw.companions)
      ? raw.companions.map((c) => normalizeCompanion(c))
      : [],
    summons: Array.isArray(raw.summons) ? raw.summons.map((s) => normalizeSummon(s)) : [],
    summonControlRules: raw.summonControlRules
      ? { ...createDefaultSummonControlRules(), ...raw.summonControlRules }
      : null,
    forms: Array.isArray(raw.forms) ? raw.forms : [],
    activeFormId: raw.activeFormId ?? null,
    notes: { ...base.notes, ...(raw.notes ?? {}) },
    fa: raw.fa && typeof raw.fa === 'object' ? raw.fa : undefined,
    meta: { ...base.meta, ...(raw.meta ?? {}) },
  };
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
  let setVal: { source: string; value: number } | null = null;

  for (const mod of relevant) {
    if (mod.mode === 'set') {
      setVal = { source: mod.source || 'Effect', value: mod.value };
    } else if (mod.value !== 0) {
      total += mod.value;
      breakdown.push(`${mod.source || 'Modifier'}: ${formatSigned(mod.value)}`);
    }
  }

  if (setVal !== null) {
    total = setVal.value;
    breakdown.push(`Set by ${setVal.source}: ${setVal.value}`);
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

export function computeCharacterSheet(
  rawSheet: CharacterSheet,
  rulesetOverride?: Ruleset,
): ComputedCharacter {
  const sheet = normalizeSheet(rawSheet, rawSheet?.identity?.name, rawSheet?.meta?.ruleset);
  const ruleset = rulesetOverride ?? sheet.meta.ruleset ?? '2014';
  const modifiers = sheet.modifiers;

  // Multiclass total level or single identity level
  const classLevelSum = sheet.identity.classes.reduce(
    (sum, c) => sum + Math.max(0, Math.trunc(c.level || 0)),
    0,
  );
  const effectiveLevel = Math.max(
    1,
    Math.min(20, classLevelSum > 0 ? classLevelSum : Math.trunc(sheet.identity.level || 1)),
  );

  // Active Alternative Form / Transformation
  const activeForm = sheet.activeFormId
    ? sheet.forms.find((f) => f.id === sheet.activeFormId) ?? null
    : null;

  // Exhaustion rules (2024 gives -2 per level to d20 tests and -5ft speed per level)
  const exhaustion = Math.max(0, Math.min(6, Math.trunc(sheet.combat.exhaustion || 0)));
  const exhaustionPenalty2024 = ruleset === '2024' && exhaustion > 0 ? -2 * exhaustion : 0;

  // 1. Proficiency Bonus
  const baseProf = levelProficiencyBonus(effectiveLevel);
  const proficiencyBonus = applyTargetModifiers(
    [{ label: `Level ${effectiveLevel} Prof`, value: baseProf }],
    modifiers,
    'proficiency',
    sheet.combat.proficiencyOverride,
  );

  // 2. Ability Scores & Modifiers (respecting active transformation STR/DEX/CON overrides)
  const abilities = {} as Record<AbilityKey, ComputedAbility>;
  for (const def of ABILITY_DEFINITIONS) {
    const entry = sheet.abilities[def.key];
    const parts: Array<{ label: string; value: number }> = [{ label: 'Base', value: entry.base }];
    if (entry.bonus !== 0) {
      parts.push({ label: 'Bonus', value: entry.bonus });
    }
    const formPhysicalOverride =
      activeForm &&
      (def.key === 'str' && activeForm.strOverride !== null
        ? activeForm.strOverride
        : def.key === 'dex' && activeForm.dexOverride !== null
          ? activeForm.dexOverride
          : def.key === 'con' && activeForm.conOverride !== null
            ? activeForm.conOverride
            : null);

    const computed = applyTargetModifiers(
      parts,
      modifiers,
      `ability:${def.key}`,
      entry.override ?? formPhysicalOverride,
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
    const save = sheet.savingThrows[def.key];
    const parts: Array<{ label: string; value: number }> = [
      { label: `${def.short} Mod`, value: abilities[def.key].modifier },
    ];
    if (save.proficient) {
      parts.push({ label: 'Proficiency', value: proficiencyBonus.total });
    }
    if (save.bonus !== 0) {
      parts.push({ label: 'Bonus', value: save.bonus });
    }
    if (exhaustionPenalty2024 !== 0) {
      parts.push({ label: `2024 Exhaustion (${exhaustion})`, value: exhaustionPenalty2024 });
    }
    const computed = applyTargetModifiers(parts, modifiers, `save:${def.key}`, save.override);
    savingThrows[def.key] = {
      ...computed,
      proficient: save.proficient,
    };
  }

  // 4. All 18 Skills
  const skills = {} as Record<SkillId, ComputedSkill>;
  for (const def of SKILL_DEFINITIONS) {
    const sk = sheet.skills[def.id];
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
    if (exhaustionPenalty2024 !== 0) {
      parts.push({ label: `2024 Exhaustion (${exhaustion})`, value: exhaustionPenalty2024 });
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
  const ac = applyTargetModifiers(
    acParts,
    modifiers,
    'ac',
    sheet.combat.acOverride ?? (activeForm?.ac ?? null),
  );

  const initParts: Array<{ label: string; value: number }> = [
    { label: 'DEX Mod', value: abilities.dex.modifier },
  ];
  if (sheet.combat.initiativeBonus !== 0) {
    initParts.push({ label: 'Bonus', value: sheet.combat.initiativeBonus });
  }
  if (exhaustionPenalty2024 !== 0) {
    initParts.push({ label: '2024 Exhaustion', value: exhaustionPenalty2024 });
  }
  const initiative = applyTargetModifiers(
    initParts,
    modifiers,
    'initiative',
    sheet.combat.initiativeOverride,
  );

  const speedParts: Array<{ label: string; value: number }> = [
    { label: 'Base Walk', value: sheet.combat.speedWalk },
  ];
  if (ruleset === '2024' && exhaustion > 0) {
    speedParts.push({ label: '2024 Exhaustion', value: -5 * exhaustion });
  } else if (ruleset === '2014' && exhaustion >= 5) {
    speedParts.push({ label: '2014 Exhaustion 5+', value: -sheet.combat.speedWalk });
  }
  const speed = applyTargetModifiers(speedParts, modifiers, 'speed', sheet.combat.speedOverride);

  const hpParts: Array<{ label: string; value: number }> = [
    { label: 'Base Max HP', value: sheet.combat.hpMaxBase },
  ];
  if (sheet.combat.hpMaxBonus !== 0) {
    hpParts.push({ label: 'Bonus', value: sheet.combat.hpMaxBonus });
  }
  const hpMax = applyTargetModifiers(hpParts, modifiers, 'hp_max', sheet.combat.hpMaxOverride);

  // 6. Spellcasting DC & Attack
  const spellAbilityMod = abilities[sheet.spellcasting.ability].modifier;
  const spellSaveDc = applyTargetModifiers(
    [
      { label: 'Base', value: 8 },
      { label: 'Proficiency', value: proficiencyBonus.total },
      { label: `${sheet.spellcasting.ability.toUpperCase()} Mod`, value: spellAbilityMod },
      ...(sheet.spellcasting.saveDcBonus !== 0
        ? [{ label: 'Bonus', value: sheet.spellcasting.saveDcBonus }]
        : []),
    ],
    modifiers,
    'spell_dc',
    sheet.spellcasting.saveDcOverride,
  );

  const spellAttack = applyTargetModifiers(
    [
      { label: 'Proficiency', value: proficiencyBonus.total },
      { label: `${sheet.spellcasting.ability.toUpperCase()} Mod`, value: spellAbilityMod },
      ...(sheet.spellcasting.attackBonus !== 0
        ? [{ label: 'Bonus', value: sheet.spellcasting.attackBonus }]
        : []),
    ],
    modifiers,
    'spell_attack',
    sheet.spellcasting.attackOverride,
  );

  const attunementUsed = sheet.inventory.filter((item) => item.attuned).length;
  const attunementMax =
    sheet.attunementMaxOverride !== null
      ? Math.max(0, Math.trunc(sheet.attunementMaxOverride))
      : 3;

  return {
    effectiveLevel,
    proficiencyBonus,
    abilities,
    savingThrows,
    skills,
    ac,
    initiative,
    speed,
    hpMax,
    spellSaveDc,
    spellAttack,
    attunementUsed,
    attunementMax,
    exhaustionPenalty2024,
    activeFormName: activeForm?.name ?? null,
    passives: {
      perception: 10 + skills.perception.total,
      investigation: 10 + skills.investigation.total,
      insight: 10 + skills.insight.total,
    },
  };
}

export function computeActionAttackBonus(
  action: CharacterAction,
  computed: ComputedCharacter,
): number {
  if (action.attackOverride !== null && Number.isFinite(action.attackOverride)) {
    return Math.trunc(action.attackOverride);
  }
  if (action.attackAbility === 'spell') {
    return computed.spellAttack.total + action.attackBonus;
  }
  if (action.attackAbility === 'none') {
    return action.attackBonus;
  }
  const abMod = computed.abilities[action.attackAbility].modifier;
  const prof = action.proficient ? computed.proficiencyBonus.total : 0;
  return abMod + prof + action.attackBonus + computed.exhaustionPenalty2024;
}

export function computeActionDamageFormula(
  action: CharacterAction,
  computed: ComputedCharacter,
): string {
  const base = action.damageFormula.trim() || '1d6';
  if (action.damageAbility === 'none') return base;
  const mod = computed.abilities[action.damageAbility].modifier;
  if (mod === 0) return base;
  return `${base}${formatSigned(mod)}`;
}

export function applyRestToSheet(
  rawSheet: CharacterSheet,
  restType: 'short' | 'long',
): CharacterSheet {
  const sheet = normalizeSheet(rawSheet, rawSheet.identity.name, rawSheet.meta.ruleset);
  const computed = computeCharacterSheet(sheet);

  const nextResources = sheet.resources.map((r) => {
    const shouldRecover =
      r.recoverOn === 'short' ||
      (restType === 'long' && (r.recoverOn === 'long' || r.recoverOn === 'dawn'));
    return shouldRecover ? { ...r, current: r.max } : r;
  });

  if (restType === 'short') {
    return {
      ...sheet,
      resources: nextResources,
      spellcasting: {
        ...sheet.spellcasting,
        pactSlots: { ...sheet.spellcasting.pactSlots, used: 0 },
      },
    };
  }

  const nextSlots: SpellcastingState['slots'] = {};
  for (const [lvl, pool] of Object.entries(sheet.spellcasting.slots)) {
    nextSlots[lvl] = { ...pool, used: 0 };
  }

  return {
    ...sheet,
    combat: {
      ...sheet.combat,
      hpCurrent: computed.hpMax.total,
      deathSaves: { successes: 0, failures: 0 },
      exhaustion: Math.max(0, sheet.combat.exhaustion - 1),
    },
    resources: nextResources,
    spellcasting: {
      ...sheet.spellcasting,
      concentratingOn: '',
      slots: nextSlots,
      pactSlots: { ...sheet.spellcasting.pactSlots, used: 0 },
    },
  };
}
