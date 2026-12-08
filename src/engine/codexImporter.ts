import {
  ABILITY_DEFINITIONS,
  SKILL_DEFINITIONS,
  abilityModifier,
  createDefaultSheet,
  createDefaultSummonControlRules,
  normalizeSummon,
} from './rulesEngine';
import type {
  AbilityKey,
  CharacterAction,
  CharacterSheet,
  ClassAllocation,
  CrestKey,
  FeatureEntry,
  InventoryItem,
  ResourceCounter,
  Ruleset,
  SkillId,
  SpellEntry,
  SpellcastingSourceSummary,
  SummonActionEntry,
  SummonControlRules,
  SummonCreature,
  SummonTraitEntry,
} from '../types/codex';

export interface ImportCodexCharacter {
  id: string;
  name: string;
  source_file?: string;
  build?: string;
  level?: number;
  xp?: number | null;
  background?: string | null;
  alignment?: string | null;
  player_assignment?: string | null;
  armor_class?: number | null;
  max_hp?: number | null;
  current_hp?: number | null;
  temporary_hp?: number | null;
  hit_dice?: string | null;
  proficiency_bonus?: number | null;
  initiative?: number | null;
  initiative_advantage?: boolean;
  passive_perception?: number | null;
  movement_ft?: {
    walking?: number;
    fly?: number;
    climb?: number;
    swim?: number;
  };
  vision?: string | null;
  resistances?: string | null;
  equipped_armor?: string | null;
  abilities?: Record<
    AbilityKey,
    { score: number; modifier: number; save: number; save_proficient: boolean }
  >;
  skills?: Record<string, { bonus: number; proficient: boolean; expertise: boolean }>;
  attack_action?: string | null;
  attacks?: Array<{
    name: string;
    range?: string;
    attack?: string;
    damage?: string;
    properties?: string;
  }>;
  proficiencies_text?: string | null;
  features_text?: string | null;
  spellcasting?: Array<{
    class: string;
    ability?: string | null;
    attack_bonus?: number | null;
    save_dc?: number | null;
    preparation_limit?: string | null;
    spells?: Array<{
      name: string;
      level: number;
      prepared: boolean | null;
      always_prepared?: boolean;
    }>;
  }>;
  spell_slot_pools?: Array<{
    type: string;
    maximum_by_level?: Record<string, number>;
    remaining_by_level?: Record<string, number> | null;
  }>;
  inventory?: Array<{
    name: string;
    equipped?: boolean;
    category?: string;
    quantity?: number;
    weight_lb_as_listed?: string | number | null;
  }>;
  currency?: Partial<Record<'cp' | 'sp' | 'ep' | 'gp' | 'pp', number>>;
  attunement?: { current?: number; maximum?: number };
  summons?: Array<Record<string, unknown>>;
  companions?: Array<Record<string, unknown>>;
  summon_control_rules?: Record<string, unknown> | null;
  review_notes?: string[];
  spell_reference_pages?: Array<{ source_page?: number; text?: string }>;
}

export interface ImportCodexPackage {
  schema_version?: string;
  campaign?: string;
  characters: ImportCodexCharacter[];
}

export interface MappedCodexCharacter {
  codexId: string;
  name: string;
  ruleset: Ruleset;
  sheet: CharacterSheet;
  dmNotes: string;
  assetPaths: string[];
}

const RETIRED_MELLY_PATTERN = /undead\s*servant|ashen\s*bond|dust\s*skeleton/i;

const SKILL_KEY_MAP: Record<string, SkillId> = {
  acrobatics: 'acrobatics',
  animalhandling: 'animal_handling',
  animal_handling: 'animal_handling',
  arcana: 'arcana',
  athletics: 'athletics',
  deception: 'deception',
  history: 'history',
  insight: 'insight',
  intimidation: 'intimidation',
  investigation: 'investigation',
  medicine: 'medicine',
  nature: 'nature',
  perception: 'perception',
  performance: 'performance',
  persuasion: 'persuasion',
  religion: 'religion',
  sleightofhand: 'sleight_of_hand',
  sleight_of_hand: 'sleight_of_hand',
  stealth: 'stealth',
  survival: 'survival',
};

const KNOWN_CLASSES = [
  'Grave Warden',
  'Blood Hunter',
  'Paladin',
  'Sorcerer',
  'Warlock',
  'Cleric',
  'Ranger',
  'Wizard',
  'Fighter',
  'Barbarian',
  'Bard',
  'Druid',
  'Monk',
  'Rogue',
  'Artificer',
];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseAbilityKey(raw: string | null | undefined): AbilityKey | null {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase();
  if (lower.startsWith('str')) return 'str';
  if (lower.startsWith('dex')) return 'dex';
  if (lower.startsWith('con')) return 'con';
  if (lower.startsWith('int')) return 'int';
  if (lower.startsWith('wis')) return 'wis';
  if (lower.startsWith('cha')) return 'cha';
  return null;
}

