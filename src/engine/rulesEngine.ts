import type {
  AbilityKey,
  CharacterAction,
  CharacterSheet,
  ClassAllocation,
  CompanionControlRules,
  CompanionCreature,
  ComputedAbility,
  ComputedCharacter,
  ComputedSkill,
  ComputedSpellSource,
  ComputedStat,
  DashboardPreferences,
  ModifierTarget,
  PermissionPreset,
  PlayerPermissions,
  ProficiencyTier,
  RuleModifier,
  Ruleset,
  SkillId,
  SpellcastingState,
  StatBreakdownItem,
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
      customPools: Array.isArray(rawSpellcasting.customPools) ? rawSpellcasting.customPools : [],
      dmOverrideKnownRules: Boolean(rawSpellcasting.dmOverrideKnownRules),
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
    dashboard: raw.dashboard
      ? {
          pinnedSpellIds: Array.isArray(raw.dashboard.pinnedSpellIds) ? raw.dashboard.pinnedSpellIds : [],
          pinnedFeatureIds: Array.isArray(raw.dashboard.pinnedFeatureIds) ? raw.dashboard.pinnedFeatureIds : [],
          pinnedResourceIds: Array.isArray(raw.dashboard.pinnedResourceIds) ? raw.dashboard.pinnedResourceIds : [],
          sectionOrder: Array.isArray(raw.dashboard.sectionOrder) && raw.dashboard.sectionOrder.length > 0
            ? raw.dashboard.sectionOrder
            : ['abilities', 'features', 'saves_skills', 'conditions_modifiers'],
          collapsedSections: Array.isArray(raw.dashboard.collapsedSections) ? raw.dashboard.collapsedSections : [],
          hiddenSections: Array.isArray(raw.dashboard.hiddenSections) ? raw.dashboard.hiddenSections : [],
          companionShortcuts: Array.isArray(raw.dashboard.companionShortcuts) ? raw.dashboard.companionShortcuts : [],
          summonShortcuts: Array.isArray(raw.dashboard.summonShortcuts) ? raw.dashboard.summonShortcuts : [],
        }
      : undefined,
    fa: raw.fa && typeof raw.fa === 'object' ? raw.fa : undefined,
    meta: { ...base.meta, ...(raw.meta ?? {}) },
  };
}

type BreakdownBasePart = {
  label: string;
  value: number;
  kind?: StatBreakdownItem['kind'];
  condition?: string;
};

function mapCategoryToKind(category?: RuleModifier['category']): StatBreakdownItem['kind'] {
  switch (category) {
    case 'equipment':
      return 'equipment';
    case 'magic':
      return 'magic';
    case 'class':
      return 'class';
    case 'race':
      return 'race';
    case 'temporary':
      return 'temporary';
    default:
      return 'homebrew';
  }
}

function applyTargetModifiers(
  baseParts: BreakdownBasePart[],
  modifiers: RuleModifier[],
  target: ModifierTarget,
  manualOverride: number | null,
): ComputedStat {
  const breakdown: string[] = [];
  const items: StatBreakdownItem[] = [];
  let total = 0;

  for (const part of baseParts) {
    total += part.value;
    breakdown.push(`${part.label}: ${part.value}`);
    items.push({
      label: part.label,
      value: part.value,
      kind: part.kind ?? 'base',
      condition: part.condition,
    });
  }

  const relevant = modifiers.filter((m) => m.active && m.target === target);
  let setVal: { source: string; value: number; kind: StatBreakdownItem['kind'] } | null = null;

  for (const mod of relevant) {
    const kind = mod.condition ? 'conditional' : mapCategoryToKind(mod.category);
    if (mod.mode === 'set') {
      setVal = { source: mod.source || 'Effect', value: mod.value, kind };
    } else if (mod.value !== 0) {
      total += mod.value;
      const condSuffix = mod.condition ? ` (${mod.condition})` : '';
      breakdown.push(`${mod.source || 'Modifier'}${condSuffix}: ${formatSigned(mod.value)}`);
      items.push({
        label: mod.source || 'Modifier',
        value: mod.value,
        kind,
        condition: mod.condition,
      });
    }
  }

  if (setVal !== null) {
    total = setVal.value;
    breakdown.push(`Set by ${setVal.source}: ${setVal.value}`);
    items.push({
      label: `Set by ${setVal.source}`,
      value: setVal.value,
      kind: setVal.kind,
    });
  }

  const calculatedTotal = total;

  if (manualOverride !== null && Number.isFinite(manualOverride)) {
    const ovr = Math.trunc(manualOverride);
    return {
      total: ovr,
      calculatedTotal,
      overridden: true,
      breakdown: [...breakdown, `Manual Override: ${ovr}`],
      items: [...items, { label: 'Manual Override', value: ovr, kind: 'override' }],
    };
  }

  return {
    total: calculatedTotal,
    calculatedTotal,
    overridden: false,
    breakdown,
    items,
  };
}

