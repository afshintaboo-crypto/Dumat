import { describe, expect, it } from 'vitest';
import {
  ABILITY_DEFINITIONS,
  SKILL_DEFINITIONS,
  STANDARD_CONDITIONS,
} from '../engine/rulesEngine';
import {
  ABILITY_FA,
  CONDITION_FA,
  SKILL_FA,
  translateCondition,
  translateDamageType,
  translateRarity,
  translateSchool,
  translateShortField,
  translateSkillKey,
} from './dndTerms';
import { UI_TEXT, interpolate } from './ui';
import faCompendium from './faCompendium.json';

describe('Persian (Farsi) i18n integrity', () => {
  it('has 100% key parity and matching interpolation variables between EN and FA UI dictionaries', () => {
    const enKeys = Object.keys(UI_TEXT.en) as Array<keyof typeof UI_TEXT.en>;
    const faKeys = Object.keys(UI_TEXT.fa);

    expect(faKeys.sort()).toEqual([...enKeys].sort());

    const placeholderRe = /\{(\w+)\}/g;
    for (const key of enKeys) {
      const enVal = UI_TEXT.en[key];
      const faVal = UI_TEXT.fa[key];
      expect(faVal.trim().length, `Empty FA value for ${key}`).toBeGreaterThan(0);

      const enVars = Array.from(enVal.matchAll(placeholderRe), (m) => m[1]).sort();
      const faVars = Array.from(faVal.matchAll(placeholderRe), (m) => m[1]).sort();
      expect(faVars, `Placeholder mismatch for key "${key}"`).toEqual(enVars);
    }
  });

  it('interpolates template variables cleanly', () => {
    expect(interpolate(UI_TEXT.en.openSummons, { active: 2, total: 7 })).toBe(
      'Open Summons (2/7)',
    );
    expect(interpolate(UI_TEXT.fa.openSummons, { active: 2, total: 7 })).toBe(
      'احضارهای ملی (2/7)',
    );
  });

  it('covers all 6 abilities, all 18 skills, and all standard conditions in Persian', () => {
    for (const ab of ABILITY_DEFINITIONS) {
      expect(ABILITY_FA[ab.key]?.label.length).toBeGreaterThan(0);
    }
    for (const sk of SKILL_DEFINITIONS) {
      expect(SKILL_FA[sk.id]?.length).toBeGreaterThan(0);
    }
    for (const cond of STANDARD_CONDITIONS) {
      expect(CONDITION_FA[cond]?.length).toBeGreaterThan(0);
      expect(translateCondition(cond, 'fa')).toBe(CONDITION_FA[cond]);
      expect(translateCondition(cond, 'en')).toBe(cond);
    }
  });

  it('translates schools, damage types, rarities, skills, and composite D&D short fields', () => {
    expect(translateSchool('Evocation', 'fa')).toBe('برون‌فکنی');
    expect(translateDamageType('Piercing', 'fa')).toBe('نافذ');
    expect(translateRarity('Very Rare', 'fa')).toBe('بسیار نادر');
    expect(translateSkillKey('sleight_of_hand', 'fa')).toBe('تردستی');
    expect(translateShortField('Concentration, up to 1 minute', 'fa')).toContain('تمرکز');
    expect(translateShortField('Concentration, up to 1 minute', 'fa')).toContain('دقیقه');
    expect(translateShortField('Oath of the Giving Grave', 'fa')).toBe('سوگند گور بخشنده');
  });

  it('contains comprehensive Persian compendium translations (>2,500 entries)', () => {
    const entries = Object.entries(faCompendium as Record<string, { n: string; d?: string }>);
    expect(entries.length).toBeGreaterThan(2500);
    let nonEmptyNames = 0;
    for (const [, val] of entries) {
      if (val && typeof val.n === 'string' && val.n.trim().length > 0) {
        nonEmptyNames += 1;
      }
    }
    expect(nonEmptyNames).toBe(entries.length);
  });
});
