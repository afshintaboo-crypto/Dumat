import type {
  AbilityKey,
  ActionActivation,
  CharacterSheet,
  ComputedCharacter,
  FeatureAutomationKind,
  FeatureEntry,
  ResourceCounter,
  ResourceRecovery,
} from '../types/codex';

export interface ResolvedFeatureInfo {
  feature: FeatureEntry;
  className: string;
  actionType: ActionActivation | 'passive' | 'none';
  linkedResource: ResourceCounter | null;
  diceFormula: string | null;
  saveDc: number | null;
  saveAbility: AbilityKey | null;
  automationKind: FeatureAutomationKind;
  isGameplayRelevant: boolean;
}

const CLASS_FEATURE_HINTS: Array<{ pattern: RegExp; className: string }> = [
  {
    pattern: /lay on hands|divine sense|unholy smite|divine health|aura of protection|aura of the unrepentant|overawe enemy|mark of the funeral feast|great weapon fighting/i,
    className: 'Paladin',
  },
  {
    pattern: /draconic|dragon ancestor|blue dragon|font of magic|metamagic|quickened spell|heightened spell|empowered spell|twinned spell|subtle spell|extended spell|blood of the seer|quickening|commune with the unknown|nature magic|fey friend|leaf tongue|heart sight|fairy dust|fairy light|mischievous growth|ghostly concealment|memories of the fallen/i,
    className: 'Sorcerer',
  },
  {
    pattern: /pact of the scepter|eldritch invocation|agonizing blast|repelling blast|scepter of arcane might|relentless hex|shadow walk|wraith form/i,
    className: 'Warlock',
  },
  {
    pattern: /bulwark of the undead|dark mending|death's whisper|undead graft/i,
    className: 'Grave Warden',
  },
  {
    pattern: /arcane recovery|divination savant|portent/i,
    className: 'Wizard',
  },
  {
    pattern: /channel divinity|turn undead|destroy undead|time.?s embrace|time.?s guardian|divine strike/i,
    className: 'Cleric',
  },
  {
    pattern: /favored enemy|natural explorer|primeval awareness|land.?s stride|ranger.?s companion|exceptional training|two-weapon fighting/i,
    className: 'Ranger',
  },
];

export function inferAutomationKind(feat: FeatureEntry): FeatureAutomationKind {
  if (feat.automation?.kind && feat.automation.kind !== 'none') {
    return feat.automation.kind;
  }
  const n = feat.name.toLowerCase();
  if (/lay on hands/.test(n)) return 'lay_on_hands';
  if (/unholy smite/.test(n)) return 'unholy_smite';
  if (/channel divinity|overawe enemy|mark of the funeral|turn undead|time.?s embrace/.test(n)) {
    return 'channel_divinity';
  }
  if (/font of magic|sorcery point/.test(n)) return 'sorcery_points';
  if (/portent/.test(n)) return 'portent';
  if (/arcane recovery/.test(n)) return 'arcane_recovery';
  if (/dark mending/.test(n)) return 'dark_mending';
  if (/time.?s guardian/.test(n)) return 'times_guardian';
  if (/wraith form/.test(n)) return 'wraith_form';
  if (feat.mechanicalModifiers && feat.mechanicalModifiers.length > 0) return 'toggle_modifier';
  if (feat.diceFormula || feat.maxUses) return 'resource_roll';
  return 'none';
}

