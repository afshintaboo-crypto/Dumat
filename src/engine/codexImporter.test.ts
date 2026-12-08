import { describe, expect, it } from 'vitest';
import {
  mapCodexCharacterToSheet,
  mergeImportedSheetPreservingProgress,
  type ImportCodexCharacter,
} from './codexImporter';
import { computeCharacterSheet } from './rulesEngine';

describe('Dumat Codex importer & Melly summoning system', () => {
  it('preserves printed multiclass stats, shared spell slots, and separate pact magic', () => {
    const sample: ImportCodexCharacter = {
      id: 'sample-warlock-sorc',
      name: 'Test Caster',
      build: 'Level 11 Human Warlock, Shadow (8) / Sorcerer, Ash (3)',
      level: 11,
      xp: 85000,
      background: 'Smuggler',
      alignment: 'Chaotic Good',
      armor_class: 12,
      max_hp: 77,
      current_hp: null,
      temporary_hp: null,
      hit_dice: '8d8/3d6',
      proficiency_bonus: 4,
      initiative: 2,
      initiative_advantage: false,
      movement_ft: { walking: 30, fly: 0, climb: 0, swim: 0 },
      abilities: {
        str: { score: 12, modifier: 1, save: 1, save_proficient: false },
        dex: { score: 14, modifier: 2, save: 2, save_proficient: false },
        con: { score: 14, modifier: 2, save: 2, save_proficient: false },
        int: { score: 8, modifier: -1, save: -1, save_proficient: false },
        wis: { score: 14, modifier: 2, save: 6, save_proficient: true },
        cha: { score: 18, modifier: 4, save: 8, save_proficient: true },
      },
      skills: {
        stealth: { bonus: 6, proficient: true, expertise: false },
      },
      attacks: [
        { name: 'Quarterstaff', range: '5 ft', attack: '+7 vs AC', damage: '1d8+4 bludgeoning' },
      ],
      spellcasting: [
        {
          class: 'Warlock',
          ability: 'Charisma',
          attack_bonus: 8,
          save_dc: 16,
          preparation_limit: 'N/A',
          spells: [{ name: 'Hex', level: 1, prepared: null }],
        },
        {
          class: 'Sorcerer',
          ability: 'Charisma',
          attack_bonus: 8,
          save_dc: 16,
          preparation_limit: 'N/A',
          spells: [{ name: 'Shield', level: 1, prepared: null }],
        },
      ],
      spell_slot_pools: [
        { type: 'spellcasting', maximum_by_level: { '1': 4, '2': 2 }, remaining_by_level: null },
        { type: 'pact_magic', maximum_by_level: { '4': 2 }, remaining_by_level: null },
      ],
    };

    const mapped = mapCodexCharacterToSheet(sample);
    const computed = computeCharacterSheet(mapped.sheet, mapped.ruleset);

    expect(mapped.codexId).toBe('sample-warlock-sorc');
    expect(mapped.sheet.identity.race).toBe('Human');
    expect(mapped.sheet.identity.classes).toHaveLength(2);
    expect(computed.effectiveLevel).toBe(11);
    expect(computed.ac.total).toBe(12);
    expect(computed.hpMax.total).toBe(77);
    expect(mapped.sheet.combat.hpCurrent).toBe(77);
    expect(mapped.sheet.spellcasting.slots['1'].max).toBe(4);
    expect(mapped.sheet.spellcasting.slots['2'].max).toBe(2);
    expect(mapped.sheet.spellcasting.pactSlots).toEqual({ level: 4, used: 0, max: 2 });
    expect(mapped.sheet.spellcasting.sources).toHaveLength(2);
    expect(mapped.sheet.actions[0].attackOverride).toBe(7);
  });

  it('imports Melly summons, removes retired mechanics, and preserves live progress on re-import', () => {
    const mellySample: ImportCodexCharacter = {
      id: 'melly',
      name: 'Melly',
      build: 'Level 7 Sprite Grave Warden, Requiem of the Ash (4) / Wizard, School of Divination (3)',
      level: 7,
      armor_class: 15,
      max_hp: 42,
      hit_dice: '4d8/3d6',
      proficiency_bonus: 3,
      initiative: 3,
      movement_ft: { walking: 10, fly: 40, climb: 0, swim: 0 },
      abilities: {
        str: { score: 6, modifier: -2, save: -2, save_proficient: false },
        dex: { score: 16, modifier: 3, save: 3, save_proficient: false },
        con: { score: 12, modifier: 1, save: 4, save_proficient: true },
        int: { score: 18, modifier: 4, save: 7, save_proficient: true },
        wis: { score: 10, modifier: 0, save: 0, save_proficient: false },
        cha: { score: 12, modifier: 1, save: 1, save_proficient: false },
      },
      features_text:
        'Undead Servant. Old feature.\nDark Mending (Reaction—4/Long Rest). Heal 1d6.',
      summon_control_rules: {
        summon_action: 'bonus_action',
        command_action: 'bonus_action',
        simultaneous_limit: null,
        duration: null,
        cost: null,
        initiative_rule: null,
        dismissal_action: null,
        notes: 'Configurable rules',
      },
      summons: [
        {
          id: 'will-of-many',
          name: 'Will-of-Many',
          size: 'Medium',
          creature_type: 'Undead',
          alignment: 'Chaotic Neutral',
          armor_class: '15 (Studded Leather + Dex)',
          max_hp: 39,
          hit_dice: '6d8 + 12',
          speed_ft: { walk: 30 },
          abilities: {
            str: { score: 10, modifier: 0 },
            dex: { score: 16, modifier: 3 },
            con: { score: 14, modifier: 2 },
            int: { score: 12, modifier: 1 },
            wis: { score: 10, modifier: 0 },
            cha: { score: 17, modifier: 3 },
          },
          saving_throws: { dex: 5, cha: 5 },
          skills: { deception: 7 },
          actions: [
            {
              name: 'Cane Sword',
              text: 'Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 7 (1d8 + 3) piercing damage.',
            },
            {
              name: 'Visage of Dread (Recharge 5–6)',
              text: 'DC 13 Wisdom saving throw or frightened.',
            },
          ],
          asset_references: {
            living_form_image: 'assets/melly/will-of-many/living.webp',
            undead_form_image: 'assets/melly/will-of-many/undead.webp',
            stat_block_image: 'assets/melly/will-of-many/stat-block.webp',
          },
        },
      ],
    };

    const mapped = mapCodexCharacterToSheet(mellySample);
    expect(mapped.sheet.features.some((f) => /undead servant/i.test(f.name))).toBe(false);
    expect(mapped.sheet.features.some((f) => /dark mending/i.test(f.name))).toBe(true);
    expect(mapped.sheet.summons).toHaveLength(1);
    expect(mapped.sheet.summons![0].actions[0].attackBonus).toBe(5);
    expect(mapped.sheet.summons![0].actions[0].damageFormula).toBe('1d8+3');
    expect(mapped.sheet.summons![0].actions[1].recharge).toBe('5–6');
    expect(mapped.assetPaths).toHaveLength(3);

    // Simulate live gameplay progress before re-import
    const existing = structuredClone(mapped.sheet);
    existing.combat.hpCurrent = 19;
    existing.companions = [
      {
        id: 'old-ashen',
        name: 'Dust Skeleton',
        kind: 'undead',
        creatureType: 'Undead',
        ac: 13,
        hpCurrent: 13,
        hpMax: 13,
        speed: '30 ft',
        attackSummary: '',
        notes: 'Ashen Bond',
        active: true,
      },
    ];
    existing.summons![0].summoning.active = true;
    existing.summons![0].hpCurrent = 22;
    existing.summons![0].appearance = 'living';
    existing.notes.sessionNotes = 'Met the council';

    const merged = mergeImportedSheetPreservingProgress(existing, mapped.sheet, 'melly');
    expect(merged.combat.hpCurrent).toBe(19);
    expect(merged.companions).toHaveLength(0);
    expect(merged.summons![0].summoning.active).toBe(true);
    expect(merged.summons![0].hpCurrent).toBe(22);
    expect(merged.summons![0].appearance).toBe('living');
    expect(merged.notes.sessionNotes).toBe('Met the council');
  });
});