function defaultCrestForCharacter(id: string): CrestKey {
  switch (id) {
    case 'jake-pale':
      return 'axe';
    case 'jhon-swan':
      return 'eye';
    case 'emma-farsong':
      return 'moon';
    case 'vex-tallowmark':
      return 'sun';
    case 'seren':
      return 'feather';
    case 'verdi':
      return 'flame';
    case 'melly':
      return 'skull';
    default:
      return 'd20';
  }
}

function parseBuildString(
  build: string | undefined,
  totalLevel: number,
  hitDiceRaw: string | null | undefined,
): { race: string; classes: ClassAllocation[]; classSummary: string; subclass: string } {
  if (!build) {
    return { race: 'Unknown', classes: [], classSummary: 'Adventurer', subclass: '' };
  }

  const stripped = build.replace(/^Level\s+\d+\s+/i, '').trim();
  const classPattern = new RegExp(`\\b(${KNOWN_CLASSES.join('|')})\\b`, 'i');
  const match = classPattern.exec(stripped);
  const race = match ? stripped.slice(0, match.index).trim() : stripped;
  const classPart = match ? stripped.slice(match.index).trim() : '';

  const hitDieParts = (hitDiceRaw || '')
    .split('/')
    .map((p) => p.trim().match(/d\d+/i)?.[0] ?? 'd8');

  const segments = classPart
    ? classPart.split('/').map((s) => s.trim()).filter(Boolean)
    : [];

  const classes: ClassAllocation[] = segments.map((seg, idx) => {
    const lvlMatch = seg.match(/\((\d+)\)\s*$/);
    const lvl = lvlMatch ? Math.trunc(Number(lvlMatch[1])) : segments.length === 1 ? totalLevel : 1;
    const withoutLvl = lvlMatch ? seg.slice(0, lvlMatch.index).trim() : seg;
    const [clsName, ...subParts] = withoutLvl.split(',').map((p) => p.trim());
    return {
      id: `cls-${slugify(clsName || `class-${idx}`)}`,
      name: clsName || 'Adventurer',
      subclass: subParts.join(', '),
      level: Math.max(1, lvl),
      hitDie: hitDieParts[idx] || hitDieParts[0] || 'd8',
    };
  });

  const classSummary =
    classes.length > 0
      ? classes.map((c) => `${c.name} ${c.level}`).join(' / ')
      : classPart || 'Adventurer';
  const subclass = classes
    .map((c) => c.subclass)
    .filter(Boolean)
    .join(' / ');

  return { race: race || 'Unknown', classes, classSummary, subclass };
}

function parseAttack(
  codexId: string,
  atk: NonNullable<ImportCodexCharacter['attacks']>[number],
  idx: number,
): CharacterAction {
  const atkMatch = (atk.attack || '').match(/([+-]?\d+)/);
  const atkBonus = atkMatch ? Math.trunc(Number(atkMatch[1])) : 0;

  const dmgText = (atk.damage || '').trim();
  const dmgMatch = dmgText.match(/^(\d+d\d+(?:\s*[+-]\s*\d+)?)\s*(.*)$/i);
  const damageFormula = dmgMatch ? dmgMatch[1].replace(/\s+/g, '') : dmgText || '1d6';
  const damageType = dmgMatch ? dmgMatch[2].trim() : '';

  return {
    id: `${codexId}-atk-${idx}-${slugify(atk.name)}`,
    name: atk.name,
    activation: 'action',
    category: 'weapon',
    attackAbility: 'none',
    proficient: false,
    attackBonus: atkBonus,
    attackOverride: atkBonus,
    damageFormula,
    damageAbility: 'none',
    damageType: damageType || 'Physical',
    range: atk.range || '5 ft',
    notes: atk.properties || '',
  };
}