const MULTICLASS_SLOT_TABLE: number[][] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0], // 0
  [2, 0, 0, 0, 0, 0, 0, 0, 0], // 1
  [3, 0, 0, 0, 0, 0, 0, 0, 0], // 2
  [4, 2, 0, 0, 0, 0, 0, 0, 0], // 3
  [4, 3, 0, 0, 0, 0, 0, 0, 0], // 4
  [4, 3, 2, 0, 0, 0, 0, 0, 0], // 5
  [4, 3, 3, 0, 0, 0, 0, 0, 0], // 6
  [4, 3, 3, 1, 0, 0, 0, 0, 0], // 7
  [4, 3, 3, 2, 0, 0, 0, 0, 0], // 8
  [4, 3, 3, 3, 1, 0, 0, 0, 0], // 9
  [4, 3, 3, 3, 2, 0, 0, 0, 0], // 10
  [4, 3, 3, 3, 2, 1, 0, 0, 0], // 11
  [4, 3, 3, 3, 2, 1, 0, 0, 0], // 12
  [4, 3, 3, 3, 2, 1, 1, 0, 0], // 13
  [4, 3, 3, 3, 2, 1, 1, 0, 0], // 14
  [4, 3, 3, 3, 2, 1, 1, 1, 0], // 15
  [4, 3, 3, 3, 2, 1, 1, 1, 0], // 16
  [4, 3, 3, 3, 2, 1, 1, 1, 1], // 17
  [4, 3, 3, 3, 3, 1, 1, 1, 1], // 18
  [4, 3, 3, 3, 3, 2, 1, 1, 1], // 19
  [4, 3, 3, 3, 3, 2, 2, 1, 1], // 20
];

export function inferClassSpellProfile(
  className: string,
  subclassName = '',
): {
  progression: 'full' | 'half' | 'third' | 'pact' | 'none';
  defaultAbility: AbilityKey | null;
  casterType: 'prepared' | 'known' | 'spellbook' | 'pact' | 'granted';
} {
  const c = className.trim().toLowerCase();
  const s = subclassName.trim().toLowerCase();

  if (c === 'warlock') return { progression: 'pact', defaultAbility: 'cha', casterType: 'pact' };
  if (c === 'wizard') return { progression: 'full', defaultAbility: 'int', casterType: 'spellbook' };
  if (c === 'cleric') return { progression: 'full', defaultAbility: 'wis', casterType: 'prepared' };
  if (c === 'druid') return { progression: 'full', defaultAbility: 'wis', casterType: 'prepared' };
  if (c === 'grave warden') return { progression: 'full', defaultAbility: 'int', casterType: 'prepared' };
  if (c === 'bard') return { progression: 'full', defaultAbility: 'cha', casterType: 'known' };
  if (c === 'sorcerer') return { progression: 'full', defaultAbility: 'cha', casterType: 'known' };
  if (c === 'chronomancer' || c === 'psion') {
    return { progression: 'full', defaultAbility: 'int', casterType: 'known' };
  }
  if (c === 'paladin') return { progression: 'half', defaultAbility: 'cha', casterType: 'prepared' };
  if (c === 'ranger') return { progression: 'half', defaultAbility: 'wis', casterType: 'known' };
  if (c === 'artificer') return { progression: 'half', defaultAbility: 'int', casterType: 'prepared' };
  if (c === 'warden' || c === 'runeblade') {
    return { progression: 'half', defaultAbility: 'int', casterType: 'known' };
  }
  if (
    (c === 'fighter' && s.includes('eldritch knight')) ||
    (c === 'rogue' && s.includes('arcane trickster'))
  ) {
    return { progression: 'third', defaultAbility: 'int', casterType: 'known' };
  }
  return { progression: 'none', defaultAbility: null, casterType: 'granted' };
}

