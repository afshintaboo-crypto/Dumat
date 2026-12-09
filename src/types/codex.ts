export type AbilityKey = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export type Ruleset = '2014' | '2024' | 'homebrew';
export type ProficiencyTier = 'none' | 'half' | 'proficient' | 'expertise';
export type RollMode = 'normal' | 'advantage' | 'disadvantage';

export type CrestKey =
  | 'd20'
  | 'sword'
  | 'arcane'
  | 'crown'
  | 'skull'
  | 'moon'
  | 'flame'
  | 'shield'
  | 'eye'
  | 'feather'
  | 'sun'
  | 'axe';

export type SkillId =
  | 'acrobatics'
  | 'animal_handling'
  | 'arcana'
  | 'athletics'
  | 'deception'
  | 'history'
  | 'insight'
  | 'intimidation'
  | 'investigation'
  | 'medicine'
  | 'nature'
  | 'perception'
  | 'performance'
  | 'persuasion'
  | 'religion'
  | 'sleight_of_hand'
  | 'stealth'
  | 'survival';

export interface AbilityEntry {
  base: number;
  bonus: number;
  override: number | null;
}

export interface SavingThrowEntry {
  proficient: boolean;
  bonus: number;
  override: number | null;
}

export interface SkillEntry {
  ability: AbilityKey;
  proficiency: ProficiencyTier;
  bonus: number;
  override: number | null;
}

export type ModifierTarget =
  | `ability:${AbilityKey}`
  | `save:${AbilityKey}`
  | `skill:${SkillId}`
  | 'ac'
  | 'initiative'
  | 'speed'
  | 'hp_max'
  | 'proficiency'
  | 'spell_dc'
  | 'spell_attack';

export interface RuleModifier {
  id: string;
  source: string;
  target: ModifierTarget;
  mode: 'add' | 'set';
  value: number;
  active: boolean;
}

export interface ClassAllocation {
  id: string;
  name: string;
  subclass: string;
  level: number;
  hitDie: string;
}

export type ActionActivation = 'action' | 'bonus' | 'reaction' | 'special';
export type ActionCategory = 'weapon' | 'spell' | 'feature' | 'homebrew';

export interface CharacterAction {
  id: string;
  name: string;
  activation: ActionActivation;
  category: ActionCategory;
  attackAbility: AbilityKey | 'spell' | 'none';
  proficient: boolean;
  attackBonus: number;
  attackOverride: number | null;
  damageFormula: string;
  damageAbility: AbilityKey | 'none';
  damageType: string;
  range: string;
  notes: string;
}

export interface SpellSlotPool {
  used: number;
  max: number;
}

export interface SpellEntry {
  id: string;
  name: string;
  level: number; // 0 = Cantrip, 1..9
  school: string;
  castingTime: string;
  range: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  prepared: boolean;
  alwaysPrepared?: boolean;
  sourceClass?: string;
  attackType: 'none' | 'melee' | 'ranged' | 'save';
  saveAbility?: AbilityKey;
  damageOrEffect: string;
  description: string;
  isHomebrew?: boolean;
}

export interface SpellcastingSourceSummary {
  className: string;
  ability: AbilityKey | null;
  attackBonus: number | null;
  saveDc: number | null;
  preparationLimit: string | null;
}

export interface SpellcastingState {
  enabled: boolean;
  ability: AbilityKey;
  attackBonus: number;
  attackOverride: number | null;
  saveDcBonus: number;
  saveDcOverride: number | null;
  concentratingOn: string;
  slots: Record<string, SpellSlotPool>;
  pactSlots: {
    level: number;
    used: number;
    max: number;
  };
  sources?: SpellcastingSourceSummary[];
}

export type ItemCategory = 'weapon' | 'armor' | 'gear' | 'consumable' | 'magic' | 'treasure';

export interface InventoryItem {
  id: string;
  name: string;
  category: ItemCategory;
  quantity: number;
  weight: number;
  equipped: boolean;
  requiresAttunement: boolean;
  attuned: boolean;
  rarity: string;
  notes: string;
}

export interface CurrencyPouch {
  cp: number;
  sp: number;
  ep: number;
  gp: number;
  pp: number;
}

export type ResourceRecovery = 'short' | 'long' | 'dawn' | 'manual';

export interface ResourceCounter {
  id: string;
  name: string;
  current: number;
  max: number;
  recoverOn: ResourceRecovery;
  color: 'gold' | 'emerald' | 'violet' | 'crimson';
}

export type FeatureKind =
  | 'class'
  | 'race'
  | 'feat'
  | 'blessing'
  | 'patron'
  | 'primordial'
  | 'curse'
  | 'injury'
  | 'hidden';

export interface FeatureEntry {
  id: string;
  name: string;
  kind: FeatureKind;
  source: string;
  description: string;
  hiddenFromPlayer: boolean;
}

export type CompanionKind = 'familiar' | 'companion' | 'summon' | 'undead' | 'mount';

