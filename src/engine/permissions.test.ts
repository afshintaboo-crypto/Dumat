import { describe, expect, it } from 'vitest';
import { createDefaultSheet, getPermissionsPreset } from './rulesEngine';
import { checkPlayerSheetUpdatePermissions } from './permissions';

describe('Player permissions enforcement', () => {
  it('allows ordinary gameplay actions under Standard and Restricted presets', () => {
    const base = createDefaultSheet('Seren', 'homebrew');
    const next = structuredClone(base);
    next.combat.hpCurrent = 5;
    next.combat.hpTemp = 8;
    next.conditions.push('Poisoned');
    next.notes.sessionNotes = 'Met the dryad';
    next.currency.gp += 20;

    const stdCheck = checkPlayerSheetUpdatePermissions(base, next, getPermissionsPreset('standard'));
    expect(stdCheck.blocked).toBe(false);
    expect(stdCheck.needsApproval).toBe(false);

    const restCheck = checkPlayerSheetUpdatePermissions(base, next, getPermissionsPreset('restricted'));
    expect(restCheck.blocked).toBe(false);
    expect(restCheck.needsApproval).toBe(false);
  });

  it('requires DM approval for ability score or class level changes under Standard/Restricted, and allows under Advanced', () => {
    const base = createDefaultSheet('Jake', 'homebrew');
    const next = structuredClone(base);
    next.abilities.str.base = 20;

    const stdCheck = checkPlayerSheetUpdatePermissions(base, next, getPermissionsPreset('standard'));
    expect(stdCheck.needsApproval).toBe(true);
    expect(stdCheck.reasons).toContain('ability_scores');

    const advCheck = checkPlayerSheetUpdatePermissions(base, next, getPermissionsPreset('advanced'));
    expect(advCheck.blocked).toBe(false);
    expect(advCheck.needsApproval).toBe(false);
  });
});
