import { describe, expect, it } from 'vitest';
import { UNOFFICIAL_HOMEBREW_ENTRIES } from '../data/unofficialHomebrewCatalog';
import { applyCompendiumEntryToSheet } from './compendiumEngine';
import { computeActionAttackBonus, computeCharacterSheet, createDefaultSheet } from './rulesEngine';

describe('Phase 3 Compendium Cross-System Interactions', () => {
  it('applies Race ASIs, speed, skills, and traits onto character math', () => {
    const base = createDefaultSheet('Tester', '2014');
    const goliath = UNOFFICIAL_HOMEBREW_ENTRIES.find((e) => e.id === 'hb-race-goliath')!;
    const res = applyCompendiumEntryToSheet(base, goliath);

    const computed = computeCharacterSheet(res.sheet);
    expect(res.sheet.identity.race).toBe('Goliath');
    expect(computed.abilities.str.total).toBe(12); // 10 base + 2 Goliath
    expect(computed.abilities.con.total).toBe(13); // 12 base + 1 Goliath
    expect(computed.skills.athletics.proficiency).toBe('proficient');
    expect(res.sheet.features.some((f) => f.name === "Stone's Endurance")).toBe(true);
  });

  it('applies Unofficial Class saving throws, spell slots, resources, and weapon attacks together', () => {
    let sheet = createDefaultSheet('Soren', '2014');
    const artificer = UNOFFICIAL_HOMEBREW_ENTRIES.find((e) => e.id === 'hb-class-artificer')!;
    sheet = applyCompendiumEntryToSheet(sheet, artificer, {
      classLevel: 5,
      subclassName: 'Battle Smith',
    }).sheet;

    const pistol = UNOFFICIAL_HOMEBREW_ENTRIES.find((e) => e.id === 'hb-weap-flintlock-pistol')!;
    sheet = applyCompendiumEntryToSheet(sheet, pistol).sheet;
    sheet.abilities.dex.base = 16; // +3

    const computed = computeCharacterSheet(sheet);
    expect(computed.effectiveLevel).toBe(5);
    expect(computed.savingThrows.int.proficient).toBe(true);
    expect(sheet.spellcasting.enabled).toBe(true);
    expect(sheet.spellcasting.slots['1'].max).toBe(4);
    expect(sheet.spellcasting.slots['2'].max).toBe(2);
    expect(sheet.resources.some((r) => r.name === 'Arcane Infusions')).toBe(true);
    expect(sheet.inventory.some((i) => i.name === 'Flintlock Pistol')).toBe(true);
    expect(sheet.actions.some((a) => a.name === 'Flintlock Pistol')).toBe(true);

    const pistolAction = sheet.actions.find((a) => a.name === 'Flintlock Pistol')!;
    expect(computeActionAttackBonus(pistolAction, computed)).toBe(6); // +3 DEX + 3 Prof

    // Forged weapon with attached AC modifier applies both attack AND stat bonus
    const eclipseBladeRes = applyCompendiumEntryToSheet(sheet, {
      id: 'forged-blade',
      kind: 'weapon',
      name: "Dumat's Eclipse Blade",
      source: 'Dumat Forge',
      origin: 'campaign-forge',
      tags: ['weapon'],
      summary: '+1 AC',
      weaponData: {
        category: 'Homebrew Weapon',
        damageDice: '1d10',
        damageType: 'Necrotic',
        properties: ['Custom'],
        attackAbility: 'str',
        range: '5 ft',
        weight: 3,
        cost: 'Custom',
      },
      modifiers: [{ source: "Dumat's Eclipse Blade", target: 'ac', mode: 'add', value: 1 }],
    });
    const afterBlade = computeCharacterSheet(eclipseBladeRes.sheet);
    expect(afterBlade.ac.total).toBe(14); // 10 + 3 DEX + 1 Eclipse Blade
  });

  it('applies interactive Blessings, Curses, and Magic Items to live stats', () => {
    let sheet = createDefaultSheet('Aria', '2014');
    const ring = UNOFFICIAL_HOMEBREW_ENTRIES.find((e) => e.id === 'std-item-ring-of-protection')!;
    const blessing = UNOFFICIAL_HOMEBREW_ENTRIES.find((e) => e.id === 'hb-bless-dumat')!;

    sheet = applyCompendiumEntryToSheet(sheet, ring).sheet;
    sheet = applyCompendiumEntryToSheet(sheet, blessing).sheet;

    const computed = computeCharacterSheet(sheet);
    expect(computed.ac.total).toBe(12); // 10 + 1 DEX + 1 Ring of Protection
    expect(computed.abilities.wis.total).toBe(12); // 10 + 2 Blessing of Dumat
    expect(computed.savingThrows.wis.total).toBe(3); // +1 WIS mod + 1 Ring + 1 Blessing
  });
});