export interface CompanionActionEntry {
  id: string;
  name: string;
  text: string;
  attackCount?: number | null;
  attackName?: string | null;
  attackBonus?: number | null;
  reachFt?: number | null;
  range?: string | null;
  damageFormula?: string | null;
  damageType?: string | null;
  magical?: boolean;
  conditionalDamage?: {
    formula: string;
    type: string;
    minimumStraightMovementFt?: number;
    maximumTargetSize?: string;
    timing?: string;
    conditionApplied?: string;
  } | null;
  extraDamage?: {
    formula: string;
    type: string;
  } | null;
  save?: {
    ability: AbilityKey;
    dc: number;
    onFailure?: string;
    onSuccess?: string;
  } | null;
  recharge?: {
    die: string;
    success: number[];
  } | null;
  rechargeAvailable?: boolean;
  teleportFt?: number | null;
  radiusFt?: number | null;
  advantageCondition?: string | null;
  targetConstraint?: string | null;
  automationStatus?: string | null;
  serenSpecial?: {
    automaticSuccess?: boolean;
    insteadOfDamage?: boolean;
    temporaryHpFormula?: string;
    condition?: string;
  } | null;
}

export interface CompanionControlRules {
  summonAction: string | null;
  commandAction: string | null;
  initiativeRule: string | null;
  duration: string | null;
  scaling: string | null;
  recoveryRule: string | null;
  notes: string;
}

export interface CompanionCreature {
  id: string;
  name: string;
  subtitle?: string;
  statBlockName?: string;
  kind: CompanionKind;
  size?: string;
  creatureType: string;
  alignment?: string;
  ac: number;
  acLabel?: string;
  hpCurrent: number;
  hpMax: number;
  hpTemp?: number;
  hitDice?: string;
  initiative?: number | null;
  initiativeScore?: number | null;
  challengeRating?: string | number | null;
  proficiencyBonus?: number | null;
  xp?: number | null;
  speed: string;
  speeds?: {
    walk: number;
    fly: number;
    climb: number;
    swim: number;
    hover: boolean;
  };
  abilities?: Record<AbilityKey, { score: number; modifier: number }>;
  savingThrows?: Partial<Record<AbilityKey, number>>;
  skills?: Record<string, number>;
  senses?: {
    darkvisionFt?: number;
    blindsightFt?: number;
    blindsightCondition?: string;
    passivePerception?: number;
  };
  languages?: string[];
  damageVulnerabilities?: string[];
  damageResistances?: string[];
  damageImmunities?: string[];
  conditionImmunities?: string[];
  conditions?: string[];
  traits?: Array<{ id: string; name: string; text: string }>;
  actions?: CompanionActionEntry[];
  bonusActions?: CompanionActionEntry[];
  reactions?: CompanionActionEntry[];
  controlRules?: CompanionControlRules | null;
  assets?: {
    statBlockPath?: string;
    portraitPath?: string;
  };
  sourceReference?: string;
  importNotes?: string[];
  attackSummary: string;
  notes: string;
  active: boolean;
}

export type FormKind = 'wildshape' | 'transformation' | 'lycanthropy' | 'primordial' | 'disguise';

export interface AlternativeForm {
  id: string;
  name: string;
  kind: FormKind;
  ac: number | null;
  hpCurrent: number;
  hpMax: number;
  speed: string;
  strOverride: number | null;
  dexOverride: number | null;
  conOverride: number | null;
  notes: string;
}

export interface SummonTraitEntry {
  id: string;
  name: string;
  text: string;
  recharge?: string | null;
  rechargeAvailable?: boolean;
  transcriptionConfidence?: 'low' | 'normal';
}

export interface SummonActionEntry {
  id: string;
  name: string;
  text: string;
  attackBonus?: number | null;
  damageFormula?: string | null;
  damageType?: string | null;
  range?: string | null;
  saveDc?: number | null;
  saveAbility?: AbilityKey | null;
  recharge?: string | null;
  rechargeAvailable?: boolean;
  transcriptionConfidence?: 'low' | 'normal';
}

export interface SummonAssetRefs {
  statBlockPath?: string;
  livingPath?: string;
  undeadPath?: string;
  sheetPath?: string;
}

export interface SummonControlRules {
  summonAction: string;
  commandAction: string;
  simultaneousLimit: number | null;
  duration: string | null;
  cost: string | null;
  initiativeRule: string | null;
  dismissalAction: string | null;
  notes: string;
}

export interface SummonCreature {
  id: string;
  name: string;
  size: string;
  creatureType: string;
  alignment: string;
  ac: number;
  acLabel: string;
  hpCurrent: number;
  hpMax: number;
  hpTemp: number;
  hitDice: string;
  speeds: {
    walk: number;
    fly: number;
    climb: number;
    swim: number;
    hover: boolean;
  };
  abilities: Record<AbilityKey, { score: number; modifier: number }>;
  savingThrows: Partial<Record<AbilityKey, number>>;
  skills: Record<string, number>;
  damageVulnerabilities: string[];
  damageResistances: string[];
  damageImmunities: string[];
  conditionImmunities: string[];
  conditions: string[];
  senses: {
    darkvisionFt?: number;
    passivePerception?: number;
    extra?: string;
  };
  languages: string[];
  challengeRating: string | null;
  proficiencyBonus: number | null;
  traits: SummonTraitEntry[];
  actions: SummonActionEntry[];
  bonusActions: SummonActionEntry[];
  reactions: SummonActionEntry[];
  summoning: {
    summonAction: string;
    commandAction: string;
    duration: string | null;
    cost: string | null;
    dismissalAction: string | null;
    initiativeRule: string | null;
    initiativeRoll: number | null;
    active: boolean;
  };
  appearance: 'undead' | 'living';
  assets: SummonAssetRefs;
  importNotes: string[];
}

