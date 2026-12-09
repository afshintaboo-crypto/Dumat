import { inferClassSpellProfile } from './rulesEngine';
import type {
  AbilityKey,
  CharacterSheet,
  ComputedCharacter,
  ComputedSpellSource,
  SpellEntry,
} from '../types/codex';
import type { CompendiumEntry, HomebrewEntryRow } from '../types/compendium';

export const SPELL_CATEGORY_TAGS = [
  'Damage',
  'Healing',
  'Protection',
  'Control',
  'Summoning',
  'Teleportation',
  'Utility',
  'Divination',
  'Buff',
  'Debuff',
] as const;

export type SpellCategoryTag = (typeof SPELL_CATEGORY_TAGS)[number];

export interface SpellFilterState {
  query: string;
  levelMode: 'all' | 'exact' | 'max';
  levelValue: number;
  className: string;
  school: string;
  damageType: string;
  saveAbility: string;
  castingTime: string;
  range: string;
  duration: string;
  concentration: 'any' | 'yes' | 'no';
  ritual: 'any' | 'yes' | 'no';
  components: string;
  source: string;
  homebrewOnly: boolean;
  preparedOnly: boolean;
  knownOnly: boolean;
  attackType: 'all' | SpellEntry['attackType'];
  tag: string;
}

export const DEFAULT_SPELL_FILTERS: SpellFilterState = {
  query: '',
  levelMode: 'all',
  levelValue: 3,
  className: 'all',
  school: 'all',
  damageType: 'all',
  saveAbility: 'all',
  castingTime: 'all',
  range: 'all',
  duration: 'all',
  concentration: 'any',
  ritual: 'any',
  components: '',
  source: 'all',
  homebrewOnly: false,
  preparedOnly: false,
  knownOnly: false,
  attackType: 'all',
  tag: 'all',
};

const DAMAGE_TYPES = [
  'acid',
  'bludgeoning',
  'cold',
  'fire',
  'force',
  'lightning',
  'necrotic',
  'piercing',
  'poison',
  'psychic',
  'radiant',
  'slashing',
  'thunder',
];

export function inferSpellDamageType(text: string): string {
  const lower = text.toLowerCase();
  for (const dt of DAMAGE_TYPES) {
    if (new RegExp(`\\b${dt}\\s+damage\\b|\\bdeals?\\s+[^.]*\\b${dt}\\b`, 'i').test(lower)) {
      return dt.charAt(0).toUpperCase() + dt.slice(1);
    }
  }
  return '';
}

export function inferSpellSaveAbility(text: string): AbilityKey | undefined {
  const m = text.match(/\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\s+saving\s+throw/i);
  if (!m) return undefined;
  return m[1].slice(0, 3).toLowerCase() as AbilityKey;
}

export function inferSpellTags(
  name: string,
  school: string,
  desc: string,
  damageOrEffect: string,
): SpellCategoryTag[] {
  const text = `${name} ${school} ${desc} ${damageOrEffect}`.toLowerCase();
  const tags = new Set<SpellCategoryTag>();

  if (/\bdamage\b|\d+d\d+/.test(text) && !/regain.*hit points|heals?/.test(text)) {
    tags.add('Damage');
  }
  if (/regain.*hit points|heal|temporary hit points|cure wounds|restoration/.test(text)) {
    tags.add('Healing');
  }
  if (/armor class|\bac\b|resistance|immunity|shield|ward|protection|sanctuary/.test(text)) {
    tags.add('Protection');
  }
  if (/restrained|paralyzed|stunned|incapacitated|prone|difficult terrain|wall of|hold |banish|slow|charmed|frightened/.test(text)) {
    tags.add('Control');
  }
  if (/summon|conjure|animate |find familiar|find steed/.test(text)) {
    tags.add('Summoning');
  }
  if (/teleport|misty step|dimension door|blink|time step/.test(text)) {
    tags.add('Teleportation');
  }
  if (school.toLowerCase() === 'divination' || /detect |identify|augury|scry|sense |locate /.test(text)) {
    tags.add('Divination');
  }
  if (/advantage on|bonus to|haste|bless|heroism|enhance|fly/.test(text)) {
    tags.add('Buff');
  }
  if (/disadvantage on|penalty|bane|curse|hex|blinded|deafened|poisoned/.test(text)) {
    tags.add('Debuff');
  }
  if (tags.size === 0) {
    tags.add('Utility');
  }
  return Array.from(tags);
}

