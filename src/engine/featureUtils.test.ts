import { describe, expect, it } from 'vitest';
import { computeCharacterSheet, createDefaultSheet } from './rulesEngine';
import { groupFeaturesForDashboard, resolveFeatureInfo } from './featureUtils';

describe('Interactive Class Features & Dashboard grouping', () => {
  it('groups multiclass features dynamically by class and links resources & automation', () => {
    const sheet = createDefaultSheet('Jake Pale', 'homebrew');
    sheet.identity.classes = [
      { id: 'c1', name: 'Paladin', subclass: 'Oath of the Giving Grave', level: 8, hitDie: 'd10' },
      { id: 'c2', name: 'Sorcerer', subclass: 'Draconic Bloodline', level: 3, hitDie: 'd6' },
    ];
    sheet.resources = [
      { id: 'r1', name: 'Lay on Hands', current: 40, max: 40, recoverOn: 'long', color: 'gold' },
      { id: 'r2', name: 'Sorcery Points', current: 3, max: 3, recoverOn: 'long', color: 'violet' },
    ];
    sheet.features = [
      {
        id: 'f1',
        name: 'Lay on Hands (Action—40/Long Rest)',
        kind: 'class',
        source: 'Imported Codex',
        description: 'Touch a creature to restore HP.',
        hiddenFromPlayer: false,
      },
      {
        id: 'f2',
        name: 'Unholy Smite',
        kind: 'class',
        source: 'Imported Codex',
        description: 'Expend a paladin spell slot to deal 2d8 necrotic damage.',
        hiddenFromPlayer: false,
      },
      {
        id: 'f3',
        name: 'Font of Magic (Bonus Action)',
        kind: 'class',
        source: 'Imported Codex',
        description: 'You have 3 Sorcery Points.',
        hiddenFromPlayer: false,
      },
    ];

    const computed = computeCharacterSheet(sheet);
    const loh = resolveFeatureInfo(sheet.features[0], sheet, computed);
    expect(loh.className).toBe('Paladin');
    expect(loh.automationKind).toBe('lay_on_hands');
    expect(loh.linkedResource?.id).toBe('r1');

    const fom = resolveFeatureInfo(sheet.features[2], sheet, computed);
    expect(fom.className).toBe('Sorcerer');
    expect(fom.automationKind).toBe('sorcery_points');
    expect(fom.linkedResource?.id).toBe('r2');

    const groups = groupFeaturesForDashboard(sheet, computed);
    expect(groups.map((g) => g.title)).toEqual(['Paladin', 'Sorcerer']);
  });
});