function parseFeaturesAndResources(
  codexId: string,
  featuresText: string | null | undefined,
): { features: FeatureEntry[]; resources: ResourceCounter[] } {
  if (!featuresText) return { features: [], resources: [] };

  const lines = featuresText.split(/\r?\n/);
  const blocks: Array<{ name: string; description: string }> = [];
  let current: { name: string; lines: string[] } | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) continue;
    // Top-level or sub-feature heading: "Name (optional). Body" or "   Subname. Body"
    const headingMatch = line.match(/^\s*([A-Z][A-Za-z0-9'’\s\-–—/()]+?)\.\s*(.*)$/);
    if (headingMatch && headingMatch[1].length <= 70 && !/^(The|You|If|When|Once|At|In|On|To|For|As|While)\b/.test(headingMatch[1])) {
      if (current) {
        blocks.push({ name: current.name, description: current.lines.join(' ').trim() });
      }
      current = {
        name: headingMatch[1].trim(),
        lines: headingMatch[2] ? [headingMatch[2].trim()] : [],
      };
    } else if (current) {
      current.lines.push(line.trim());
    } else {
      current = { name: 'Feature', lines: [line.trim()] };
    }
  }
  if (current) {
    blocks.push({ name: current.name, description: current.lines.join(' ').trim() });
  }

  const features: FeatureEntry[] = [];
  const resources: ResourceCounter[] = [];

  blocks.forEach((b, idx) => {
    if (codexId === 'melly' && RETIRED_MELLY_PATTERN.test(`${b.name} ${b.description}`)) {
      return;
    }

    features.push({
      id: `${codexId}-feat-${idx}-${slugify(b.name)}`,
      name: b.name,
      kind: 'class',
      source: 'Imported Codex',
      description: b.description,
      hiddenFromPlayer: false,
    });

    // Extract rest-limited resource counters like "(Action—6/Long Rest)" or "3 Sorcery Points"
    const restMatch = b.name.match(/(\d+)\s*\/\s*(Short(?:\s*or\s*|\s*\/\s*)?Long Rest|Long Rest|Short Rest)/i);
    if (restMatch) {
      const max = Math.max(1, Math.trunc(Number(restMatch[1])));
      const recoverOn = /short/i.test(restMatch[2]) ? 'short' : 'long';
      const cleanName = b.name.replace(/\s*\([^)]*\)\s*/g, '').trim();
      resources.push({
        id: `${codexId}-res-${slugify(cleanName)}`,
        name: cleanName,
        current: max,
        max,
        recoverOn,
        color: recoverOn === 'short' ? 'emerald' : 'gold',
      });
    } else if (/Font of Magic/i.test(b.name)) {
      const spMatch = b.description.match(/You have\s+(\d+)\s+Sorcery Points/i);
      if (spMatch) {
        const max = Math.max(1, Math.trunc(Number(spMatch[1])));
        resources.push({
          id: `${codexId}-res-sorcery-points`,
          name: 'Sorcery Points',
          current: max,
          max,
          recoverOn: 'long',
          color: 'violet',
        });
      }
    }
  });

  return { features, resources };
}

function parseSpellDescriptionsFromPages(
  pages: ImportCodexCharacter['spell_reference_pages'],
  spellNames: string[],
): Record<
  string,
  {
    school: string;
    castingTime: string;
    range: string;
    duration: string;
    concentration: boolean;
    ritual: boolean;
    description: string;
  }
> {
  const out: Record<
    string,
    {
      school: string;
      castingTime: string;
      range: string;
      duration: string;
      concentration: boolean;
      ritual: boolean;
      description: string;
    }
  > = {};

  if (!pages || pages.length === 0) return out;
  const fullText = pages.map((p) => p.text || '').join('\n');
  const lines = fullText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^(CASTING TIME|RANGE|DURATION|COMPONENTS)$/.test(l));

  const nameSet = new Map<string, string>();
  for (const n of spellNames) {
    nameSet.set(n.toLowerCase(), n);
  }

  for (let i = 0; i < lines.length; i++) {
    const matchedName = nameSet.get(lines[i].toLowerCase());
    if (!matchedName) continue;
    const typeLine = lines[i + 1] || '';
    const schoolMatch = typeLine.match(
      /(abjuration|conjuration|divination|enchantment|evocation|illusion|necromancy|transmutation)/i,
    );
    const school = schoolMatch
      ? schoolMatch[1][0].toUpperCase() + schoolMatch[1].slice(1).toLowerCase()
      : 'Arcane';
    const ritual = /\(ritual\)/i.test(typeLine);
    const castingTime = lines[i + 2] || '1 action';
    const range = lines[i + 3] || 'Self';
    const duration = lines[i + 4] || 'Instantaneous';
    const concentration = /concentration/i.test(duration);

    const descLines: string[] = [];
    for (let j = i + 6; j < lines.length; j++) {
      if (nameSet.has(lines[j].toLowerCase()) && j + 1 < lines.length && /(cantrip|-level\s+)/i.test(lines[j + 1])) {
        break;
      }
      descLines.push(lines[j]);
      if (
        /^(Spellcasting|Prepared|Pact Magic|Oath Spells|Domain Spells|Expanded Spell List)/i.test(
          lines[j],
        )
      ) {
        break;
      }
    }

    if (!out[matchedName.toLowerCase()]) {
      out[matchedName.toLowerCase()] = {
        school,
        castingTime,
        range,
        duration,
        concentration,
        ritual,
        description: descLines.join(' ').trim(),
      };
    }
  }

  return out;
}

function parseRechargeFromName(name: string): { cleanName: string; recharge: string | null } {
  const m = name.match(/\(Recharge\s+([^)]+)\)/i);
  return {
    cleanName: name,
    recharge: m ? m[1].trim() : null,
  };
}