export function computeMulticlassSpellSlots(classes: ClassAllocation[]): {
  slots: Record<string, number>;
  pactSlots: { level: number; max: number };
  effectiveCasterLevel: number;
} {
  let effectiveCasterLevel = 0;
  let warlockLevel = 0;
  let nonPactCasters = 0;

  for (const cls of classes) {
    const lvl = Math.max(0, Math.trunc(cls.level || 0));
    if (lvl <= 0) continue;
    const profile = inferClassSpellProfile(cls.name, cls.subclass);
    if (profile.progression === 'pact') {
      warlockLevel += lvl;
    } else if (profile.progression === 'full') {
      effectiveCasterLevel += lvl;
      nonPactCasters++;
    } else if (profile.progression === 'half') {
      // Single-class half casters start at level 2; multiclass uses floor(level/2)
      effectiveCasterLevel += classes.length === 1 ? (lvl >= 2 ? Math.ceil(lvl / 2) : 0) : Math.floor(lvl / 2);
      if (lvl >= 2 || classes.length > 1) nonPactCasters++;
    } else if (profile.progression === 'third') {
      effectiveCasterLevel += classes.length === 1 ? (lvl >= 3 ? Math.ceil(lvl / 3) : 0) : Math.floor(lvl / 3);
      if (lvl >= 3 || classes.length > 1) nonPactCasters++;
    }
  }

  // If single-class Artificer, level 1 gets 2 1st-level slots (handled via ceil(lvl/2))
  if (classes.length === 1 && classes[0]?.name.trim().toLowerCase() === 'artificer' && classes[0].level >= 1) {
    effectiveCasterLevel = Math.ceil(classes[0].level / 2);
  }

  const clamped = Math.max(0, Math.min(20, effectiveCasterLevel));
  const row = nonPactCasters > 0 ? MULTICLASS_SLOT_TABLE[clamped] : MULTICLASS_SLOT_TABLE[0];
  const slots: Record<string, number> = {};
  for (let i = 1; i <= 9; i++) {
    slots[String(i)] = row[i - 1] ?? 0;
  }

  // Warlock Pact Magic progression
  let pactMax = 0;
  let pactLevel = 1;
  if (warlockLevel >= 1) {
    pactMax = warlockLevel >= 17 ? 4 : warlockLevel >= 11 ? 3 : warlockLevel >= 2 ? 2 : 1;
    pactLevel = Math.min(5, Math.ceil(warlockLevel / 2));
  }

  return { slots, pactSlots: { level: pactLevel, max: pactMax }, effectiveCasterLevel: clamped };
}

export function reconcileClassProgression(
  prev: CharacterSheet,
  nextClasses: ClassAllocation[],
  options: { updateSlots?: boolean; updateHitDice?: boolean } = {},
): CharacterSheet {
  const cleanClasses = nextClasses.map((c) => ({
    ...c,
    level: Math.max(1, Math.min(20, Math.trunc(c.level || 1))),
  }));
  const totalLevel = Math.max(
    1,
    Math.min(20, cleanClasses.reduce((s, c) => s + c.level, 0) || prev.identity.level),
  );
  const classSummary =
    cleanClasses.length > 0
      ? cleanClasses.map((c) => `${c.name} ${c.level}`).join(' / ')
      : prev.identity.classSummary;
  const subclass =
    cleanClasses.map((c) => c.subclass).filter(Boolean).join(' / ') || prev.identity.subclass;
  const hitDice =
    options.updateHitDice !== false && cleanClasses.length > 0
      ? cleanClasses.map((c) => `${c.level}${c.hitDie || 'd8'}`).join('/')
      : prev.combat.hitDice;

  let nextSpellcasting = prev.spellcasting;
  if (options.updateSlots !== false && cleanClasses.length > 0) {
    const calc = computeMulticlassSpellSlots(cleanClasses);
    const mergedSlots: SpellcastingState['slots'] = {};
    for (let lvl = 1; lvl <= 9; lvl++) {
      const key = String(lvl);
      const max = calc.slots[key] ?? 0;
      const used = Math.min(max, prev.spellcasting.slots[key]?.used ?? 0);
      mergedSlots[key] = { max, used };
    }
    const pactMax = calc.pactSlots.max;
    nextSpellcasting = {
      ...prev.spellcasting,
      enabled: prev.spellcasting.enabled || calc.effectiveCasterLevel > 0 || pactMax > 0,
      slots: mergedSlots,
      pactSlots: {
        level: pactMax > 0 ? calc.pactSlots.level : prev.spellcasting.pactSlots.level,
        max: pactMax,
        used: Math.min(pactMax, prev.spellcasting.pactSlots.used ?? 0),
      },
    };
  }

  return {
    ...prev,
    identity: {
      ...prev.identity,
      level: totalLevel,
      classes: cleanClasses,
      classSummary,
      subclass,
    },
    combat: {
      ...prev.combat,
      hitDice,
    },
    spellcasting: nextSpellcasting,
  };
}

