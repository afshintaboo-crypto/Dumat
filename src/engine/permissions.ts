import { getPermissionsPreset } from './rulesEngine';
import type { CharacterSheet, PlayerPermissions, SignificantChangeType } from '../types/codex';

export function normalizePermissions(
  raw: Partial<PlayerPermissions> | null | undefined,
): PlayerPermissions {
  const base = getPermissionsPreset(raw?.preset ?? 'standard');
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    requireApprovalFor: Array.isArray(raw.requireApprovalFor)
      ? raw.requireApprovalFor
      : base.requireApprovalFor,
  };
}

function stableJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

export interface SignificantEditCheck {
  blocked: boolean;
  needsApproval: boolean;
  reasons: SignificantChangeType[];
}

export function checkPlayerSheetUpdatePermissions(
  existingSheet: CharacterSheet,
  nextSheet: CharacterSheet,
  perms: PlayerPermissions,
): SignificantEditCheck {
  const reasons: SignificantChangeType[] = [];
  let blocked = false;
  let needsApproval = false;

  const abilitiesChanged =
    stableJson(existingSheet.abilities) !== stableJson(nextSheet.abilities);
  if (abilitiesChanged && !perms.canEditAbilities) {
    reasons.push('ability_scores');
    if (perms.requireApprovalFor.includes('ability_scores')) needsApproval = true;
    else blocked = true;
  }

  const levelsChanged =
    existingSheet.identity?.level !== nextSheet.identity?.level ||
    stableJson(existingSheet.identity?.classes) !== stableJson(nextSheet.identity?.classes);
  if (levelsChanged && !perms.canEditLevelsAndClasses) {
    reasons.push('class_levels');
    if (perms.requireApprovalFor.includes('class_levels')) needsApproval = true;
    else blocked = true;
  }

  const raceOrSubChanged =
    existingSheet.identity?.race !== nextSheet.identity?.race ||
    existingSheet.identity?.subclass !== nextSheet.identity?.subclass;
  if (raceOrSubChanged && !perms.canEditIdentity) {
    reasons.push('race_or_subclass');
    if (perms.requireApprovalFor.includes('race_or_subclass')) needsApproval = true;
    else blocked = true;
  }

  const maxHpChanged =
    existingSheet.combat?.hpMaxBase !== nextSheet.combat?.hpMaxBase ||
    existingSheet.combat?.hpMaxBonus !== nextSheet.combat?.hpMaxBonus ||
    existingSheet.combat?.hpMaxOverride !== nextSheet.combat?.hpMaxOverride;
  if (maxHpChanged && !perms.canEditStatOverrides) {
    reasons.push('max_hp_override');
    if (perms.requireApprovalFor.includes('max_hp_override')) needsApproval = true;
    else blocked = true;
  }

  const overridesChanged =
    existingSheet.combat?.acOverride !== nextSheet.combat?.acOverride ||
    existingSheet.combat?.initiativeOverride !== nextSheet.combat?.initiativeOverride ||
    existingSheet.combat?.speedOverride !== nextSheet.combat?.speedOverride ||
    existingSheet.combat?.proficiencyOverride !== nextSheet.combat?.proficiencyOverride ||
    existingSheet.spellcasting?.saveDcOverride !== nextSheet.spellcasting?.saveDcOverride ||
    existingSheet.spellcasting?.attackOverride !== nextSheet.spellcasting?.attackOverride;
  if (overridesChanged && !perms.canEditStatOverrides) {
    reasons.push('stat_overrides');
    if (perms.requireApprovalFor.includes('stat_overrides')) needsApproval = true;
    else blocked = true;
  }

  const featuresChanged =
    stableJson(existingSheet.features) !== stableJson(nextSheet.features);
  if (featuresChanged && !perms.canEditCustomFeatures) {
    reasons.push('custom_features');
    if (perms.requireApprovalFor.includes('custom_features')) needsApproval = true;
    else blocked = true;
  }

  return { blocked, needsApproval, reasons };
}