function parseActionDetailsFromText(text: string): {
  attackBonus: number | null;
  damageFormula: string | null;
  damageType: string | null;
  range: string | null;
} {
  const atkMatch = text.match(/Attack:\s*([+-]?\d+)\s*to hit/i);
  const attackBonus = atkMatch ? Math.trunc(Number(atkMatch[1])) : null;

  const rangeMatch = text.match(/(?:reach|range)\s+([^.,]+?)(?:[.,]|$)/i);
  const range = rangeMatch ? rangeMatch[1].trim() : null;

  const hitMatch = text.match(
    /(?:Hit:\s*\d+\s*\(([^)]+)\)|regains?\s+(\d+d\d+(?:\s*[+-]\s*\d+)?)|takes?\s+\d+\s*\(([^)]+)\)|subtract\s+(\d+d\d+))\s*([a-z]+)?\s*(?:damage|hit points)?/i,
  );
  let damageFormula: string | null = null;
  let damageType: string | null = null;
  if (hitMatch) {
    damageFormula = (hitMatch[1] || hitMatch[2] || hitMatch[3] || hitMatch[4] || '')
      .replace(/\s+/g, '')
      .trim() || null;
    const rawType = (hitMatch[5] || '').trim().toLowerCase();
    if (
      rawType &&
      !['damage', 'hit', 'and', 'or', 'points'].includes(rawType)
    ) {
      damageType = rawType[0].toUpperCase() + rawType.slice(1);
    }
  }

  return { attackBonus, damageFormula, damageType, range };
}