export function getPermissionsPreset(preset: PermissionPreset): PlayerPermissions {
  if (preset === 'advanced') {
    return {
      preset: 'advanced',
      canEditAbilities: true,
      canEditLevelsAndClasses: true,
      canEditIdentity: true,
      canEditProficiencies: true,
      canEditStatOverrides: true,
      canEditCustomFeatures: true,
      canEditInventory: true,
      canEditSpells: true,
      canEditResourcesAndHp: true,
      canEditNotesAndPortrait: true,
      canCustomizeDashboard: true,
      requireApprovalFor: [],
    };
  }
  if (preset === 'restricted') {
    return {
      preset: 'restricted',
      canEditAbilities: false,
      canEditLevelsAndClasses: false,
      canEditIdentity: false,
      canEditProficiencies: false,
      canEditStatOverrides: false,
      canEditCustomFeatures: false,
      canEditInventory: true,
      canEditSpells: true,
      canEditResourcesAndHp: true,
      canEditNotesAndPortrait: true,
      canCustomizeDashboard: true,
      requireApprovalFor: [
        'ability_scores',
        'class_levels',
        'race_or_subclass',
        'max_hp_override',
        'stat_overrides',
        'custom_features',
      ],
    };
  }
  return {
    preset: 'standard',
    canEditAbilities: false,
    canEditLevelsAndClasses: false,
    canEditIdentity: true,
    canEditProficiencies: false,
    canEditStatOverrides: false,
    canEditCustomFeatures: true,
    canEditInventory: true,
    canEditSpells: true,
    canEditResourcesAndHp: true,
    canEditNotesAndPortrait: true,
    canCustomizeDashboard: true,
    requireApprovalFor: ['ability_scores', 'class_levels', 'max_hp_override', 'stat_overrides'],
  };
}

export const DEFAULT_DASHBOARD_PREFERENCES: DashboardPreferences = {
  pinnedSpellIds: [],
  pinnedFeatureIds: [],
  pinnedResourceIds: [],
  sectionOrder: ['abilities', 'features', 'saves_skills', 'conditions_modifiers'],
  collapsedSections: [],
  hiddenSections: [],
  companionShortcuts: [],
  summonShortcuts: [],
};