export interface CharacterSheet {
  identity: {
    codexId?: string;
    name: string;
    race: string;
    classSummary: string;
    subclass: string;
    background: string;
    level: number;
    classes: ClassAllocation[];
    alignment: string;
    crest: CrestKey;
    portraitUrl: string;
    experience: number;
    milestoneMode: boolean;
  };
  abilities: Record<AbilityKey, AbilityEntry>;
  savingThrows: Record<AbilityKey, SavingThrowEntry>;
  skills: Record<SkillId, SkillEntry>;
  combat: {
    acOverride: number | null;
    acBonus: number;
    initiativeBonus: number;
    initiativeOverride: number | null;
    initiativeAdvantage?: boolean;
    speedWalk: number;
    speedFly?: number;
    speedClimb?: number;
    speedSwim?: number;
    speedOverride: number | null;
    proficiencyOverride: number | null;
    hpCurrent: number;
    hpMaxBase: number;
    hpMaxBonus: number;
    hpMaxOverride: number | null;
    hpTemp: number;
    hitDice: string;
    vision?: string;
    resistances?: string;
    equippedArmor?: string;
    attackActionText?: string;
    deathSaves: {
      successes: number;
      failures: number;
    };
    inspiration: boolean;
    exhaustion: number;
  };
  proficienciesText?: string;
  modifiers: RuleModifier[];
  conditions: string[];
  resources: ResourceCounter[];
  actions: CharacterAction[];
  spellcasting: SpellcastingState;
  spells: SpellEntry[];
  inventory: InventoryItem[];
  currency: CurrencyPouch;
  attunementMaxOverride: number | null;
  features: FeatureEntry[];
  companions: CompanionCreature[];
  summons?: SummonCreature[];
  summonControlRules?: SummonControlRules | null;
  forms: AlternativeForm[];
  activeFormId: string | null;
  notes: {
    backstory: string;
    sessionNotes: string;
  };
  fa?: Record<string, { n: string; d?: string }>;
  meta: {
    ruleset: Ruleset;
  };
}

export interface CharacterRecord {
  id: string;
  codex_id?: string | null;
  player_id: string | null;
  name: string;
  ruleset: Ruleset;
  sheet: CharacterSheet;
  dm_notes?: string;
  revision: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface PlayerRecord {
  id: string;
  display_name: string;
  normalized_name: string;
  notes: string;
  created_at: string;
}

export interface PlayerDeviceRecord {
  id: string;
  player_id: string;
  device_label: string;
  verification_code: string;
  status: 'pending' | 'approved' | 'revoked';
  last_seen_at: string;
  approved_at: string | null;
  created_at: string;
  players?: { display_name: string } | null;
}

export interface DiceRollRecord {
  id: string;
  character_id: string | null;
  character_name: string;
  roller_name: string;
  roller_role: 'dm' | 'player';
  label: string;
  expression: string;
  mode: RollMode;
  rolls: number[];
  modifier: number;
  total: number;
  is_secret: boolean;
  created_at: string;
}

export interface HistoryRecord {
  id: string;
  character_id: string;
  revision: number;
  actor_role: 'dm' | 'player' | 'system';
  actor_name: string;
  summary: string;
  snapshot: {
    name: string;
    ruleset: Ruleset;
    player_id: string | null;
    sheet: CharacterSheet;
  };
  created_at: string;
}

export interface ComputedStat {
  total: number;
  overridden: boolean;
  breakdown: string[];
}

export interface ComputedAbility extends ComputedStat {
  key: AbilityKey;
  modifier: number;
}

export interface ComputedSkill extends ComputedStat {
  id: SkillId;
  name: string;
  ability: AbilityKey;
  proficiency: ProficiencyTier;
}

export interface ComputedCharacter {
  effectiveLevel: number;
  proficiencyBonus: ComputedStat;
  abilities: Record<AbilityKey, ComputedAbility>;
  savingThrows: Record<AbilityKey, ComputedStat & { proficient: boolean }>;
  skills: Record<SkillId, ComputedSkill>;
  ac: ComputedStat;
  initiative: ComputedStat;
  speed: ComputedStat;
  hpMax: ComputedStat;
  spellSaveDc: ComputedStat;
  spellAttack: ComputedStat;
  attunementUsed: number;
  attunementMax: number;
  exhaustionPenalty2024: number;
  activeFormName: string | null;
  passives: {
    perception: number;
    investigation: number;
    insight: number;
  };
}
