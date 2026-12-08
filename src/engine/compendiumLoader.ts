import { UNOFFICIAL_HOMEBREW_ENTRIES } from '../data/unofficialHomebrewCatalog';
import type { AbilityKey } from '../types/codex';
import type { CompendiumEntry } from '../types/compendium';

interface Open5eRawDump {
  classes: Array<{
    slug: string;
    name: string;
    source: string;
    hitDie: string;
    savingThrows: string[];
    spellcastingAbility: string | null;
    subclasses: Array<{ name: string; desc: string }>;
    summary: string;
  }>;
  races: Array<{
    slug: string;
    name: string;
    source: string;
    size: string;
    speed: number;
    vision: string;
    asi: Array<{ ability: string; value: number }>;
    traits: string;
    subraces: Array<{ name: string; asiDesc: string; traits: string }>;
  }>;
  spells: Array<{
    slug: string;
    name: string;
    source: string;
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
    desc: string;
  }>;
  weapons: Array<{
    slug: string;
    name: string;
    source: string;
    category: string;
    cost: string;
    damageDice: string;
    damageType: string;
    weight: number;
    properties: string[];
  }>;
  armors: Array<{
    slug: string;
    name: string;
    source: string;
    category: string;
    baseAc: number;
    plusDex: boolean;
    plusMax: number | null;
    strReq: number | null;
    stealthDisadvantage: boolean;
    cost: string;
    weight: number;
  }>;
  feats: Array<{
    slug: string;
    name: string;
    source: string;
    prerequisite: string;
    desc: string;
  }>;
  magicItems: Array<{
    slug: string;
    name: string;
    source: string;
    itemType: string;
    rarity: string;
    requiresAttunement: boolean;
    desc: string;
  }>;
}

const VALID_ABILITIES = new Set<AbilityKey>(['str', 'dex', 'con', 'int', 'wis', 'cha']);

function inferCasterProgression(name: string): 'full' | 'half' | 'third' | 'pact' | 'none' {
  const n = name.toLowerCase();
  if (['bard', 'cleric', 'druid', 'sorcerer', 'wizard'].includes(n)) return 'full';
  if (['paladin', 'ranger'].includes(n)) return 'half';
  if (n === 'warlock') return 'pact';
  return 'none';
}

let cachedCatalog: CompendiumEntry[] | null = null;

/**
 * Lazy-loads the 2,700+ entry Open5e SRD/OGL bundle so initial app boot stays fast,
 * then merges it with the curated Unofficial / Wiki-Balanced Homebrew Pack.
 */