function mapSummon(raw: Record<string, unknown>, controlRules: SummonControlRules): SummonCreature {
  const id = String(raw.id || crypto.randomUUID());
  const rawAc = String(raw.armor_class ?? '10');
  const acNumMatch = rawAc.match(/\d+/);
  const ac = acNumMatch ? Math.trunc(Number(acNumMatch[0])) : 10;

  const rawAbilities = (raw.abilities ?? {}) as Record<
    string,
    { score?: number; modifier?: number }
  >;
  const abilities = {} as SummonCreature['abilities'];
  for (const ab of ABILITY_DEFINITIONS) {
    const entry = rawAbilities[ab.key];
    const score = typeof entry?.score === 'number' ? entry.score : 10;
    const modifier =
      typeof entry?.modifier === 'number' ? entry.modifier : abilityModifier(score);
    abilities[ab.key] = { score, modifier };
  }

  const rawSpeeds = (raw.speed_ft ?? {}) as Record<string, unknown>;
  const rawSenses = (raw.senses ?? {}) as Record<string, unknown>;
  const rawAssets = (raw.asset_references ?? {}) as Record<string, unknown>;
  const rawSummoning = (raw.summoning ?? {}) as Record<string, unknown>;

  const mapTraits = (arr: unknown): SummonTraitEntry[] => {
    if (!Array.isArray(arr)) return [];
    return arr.map((item, idx) => {
      const obj = item as Record<string, unknown>;
      const name = String(obj.name || `Trait ${idx + 1}`);
      const { recharge } = parseRechargeFromName(name);
      return {
        id: `${id}-trait-${idx}-${slugify(name)}`,
        name,
        text: String(obj.text || ''),
        recharge,
        rechargeAvailable: true,
        transcriptionConfidence:
          obj.transcription_confidence === 'low' ? 'low' : 'normal',
      };
    });
  };

  const mapActions = (arr: unknown, prefix: string): SummonActionEntry[] => {
    if (!Array.isArray(arr)) return [];
    return arr.map((item, idx) => {
      const obj = item as Record<string, unknown>;
      const name = String(obj.name || `Action ${idx + 1}`);
      const text = String(obj.text || '');
      const { recharge } = parseRechargeFromName(name);
      const parsed = parseActionDetailsFromText(text);
      return {
        id: `${id}-${prefix}-${idx}-${slugify(name)}`,
        name,
        text,
        attackBonus: parsed.attackBonus,
        damageFormula: parsed.damageFormula,
        damageType: parsed.damageType,
        range: parsed.range,
        recharge,
        rechargeAvailable: true,
        transcriptionConfidence:
          obj.transcription_confidence === 'low' ? 'low' : 'normal',
      };
    });
  };

  const rawSaves = (raw.saving_throws ?? {}) as Record<string, number>;
  const savingThrows: Partial<Record<AbilityKey, number>> = {};
  for (const [k, v] of Object.entries(rawSaves)) {
    const ab = parseAbilityKey(k);
    if (ab && typeof v === 'number') savingThrows[ab] = v;
  }

  const maxHp = Math.max(1, Math.trunc(Number(raw.max_hp ?? 10)));

  return normalizeSummon({
    id,
    name: String(raw.name || 'Unnamed Summon'),
    size: String(raw.size || 'Medium'),
    creatureType: String(raw.creature_type || 'Undead'),
    alignment: String(raw.alignment || 'Neutral'),
    ac,
    acLabel: rawAc,
    hpCurrent: maxHp,
    hpMax: maxHp,
    hpTemp: 0,
    hitDice: String(raw.hit_dice || '1d8'),
    speeds: {
      walk: Number(rawSpeeds.walk ?? 0),
      fly: Number(rawSpeeds.fly ?? 0),
      climb: Number(rawSpeeds.climb ?? 0),
      swim: Number(rawSpeeds.swim ?? 0),
      hover: Boolean(rawSpeeds.hover),
    },
    abilities,
    savingThrows,
    skills: (raw.skills ?? {}) as Record<string, number>,
    damageVulnerabilities: Array.isArray(raw.damage_vulnerabilities)
      ? raw.damage_vulnerabilities.map(String)
      : [],
    damageResistances: Array.isArray(raw.damage_resistances)
      ? raw.damage_resistances.map(String)
      : [],
    damageImmunities: Array.isArray(raw.damage_immunities)
      ? raw.damage_immunities.map(String)
      : [],
    conditionImmunities: Array.isArray(raw.condition_immunities)
      ? raw.condition_immunities.map(String)
      : [],
    conditions: [],
    senses: {
      darkvisionFt:
        typeof rawSenses.darkvision_ft === 'number' ? rawSenses.darkvision_ft : undefined,
      passivePerception:
        typeof rawSenses.passive_perception === 'number'
          ? rawSenses.passive_perception
          : undefined,
    },
    languages: Array.isArray(raw.languages) ? raw.languages.map(String) : [],
    challengeRating:
      raw.challenge_rating !== null && raw.challenge_rating !== undefined
        ? String(raw.challenge_rating)
        : null,
    proficiencyBonus:
      typeof raw.proficiency_bonus === 'number' ? raw.proficiency_bonus : null,
    traits: mapTraits(raw.traits),
    actions: mapActions(raw.actions, 'act'),
    bonusActions: mapActions(raw.bonus_actions, 'bonus'),
    reactions: mapActions(raw.reactions, 'react'),
    summoning: {
      summonAction: String(rawSummoning.summon_action || controlRules.summonAction || 'bonus_action'),
      commandAction: String(
        rawSummoning.command_action || controlRules.commandAction || 'bonus_action',
      ),
      duration:
        typeof rawSummoning.duration === 'string' ? rawSummoning.duration : null,
      cost: typeof rawSummoning.cost === 'string' ? rawSummoning.cost : null,
      dismissalAction:
        typeof rawSummoning.dismissal_action === 'string'
          ? rawSummoning.dismissal_action
          : null,
      initiativeRule:
        typeof rawSummoning.initiative_rule === 'string'
          ? rawSummoning.initiative_rule
          : null,
      initiativeRoll: null,
      active: false,
    },
    appearance: 'undead',
    assets: {
      statBlockPath:
        typeof rawAssets.stat_block_image === 'string'
          ? rawAssets.stat_block_image
          : undefined,
      livingPath:
        typeof rawAssets.living_form_image === 'string'
          ? rawAssets.living_form_image
          : undefined,
      undeadPath:
        typeof rawAssets.undead_form_image === 'string'
          ? rawAssets.undead_form_image
          : undefined,
      sheetPath:
        typeof rawAssets.sheet_image === 'string' ? rawAssets.sheet_image : undefined,
    },
    importNotes: Array.isArray(raw.import_notes) ? raw.import_notes.map(String) : [],
  });
}

