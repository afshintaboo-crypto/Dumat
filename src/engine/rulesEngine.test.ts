import { describe, expect, it } from 'vitest';
import { computeCharacterSheet, createDefaultSheet } from './rulesEngine';
import { rollD20, rollDiceExpression } from './dice';

describe('Dumat modular rules engine', () => {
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

    // DM manual override always wins
    sheet.combat.acOverride = 22;
    computed = computeCharacterSheet(sheet);
    expect(computed.ac.total).toBe(22);
    expect(computed.ac.overridden).toBe(true);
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
});