export function isSpellReadyToCast(
  spell: SpellEntry,
  _sheet: CharacterSheet,
  computed: ComputedCharacter,
): boolean {
  if (spell.level === 0) return true;
  if (spell.prepared || spell.alwaysPrepared) return true;
  if (spell.grantedBy) return true;

  const srcName = (spell.sourceClass || '').trim().toLowerCase();
  if (!srcName || srcName === 'other spells' || srcName === 'racial' || srcName === 'item') {
    return true;
  }

  const src = computed.spellSources.find((s) => s.className.toLowerCase() === srcName);
  const casterType = src?.casterType ?? inferClassSpellProfile(srcName).casterType;

  // Prepared & Spellbook casters must prepare non-cantrip spells to have them Ready to Cast
  if (casterType === 'prepared' || casterType === 'spellbook') {
    // If a Wizard has zero spells marked prepared yet, allow spells marked known/inSpellbook to be visible in Manage
    return false;
  }

  // Known casters (Sorcerer, Warlock, Ranger, Bard) & Granted spells are always ready
  return spell.known !== false;
}

export interface DynamicSpellTab {
  id: string;
  label: string;
  kind: 'class' | 'subclass' | 'spellbook' | 'granted';
  className?: string;
  subclassName?: string;
}

export function buildDynamicClassSpellTabs(
  sheet: CharacterSheet,
  computed: ComputedCharacter,
): DynamicSpellTab[] {
  const tabs: DynamicSpellTab[] = [];
  const seen = new Set<string>();

  for (const cls of sheet.identity.classes) {
    const profile = inferClassSpellProfile(cls.name, cls.subclass);
    const hasSpells = sheet.spells.some(
      (s) => s.sourceClass?.toLowerCase() === cls.name.toLowerCase(),
    );
    const hasSrc = computed.spellSources.some(
      (s) => s.className.toLowerCase() === cls.name.toLowerCase(),
    );
    if (profile.progression === 'none' && !hasSpells && !hasSrc) continue;

    const clsId = `class:${cls.name.toLowerCase()}`;
    if (!seen.has(clsId)) {
      seen.add(clsId);
      tabs.push({
        id: clsId,
        label: cls.name,
        kind: 'class',
        className: cls.name,
      });
    }

    if (cls.subclass?.trim()) {
      const subSpellsExist = sheet.spells.some(
        (s) =>
          s.subclass?.toLowerCase() === cls.subclass.toLowerCase() ||
          (s.alwaysPrepared && s.sourceClass?.toLowerCase() === cls.name.toLowerCase()),
      );
      const subId = `subclass:${cls.subclass.toLowerCase()}`;
      // Show subclass tab when subclass provides spells or character has a spellcasting subclass
      if ((subSpellsExist || profile.progression !== 'none') && !seen.has(subId)) {
        seen.add(subId);
        tabs.push({
          id: subId,
          label: cls.subclass,
          kind: 'subclass',
          className: cls.name,
          subclassName: cls.subclass,
        });
      }
    }

    if (cls.name.trim().toLowerCase() === 'wizard' && !seen.has('spellbook')) {
      seen.add('spellbook');
      tabs.push({
        id: 'spellbook',
        label: 'Spellbook',
        kind: 'spellbook',
        className: cls.name,
      });
    }
  }

  const hasGranted = sheet.spells.some(
    (s) =>
      !s.sourceClass ||
      /other|racial|item|patron|granted/i.test(s.sourceClass) ||
      Boolean(s.grantedBy),
  );
  if (hasGranted) {
    tabs.push({
      id: 'granted',
      label: 'Granted & Racial',
      kind: 'granted',
    });
  }

  return tabs;
}

export interface LibrarySpellItem {
  id: string;
  name: string;
  level: number;
  school: string;
  castingTime: string;
  range: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  classes: string[];
  attackType: SpellEntry['attackType'];
  saveAbility?: AbilityKey;
  damageOrEffect: string;
  damageType: string;
  description: string;
  source: string;
  isHomebrew: boolean;
  tags: SpellCategoryTag[];
}

export function compendiumEntryToLibrarySpell(entry: CompendiumEntry): LibrarySpellItem | null {
  if (entry.kind !== 'spell' || !entry.spellData) return null;
  const sd = entry.spellData;
  const desc = entry.summary || '';
  return {
    id: entry.id,
    name: entry.name,
    level: sd.level,
    school: sd.school,
    castingTime: sd.castingTime,
    range: sd.range,
    duration: sd.duration,
    concentration: sd.concentration,
    ritual: sd.ritual,
    classes: sd.classes ?? [],
    attackType: sd.attackType,
    saveAbility: inferSpellSaveAbility(desc),
    damageOrEffect: sd.damageOrEffect || '',
    damageType: inferSpellDamageType(desc),
    description: desc,
    source: entry.source || 'Compendium',
    isHomebrew: entry.origin === 'unofficial-homebrew' || entry.origin === 'campaign-forge',
    tags: inferSpellTags(entry.name, sd.school, desc, sd.damageOrEffect || ''),
  };
}