export function computeCharacterSheet(
  rawSheet: CharacterSheet,
  rulesetOverride?: Ruleset,
): ComputedCharacter {
  const sheet = normalizeSheet(rawSheet, rawSheet?.identity?.name, rawSheet?.meta?.ruleset);
  const ruleset = rulesetOverride ?? sheet.meta.ruleset ?? '2014';

  // Combine explicit modifiers with active feature mechanicalModifiers
  const featureModifiers: RuleModifier[] = [];
  for (const feat of sheet.features) {
    if (feat.active === false) continue;
    if (!Array.isArray(feat.mechanicalModifiers)) continue;
    feat.mechanicalModifiers.forEach((fm, idx) => {
      featureModifiers.push({
        id: `featmod-${feat.id}-${idx}`,
        source: feat.name,
        target: fm.target,
        mode: fm.mode,
        value: fm.value,
        active: true,
        category: feat.kind === 'race' ? 'race' : 'class',
        condition: fm.condition,
        featureId: feat.id,
      });
    });
  }
  const modifiers = [...sheet.modifiers, ...featureModifiers];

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
    [{ label: `Level ${effectiveLevel} Prof`, value: baseProf, kind: 'proficiency' }],
    modifiers,
    'proficiency',
    sheet.combat.proficiencyOverride,
  );

  // 2. Ability Scores & Modifiers (respecting active transformation STR/DEX/CON overrides)
  const abilities = {} as Record<AbilityKey, ComputedAbility>;
  for (const def of ABILITY_DEFINITIONS) {
    const entry = sheet.abilities[def.key];
    const parts: BreakdownBasePart[] = [{ label: 'Base Score', value: entry.base, kind: 'base' }];
    if (entry.bonus !== 0) {
      parts.push({ label: 'Bonus', value: entry.bonus, kind: 'homebrew' });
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
    const parts: BreakdownBasePart[] = [
      { label: `${def.short} Modifier`, value: abilities[def.key].modifier, kind: 'ability' },
    ];
    if (save.proficient) {
      parts.push({ label: 'Proficiency Bonus', value: proficiencyBonus.total, kind: 'proficiency' });
    }
    if (save.bonus !== 0) {
      parts.push({ label: 'Custom Bonus', value: save.bonus, kind: 'homebrew' });
    }
    if (exhaustionPenalty2024 !== 0) {
      parts.push({
        label: `2024 Exhaustion (${exhaustion})`,
        value: exhaustionPenalty2024,
        kind: 'temporary',
      });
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
    const parts: BreakdownBasePart[] = [
      { label: `${abilityKey.toUpperCase()} Modifier`, value: abilityMod, kind: 'ability' },
    ];
    if (profAdd !== 0) {
      parts.push({
        label:
          sk.proficiency === 'expertise'
            ? 'Expertise (2x Prof)'
            : sk.proficiency === 'half'
              ? 'Half Proficiency'
              : 'Proficiency Bonus',
        value: profAdd,
        kind: 'proficiency',
      });
    }
    if (sk.bonus !== 0) {
      parts.push({ label: 'Custom Bonus', value: sk.bonus, kind: 'homebrew' });
    }
    if (exhaustionPenalty2024 !== 0) {
      parts.push({
        label: `2024 Exhaustion (${exhaustion})`,
        value: exhaustionPenalty2024,
        kind: 'temporary',
      });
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
  const acParts: BreakdownBasePart[] = [
    { label: 'Unarmored Base', value: 10, kind: 'base' },
    { label: 'DEX Modifier', value: abilities.dex.modifier, kind: 'ability' },
  ];
  if (sheet.combat.acBonus !== 0) {
    acParts.push({
      label: sheet.combat.equippedArmor ? `${sheet.combat.equippedArmor}` : 'Armor / Bonus',
      value: sheet.combat.acBonus,
      kind: 'equipment',
    });
  }
  const ac = applyTargetModifiers(
    acParts,
    modifiers,
    'ac',
    sheet.combat.acOverride ?? (activeForm?.ac ?? null),
  );

  const initParts: BreakdownBasePart[] = [
    { label: 'DEX Modifier', value: abilities.dex.modifier, kind: 'ability' },
  ];
  if (sheet.combat.initiativeBonus !== 0) {
    initParts.push({ label: 'Bonus', value: sheet.combat.initiativeBonus, kind: 'homebrew' });
  }
  if (exhaustionPenalty2024 !== 0) {
    initParts.push({
      label: '2024 Exhaustion',
      value: exhaustionPenalty2024,
      kind: 'temporary',
    });
  }
  const initiative = applyTargetModifiers(
    initParts,
    modifiers,
    'initiative',
    sheet.combat.initiativeOverride,
  );

  const speedParts: BreakdownBasePart[] = [
    { label: 'Base Walk', value: sheet.combat.speedWalk, kind: 'base' },
  ];
  if (ruleset === '2024' && exhaustion > 0) {
    speedParts.push({ label: '2024 Exhaustion', value: -5 * exhaustion, kind: 'temporary' });
  } else if (ruleset === '2014' && exhaustion >= 5) {
    speedParts.push({
      label: '2014 Exhaustion 5+',
      value: -sheet.combat.speedWalk,
      kind: 'temporary',
    });
  }
  const speed = applyTargetModifiers(speedParts, modifiers, 'speed', sheet.combat.speedOverride);
  const speedFly = applyTargetModifiers(
    [{ label: 'Base Fly', value: sheet.combat.speedFly ?? 0, kind: 'base' }],
    modifiers,
    'speed_fly',
    sheet.combat.speedFlyOverride ?? null,
  );
  const speedClimb = applyTargetModifiers(
    [{ label: 'Base Climb', value: sheet.combat.speedClimb ?? 0, kind: 'base' }],
    modifiers,
    'speed_climb',
    sheet.combat.speedClimbOverride ?? null,
  );
  const speedSwim = applyTargetModifiers(
    [{ label: 'Base Swim', value: sheet.combat.speedSwim ?? 0, kind: 'base' }],
    modifiers,
    'speed_swim',
    sheet.combat.speedSwimOverride ?? null,
  );

  const hpParts: BreakdownBasePart[] = [
    { label: 'Base Max HP', value: sheet.combat.hpMaxBase, kind: 'base' },
  ];
  if (sheet.combat.hpMaxBonus !== 0) {
    hpParts.push({ label: 'Bonus', value: sheet.combat.hpMaxBonus, kind: 'homebrew' });
  }
  const hpMax = applyTargetModifiers(hpParts, modifiers, 'hp_max', sheet.combat.hpMaxOverride);

  // 6. Spellcasting DC, Attack & Per-Class Multiclass Sources
  const spellAbilityMod = abilities[sheet.spellcasting.ability].modifier;
  const spellSaveDc = applyTargetModifiers(
    [
      { label: 'Base DC', value: 8, kind: 'base' },
      { label: 'Proficiency Bonus', value: proficiencyBonus.total, kind: 'proficiency' },
      {
        label: `${sheet.spellcasting.ability.toUpperCase()} Modifier`,
        value: spellAbilityMod,
        kind: 'ability',
      },
      ...(sheet.spellcasting.saveDcBonus !== 0
        ? [{ label: 'Custom Bonus', value: sheet.spellcasting.saveDcBonus, kind: 'homebrew' as const }]
        : []),
    ],
    modifiers,
    'spell_dc',
    sheet.spellcasting.saveDcOverride,
  );

  const spellAttack = applyTargetModifiers(
    [
      { label: 'Proficiency Bonus', value: proficiencyBonus.total, kind: 'proficiency' },
      {
        label: `${sheet.spellcasting.ability.toUpperCase()} Modifier`,
        value: spellAbilityMod,
        kind: 'ability',
      },
      ...(sheet.spellcasting.attackBonus !== 0
        ? [{ label: 'Custom Bonus', value: sheet.spellcasting.attackBonus, kind: 'homebrew' as const }]
        : []),
    ],
    modifiers,
    'spell_attack',
    sheet.spellcasting.attackOverride,
  );

  // Build per-class spellcasting sources dynamically from identity.classes and spellcasting.sources
  const spellSources: ComputedSpellSource[] = [];
  const rawSources = sheet.spellcasting.sources ?? [];
  for (const cls of sheet.identity.classes) {
    const profile = inferClassSpellProfile(cls.name, cls.subclass);
    const rawSrc = rawSources.find(
      (s) => s.className.toLowerCase() === cls.name.toLowerCase(),
    );
    const hasSpellsForClass = sheet.spells.some(
      (sp) => sp.sourceClass?.toLowerCase() === cls.name.toLowerCase(),
    );
    if (profile.progression === 'none' && !rawSrc && !hasSpellsForClass) continue;

    const abilityKey = rawSrc?.ability ?? profile.defaultAbility ?? sheet.spellcasting.ability;
    const mod = abilities[abilityKey].modifier;
    const casterType = rawSrc?.casterType ?? profile.casterType;
    const isPact = rawSrc?.isPact ?? profile.progression === 'pact';

    let prepLimit: number | null = null;
    if (rawSrc?.preparationLimit && /^\d+$/.test(rawSrc.preparationLimit.trim())) {
      prepLimit = Math.trunc(Number(rawSrc.preparationLimit.trim()));
    } else if (casterType === 'prepared' || casterType === 'spellbook') {
      const lvlContrib =
        profile.progression === 'half' ? Math.max(1, Math.floor(cls.level / 2)) : cls.level;
      prepLimit = Math.max(1, mod + lvlContrib);
    }

    const srcDc = applyTargetModifiers(
      [
        { label: 'Base DC', value: 8, kind: 'base' },
        { label: 'Proficiency Bonus', value: proficiencyBonus.total, kind: 'proficiency' },
        { label: `${abilityKey.toUpperCase()} Modifier`, value: mod, kind: 'ability' },
        ...(sheet.spellcasting.saveDcBonus !== 0
          ? [{ label: 'Custom Bonus', value: sheet.spellcasting.saveDcBonus, kind: 'homebrew' as const }]
          : []),
      ],
      modifiers,
      'spell_dc',
      sheet.spellcasting.saveDcOverride,
    );

    const srcAtk = applyTargetModifiers(
      [
        { label: 'Proficiency Bonus', value: proficiencyBonus.total, kind: 'proficiency' },
        { label: `${abilityKey.toUpperCase()} Modifier`, value: mod, kind: 'ability' },
        ...(sheet.spellcasting.attackBonus !== 0
          ? [{ label: 'Custom Bonus', value: sheet.spellcasting.attackBonus, kind: 'homebrew' as const }]
          : []),
      ],
      modifiers,
      'spell_attack',
      sheet.spellcasting.attackOverride,
    );

    spellSources.push({
      className: cls.name,
      subclass: cls.subclass,
      level: cls.level,
      ability: abilityKey,
      attackBonus: srcAtk,
      saveDc: srcDc,
      casterType,
      preparationLimit: prepLimit,
      isPact,
    });
  }

  // 7. Passives (with Observant / passive_* modifiers + overrides)
  const passivePerception = applyTargetModifiers(
    [
      { label: 'Base', value: 10, kind: 'base' },
      { label: 'Perception Skill', value: skills.perception.total, kind: 'proficiency' },
    ],
    modifiers,
    'passive_perception',
    sheet.combat.passivePerceptionOverride ?? null,
  );
  const passiveInvestigation = applyTargetModifiers(
    [
      { label: 'Base', value: 10, kind: 'base' },
      { label: 'Investigation Skill', value: skills.investigation.total, kind: 'proficiency' },
    ],
    modifiers,
    'passive_investigation',
    sheet.combat.passiveInvestigationOverride ?? null,
  );
  const passiveInsight = applyTargetModifiers(
    [
      { label: 'Base', value: 10, kind: 'base' },
      { label: 'Insight Skill', value: skills.insight.total, kind: 'proficiency' },
    ],
    modifiers,
    'passive_insight',
    sheet.combat.passiveInsightOverride ?? null,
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
    speedFly,
    speedClimb,
    speedSwim,
    hpMax,
    spellSaveDc,
    spellAttack,
    spellSources,
    attunementUsed,
    attunementMax,
    exhaustionPenalty2024,
    activeFormName: activeForm?.name ?? null,
    passives: {
      perception: passivePerception.total,
      investigation: passiveInvestigation.total,
      insight: passiveInsight.total,
    },
    passiveStats: {
      perception: passivePerception,
      investigation: passiveInvestigation,
      insight: passiveInsight,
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

  const nextFeatures = sheet.features.map((f) => {
    let updated = f;
    if (
      f.maxUses !== null &&
      f.maxUses !== undefined &&
      (f.recoverOn === 'short' ||
        (restType === 'long' && (f.recoverOn === 'long' || f.recoverOn === 'dawn')))
    ) {
      updated = { ...updated, currentUses: f.maxUses };
    }
    if (restType === 'long' && f.automation?.kind === 'portent') {
      updated = {
        ...updated,
        automation: {
          ...f.automation,
          portentRolls: [],
          portentUsed: [],
        },
      };
    }
    return updated;
  });

  const nextCustomPools = (sheet.spellcasting.customPools ?? []).map((p) => {
    const shouldRecover =
      p.recoverOn === 'short' ||
      (restType === 'long' && (p.recoverOn === 'long' || p.recoverOn === 'dawn'));
    return shouldRecover ? { ...p, used: 0 } : p;
  });

  if (restType === 'short') {
    return {
      ...sheet,
      resources: nextResources,
      features: nextFeatures,
      spellcasting: {
        ...sheet.spellcasting,
        pactSlots: { ...sheet.spellcasting.pactSlots, used: 0 },
        customPools: nextCustomPools,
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
    features: nextFeatures,
    spellcasting: {
      ...sheet.spellcasting,
      concentratingOn: '',
      slots: nextSlots,
      pactSlots: { ...sheet.spellcasting.pactSlots, used: 0 },
      customPools: nextCustomPools,
    },
  };
}
