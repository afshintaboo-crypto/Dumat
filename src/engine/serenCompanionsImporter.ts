import { abilityModifier, createDefaultCompanionControlRules, normalizeCompanion } from './rulesEngine';
import type {
  AbilityKey,
  CompanionActionEntry,
  CompanionCreature,
} from '../types/codex';

export interface SerenCompanionsPackage {
  schema_version?: string;
  campaign?: string;
  operation?: string;
  owner_character_id?: string;
  owner_character_name?: string;
  assigned_player?: string;
  companions: Array<Record<string, unknown>>;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function mapAction(
  compId: string,
  prefix: string,
  raw: Record<string, unknown>,
  idx: number,
): CompanionActionEntry {
  const name = String(raw.name || `Action ${idx + 1}`);
  const dmgObj = (raw.damage && typeof raw.damage === 'object' ? raw.damage : null) as Record<
    string,
    unknown
  > | null;
  const condDmgObj = (
    raw.conditional_damage && typeof raw.conditional_damage === 'object'
      ? raw.conditional_damage
      : null
  ) as Record<string, unknown> | null;
  const extraDmgObj = (
    raw.extra_damage && typeof raw.extra_damage === 'object' ? raw.extra_damage : null
  ) as Record<string, unknown> | null;
  const saveObj = (raw.save && typeof raw.save === 'object' ? raw.save : null) as Record<
    string,
    unknown
  > | null;
  const rechObj = (raw.recharge && typeof raw.recharge === 'object' ? raw.recharge : null) as Record<
    string,
    unknown
  > | null;
  const serenSpecialObj = (
    raw.seren_special && typeof raw.seren_special === 'object' ? raw.seren_special : null
  ) as Record<string, unknown> | null;

  return {
    id: `${compId}-${prefix}-${idx}-${slugify(name)}`,
    name,
    text: String(raw.text || ''),
    attackCount: typeof raw.attack_count === 'number' ? raw.attack_count : null,
    attackName: typeof raw.attack_name === 'string' ? raw.attack_name : null,
    attackBonus: typeof raw.attack_bonus === 'number' ? raw.attack_bonus : null,
    reachFt: typeof raw.reach_ft === 'number' ? raw.reach_ft : null,
    damageFormula: dmgObj && typeof dmgObj.formula === 'string' ? dmgObj.formula : null,
    damageType: dmgObj && typeof dmgObj.type === 'string' ? dmgObj.type : null,
    magical: dmgObj ? Boolean(dmgObj.magical) : false,
    conditionalDamage: condDmgObj
      ? {
          formula: String(condDmgObj.formula || ''),
          type: String(condDmgObj.type || 'piercing'),
          minimumStraightMovementFt:
            typeof condDmgObj.minimum_straight_movement_ft === 'number'
              ? condDmgObj.minimum_straight_movement_ft
              : undefined,
          maximumTargetSize:
            typeof condDmgObj.maximum_target_size === 'string'
              ? condDmgObj.maximum_target_size
              : undefined,
          timing: typeof condDmgObj.timing === 'string' ? condDmgObj.timing : undefined,
          conditionApplied:
            typeof condDmgObj.condition_applied === 'string'
              ? condDmgObj.condition_applied
              : undefined,
        }
      : null,
    extraDamage: extraDmgObj
      ? {
          formula: String(extraDmgObj.formula || ''),
          type: String(extraDmgObj.type || 'force'),
        }
      : null,
    save: saveObj
      ? {
          ability: (String(saveObj.ability || 'wis').toLowerCase() as AbilityKey),
          dc: Math.trunc(Number(saveObj.dc ?? 10)),
          onFailure: typeof saveObj.on_failure === 'string' ? saveObj.on_failure : undefined,
          onSuccess: typeof saveObj.on_success === 'string' ? saveObj.on_success : undefined,
        }
      : null,
    recharge: rechObj
      ? {
          die: String(rechObj.die || '1d6'),
          success: Array.isArray(rechObj.success) ? rechObj.success.map(Number) : [5, 6],
        }
      : null,
    rechargeAvailable: true,
    teleportFt: typeof raw.teleport_ft === 'number' ? raw.teleport_ft : null,
    radiusFt: typeof raw.radius_ft === 'number' ? raw.radius_ft : null,
    advantageCondition:
      typeof raw.advantage_condition === 'string' ? raw.advantage_condition : null,
    targetConstraint:
      typeof raw.target_constraint === 'string' ? raw.target_constraint : null,
    automationStatus:
      typeof raw.automation_status === 'string' ? raw.automation_status : null,
    serenSpecial: serenSpecialObj
      ? {
          automaticSuccess: Boolean(serenSpecialObj.automatic_success),
          insteadOfDamage: Boolean(serenSpecialObj.instead_of_damage),
          temporaryHpFormula:
            typeof serenSpecialObj.temporary_hp_formula === 'string'
              ? serenSpecialObj.temporary_hp_formula
              : undefined,
          condition:
            typeof serenSpecialObj.condition === 'string'
              ? serenSpecialObj.condition
              : undefined,
        }
      : null,
  };
}

export function mapSerenCompanion(raw: Record<string, unknown>): {
  companion: CompanionCreature;
  assetPaths: string[];
} {
  const id = String(raw.id || crypto.randomUUID());
  const name = String(raw.name || 'Companion');
  const maxHp = Math.max(1, Math.trunc(Number(raw.max_hp ?? 10)));
  const currentHp =
    raw.current_hp !== null && raw.current_hp !== undefined
      ? Math.max(0, Math.min(maxHp, Math.trunc(Number(raw.current_hp))))
      : maxHp;
  const tempHp =
    raw.temporary_hp !== null && raw.temporary_hp !== undefined
      ? Math.max(0, Math.trunc(Number(raw.temporary_hp)))
      : 0;

  const rawSpeeds = (raw.speed_ft ?? {}) as Record<string, unknown>;
  const walk = typeof rawSpeeds.walk === 'number' ? rawSpeeds.walk : 30;

  let abilities: CompanionCreature['abilities'] | undefined;
  if (raw.abilities && typeof raw.abilities === 'object') {
    const rawAb = raw.abilities as Record<string, { score?: number; modifier?: number }>;
    abilities = {} as NonNullable<CompanionCreature['abilities']>;
    for (const key of ['str', 'dex', 'con', 'int', 'wis', 'cha'] as AbilityKey[]) {
      const entry = rawAb[key];
      const score = typeof entry?.score === 'number' ? entry.score : 10;
      const modifier =
        typeof entry?.modifier === 'number' ? entry.modifier : abilityModifier(score);
      abilities[key] = { score, modifier };
    }
  }

  const savingThrows: Partial<Record<AbilityKey, number>> = {};
  if (raw.saving_throws && typeof raw.saving_throws === 'object') {
    for (const [k, v] of Object.entries(raw.saving_throws as Record<string, unknown>)) {
      if (typeof v === 'number' && ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(k)) {
        savingThrows[k as AbilityKey] = v;
      }
    }
  }

  const rawSenses = (raw.senses ?? {}) as Record<string, unknown>;
  const rawAssets = (raw.asset_references ?? {}) as Record<string, unknown>;
  const statBlockPath =
    typeof rawAssets.stat_block_image === 'string' ? rawAssets.stat_block_image : undefined;
  const assetPaths = statBlockPath ? [statBlockPath] : [];

  const rawCtrl = (raw.control_rules ?? {}) as Record<string, unknown>;
  const controlRules = {
    ...createDefaultCompanionControlRules(),
    summonAction: typeof rawCtrl.summon_action === 'string' ? rawCtrl.summon_action : null,
    commandAction: typeof rawCtrl.command_action === 'string' ? rawCtrl.command_action : null,
    initiativeRule: typeof rawCtrl.initiative_rule === 'string' ? rawCtrl.initiative_rule : null,
    duration: typeof rawCtrl.duration === 'string' ? rawCtrl.duration : null,
    scaling: typeof rawCtrl.scaling === 'string' ? rawCtrl.scaling : null,
  };

  const traits = Array.isArray(raw.traits)
    ? raw.traits.map((t, idx) => {
        const obj = t as Record<string, unknown>;
        const tName = String(obj.name || `Trait ${idx + 1}`);
        return {
          id: `${id}-trait-${idx}-${slugify(tName)}`,
          name: tName,
          text: String(obj.text || ''),
        };
      })
    : [];

  const actions = Array.isArray(raw.actions)
    ? raw.actions.map((a, idx) => mapAction(id, 'act', a as Record<string, unknown>, idx))
    : [];
  const bonusActions = Array.isArray(raw.bonus_actions)
    ? raw.bonus_actions.map((a, idx) => mapAction(id, 'bonus', a as Record<string, unknown>, idx))
    : [];
  const reactions = Array.isArray(raw.reactions)
    ? raw.reactions.map((a, idx) => mapAction(id, 'react', a as Record<string, unknown>, idx))
    : [];

  const companion = normalizeCompanion({
    id,
    name,
    subtitle: typeof raw.subtitle === 'string' ? raw.subtitle : undefined,
    statBlockName: typeof raw.stat_block_name === 'string' ? raw.stat_block_name : undefined,
    kind: id.includes('blink') ? 'familiar' : 'companion',
    size: typeof raw.size === 'string' ? raw.size : undefined,
    creatureType:
      typeof raw.creature_type === 'string' && raw.creature_type
        ? raw.creature_type
        : 'Companion (Unspecified)',
    alignment: typeof raw.alignment === 'string' ? raw.alignment : undefined,
    ac: Math.max(1, Math.trunc(Number(raw.armor_class ?? 10))),
    hpCurrent: currentHp,
    hpMax: maxHp,
    hpTemp: tempHp,
    hitDice: typeof raw.hit_dice === 'string' ? raw.hit_dice : undefined,
    initiative: typeof raw.initiative === 'number' ? raw.initiative : null,
    initiativeScore: typeof raw.initiative_score === 'number' ? raw.initiative_score : null,
    challengeRating:
      raw.challenge_rating !== null && raw.challenge_rating !== undefined
        ? String(raw.challenge_rating)
        : null,
    proficiencyBonus:
      typeof raw.proficiency_bonus === 'number' ? raw.proficiency_bonus : null,
    xp: typeof raw.xp === 'number' ? raw.xp : null,
    speed: `${walk} ft`,
    speeds: {
      walk,
      fly: typeof rawSpeeds.fly === 'number' ? rawSpeeds.fly : 0,
      climb: typeof rawSpeeds.climb === 'number' ? rawSpeeds.climb : 0,
      swim: typeof rawSpeeds.swim === 'number' ? rawSpeeds.swim : 0,
      hover: Boolean(rawSpeeds.hover),
    },
    abilities,
    savingThrows,
    skills: (raw.skills && typeof raw.skills === 'object' ? raw.skills : {}) as Record<
      string,
      number
    >,
    senses: {
      darkvisionFt:
        typeof rawSenses.darkvision_ft === 'number' ? rawSenses.darkvision_ft : undefined,
      blindsightFt:
        typeof rawSenses.blindsight_ft === 'number' ? rawSenses.blindsight_ft : undefined,
      blindsightCondition:
        typeof rawSenses.blindsight_condition === 'string'
          ? rawSenses.blindsight_condition
          : undefined,
      passivePerception:
        typeof rawSenses.passive_perception === 'number'
          ? rawSenses.passive_perception
          : undefined,
    },
    languages: Array.isArray(raw.languages) ? raw.languages.map(String) : [],
    damageVulnerabilities: Array.isArray(raw.damage_vulnerabilities)
      ? raw.damage_vulnerabilities.map(String)
      : [],
    damageResistances: Array.isArray(raw.damage_resistances)
      ? raw.damage_resistances.map(String)
      : [],
    damageImmunities: Array.isArray(raw.damage_immunities)
      ? raw.damage_immunities.map(String)
      : [],
    conditionImmunities: Array.isArray(raw.condition_immunities)
      ? raw.condition_immunities.map(String)
      : [],
    conditions: [],
    traits,
    actions,
    bonusActions,
    reactions,
    controlRules,
    assets: { statBlockPath },
    sourceReference: typeof raw.source_reference === 'string' ? raw.source_reference : undefined,
    importNotes: Array.isArray(raw.import_notes) ? raw.import_notes.map(String) : [],
    attackSummary: actions
      .filter((a) => typeof a.attackBonus === 'number')
      .map((a) => `${a.name} +${a.attackBonus} (${a.damageFormula ?? ''})`)
      .join(' • '),
    notes: '',
    active: raw.active === null || raw.active === undefined ? true : Boolean(raw.active),
  });

  return { companion, assetPaths };
}

export function mergeCompanionsPreservingProgress(
  existing: CompanionCreature[],
  incoming: CompanionCreature[],
): CompanionCreature[] {
  const nextList = [...existing];

  for (const imp of incoming) {
    const matchIdx = nextList.findIndex(
      (c) =>
        c.id === imp.id ||
        c.name.trim().toLowerCase() === imp.name.trim().toLowerCase() ||
        (imp.statBlockName &&
          c.name.trim().toLowerCase() === imp.statBlockName.trim().toLowerCase()),
    );

    if (matchIdx === -1) {
      nextList.push(imp);
    } else {
      const prev = nextList[matchIdx];
      nextList[matchIdx] = {
        ...imp,
        hpCurrent: Math.min(imp.hpMax, Math.max(0, prev.hpCurrent)),
        hpTemp: prev.hpTemp ?? 0,
        conditions: Array.isArray(prev.conditions) ? prev.conditions : [],
        active: prev.active,
        controlRules: prev.controlRules ?? imp.controlRules,
        actions: imp.actions?.map((act) => {
          const prevAct = prev.actions?.find((a) => a.id === act.id || a.name === act.name);
          return prevAct && prevAct.rechargeAvailable !== undefined
            ? { ...act, rechargeAvailable: prevAct.rechargeAvailable }
            : act;
        }),
      };
    }
  }

  return nextList;
}