export function resolveFeatureInfo(
  feat: FeatureEntry,
  sheet: CharacterSheet,
  computed: ComputedCharacter,
): ResolvedFeatureInfo {
  // 1. Class association
  let className = feat.className?.trim() || '';
  if (!className) {
    for (const cls of sheet.identity.classes) {
      if (
        feat.source.toLowerCase().includes(cls.name.toLowerCase()) ||
        (cls.subclass && feat.source.toLowerCase().includes(cls.subclass.toLowerCase()))
      ) {
        className = cls.name;
        break;
      }
    }
  }
  if (!className) {
    const combined = `${feat.name} ${feat.description}`;
    for (const hint of CLASS_FEATURE_HINTS) {
      if (hint.pattern.test(combined)) {
        const owned = sheet.identity.classes.find(
          (c) => c.name.toLowerCase() === hint.className.toLowerCase(),
        );
        if (owned) {
          className = owned.name;
          break;
        }
      }
    }
  }
  if (!className) {
    className = feat.kind === 'race' ? 'Racial & Other' : 'General & Other';
  }

  // 2. Action type
  let actionType: ActionActivation | 'passive' | 'none' = feat.actionType ?? 'none';
  if (!feat.actionType) {
    const combined = `${feat.name} ${feat.description}`;
    if (/\bbonus action\b/i.test(combined)) actionType = 'bonus';
    else if (/\breaction\b/i.test(combined)) actionType = 'reaction';
    else if (/\baction\b/i.test(combined)) actionType = 'action';
    else actionType = 'passive';
  }

  // 3. Linked resource
  let linkedResource: ResourceCounter | null = null;
  if (feat.resourceId) {
    linkedResource = sheet.resources.find((r) => r.id === feat.resourceId) ?? null;
  }
  if (!linkedResource) {
    const cleanFeatName = feat.name.replace(/\s*\([^)]*\)\s*/g, '').trim().toLowerCase();
    linkedResource =
      sheet.resources.find((r) => {
        const rn = r.name.toLowerCase();
        return (
          cleanFeatName.includes(rn) ||
          rn.includes(cleanFeatName) ||
          (/font of magic/i.test(cleanFeatName) && /sorcery point/i.test(rn)) ||
          (/channel divinity/i.test(feat.name) && /channel divinity/i.test(rn))
        );
      }) ?? null;
  }

  // 4. Dice formula & Save DC
  let diceFormula = feat.diceFormula?.trim() || null;
  if (!diceFormula) {
    const diceMatch = feat.description.match(/\b(\d*d\d+(?:\s*[+-]\s*\d+)?)\b/i);
    if (diceMatch && !/d20/i.test(diceMatch[1])) {
      diceFormula = diceMatch[1].replace(/\s+/g, '');
    }
  }

  let saveDc = feat.saveDc ?? null;
  let saveAbility = feat.saveAbility ?? null;
  if (saveDc === null) {
    const dcMatch = feat.description.match(/\bDC\s*(\d+)\s*(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)?/i);
    if (dcMatch) {
      saveDc = Math.trunc(Number(dcMatch[1]));
      if (dcMatch[2]) saveAbility = dcMatch[2].slice(0, 3).toLowerCase() as AbilityKey;
    } else if (/saving throw/i.test(feat.description)) {
      saveDc = computed.spellSaveDc.total;
      const abMatch = feat.description.match(/\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\s+saving\s+throw/i);
      if (abMatch) saveAbility = abMatch[1].slice(0, 3).toLowerCase() as AbilityKey;
    }
  }

  const automationKind = inferAutomationKind(feat);
  const isGameplayRelevant =
    Boolean(feat.pinned) ||
    automationKind !== 'none' ||
    linkedResource !== null ||
    feat.maxUses !== null && feat.maxUses !== undefined ||
    actionType !== 'passive' ||
    /extra attack|aura of protection|divine strike|eldritch|agonizing|darkvision|hellish resistance|winged|mask of the wild|fey ancestry|undead graft|bulwark of the undead|draconic resilience/i.test(
      feat.name,
    );

  return {
    feature: feat,
    className,
    actionType,
    linkedResource,
    diceFormula,
    saveDc,
    saveAbility,
    automationKind,
    isGameplayRelevant,
  };
}

export interface FeatureGroup {
  groupKey: string;
  title: string;
  subtitle?: string;
  items: ResolvedFeatureInfo[];
}

export function groupFeaturesForDashboard(
  sheet: CharacterSheet,
  computed: ComputedCharacter,
): FeatureGroup[] {
  const resolved = sheet.features.map((f) => resolveFeatureInfo(f, sheet, computed));
  const groups = new Map<string, FeatureGroup>();

  for (const cls of sheet.identity.classes) {
    groups.set(cls.name.toLowerCase(), {
      groupKey: cls.name.toLowerCase(),
      title: cls.name,
      subtitle: cls.subclass || undefined,
      items: [],
    });
  }

  for (const item of resolved) {
    const key = item.className.toLowerCase();
    if (!groups.has(key)) {
      groups.set(key, {
        groupKey: key,
        title: item.className,
        items: [],
      });
    }
    groups.get(key)!.items.push(item);
  }

  return Array.from(groups.values()).filter((g) => g.items.length > 0);
}

export function inferRecoveryFromText(text: string): ResourceRecovery {
  if (/short\s*(?:or|\/)?\s*long\s*rest|short\s*rest/i.test(text)) return 'short';
  if (/dawn/i.test(text)) return 'dawn';
  if (/long\s*rest/i.test(text)) return 'long';
  return 'manual';
}
