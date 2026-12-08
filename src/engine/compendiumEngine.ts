import type {
  CharacterAction,
  CharacterSheet,
  FeatureEntry,
  InventoryItem,
  ResourceCounter,
  RuleModifier,
  SpellEntry,
  SpellcastingState,
} from '../types/codex';
import type { CompendiumEntry } from '../types/compendium';
import { computeCharacterSheet, normalizeSheet } from './rulesEngine';

// Standard 5e Full Caster Spell Slots table (levels 1..20 -> slots 1..9)
const FULL_CASTER_SLOTS: number[][] = [
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

const CLASS_DEFAULT_RESOURCES: Record<
  string,
  Array<{
    name: string;
    max: number;
    recoverOn: 'short' | 'long';
    color: 'gold' | 'emerald' | 'violet' | 'crimson';
  }>
> = {
  barbarian: [{ name: 'Rage', max: 2, recoverOn: 'long', color: 'crimson' }],
  bard: [{ name: 'Bardic Inspiration', max: 3, recoverOn: 'short', color: 'violet' }],
  cleric: [{ name: 'Channel Divinity', max: 1, recoverOn: 'short', color: 'gold' }],
  druid: [{ name: 'Wild Shape', max: 2, recoverOn: 'short', color: 'emerald' }],
  fighter: [
    { name: 'Second Wind', max: 1, recoverOn: 'short', color: 'emerald' },
    { name: 'Action Surge', max: 1, recoverOn: 'short', color: 'gold' },
  ],
  monk: [{ name: 'Ki Points', max: 2, recoverOn: 'short', color: 'gold' }],
  paladin: [{ name: 'Lay on Hands Pool', max: 5, recoverOn: 'long', color: 'gold' }],
  ranger: [{ name: 'Favored Foe', max: 2, recoverOn: 'long', color: 'emerald' }],
  sorcerer: [{ name: 'Sorcery Points', max: 2, recoverOn: 'long', color: 'violet' }],
};

function computeSlotsForClass(
  progression: 'full' | 'half' | 'third' | 'pact' | 'none',
  classLevel: number,
  currentSlots: SpellcastingState['slots'],
  currentPact: SpellcastingState['pactSlots'],
) {
  const lvl = Math.max(1, Math.min(20, Math.trunc(classLevel)));
  if (progression === 'none') {
    return { slots: currentSlots, pactSlots: currentPact };
  }
  if (progression === 'pact') {
    const pactMax = lvl >= 17 ? 4 : lvl >= 11 ? 3 : lvl >= 2 ? 2 : 1;
    const pactLevel = Math.min(5, Math.ceil(lvl / 2));
    return {
      slots: currentSlots,
      pactSlots: {
        level: pactLevel,
        max: Math.max(currentPact.max, pactMax),
        used: currentPact.used,
      },
    };
  }

  const effectiveLvl =
    progression === 'full'
      ? lvl
      : progression === 'half'
        ? Math.max(1, Math.ceil(lvl / 2))
        : Math.max(1, Math.ceil(lvl / 3));

  const row = FULL_CASTER_SLOTS[effectiveLvl - 1] ?? [2];
  const nextSlots: SpellcastingState['slots'] = { ...currentSlots };
  for (let i = 0; i < row.length; i++) {
    const key = String(i + 1);
    const prev = nextSlots[key] ?? { used: 0, max: 0 };
    nextSlots[key] = {
      max: Math.max(prev.max, row[i]),
      used: prev.used,
    };
  }
  return { slots: nextSlots, pactSlots: currentPact };
}

export interface ApplyCompendiumOptions {
  classLevel?: number;
  subclassName?: string;
  subraceName?: string;
}

export interface ApplyCompendiumResult {
  sheet: CharacterSheet;
  summary: string;
}

/**
 * Applies any Compendium or Homebrew entry to a CharacterSheet, wiring all
 * cross-system interactions (stats, proficiencies, attacks, AC, spells, resources, features).
 */
export function applyCompendiumEntryToSheet(
  rawSheet: CharacterSheet,
  entry: CompendiumEntry,
  options: ApplyCompendiumOptions = {},
): ApplyCompendiumResult {
  const sheet = normalizeSheet(rawSheet, rawSheet.identity.name, rawSheet.meta.ruleset);
  const computed = computeCharacterSheet(sheet);

  // -------------------------------------------------------------------------
  // 1. RACE / SPECIES
  // -------------------------------------------------------------------------
  if (entry.kind === 'race' && entry.raceData) {
    const raceName = options.subraceName
      ? `${entry.name} (${options.subraceName})`
      : entry.name;

    // Replace previous race-originated modifiers & features cleanly
    const keptModifiers = sheet.modifiers.filter((m) => !m.source.startsWith('Race: '));
    const raceModifiers: RuleModifier[] = entry.raceData.asi.map((a) => ({
      id: crypto.randomUUID(),
      source: `Race: ${entry.name}`,
      target: `ability:${a.ability}`,
      mode: 'add',
      value: a.value,
      active: true,
    }));

    for (const extraMod of entry.modifiers ?? []) {
      raceModifiers.push({
        id: crypto.randomUUID(),
        source: `Race: ${extraMod.source}`,
        target: extraMod.target,
        mode: extraMod.mode,
        value: extraMod.value,
        active: true,
      });
    }

    const nextSkills = { ...sheet.skills };
    for (const skillId of entry.raceData.skillProficiencies ?? []) {
      if (nextSkills[skillId] && nextSkills[skillId].proficiency === 'none') {
        nextSkills[skillId] = { ...nextSkills[skillId], proficiency: 'proficient' };
      }
    }

    const keptFeatures = sheet.features.filter((f) => f.kind !== 'race');
    const raceFeatures: FeatureEntry[] = entry.raceData.traits.map((t) => ({
      id: crypto.randomUUID(),
      name: t.name,
      kind: 'race',
      source: raceName,
      description: t.description,
      hiddenFromPlayer: false,
    }));

    return {
      sheet: {
        ...sheet,
        identity: { ...sheet.identity, race: raceName },
        combat: { ...sheet.combat, speedWalk: entry.raceData.speed || 30 },
        skills: nextSkills,
        modifiers: [...keptModifiers, ...raceModifiers],
        features: [...keptFeatures, ...raceFeatures],
      },
      summary: `Applied Race: ${raceName}`,
    };
  }

  // -------------------------------------------------------------------------
  // 2. CLASS / SUBCLASS
  // -------------------------------------------------------------------------
  if (entry.kind === 'class' && entry.classData) {
    const addLevel = Math.max(1, Math.min(20, Math.trunc(options.classLevel ?? 1)));
    const subclass = options.subclassName?.trim() || '';

    const existingIdx = sheet.identity.classes.findIndex(
      (c) => c.name.toLowerCase() === entry.name.toLowerCase(),
    );
    const nextClasses = [...sheet.identity.classes];
    if (existingIdx >= 0) {
      nextClasses[existingIdx] = {
        ...nextClasses[existingIdx],
        level: addLevel,
        subclass: subclass || nextClasses[existingIdx].subclass,
      };
    } else {
      nextClasses.push({
        id: crypto.randomUUID(),
        name: entry.name,
        subclass,
        level: addLevel,
        hitDie: entry.classData.hitDie,
      });
    }

    const totalLevel = Math.max(
      1,
      Math.min(20, nextClasses.reduce((sum, c) => sum + c.level, 0)),
    );

    const nextSaves = { ...sheet.savingThrows };
    for (const ab of entry.classData.savingThrows) {
      if (nextSaves[ab]) {
        nextSaves[ab] = { ...nextSaves[ab], proficient: true };
      }
    }

    const { slots, pactSlots } = computeSlotsForClass(
      entry.classData.casterProgression,
      addLevel,
      sheet.spellcasting.slots,
      sheet.spellcasting.pactSlots,
    );

    const nextSpellcasting: SpellcastingState = entry.classData.spellcastingAbility
      ? {
          ...sheet.spellcasting,
          enabled: true,
          ability: entry.classData.spellcastingAbility,
          slots,
          pactSlots,
        }
      : sheet.spellcasting;

    // Resources (merge without duplicating existing resource names)
    const resourceTemplates =
      entry.classData.resources ?? CLASS_DEFAULT_RESOURCES[entry.name.toLowerCase()] ?? [];
    const existingResNames = new Set(sheet.resources.map((r) => r.name.toLowerCase()));
    const addedResources: ResourceCounter[] = resourceTemplates
      .filter((r) => !existingResNames.has(r.name.toLowerCase()))
      .map((r) => ({
        id: crypto.randomUUID(),
        name: r.name,
        current: r.max,
        max: r.max,
        recoverOn: r.recoverOn,
        color: r.color,
      }));

    // Class features (avoid duplicates by name)
    const existingFeatNames = new Set(sheet.features.map((f) => f.name.toLowerCase()));
    const addedFeatures: FeatureEntry[] = (entry.classData.features ?? [])
      .filter((f) => f.level <= addLevel && !existingFeatNames.has(f.name.toLowerCase()))
      .map((f) => ({
        id: crypto.randomUUID(),
        name: f.name,
        kind: 'class',
        source: `${entry.name} Lvl ${f.level}`,
        description: f.description,
        hiddenFromPlayer: false,
      }));

    if (subclass && !existingFeatNames.has(subclass.toLowerCase())) {
      const subObj = entry.classData.subclasses.find(
        (s) => s.name.toLowerCase() === subclass.toLowerCase(),
      );
      if (subObj) {
        addedFeatures.push({
          id: crypto.randomUUID(),
          name: subObj.name,
          kind: 'class',
          source: `${entry.name} Subclass`,
          description: subObj.desc,
          hiddenFromPlayer: false,
        });
      }
    }

    return {
      sheet: {
        ...sheet,
        identity: {
          ...sheet.identity,
          classes: nextClasses,
          level: totalLevel,
          classSummary: nextClasses.map((c) => `${c.name} ${c.level}`).join(' / '),
          subclass: subclass || sheet.identity.subclass,
        },
        combat: {
          ...sheet.combat,
          hitDice: `${addLevel}${entry.classData.hitDie}`,
        },
        savingThrows: nextSaves,
        spellcasting: nextSpellcasting,
        resources: [...sheet.resources, ...addedResources],
        features: [...sheet.features, ...addedFeatures],
      },
      summary: `Applied Class: ${entry.name} ${addLevel}${subclass ? ` (${subclass})` : ''}`,
    };
  }

  // -------------------------------------------------------------------------
  // 3. WEAPON (Inventory + Linked Interactive Combat Action!)
  // -------------------------------------------------------------------------
  if (entry.kind === 'weapon' && entry.weaponData) {
    const w = entry.weaponData;
    const invItem: InventoryItem = {
      id: crypto.randomUUID(),
      name: entry.name,
      category: 'weapon',
      quantity: 1,
      weight: w.weight || 2,
      equipped: true,
      requiresAttunement: false,
      attuned: false,
      rarity: w.isFirearm ? 'Rare (Limited Firearm)' : 'Standard',
      notes: `${w.damageDice} ${w.damageType} • ${w.properties.join(', ')}`,
    };

    const action: CharacterAction = {
      id: crypto.randomUUID(),
      name: entry.name,
      activation: 'action',
      category: w.isFirearm ? 'homebrew' : 'weapon',
      attackAbility: w.attackAbility,
      proficient: true,
      attackBonus: 0,
      attackOverride: null,
      damageFormula: w.damageDice || '1d6',
      damageAbility: w.attackAbility,
      damageType: w.damageType,
      range: w.range || '5 ft',
      notes: w.properties.join(', '),
    };

    const extraMods: RuleModifier[] = (entry.modifiers ?? []).map((m) => ({
      id: crypto.randomUUID(),
      source: m.source,
      target: m.target,
      mode: m.mode,
      value: m.value,
      active: true,
    }));

    return {
      sheet: {
        ...sheet,
        inventory: [...sheet.inventory, invItem],
        actions: [...sheet.actions, action],
        modifiers: [...sheet.modifiers, ...extraMods],
      },
      summary: `Equipped Weapon & Attack: ${entry.name}`,
    };
  }

  // -------------------------------------------------------------------------
  // 4. ARMOR & SHIELDS (Inventory + Dynamic AC Rule Interaction!)
  // -------------------------------------------------------------------------
  if (entry.kind === 'armor' && entry.armorData) {
    const arm = entry.armorData;
    const isShield =
      arm.category.toLowerCase().includes('shield') || entry.name.toLowerCase().includes('shield');

    const invItem: InventoryItem = {
      id: crypto.randomUUID(),
      name: entry.name,
      category: 'armor',
      quantity: 1,
      weight: arm.weight || 10,
      equipped: true,
      requiresAttunement: false,
      attuned: false,
      rarity: 'Standard',
      notes: `AC ${arm.baseAc}${arm.plusDex ? ' + DEX' : ''}${arm.stealthDisadvantage ? ' • Stealth Disadv' : ''}`,
    };

    if (isShield) {
      const shieldMod: RuleModifier = {
        id: crypto.randomUUID(),
        source: `Armor: ${entry.name}`,
        target: 'ac',
        mode: 'add',
        value: arm.baseAc >= 1 && arm.baseAc <= 5 ? arm.baseAc : 2,
        active: true,
      };
      const keptMods = sheet.modifiers.filter((m) => !m.source.startsWith('Armor: Shield'));
      return {
        sheet: {
          ...sheet,
          inventory: [...sheet.inventory, invItem],
          modifiers: [...keptMods, shieldMod],
        },
        summary: `Equipped Shield: ${entry.name}`,
      };
    }

    // Body armor: Light armor adds to 10+DEX cleanly via acBonus; Medium/Heavy computes via DEX cap
    const dexMod = computed.abilities.dex.modifier;
    const cappedDex = arm.plusDex
      ? arm.plusMax !== null
        ? Math.min(dexMod, arm.plusMax)
        : dexMod
      : 0;
    const armorBonusOverUnarmored =
      arm.plusDex && arm.plusMax === null
        ? arm.baseAc - 10 // Light armor scales dynamically with DEX!
        : arm.baseAc + cappedDex - (10 + dexMod);

    const extraMods: RuleModifier[] = (entry.modifiers ?? []).map((m) => ({
      id: crypto.randomUUID(),
      source: m.source,
      target: m.target,
      mode: m.mode,
      value: m.value,
      active: true,
    }));

    return {
      sheet: {
        ...sheet,
        inventory: [...sheet.inventory, invItem],
        combat: {
          ...sheet.combat,
          acBonus: armorBonusOverUnarmored,
        },
        modifiers: [...sheet.modifiers, ...extraMods],
      },
      summary: `Equipped Armor: ${entry.name}`,
    };
  }

  // -------------------------------------------------------------------------
  // 5. SPELL (Grimoire + Spellcasting Enabled)
  // -------------------------------------------------------------------------
  if (entry.kind === 'spell' && entry.spellData) {
    const s = entry.spellData;
    const exists = sheet.spells.some((sp) => sp.name.toLowerCase() === entry.name.toLowerCase());
    if (exists) {
      return { sheet, summary: `${entry.name} is already in Grimoire` };
    }

    const newSpell: SpellEntry = {
      id: crypto.randomUUID(),
      name: entry.name,
      level: s.level,
      school: s.school,
      castingTime: s.castingTime,
      range: s.range,
      duration: s.duration,
      concentration: s.concentration,
      ritual: s.ritual,
      prepared: true,
      attackType: s.attackType,
      damageOrEffect: s.damageOrEffect,
      description: entry.summary,
      isHomebrew: entry.origin === 'unofficial-homebrew' || entry.origin === 'campaign-forge',
    };

    return {
      sheet: {
        ...sheet,
        spellcasting: { ...sheet.spellcasting, enabled: true },
        spells: [...sheet.spells, newSpell],
      },
      summary: `Learned Spell: ${entry.name}`,
    };
  }

  // -------------------------------------------------------------------------
  // 6. ITEMS, FEATS, BLESSINGS, CURSES (with Interactive Modifiers!)
  // -------------------------------------------------------------------------
  if (entry.kind === 'item') {
    const it = entry.itemData ?? {
      itemCategory: 'magic' as const,
      rarity: 'Uncommon',
      requiresAttunement: false,
      weight: 1,
    };
    const invItem: InventoryItem = {
      id: crypto.randomUUID(),
      name: entry.name,
      category: it.itemCategory,
      quantity: 1,
      weight: it.weight,
      equipped: true,
      requiresAttunement: it.requiresAttunement,
      attuned: false,
      rarity: it.rarity,
      notes: entry.summary,
    };

    const mods = (it.modifiers ?? entry.modifiers ?? []).map((m) => ({
      id: crypto.randomUUID(),
      source: m.source,
      target: m.target,
      mode: m.mode,
      value: m.value,
      active: true,
    }));

    return {
      sheet: {
        ...sheet,
        inventory: [...sheet.inventory, invItem],
        modifiers: [...sheet.modifiers, ...mods],
      },
      summary: `Granted Item: ${entry.name}`,
    };
  }

  // Feat / Blessing / Curse / Subclass standalone
  const featKind: FeatureEntry['kind'] =
    entry.kind === 'blessing'
      ? 'blessing'
      : entry.kind === 'curse'
        ? 'curse'
        : entry.kind === 'feat'
          ? 'feat'
          : 'class';

  const feature: FeatureEntry = {
    id: crypto.randomUUID(),
    name: entry.name,
    kind: featKind,
    source: entry.source,
    description: entry.summary,
    hiddenFromPlayer: false,
  };

  const addedMods: RuleModifier[] = (entry.modifiers ?? []).map((m) => ({
    id: crypto.randomUUID(),
    source: m.source,
    target: m.target,
    mode: m.mode,
    value: m.value,
    active: true,
  }));

  return {
    sheet: {
      ...sheet,
      features: [...sheet.features, feature],
      modifiers: [...sheet.modifiers, ...addedMods],
    },
    summary: `Bestowed ${entry.kind}: ${entry.name}`,
  };
}
