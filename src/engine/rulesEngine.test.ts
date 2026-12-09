import { describe, expect, it } from 'vitest';
import {
  applyDamageOrHealToSummon,
  applyRestToSheet,
  computeActionAttackBonus,
  computeActionDamageFormula,
  computeCharacterSheet,
  computeMulticlassSpellSlots,
  createDefaultSheet,
  normalizeSheet,
  normalizeSummon,
  reconcileClassProgression,
} from './rulesEngine';
import { rollD20, rollDiceExpression } from './dice';

describe('Dumat modular rules engine (Phase 1 + Phase 2)', () => {
  it('recalculates modifiers, saves, skills, AC, and initiative when Dexterity changes', () => {
    const sheet = createDefaultSheet('Kaelen', '2014');
    sheet.abilities.dex.base = 18; // +4
    sheet.skills.stealth.proficiency = 'expertise';
    sheet.identity.level = 5; // +3 proficiency

    const computed = computeCharacterSheet(sheet);

    expect(computed.proficiencyBonus.total).toBe(3);
    expect(computed.abilities.dex.modifier).toBe(4);
    expect(computed.savingThrows.dex.total).toBe(4);
    expect(computed.skills.stealth.total).toBe(10); // +4 DEX + 6 expertise
    expect(computed.ac.total).toBe(14); // 10 + 4 DEX
    expect(computed.initiative.total).toBe(4);
  });

  it('applies active homebrew modifiers and respects manual DM overrides above all else', () => {
    const sheet = createDefaultSheet('Seraphina', 'homebrew');
    sheet.abilities.wis.base = 14; // +2
    sheet.modifiers.push(
      {
        id: 'm1',
        source: 'Blessing of Dumat',
        target: 'ability:wis',
        mode: 'add',
        value: 2,
        active: true,
      },
      {
        id: 'm2',
        source: 'Aegis Ward',
        target: 'ac',
        mode: 'set',
        value: 19,
        active: true,
      },
    );

    let computed = computeCharacterSheet(sheet);
    expect(computed.abilities.wis.total).toBe(16);
    expect(computed.abilities.wis.modifier).toBe(3);
    expect(computed.passives.perception).toBe(13);
    expect(computed.ac.total).toBe(19);
    expect(computed.ac.overridden).toBe(false);

    sheet.combat.acOverride = 22;
    computed = computeCharacterSheet(sheet);
    expect(computed.ac.total).toBe(22);
    expect(computed.ac.overridden).toBe(true);
  });

  it('computes multiclass level, spell DC/attack, weapon attack/damage, and 2024 exhaustion', () => {
    const sheet = createDefaultSheet('Lyra', '2024');
    sheet.identity.classes = [
      { id: 'c1', name: 'Wizard', subclass: 'Evoker', level: 4, hitDie: 'd6' },
      { id: 'c2', name: 'Fighter', subclass: '', level: 1, hitDie: 'd10' },
    ];
    sheet.abilities.int.base = 18; // +4
    sheet.abilities.str.base = 16; // +3
    sheet.spellcasting.enabled = true;
    sheet.spellcasting.ability = 'int';
    sheet.combat.exhaustion = 1; // 2024 exhaustion: -2 to d20 tests, -5 ft speed

    const computed = computeCharacterSheet(sheet, '2024');
    expect(computed.effectiveLevel).toBe(5);
    expect(computed.proficiencyBonus.total).toBe(3);
    expect(computed.spellSaveDc.total).toBe(15); // 8 + 3 + 4
    expect(computed.spellAttack.total).toBe(7); // 3 + 4
    expect(computed.speed.total).toBe(25); // 30 - 5

    const sword = {
      id: 'a1',
      name: 'Longsword',
      activation: 'action' as const,
      category: 'weapon' as const,
      attackAbility: 'str' as const,
      proficient: true,
      attackBonus: 1,
      attackOverride: null,
      damageFormula: '1d8',
      damageAbility: 'str' as const,
      damageType: 'Slashing',
      range: '5 ft',
      notes: '',
    };

    expect(computeActionAttackBonus(sword, computed)).toBe(5); // +3 STR +3 Prof +1 weapon -2 exhaustion
    expect(computeActionDamageFormula(sword, computed)).toBe('1d8+3');
  });

  it('recovers resources, spell slots, and HP accurately on short & long rests and normalizes Phase 1 sheets', () => {
    const legacyLike = {
      identity: { name: 'Legacy Hero', level: 3 },
      combat: { hpCurrent: 12, hpMaxBase: 28 },
    } as unknown as ReturnType<typeof createDefaultSheet>;

    const normalized = normalizeSheet(legacyLike, 'Legacy Hero', '2014');
    normalized.resources = [
      { id: 'r1', name: 'Action Surge', current: 0, max: 1, recoverOn: 'short', color: 'gold' },
      { id: 'r2', name: 'Channel Divinity', current: 0, max: 2, recoverOn: 'long', color: 'violet' },
    ];
    normalized.spellcasting.slots['1'] = { used: 2, max: 4 };
    normalized.spellcasting.pactSlots = { level: 2, used: 2, max: 2 };

    const afterShort = applyRestToSheet(normalized, 'short');
    expect(afterShort.resources[0].current).toBe(1);
    expect(afterShort.resources[1].current).toBe(0);
    expect(afterShort.spellcasting.pactSlots.used).toBe(0);
    expect(afterShort.spellcasting.slots['1'].used).toBe(2);

    const afterLong = applyRestToSheet(afterShort, 'long');
    expect(afterLong.combat.hpCurrent).toBe(28);
    expect(afterLong.resources[1].current).toBe(2);
    expect(afterLong.spellcasting.slots['1'].used).toBe(0);
  });

  it('rolls dice within valid bounds for advantage and expressions', () => {
    const adv = rollD20(5, 'advantage');
    expect(adv.rolls).toHaveLength(2);
    expect(adv.keptRoll).toBe(Math.max(adv.rolls[0], adv.rolls[1]));
    expect(adv.total).toBe(adv.keptRoll + 5);

    const expr = rollDiceExpression('3d6+2');
    expect(expr.rolls).toHaveLength(3);
    expect(expr.total).toBeGreaterThanOrEqual(5);
    expect(expr.total).toBeLessThanOrEqual(20);
  });

  it('tracks independent summon HP, temporary HP absorption, and normalization', () => {
    const summon = normalizeSummon({
      id: 'bront',
      name: 'Bront',
      ac: 17,
      hpMax: 95,
      hpCurrent: 95,
      hpTemp: 5,
    });

    const damaged = applyDamageOrHealToSummon(summon, 'damage', 12);
    expect(damaged.hpTemp).toBe(0);
    expect(damaged.hpCurrent).toBe(88);

    const healed = applyDamageOrHealToSummon(damaged, 'heal', 20);
    expect(healed.hpCurrent).toBe(95);
  });

  it('computes multiclass spell slots, Warlock Pact Magic separation, and per-class spell sources', () => {
    const sheet = createDefaultSheet('Jhon Swan', 'homebrew');
    sheet.abilities.cha.base = 18; // +4
    sheet.identity.classes = [
      { id: 'c1', name: 'Warlock', subclass: 'The Shadow Cabal', level: 8, hitDie: 'd8' },
      { id: 'c2', name: 'Sorcerer', subclass: 'Deathtouched', level: 3, hitDie: 'd6' },
    ];
    const updated = reconcileClassProgression(sheet, sheet.identity.classes);
    expect(updated.identity.level).toBe(11);
    expect(updated.combat.hitDice).toBe('8d8/3d6');
    expect(updated.spellcasting.slots['1'].max).toBe(4);
    expect(updated.spellcasting.slots['2'].max).toBe(2);
    expect(updated.spellcasting.slots['3'].max).toBe(0);
    expect(updated.spellcasting.pactSlots).toEqual({ level: 4, max: 2, used: 0 });

    const computed = computeCharacterSheet(updated);
    expect(computed.spellSources).toHaveLength(2);
    expect(computed.spellSources[0].className).toBe('Warlock');
    expect(computed.spellSources[0].isPact).toBe(true);
    expect(computed.spellSources[1].className).toBe('Sorcerer');
    expect(computed.spellSources[1].isPact).toBe(false);
  });

  it('computes Grave Warden + Wizard multiclass slots, feature mechanical modifiers, and passive breakdowns', () => {
    const mc = computeMulticlassSpellSlots([
      { id: 'c1', name: 'Grave Warden', subclass: 'Requiem of the Ash', level: 4, hitDie: 'd8' },
      { id: 'c2', name: 'Wizard', subclass: 'School of Divination', level: 3, hitDie: 'd6' },
    ]);
    expect(mc.effectiveCasterLevel).toBe(7);
    expect(mc.slots['1']).toBe(4);
    expect(mc.slots['2']).toBe(3);
    expect(mc.slots['3']).toBe(3);
    expect(mc.slots['4']).toBe(1);

    const sheet = createDefaultSheet('Vex', 'homebrew');
    sheet.abilities.wis.base = 20; // +5
    sheet.identity.level = 9; // +4 prof
    sheet.features.push({
      id: 'f-tg',
      name: "Time's Guardian",
      kind: 'subclass',
      source: 'Time Domain',
      description: '+3 AC reaction',
      hiddenFromPlayer: false,
      active: true,
      mechanicalModifiers: [{ target: 'ac', mode: 'add', value: 3 }],
    });
    sheet.modifiers.push({
      id: 'obs',
      source: 'Observant',
      target: 'passive_perception',
      mode: 'add',
      value: 5,
      active: true,
      category: 'class',
    });

    const computed = computeCharacterSheet(sheet);
    expect(computed.ac.total).toBe(14); // 10 + 1 DEX + 3 Time's Guardian
    expect(computed.ac.items.some((i) => i.label === "Time's Guardian" && i.value === 3)).toBe(true);
    expect(computed.passives.perception).toBe(20); // 10 + 5 WIS + 5 Observant
    expect(computed.passiveStats.perception.items).toHaveLength(3);
  });
});
