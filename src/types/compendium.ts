import type {
  AbilityKey,
  ItemCategory,
  ModifierTarget,
  SkillId,
} from './codex';

export type CompendiumKind =
  | 'class'
  | 'subclass'
  | 'race'
  | 'spell'
  | 'weapon'
  | 'armor'
  | 'item'
  | 'feat'
  | 'blessing'
  | 'curse';

export interface CompendiumModifier {
  source: string;
  target: ModifierTarget;
  mode: 'add' | 'set';
  value: number;
}

export interface CompendiumClassMechanics {
  hitDie: 'd6' | 'd8' | 'd10' | 'd12';
  savingThrows: AbilityKey[];
  spellcastingAbility: AbilityKey | null;
  casterProgression: 'full' | 'half' | 'third' | 'pact' | 'none';
  subclasses: Array<{ name: string; desc: string }>;
  resources?: Array<{
    name: string;
    max: number;
    recoverOn: 'short' | 'long' | 'dawn';
    color: 'gold' | 'emerald' | 'violet' | 'crimson';
  }>;
  features?: Array<{ name: string; level: number; description: string }>;
}

export interface CompendiumRaceMechanics {
  size: string;
  speed: number;
  vision: string;
  asi: Array<{ ability: AbilityKey; value: number }>;
  skillProficiencies?: SkillId[];
  traits: Array<{ name: string; description: string }>;
  subraces?: Array<{ name: string; asiDesc: string; traits: string }>;
}

export interface CompendiumSpellMechanics {
  level: number;
  school: string;
  castingTime: string;
  range: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  classes: string[];
  attackType: 'none' | 'melee' | 'ranged' | 'save';
  damageOrEffect: string;
}

export interface CompendiumWeaponMechanics {
  category: string;
  damageDice: string;
  damageType: string;
  properties: string[];
  attackAbility: AbilityKey;
  range: string;
  weight: number;
  cost: string;
  isFirearm?: boolean;
}

export interface CompendiumArmorMechanics {
  category: string;
  baseAc: number;
  plusDex: boolean;
  plusMax: number | null;
  strReq: number | null;
  stealthDisadvantage: boolean;
  weight: number;
  cost: string;
}

export interface CompendiumItemMechanics {
  itemCategory: ItemCategory;
  rarity: string;
  requiresAttunement: boolean;
  weight: number;
  modifiers?: CompendiumModifier[];
}

export interface CompendiumEntry {
  id: string;
  kind: CompendiumKind;
  name: string;
  source: string;
  origin: 'official-srd' | 'open-ogl' | 'unofficial-homebrew' | 'campaign-forge';
  tags: string[];
  summary: string;
  classData?: CompendiumClassMechanics;
  raceData?: CompendiumRaceMechanics;
  spellData?: CompendiumSpellMechanics;
  weaponData?: CompendiumWeaponMechanics;
  armorData?: CompendiumArmorMechanics;
  itemData?: CompendiumItemMechanics;
  modifiers?: CompendiumModifier[];
}

export interface HomebrewEntryRow {
  id: string;
  kind: CompendiumKind;
  name: string;
  source: string;
  ruleset: string;
  summary: string;
  data: CompendiumEntry;
  is_public_to_players: boolean;
  created_at: string;
  updated_at: string;
}

export interface PlayerNotificationRow {
  id: string;
  player_id: string;
  character_id: string | null;
  character_name: string;
  title: string;
  message: string;
  kind: string;
  read_at: string | null;
  created_at: string;
}
