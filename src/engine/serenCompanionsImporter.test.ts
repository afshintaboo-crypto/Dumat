import { describe, expect, it } from 'vitest';
import {
  mapSerenCompanion,
  mergeCompanionsPreservingProgress,
} from './serenCompanionsImporter';
import { applyDamageOrHealToCompanion } from './rulesEngine';

describe('Seren companion system (Hunty & Fey Blink Dog)', () => {
  it('maps Hunty and Fey Blink Dog preserving custom stats and ambiguous reaction flag', () => {
    const huntyRaw = {
      id: 'hunty',
      name: 'Hunty',
      stat_block_name: 'Triceratops',
      size: 'Huge',
      creature_type: 'Beast (Dinosaur)',
      alignment: 'Unaligned',
      armor_class: 14,
      max_hp: 114,
      hit_dice: '12d12 + 36',
      speed_ft: { walk: 50 },
      challenge_rating: 5,
      proficiency_bonus: 3,
      initiative: -1,
      abilities: {
        str: { score: 22, modifier: 6 },
        dex: { score: 9, modifier: -1 },
        con: { score: 17, modifier: 3 },
        int: { score: 2, modifier: -4 },
        wis: { score: 11, modifier: 0 },
        cha: { score: 5, modifier: -3 },
      },
      actions: [
        { name: 'Multiattack', text: 'Two Gore attacks.', attack_count: 2, attack_name: 'Gore' },
        {
          name: 'Gore',
          text: 'Melee +9, 2d12+6 piercing; +2d8 piercing + prone on 20ft charge.',
          attack_bonus: 9,
          damage: { formula: '2d12+6', type: 'piercing' },
          conditional_damage: {
            formula: '2d8',
            type: 'piercing',
            minimum_straight_movement_ft: 20,
            maximum_target_size: 'Huge',
            condition_applied: 'prone',
          },
        },
      ],
      asset_references: { stat_block_image: 'assets/seren/hunty/stat-block.webp' },
    };

    const blinkRaw = {
      id: 'fey-blink-dog',
      name: 'Fey Blink Dog',
      armor_class: 14,
      max_hp: 36,
      speed_ft: { walk: 50 },
      challenge_rating: 6,
      actions: [
        {
          name: 'Howl Between Places',
          recharge: { die: '1d6', success: [6] },
          text: 'DC 15 WIS save, 5d6 psychic; Seren gains 2d6 temp HP.',
          damage: { formula: '5d6', type: 'psychic' },
          save: { ability: 'wis', dc: 15 },
          seren_special: { automatic_success: true, instead_of_damage: true, temporary_hp_formula: '2d6' },
        },
      ],
      bonus_actions: [{ name: 'Blink Step', text: 'Teleport 60 ft.' }],
      reactions: [
        {
          name: 'Guardian of Seren',
          text: 'Disadvantage on hit attack.',
          automation_status: 'requires_dm_review',
        },
      ],
      asset_references: { stat_block_image: 'assets/seren/fey-blink-dog/stat-block.webp' },
    };

    const hunty = mapSerenCompanion(huntyRaw);
    const dog = mapSerenCompanion(blinkRaw);

    expect(hunty.companion.ac).toBe(14);
    expect(hunty.companion.hpMax).toBe(114);
    expect(hunty.companion.initiative).toBe(-1);
    expect(hunty.companion.actions?.[1].conditionalDamage?.formula).toBe('2d8');
    expect(hunty.assetPaths).toEqual(['assets/seren/hunty/stat-block.webp']);

    expect(dog.companion.hpMax).toBe(36);
    expect(dog.companion.challengeRating).toBe('6');
    expect(dog.companion.actions?.[0].recharge?.success).toEqual([6]);
    expect(dog.companion.actions?.[0].serenSpecial?.temporaryHpFormula).toBe('2d6');
    expect(dog.companion.bonusActions).toHaveLength(1);
    expect(dog.companion.reactions?.[0].automationStatus).toBe('requires_dm_review');

    // Damage & Temp HP absorption
    const damaged = applyDamageOrHealToCompanion(
      { ...dog.companion, hpTemp: 5 },
      'damage',
      12,
    );
    expect(damaged.hpTemp).toBe(0);
    expect(damaged.hpCurrent).toBe(29);

    // Idempotent merge preserves HP & conditions
    const existing = [{ ...hunty.companion, hpCurrent: 80, conditions: ['Prone'] }];
    const merged = mergeCompanionsPreservingProgress(existing, [hunty.companion, dog.companion]);
    expect(merged).toHaveLength(2);
    expect(merged[0].hpCurrent).toBe(80);
    expect(merged[0].conditions).toEqual(['Prone']);
  });
});