export function homebrewRowToLibrarySpell(row: HomebrewEntryRow): LibrarySpellItem | null {
  if (row.kind !== 'spell') return null;
  return compendiumEntryToLibrarySpell({
    ...row.data,
    id: row.id,
    kind: 'spell',
    name: row.name,
    source: row.source || 'Dumat Homebrew',
    origin: 'campaign-forge',
    summary: row.summary || row.data?.summary || '',
  });
}

export function matchesSpellFilters(
  spell: {
    name: string;
    level: number;
    school: string;
    castingTime: string;
    range: string;
    duration: string;
    concentration: boolean;
    ritual: boolean;
    classes?: string[];
    sourceClass?: string;
    attackType: SpellEntry['attackType'];
    saveAbility?: AbilityKey;
    damageOrEffect: string;
    damageType?: string;
    description: string;
    source?: string;
    isHomebrew?: boolean;
    prepared?: boolean;
    alwaysPrepared?: boolean;
    known?: boolean;
    tags?: string[];
  },
  filters: SpellFilterState,
  translatedName = '',
): boolean {
  const q = filters.query.trim().toLowerCase();
  if (q) {
    const hay = `${spell.name} ${translatedName} ${spell.description}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }

  if (filters.levelMode === 'exact' && spell.level !== filters.levelValue) return false;
  if (filters.levelMode === 'max' && spell.level > filters.levelValue) return false;

  if (filters.className !== 'all') {
    const targetCls = filters.className.toLowerCase();
    const classMatch =
      spell.sourceClass?.toLowerCase() === targetCls ||
      (spell.classes ?? []).some((c) => c.toLowerCase() === targetCls);
    if (!classMatch) return false;
  }

  if (filters.school !== 'all' && spell.school.toLowerCase() !== filters.school.toLowerCase()) {
    return false;
  }

  if (filters.damageType !== 'all') {
    const dt = (spell.damageType || inferSpellDamageType(spell.description)).toLowerCase();
    if (dt !== filters.damageType.toLowerCase()) return false;
  }

  if (filters.saveAbility !== 'all') {
    const sv = spell.saveAbility ?? inferSpellSaveAbility(spell.description);
    if (sv !== filters.saveAbility) return false;
  }

  if (filters.castingTime !== 'all') {
    const ct = spell.castingTime.toLowerCase();
    if (!ct.includes(filters.castingTime.toLowerCase())) return false;
  }

  if (filters.range !== 'all') {
    const rg = spell.range.toLowerCase();
    if (!rg.includes(filters.range.toLowerCase())) return false;
  }

  if (filters.duration !== 'all') {
    const dur = spell.duration.toLowerCase();
    if (!dur.includes(filters.duration.toLowerCase())) return false;
  }

  if (filters.concentration === 'yes' && !spell.concentration) return false;
  if (filters.concentration === 'no' && spell.concentration) return false;

  if (filters.ritual === 'yes' && !spell.ritual) return false;
  if (filters.ritual === 'no' && spell.ritual) return false;

  if (filters.source !== 'all') {
    const src = (spell.source || '').toLowerCase();
    if (!src.includes(filters.source.toLowerCase())) return false;
  }

  if (filters.homebrewOnly && !spell.isHomebrew) return false;
  if (filters.preparedOnly && !spell.prepared && !spell.alwaysPrepared) return false;
  if (filters.knownOnly && spell.known === false) return false;

  if (filters.attackType !== 'all' && spell.attackType !== filters.attackType) return false;

  if (filters.tag !== 'all') {
    const tags =
      spell.tags && spell.tags.length > 0
        ? spell.tags
        : inferSpellTags(spell.name, spell.school, spell.description, spell.damageOrEffect);
    if (!tags.some((t) => t.toLowerCase() === filters.tag.toLowerCase())) return false;
  }

  return true;
}

export function getCastingSourceForSpell(
  spell: SpellEntry,
  computed: ComputedCharacter,
  selectedClassName?: string,
): ComputedSpellSource | null {
  if (computed.spellSources.length === 0) return null;
  if (selectedClassName) {
    const found = computed.spellSources.find(
      (s) => s.className.toLowerCase() === selectedClassName.toLowerCase(),
    );
    if (found) return found;
  }
  if (spell.sourceClass) {
    const found = computed.spellSources.find(
      (s) => s.className.toLowerCase() === spell.sourceClass!.toLowerCase(),
    );
    if (found) return found;
  }
  return computed.spellSources[0] ?? null;
}
