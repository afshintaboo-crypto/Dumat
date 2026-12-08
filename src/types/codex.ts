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
  | 'proficiency';

export interface RuleModifier {
  id: string;
  source: string;
  target: ModifierTarget;
  mode: 'add' | 'set';
  value: number;
  active: boolean;
}

export interface CharacterSheet {
  identity: {
    name: string;
    race: string;
    classSummary: string;
    subclass: string;
    background: string;
    level: number;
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
    speedWalk: number;
    speedOverride: number | null;
    proficiencyOverride: number | null;
    hpCurrent: number;
    hpMaxBase: number;
    hpMaxBonus: number;
    hpMaxOverride: number | null;
    hpTemp: number;
    hitDice: string;
    deathSaves: {
      successes: number;
      failures: number;
    };
    inspiration: boolean;
  };
  modifiers: RuleModifier[];
  conditions: string[];
  notes: {
    backstory: string;
    sessionNotes: string;
  };
  meta: {
    ruleset: Ruleset;
  };
}

export interface CharacterRecord {
  id: string;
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
  proficiencyBonus: ComputedStat;
  abilities: Record<AbilityKey, ComputedAbility>;
  savingThrows: Record<AbilityKey, ComputedStat & { proficient: boolean }>;
  skills: Record<SkillId, ComputedSkill>;
  ac: ComputedStat;
  initiative: ComputedStat;
  speed: ComputedStat;
  hpMax: ComputedStat;
  passives: {
    perception: number;
    investigation: number;
    insight: number;
  };
}