export async function loadStaticCompendium(): Promise<CompendiumEntry[]> {
  if (cachedCatalog) return cachedCatalog;

  const mod = await import('../data/open5eCatalog.json');
  const raw = mod.default as Open5eRawDump;
  const entries: CompendiumEntry[] = [];

  for (const c of raw.classes) {
    const validSaves = c.savingThrows.filter((s): s is AbilityKey =>
      VALID_ABILITIES.has(s as AbilityKey),
    );
    const spellAb =
      c.spellcastingAbility && VALID_ABILITIES.has(c.spellcastingAbility as AbilityKey)
        ? (c.spellcastingAbility as AbilityKey)
        : null;
    const hitDie =
      c.hitDie === 'd6' || c.hitDie === 'd8' || c.hitDie === 'd10' || c.hitDie === 'd12'
        ? c.hitDie
        : 'd8';

    entries.push({
      id: `srd-class-${c.slug}`,
      kind: 'class',
      name: c.name,
      source: c.source,
      origin: 'official-srd',
      tags: ['official', 'srd', ...c.subclasses.slice(0, 3).map((s) => s.name.toLowerCase())],
      summary: c.summary || `${c.name} (${hitDie} hit die)`,
      classData: {
        hitDie,
        savingThrows: validSaves,
        spellcastingAbility: spellAb,
        casterProgression: inferCasterProgression(c.name),
        subclasses: c.subclasses,
      },
    });
  }

  for (const r of raw.races) {
    entries.push({
      id: `srd-race-${r.slug}`,
      kind: 'race',
      name: r.name,
      source: r.source,
      origin: r.source.toLowerCase().includes('core') ? 'official-srd' : 'open-ogl',
      tags: ['race', r.size.toLowerCase()],
      summary: r.traits || `${r.size}, Speed ${r.speed} ft`,
      raceData: {
        size: r.size,
        speed: r.speed || 30,
        vision: r.vision || 'Normal',
        asi: r.asi.filter((a): a is { ability: AbilityKey; value: number } =>
          VALID_ABILITIES.has(a.ability as AbilityKey),
        ),
        traits: r.traits ? [{ name: `${r.name} Heritage`, description: r.traits }] : [],
        subraces: r.subraces,
      },
    });
  }

  for (const w of raw.weapons) {
    const propsLower = w.properties.join(' ').toLowerCase();
    const isRangedOrFinesse =
      w.category.toLowerCase().includes('ranged') || propsLower.includes('finesse');
    entries.push({
      id: `srd-weapon-${w.slug}`,
      kind: 'weapon',
      name: w.name,
      source: w.source,
      origin: w.source.toLowerCase().includes('core') ? 'official-srd' : 'open-ogl',
      tags: [w.category.toLowerCase(), w.damageType.toLowerCase()],
      summary: `${w.damageDice} ${w.damageType}${w.properties.length ? ` • ${w.properties.join(', ')}` : ''}`,
      weaponData: {
        category: w.category,
        damageDice: w.damageDice,
        damageType: w.damageType,
        properties: w.properties,
        attackAbility: isRangedOrFinesse ? 'dex' : 'str',
        range: w.category.toLowerCase().includes('ranged') ? '80/320 ft' : '5 ft',
        weight: w.weight || 2,
        cost: w.cost || '',
      },
    });
  }

  for (const a of raw.armors) {
    entries.push({
      id: `srd-armor-${a.slug}`,
      kind: 'armor',
      name: a.name,
      source: a.source,
      origin: a.source.toLowerCase().includes('core') ? 'official-srd' : 'open-ogl',
      tags: [a.category.toLowerCase()],
      summary: `AC ${a.baseAc}${a.plusDex ? (a.plusMax !== null ? ` + DEX (max ${a.plusMax})` : ' + DEX') : ''}${a.stealthDisadvantage ? ' • Stealth Disadv.' : ''}`,
      armorData: {
        category: a.category,
        baseAc: a.baseAc,
        plusDex: a.plusDex,
        plusMax: a.plusMax,
        strReq: a.strReq,
        stealthDisadvantage: a.stealthDisadvantage,
        weight: a.weight || 10,
        cost: a.cost || '',
      },
    });
  }

  for (const f of raw.feats) {
    entries.push({
      id: `srd-feat-${f.slug}`,
      kind: 'feat',
      name: f.name,
      source: f.source,
      origin: f.source.toLowerCase().includes('core') ? 'official-srd' : 'open-ogl',
      tags: ['feat', ...(f.prerequisite ? ['prerequisite'] : [])],
      summary: f.prerequisite ? `[Prereq: ${f.prerequisite}] ${f.desc}` : f.desc,
    });
  }

  for (const s of raw.spells) {
    entries.push({
      id: `srd-spell-${s.slug}`,
      kind: 'spell',
      name: s.name,
      source: s.source,
      origin: s.source.toLowerCase().includes('core') ? 'official-srd' : 'open-ogl',
      tags: [
        s.level === 0 ? 'cantrip' : `level-${s.level}`,
        s.school.toLowerCase(),
        ...s.classes.map((c) => c.toLowerCase()),
      ],
      summary: s.desc,
      spellData: {
        level: s.level,
        school: s.school,
        castingTime: s.castingTime,
        range: s.range,
        duration: s.duration,
        concentration: s.concentration,
        ritual: s.ritual,
        classes: s.classes,
        attackType: s.attackType,
        damageOrEffect: s.damageOrEffect,
      },
    });
  }

  for (const it of raw.magicItems) {
    entries.push({
      id: `srd-item-${it.slug}`,
      kind: 'item',
      name: it.name,
      source: it.source,
      origin: it.source.toLowerCase().includes('core') ? 'official-srd' : 'open-ogl',
      tags: [it.rarity.toLowerCase(), it.itemType.toLowerCase()],
      summary: it.desc,
      itemData: {
        itemCategory: 'magic',
        rarity: it.rarity,
        requiresAttunement: it.requiresAttunement,
        weight: 1,
      },
    });
  }

  cachedCatalog = [...UNOFFICIAL_HOMEBREW_ENTRIES, ...entries];
  return cachedCatalog;
}