export function mapCodexCharacterToSheet(raw: ImportCodexCharacter): MappedCodexCharacter {
  const codexId = raw.id;
  const ruleset: Ruleset = 'homebrew';
  const sheet = createDefaultSheet(raw.name, ruleset);
  const level = Math.max(1, Math.min(20, Math.trunc(raw.level ?? 1)));
  const parsedBuild = parseBuildString(raw.build, level, raw.hit_dice);

  sheet.identity = {
    codexId,
    name: raw.name,
    race: parsedBuild.race,
    classSummary: parsedBuild.classSummary,
    subclass: parsedBuild.subclass,
    background: raw.background || '',
    level,
    classes: parsedBuild.classes,
    alignment: raw.alignment || '',
    crest: defaultCrestForCharacter(codexId),
    portraitUrl: '',
    experience: typeof raw.xp === 'number' ? raw.xp : 0,
    milestoneMode: raw.xp === null || raw.xp === undefined,
  };

  if (raw.abilities) {
    for (const def of ABILITY_DEFINITIONS) {
      const ab = raw.abilities[def.key];
      if (!ab) continue;
      sheet.abilities[def.key] = { base: ab.score, bonus: 0, override: null };
      const expectedSave =
        ab.modifier + (ab.save_proficient ? raw.proficiency_bonus ?? 0 : 0);
      sheet.savingThrows[def.key] = {
        proficient: Boolean(ab.save_proficient),
        bonus: ab.save !== expectedSave ? ab.save - expectedSave : 0,
        override: null,
      };
    }
  }

  if (raw.skills) {
    for (const [k, sk] of Object.entries(raw.skills)) {
      const skillId = SKILL_KEY_MAP[k.toLowerCase()];
      if (!skillId) continue;
      const tier = sk.expertise ? 'expertise' : sk.proficient ? 'proficient' : 'none';
      const def = SKILL_DEFINITIONS.find((d) => d.id === skillId)!;
      const abMod = raw.abilities?.[def.ability]?.modifier ?? 0;
      const pb = raw.proficiency_bonus ?? 2;
      const expected = abMod + pb * (tier === 'expertise' ? 2 : tier === 'proficient' ? 1 : 0);
      sheet.skills[skillId] = {
        ability: def.ability,
        proficiency: tier,
        bonus: sk.bonus !== expected ? sk.bonus - expected : 0,
        override: null,
      };
    }
  }

  const maxHp = Math.max(1, Math.trunc(raw.max_hp ?? 10));
  const currentHp =
    raw.current_hp !== null && raw.current_hp !== undefined
      ? Math.max(0, Math.trunc(raw.current_hp))
      : maxHp;
  const dexMod = raw.abilities?.dex?.modifier ?? 0;
  const printedAc = typeof raw.armor_class === 'number' ? raw.armor_class : 10 + dexMod;
  const acBonus = printedAc - (10 + dexMod);
  const printedInit = typeof raw.initiative === 'number' ? raw.initiative : dexMod;

  sheet.combat = {
    ...sheet.combat,
    acOverride: null,
    acBonus,
    initiativeBonus: printedInit - dexMod,
    initiativeOverride: null,
    initiativeAdvantage: Boolean(raw.initiative_advantage),
    speedWalk: raw.movement_ft?.walking ?? 30,
    speedFly: raw.movement_ft?.fly ?? 0,
    speedClimb: raw.movement_ft?.climb ?? 0,
    speedSwim: raw.movement_ft?.swim ?? 0,
    speedOverride: null,
    proficiencyOverride: null,
    hpCurrent: currentHp,
    hpMaxBase: maxHp,
    hpMaxBonus: 0,
    hpMaxOverride: null,
    hpTemp:
      raw.temporary_hp !== null && raw.temporary_hp !== undefined
        ? Math.max(0, Math.trunc(raw.temporary_hp))
        : 0,
    hitDice: raw.hit_dice || '1d8',
    vision: raw.vision || '',
    resistances: (raw.resistances || '').replace(/^Resistances\.\s*/i, '').trim(),
    equippedArmor: raw.equipped_armor || '',
    attackActionText: raw.attack_action || '',
  };

  sheet.proficienciesText = raw.proficiencies_text || '';
  sheet.actions = (raw.attacks ?? []).map((atk, idx) => parseAttack(codexId, atk, idx));

  const { features, resources } = parseFeaturesAndResources(codexId, raw.features_text);
  sheet.features = features;
  sheet.resources = resources;

  // Shared spellcasting & pools
  const spellSources: SpellcastingSourceSummary[] = [];
  const allSpellNames: string[] = [];
  for (const sc of raw.spellcasting ?? []) {
    for (const sp of sc.spells ?? []) {
      allSpellNames.push(sp.name);
    }
  }
  const spellMeta = parseSpellDescriptionsFromPages(raw.spell_reference_pages, allSpellNames);

  const mappedSpells: SpellEntry[] = [];
  const seenSpellKeys = new Set<string>();

  for (const sc of raw.spellcasting ?? []) {
    const abKey = parseAbilityKey(sc.ability);
    spellSources.push({
      className: sc.class,
      ability: abKey,
      attackBonus: sc.attack_bonus ?? null,
      saveDc: sc.save_dc ?? null,
      preparationLimit: sc.preparation_limit ?? null,
    });

    for (const sp of sc.spells ?? []) {
      const dedupeKey = `${sc.class}:${sp.level}:${sp.name.toLowerCase()}`;
      if (seenSpellKeys.has(dedupeKey)) continue;
      seenSpellKeys.add(dedupeKey);
      const meta = spellMeta[sp.name.toLowerCase()];
      mappedSpells.push({
        id: `${codexId}-sp-${slugify(sc.class)}-${sp.level}-${slugify(sp.name)}`,
        name: sp.name,
        level: Math.max(0, Math.min(9, Math.trunc(sp.level))),
        school: meta?.school || 'Arcane',
        castingTime: meta?.castingTime || '1 action',
        range: meta?.range || 'Self',
        duration: meta?.duration || 'Instantaneous',
        concentration: meta?.concentration ?? false,
        ritual: meta?.ritual ?? false,
        prepared: Boolean(sp.prepared || sp.always_prepared),
        alwaysPrepared: Boolean(sp.always_prepared),
        sourceClass: sc.class,
        attackType:
          meta && /spell attack/i.test(meta.description)
            ? /melee spell attack/i.test(meta.description)
              ? 'melee'
              : 'ranged'
            : meta && /saving throw/i.test(meta.description)
              ? 'save'
              : 'none',
        damageOrEffect: '',
        description: meta?.description || '',
        isHomebrew: false,
      });
    }
  }

  sheet.spells = mappedSpells;
  const primarySource = spellSources.find((s) => s.ability !== null);
  sheet.spellcasting.enabled = spellSources.length > 0 || (raw.spell_slot_pools?.length ?? 0) > 0;
  if (primarySource?.ability) {
    sheet.spellcasting.ability = primarySource.ability;
    const abMod = raw.abilities?.[primarySource.ability]?.modifier ?? 0;
    const pb = raw.proficiency_bonus ?? 2;
    if (primarySource.attackBonus !== null && primarySource.attackBonus !== abMod + pb) {
      sheet.spellcasting.attackOverride = primarySource.attackBonus;
    }
    if (primarySource.saveDc !== null && primarySource.saveDc !== 8 + pb + abMod) {
      sheet.spellcasting.saveDcOverride = primarySource.saveDc;
    }
  }
  sheet.spellcasting.sources = spellSources;

  for (const pool of raw.spell_slot_pools ?? []) {
    if (pool.type === 'pact_magic' && pool.maximum_by_level) {
      const entries = Object.entries(pool.maximum_by_level);
      if (entries.length > 0) {
        const [lvlStr, maxVal] = entries[0];
        const remaining = pool.remaining_by_level?.[lvlStr];
        sheet.spellcasting.pactSlots = {
          level: Math.max(1, Math.min(9, Math.trunc(Number(lvlStr) || 1))),
          max: Math.max(0, Math.trunc(maxVal)),
          used:
            remaining !== null && remaining !== undefined
              ? Math.max(0, Math.trunc(maxVal) - Math.trunc(remaining))
              : 0,
        };
      }
    } else if (pool.type === 'spellcasting' && pool.maximum_by_level) {
      for (const [lvlStr, maxVal] of Object.entries(pool.maximum_by_level)) {
        const remaining = pool.remaining_by_level?.[lvlStr];
        sheet.spellcasting.slots[lvlStr] = {
          max: Math.max(0, Math.trunc(maxVal)),
          used:
            remaining !== null && remaining !== undefined
              ? Math.max(0, Math.trunc(maxVal) - Math.trunc(remaining))
              : 0,
        };
      }
    }
  }

  // Inventory
  sheet.inventory = (raw.inventory ?? []).map((item, idx): InventoryItem => {
    const isMagic = item.category === 'magic_gear' || /\+\d+/.test(item.name);
    const isArmor = /leather|mail|plate|shield/i.test(item.name);
    const isWeapon = /axe|sword|bow|dagger|spear|staff|rapier|mace/i.test(item.name);
    return {
      id: `${codexId}-inv-${idx}-${slugify(item.name)}`,
      name: item.name,
      category: isMagic ? 'magic' : isArmor ? 'armor' : isWeapon ? 'weapon' : 'gear',
      quantity: Math.max(1, Math.trunc(item.quantity ?? 1)),
      weight: Number(item.weight_lb_as_listed ?? 0) || 0,
      equipped: Boolean(item.equipped),
      requiresAttunement: false,
      attuned: false,
      rarity: isMagic ? 'Uncommon' : 'Common',
      notes: '',
    };
  });

  sheet.currency = {
    cp: Math.trunc(raw.currency?.cp ?? 0),
    sp: Math.trunc(raw.currency?.sp ?? 0),
    ep: Math.trunc(raw.currency?.ep ?? 0),
    gp: Math.trunc(raw.currency?.gp ?? 0),
    pp: Math.trunc(raw.currency?.pp ?? 0),
  };

  if (raw.attunement?.maximum !== undefined && raw.attunement.maximum !== 3) {
    sheet.attunementMaxOverride = raw.attunement.maximum;
  }

  // Summons (Melly's 7 undead summons)
  const assetPaths: string[] = [];
  if (raw.summon_control_rules || (raw.summons && raw.summons.length > 0)) {
    const rawRules = raw.summon_control_rules ?? {};
    const rules: SummonControlRules = {
      ...createDefaultSummonControlRules(),
      summonAction: String(rawRules.summon_action || 'bonus_action'),
      commandAction: String(rawRules.command_action || 'bonus_action'),
      simultaneousLimit:
        typeof rawRules.simultaneous_limit === 'number' ? rawRules.simultaneous_limit : null,
      duration: typeof rawRules.duration === 'string' ? rawRules.duration : null,
      cost: typeof rawRules.cost === 'string' ? rawRules.cost : null,
      initiativeRule:
        typeof rawRules.initiative_rule === 'string' ? rawRules.initiative_rule : null,
      dismissalAction:
        typeof rawRules.dismissal_action === 'string' ? rawRules.dismissal_action : null,
      notes: typeof rawRules.notes === 'string' ? rawRules.notes : '',
    };
    sheet.summonControlRules = rules;
    sheet.summons = (raw.summons ?? []).map((s) => mapSummon(s, rules));

    for (const s of sheet.summons) {
      if (s.assets.livingPath) assetPaths.push(s.assets.livingPath);
      if (s.assets.undeadPath) assetPaths.push(s.assets.undeadPath);
      if (s.assets.statBlockPath) assetPaths.push(s.assets.statBlockPath);
      if (s.assets.sheetPath) assetPaths.push(s.assets.sheetPath);
    }
  }

  // Remove any retired Melly mechanics if present
  if (codexId === 'melly') {
    sheet.companions = [];
    sheet.features = sheet.features.filter(
      (f) => !RETIRED_MELLY_PATTERN.test(`${f.name} ${f.description}`),
    );
  }

  const dmNotesLines: string[] = [];
  if (raw.review_notes && raw.review_notes.length > 0) {
    dmNotesLines.push('Review Notes:', ...raw.review_notes.map((n) => `- ${n}`));
  }

  return {
    codexId,
    name: raw.name,
    ruleset,
    sheet,
    dmNotes: dmNotesLines.join('\n'),
    assetPaths,
  };
}

