import { describe, expect, it } from 'vitest';
import { computeCharacterSheet, createDefaultSheet } from './rulesEngine';
import {
  DEFAULT_SPELL_FILTERS,
  buildDynamicClassSpellTabs,
  isSpellReadyToCast,
  matchesSpellFilters,
} from './spellUtils';

describe('Spell utils & multiclass spell tabs', () => {
  it('filters Ready to Cast spells accurately for prepared vs known casters', () => {
    const sheet = createDefaultSheet('Vex', 'homebrew');
    sheet.identity.classes = [
      { id: 'c1', name: 'Cleric', subclass: 'Time Domain', level: 9, hitDie: 'd8' },
    ];
    sheet.spells = [
      {
        id: 's1',
        name: 'Guidance',
        level: 0,
        school: 'Divination',
        castingTime: '1 Action',
        range: 'Touch',
        duration: '1 minute',
        concentration: true,
        ritual: false,
        prepared: false,
        sourceClass: 'Cleric',
        attackType: 'none',
        damageOrEffect: '',
        description: '',
      },
      {
        id: 's2',
        name: 'Cure Wounds',
        level: 1,
        school: 'Evocation',
        castingTime: '1 Action',
        range: 'Touch',
        duration: 'Instantaneous',
        concentration: false,
        ritual: false,
        prepared: true,
        sourceClass: 'Cleric',
        attackType: 'none',
        damageOrEffect: '1d8',
        description: '',
      },
      {
        id: 's3',
        name: 'Bane',
        level: 1,
        school: 'Enchantment',
        castingTime: '1 Action',
        range: '30 ft',
        duration: '1 minute',
        concentration: true,
        ritual: false,
        prepared: false,
        sourceClass: 'Cleric',
        attackType: 'save',
        damageOrEffect: '',
        description: '',
      },
    ];
    const computed = computeCharacterSheet(sheet);
    expect(isSpellReadyToCast(sheet.spells[0], sheet, computed)).toBe(true); // Cantrip
    expect(isSpellReadyToCast(sheet.spells[1], sheet, computed)).toBe(true); // Prepared
    expect(isSpellReadyToCast(sheet.spells[2], sheet, computed)).toBe(false); // Unprepared Cleric spell
  });

  it('builds dynamic class, subclass, spellbook, and granted tabs without hardcoding', () => {
    const sheet = createDefaultSheet('Melly', 'homebrew');
    sheet.identity.classes = [
      { id: 'c1', name: 'Grave Warden', subclass: 'Requiem of the Ash', level: 4, hitDie: 'd8' },
      { id: 'c2', name: 'Wizard', subclass: 'School of Divination', level: 3, hitDie: 'd6' },
    ];
    sheet.spells = [
      {
        id: 's1',
        name: 'Sprite Light',
        level: 0,
        school: 'Evocation',
        castingTime: '1 Action',
        range: 'Self',
        duration: '1 hour',
        concentration: false,
        ritual: false,
        prepared: true,
        sourceClass: 'Other Spells',
        attackType: 'none',
        damageOrEffect: '',
        description: '',
      },
    ];
    const computed = computeCharacterSheet(sheet);
    const tabs = buildDynamicClassSpellTabs(sheet, computed);
    const labels = tabs.map((t) => t.label);
    expect(labels).toContain('Grave Warden');
    expect(labels).toContain('Requiem of the Ash');
    expect(labels).toContain('Wizard');
    expect(labels).toContain('School of Divination');
    expect(labels).toContain('Spellbook');
    expect(labels).toContain('Granted & Racial');
  });

  it('supports simultaneous multi-filters in the Universal Spell Library', () => {
    const fireball = {
      name: 'Fireball',
      level: 3,
      school: 'Evocation',
      castingTime: '1 action',
      range: '150 feet',
      duration: 'Instantaneous',
      concentration: false,
      ritual: false,
      classes: ['Sorcerer', 'Wizard'],
      attackType: 'save' as const,
      damageOrEffect: '8d6',
      damageType: 'Fire',
      description: 'Each creature takes 8d6 fire damage on a failed Dexterity saving throw.',
    };
    const wallOfFire = {
      ...fireball,
      name: 'Wall of Fire',
      level: 4,
      concentration: true,
    };

    const filters = {
      ...DEFAULT_SPELL_FILTERS,
      levelMode: 'max' as const,
      levelValue: 3,
      className: 'Sorcerer',
      damageType: 'Fire',
      concentration: 'no' as const,
      castingTime: '1 action',
    };

    expect(matchesSpellFilters(fireball, filters)).toBe(true);
    expect(matchesSpellFilters(wallOfFire, filters)).toBe(false);
  });
});