/**
 * Merges newly imported static/codex character data onto an existing live character sheet
 * while preserving live gameplay progress (current HP, temp HP, expended slots, resources,
 * active conditions, currency, session notes, and active summon states/HP).
 */
export function mergeImportedSheetPreservingProgress(
  existing: CharacterSheet,
  imported: CharacterSheet,
  codexId: string,
): CharacterSheet {
  const mergedSlots: CharacterSheet['spellcasting']['slots'] = {};
  for (const [lvl, impPool] of Object.entries(imported.spellcasting.slots)) {
    const prevPool = existing.spellcasting?.slots?.[lvl];
    mergedSlots[lvl] = {
      max: impPool.max,
      used: prevPool ? Math.min(impPool.max, prevPool.used) : impPool.used,
    };
  }

  const mergedResources = imported.resources.map((res) => {
    const prev = existing.resources?.find(
      (r) => r.id === res.id || r.name.toLowerCase() === res.name.toLowerCase(),
    );
    return prev ? { ...res, current: Math.min(res.max, prev.current) } : res;
  });

  const mergedSummons: SummonCreature[] | undefined = imported.summons?.map((impSum) => {
    const prev = existing.summons?.find((s) => s.id === impSum.id);
    if (!prev) return impSum;
    return {
      ...impSum,
      hpCurrent: Math.min(impSum.hpMax, prev.hpCurrent),
      hpTemp: prev.hpTemp,
      conditions: prev.conditions,
      appearance: prev.appearance,
      summoning: {
        ...impSum.summoning,
        active: prev.summoning.active,
        initiativeRoll: prev.summoning.initiativeRoll,
      },
    };
  });

  const existingCompanions =
    codexId === 'melly'
      ? []
      : (existing.companions ?? []);

  const mergedFeatures = imported.features.filter((f) =>
    codexId === 'melly' ? !RETIRED_MELLY_PATTERN.test(`${f.name} ${f.description}`) : true,
  );

  return {
    ...imported,
    combat: {
      ...imported.combat,
      hpCurrent: existing.combat?.hpCurrent ?? imported.combat.hpCurrent,
      hpTemp: existing.combat?.hpTemp ?? imported.combat.hpTemp,
      deathSaves: existing.combat?.deathSaves ?? imported.combat.deathSaves,
      inspiration: existing.combat?.inspiration ?? imported.combat.inspiration,
      exhaustion: existing.combat?.exhaustion ?? imported.combat.exhaustion,
    },
    conditions: existing.conditions ?? [],
    resources: mergedResources,
    spellcasting: {
      ...imported.spellcasting,
      concentratingOn: existing.spellcasting?.concentratingOn ?? '',
      slots: mergedSlots,
      pactSlots: {
        ...imported.spellcasting.pactSlots,
        used: Math.min(
          imported.spellcasting.pactSlots.max,
          existing.spellcasting?.pactSlots?.used ?? 0,
        ),
      },
    },
    currency: existing.currency ?? imported.currency,
    companions: existingCompanions,
    features: mergedFeatures,
    summons: mergedSummons,
    summonControlRules: existing.summonControlRules ?? imported.summonControlRules,
    notes: {
      backstory: existing.notes?.backstory || imported.notes.backstory,
      sessionNotes: existing.notes?.sessionNotes || imported.notes.sessionNotes,
    },
  };
}
