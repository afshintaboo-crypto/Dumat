import { useState } from 'react';
import {
  Calculator,
  Check,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ABILITY_DEFINITIONS,
  SKILL_DEFINITIONS,
  formatSigned,
  reconcileClassProgression,
} from '../../engine/rulesEngine';
import type {
  AbilityKey,
  CharacterSheet,
  ClassAllocation,
  ComputedCharacter,
  ComputedStat,
  ProficiencyTier,
  SkillId,
  StatBreakdownItem,
} from '../../types/codex';
import { useI18n } from '../../i18n/I18nContext';
import { ABILITY_FA, PROFICIENCY_TIER_FA, SKILL_FA } from '../../i18n/dndTerms';

export type InspectTarget =
  | { type: 'ability'; key: AbilityKey }
  | { type: 'save'; key: AbilityKey }
  | { type: 'skill'; id: SkillId }
  | { type: 'ac' }
  | { type: 'initiative' }
  | { type: 'speed' }
  | { type: 'hp_max' }
  | { type: 'proficiency' }
  | { type: 'spell_dc' }
  | { type: 'spell_attack' }
  | { type: 'passive_perception' }
  | { type: 'passive_investigation' }
  | { type: 'passive_insight' }
  | { type: 'classes_level' }
  | { type: 'defenses' }
  | { type: 'identity_quick' };

interface StatInspectorModalProps {
  target: InspectTarget;
  sheet: CharacterSheet;
  computed: ComputedCharacter;
  canEdit: boolean;
  canEditAbilities: boolean;
  canEditLevels: boolean;
  canEditOverrides: boolean;
  onUpdateSheet: (
    updater: (prev: CharacterSheet) => CharacterSheet,
    summary: string,
    immediate?: boolean,
  ) => void;
  onClose: () => void;
}

const KIND_BADGE: Record<StatBreakdownItem['kind'], string> = {
  base: 'bg-zinc-800 text-zinc-200 border-zinc-600',
  ability: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  proficiency: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
  equipment: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
  magic: 'bg-violet-500/20 text-violet-200 border-violet-400/40',
  temporary: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
  conditional: 'bg-orange-500/20 text-orange-200 border-orange-400/40',
  class: 'bg-amber-600/20 text-amber-100 border-amber-400/40',
  race: 'bg-teal-500/20 text-teal-200 border-teal-400/40',
  homebrew: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/40',
  override: 'bg-violet-600/35 text-violet-100 border-violet-300',
};

function BreakdownList({ stat, isFa }: { stat: ComputedStat; isFa: boolean }) {
  return (
    <div className="rounded-xl bg-black/50 border border-amber-500/20 p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-display font-bold uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
          <Calculator className="w-3.5 h-3.5 text-amber-300" />
          {isFa ? 'جزئیات محاسبه' : 'Calculation Breakdown'}
        </span>
        <span className="font-mono-num text-sm font-bold text-amber-100">
          {isFa ? 'نهایی:' : 'Total:'} {stat.total}
          {stat.overridden && (
            <span className="ms-1.5 text-[10px] px-1.5 py-0.5 rounded bg-violet-500/30 text-violet-200 border border-violet-400/50">
              {isFa ? 'بازنویسی دستی' : 'Override'}
            </span>
          )}
        </span>
      </div>

      <div className="flex flex-col gap-1">
        {stat.items.map((item, idx) => (
          <div
            key={`${item.label}-${idx}`}
            className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-lg bg-white/[0.03]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`px-1.5 py-0.5 rounded border text-[10px] uppercase tracking-wider shrink-0 ${KIND_BADGE[item.kind]}`}
              >
                {item.kind}
              </span>
              <span className="text-zinc-200 truncate">
                {item.label}
                {item.condition ? (
                  <span className="text-zinc-400 ms-1">({item.condition})</span>
                ) : null}
              </span>
            </div>
            <span className="font-mono-num font-bold text-amber-100 shrink-0">
              {idx === 0 && item.kind === 'base' ? item.value : formatSigned(item.value)}
            </span>
          </div>
        ))}
      </div>

      {stat.overridden && (
        <div className="text-[11px] text-zinc-400 flex items-center justify-between pt-1 border-t border-white/10">
          <span>{isFa ? 'مقدار محاسبه‌شده خودکار:' : 'Auto-calculated value:'}</span>
          <span className="font-mono-num text-zinc-200">{stat.calculatedTotal}</span>
        </div>
      )}
    </div>
  );
}

export function StatInspectorModal({
  target,
  sheet,
  computed,
  canEdit,
  canEditAbilities,
  canEditLevels,
  canEditOverrides,
  onUpdateSheet,
  onClose,
}: StatInspectorModalProps) {
  const { isFa } = useI18n();
  const [newClassName, setNewClassName] = useState('');
  const [newClassSubclass, setNewClassSubclass] = useState('');
  const [newClassLevel, setNewClassLevel] = useState('1');
  const [newClassHitDie, setNewClassHitDie] = useState('d8');

  function getTitle(): string {
    switch (target.type) {
      case 'ability': {
        const def = ABILITY_DEFINITIONS.find((a) => a.key === target.key)!;
        return isFa ? ABILITY_FA[target.key].label : def.label;
      }
      case 'save': {
        const def = ABILITY_DEFINITIONS.find((a) => a.key === target.key)!;
        return isFa ? `پرتاب نجات ${ABILITY_FA[target.key].label}` : `${def.label} Saving Throw`;
      }
      case 'skill': {
        const def = SKILL_DEFINITIONS.find((s) => s.id === target.id)!;
        return isFa ? SKILL_FA[target.id] : def.name;
      }
      case 'ac':
        return isFa ? 'کلاس زره (AC)' : 'Armor Class (AC)';
      case 'initiative':
        return isFa ? 'ابتکار عمل (Initiative)' : 'Initiative';
      case 'speed':
        return isFa ? 'سرعت حرکت' : 'Movement Speeds';
      case 'hp_max':
        return isFa ? 'حداکثر جان (Max HP)' : 'Maximum Hit Points';
      case 'proficiency':
        return isFa ? 'پاداش تبحر (Proficiency)' : 'Proficiency Bonus';
      case 'spell_dc':
        return isFa ? 'درجه سختی جادو (Spell Save DC)' : 'Spell Save DC';
      case 'spell_attack':
        return isFa ? 'پاداش حمله جادویی' : 'Spell Attack Modifier';
      case 'passive_perception':
        return isFa ? 'ادراک غیرفعال' : 'Passive Perception';
      case 'passive_investigation':
        return isFa ? 'بررسی غیرفعال' : 'Passive Investigation';
      case 'passive_insight':
        return isFa ? 'بصیرت غیرفعال' : 'Passive Insight';
      case 'classes_level':
        return isFa ? 'سطح و کلاس‌ها' : 'Level, Classes & Progression';
      case 'defenses':
        return isFa ? 'مقاومت‌ها، ضعف‌ها و مصونیت‌ها' : 'Resistances, Vulnerabilities & Immunities';
      case 'identity_quick':
        return isFa ? 'هویت، نژاد و پیشینه' : 'Identity, Race, Background & XP';
    }
  }

  function renderOverrideControls(
    bonusValue: number,
    overrideValue: number | null,
    onBonusChange: (val: number) => void,
    onOverrideChange: (val: number | null) => void,
    disabled = false,
  ) {
    if (!canEdit) return null;
    const isOverridden = overrideValue !== null && Number.isFinite(overrideValue);
    return (
      <div className="rounded-xl bg-black/45 border border-violet-400/30 p-3 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-display font-bold uppercase tracking-wider text-violet-200 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5" />
            {isFa ? 'تنظیم و بازنویسی دستی' : 'Modifier & Manual Override'}
          </span>
          {isOverridden && !disabled && (
            <button
              type="button"
              onClick={() => onOverrideChange(null)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold transition"
            >
              <RotateCcw className="w-3 h-3" />
              {isFa ? 'بازگشت به خودکار' : 'Reset to Calculated'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-zinc-300">
            {isFa ? 'پاداش اضافی (+/-)' : 'Additional Modifier (+/-)'}
            <input
              type="number"
              disabled={disabled}
              value={bonusValue}
              onChange={(e) => onBonusChange(Math.trunc(Number(e.target.value) || 0))}
              className="rounded-lg bg-black/60 border border-amber-500/25 px-3 py-2 font-mono-num text-sm text-amber-100 disabled:opacity-50"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-violet-300">
            {isFa ? 'بازنویسی کامل (خالی = خودکار)' : 'Manual Override (blank = Auto)'}
            <input
              type="number"
              disabled={disabled || !canEditOverrides}
              placeholder={isFa ? 'خودکار' : 'Auto'}
              value={overrideValue ?? ''}
              onChange={(e) =>
                onOverrideChange(
                  e.target.value === '' ? null : Math.trunc(Number(e.target.value)),
                )
              }
              className="rounded-lg bg-black/60 border border-violet-400/40 px-3 py-2 font-mono-num text-sm text-violet-100 disabled:opacity-50"
            />
          </label>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#0e1017] border border-amber-400/40 p-4 sm:p-5 shadow-2xl flex flex-col gap-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-amber-500/20 pb-3">
          <h3 className="font-display text-base sm:text-lg font-bold text-amber-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            {getTitle()}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-black/60 text-zinc-300 hover:text-white min-w-[36px] min-h-[36px] flex items-center justify-center"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {target.type === 'ability' && (() => {
          const entry = sheet.abilities[target.key];
          const comp = computed.abilities[target.key];
          return (
            <>
              <BreakdownList stat={comp} isFa={isFa} />
              {canEdit && canEditAbilities && (
                <div className="rounded-xl bg-black/45 border border-amber-500/20 p-3 flex flex-col gap-2">
                  <label className="flex flex-col gap-1 text-xs text-zinc-300">
                    {isFa ? 'امتیاز پایه' : 'Base Ability Score'}
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={entry.base}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(40, Math.trunc(Number(e.target.value) || 10)));
                        onUpdateSheet(
                          (prev) => ({
                            ...prev,
                            abilities: {
                              ...prev.abilities,
                              [target.key]: { ...prev.abilities[target.key], base: val },
                            },
                          }),
                          `Updated ${target.key.toUpperCase()} base score to ${val}`,
                        );
                      }}
                      className="rounded-lg bg-black/60 border border-amber-500/30 px-3 py-2 font-mono-num text-base font-bold text-amber-100"
                    />
                  </label>
                </div>
              )}
              {renderOverrideControls(
                entry.bonus,
                entry.override,
                (val) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      abilities: {
                        ...prev.abilities,
                        [target.key]: { ...prev.abilities[target.key], bonus: val },
                      },
                    }),
                    `Updated ${target.key.toUpperCase()} bonus`,
                  ),
                (val) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      abilities: {
                        ...prev.abilities,
                        [target.key]: { ...prev.abilities[target.key], override: val },
                      },
                    }),
                    val === null
                      ? `Reset ${target.key.toUpperCase()} override`
                      : `Set ${target.key.toUpperCase()} override to ${val}`,
                    true,
                  ),
                !canEditAbilities,
              )}
            </>
          );
        })()}

        {target.type === 'save' && (() => {
          const save = sheet.savingThrows[target.key];
          const comp = computed.savingThrows[target.key];
          return (
            <>
              <BreakdownList stat={comp} isFa={isFa} />
              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSheet(
                      (prev) => ({
                        ...prev,
                        savingThrows: {
                          ...prev.savingThrows,
                          [target.key]: {
                            ...prev.savingThrows[target.key],
                            proficient: !prev.savingThrows[target.key].proficient,
                          },
                        },
                      }),
                      `Toggled ${target.key.toUpperCase()} save proficiency`,
                      true,
                    )
                  }
                  className={`w-full py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between transition ${
                    save.proficient
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-black/45 border-zinc-700 text-zinc-300'
                  }`}
                >
                  <span>{isFa ? 'تبحر در پرتاب نجات' : 'Saving Throw Proficiency'}</span>
                  <span>{save.proficient ? (isFa ? 'فعال' : 'Proficient') : (isFa ? 'غیرفعال' : 'Not Proficient')}</span>
                </button>
              )}
              {renderOverrideControls(
                save.bonus,
                save.override,
                (val) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      savingThrows: {
                        ...prev.savingThrows,
                        [target.key]: { ...prev.savingThrows[target.key], bonus: val },
                      },
                    }),
                    `Updated ${target.key.toUpperCase()} save bonus`,
                  ),
                (val) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      savingThrows: {
                        ...prev.savingThrows,
                        [target.key]: { ...prev.savingThrows[target.key], override: val },
                      },
                    }),
                    `Updated ${target.key.toUpperCase()} save override`,
                    true,
                  ),
              )}
            </>
          );
        })()}

        {target.type === 'skill' && (() => {
          const sk = sheet.skills[target.id];
          const comp = computed.skills[target.id];
          const tiers: ProficiencyTier[] = ['none', 'half', 'proficient', 'expertise'];
          return (
            <>
              <BreakdownList stat={comp} isFa={isFa} />
              {canEdit && (
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs text-zinc-400">
                    {isFa ? 'سطح تبحر' : 'Proficiency Level'}
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {tiers.map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() =>
                          onUpdateSheet(
                            (prev) => ({
                              ...prev,
                              skills: {
                                ...prev.skills,
                                [target.id]: { ...prev.skills[target.id], proficiency: tier },
                              },
                            }),
                            `Set ${comp.name} proficiency to ${tier}`,
                            true,
                          )
                        }
                        className={`py-2 px-2 rounded-lg border text-xs font-semibold capitalize transition ${
                          sk.proficiency === tier
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                            : 'bg-black/45 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {isFa ? PROFICIENCY_TIER_FA[tier] : tier}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {renderOverrideControls(
                sk.bonus,
                sk.override,
                (val) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      skills: {
                        ...prev.skills,
                        [target.id]: { ...prev.skills[target.id], bonus: val },
                      },
                    }),
                    `Updated ${comp.name} bonus`,
                  ),
                (val) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      skills: {
                        ...prev.skills,
                        [target.id]: { ...prev.skills[target.id], override: val },
                      },
                    }),
                    `Updated ${comp.name} override`,
                    true,
                  ),
              )}
            </>
          );
        })()}

        {target.type === 'ac' && (
          <>
            <BreakdownList stat={computed.ac} isFa={isFa} />
            {canEdit && (
              <label className="flex flex-col gap-1 text-xs text-zinc-300">
                {isFa ? 'زره مجهز / منبع زره' : 'Equipped Armor / AC Source'}
                <input
                  type="text"
                  value={sheet.combat.equippedArmor ?? ''}
                  onChange={(e) =>
                    onUpdateSheet(
                      (prev) => ({
                        ...prev,
                        combat: { ...prev.combat, equippedArmor: e.target.value },
                      }),
                      'Updated equipped armor label',
                    )
                  }
                  className="rounded-lg bg-black/60 border border-amber-500/25 px-3 py-2 text-sm text-zinc-100"
                />
              </label>
            )}
            {renderOverrideControls(
              sheet.combat.acBonus,
              sheet.combat.acOverride,
              (val) =>
                onUpdateSheet(
                  (prev) => ({ ...prev, combat: { ...prev.combat, acBonus: val } }),
                  'Updated AC bonus',
                ),
              (val) =>
                onUpdateSheet(
                  (prev) => ({ ...prev, combat: { ...prev.combat, acOverride: val } }),
                  val === null ? 'Reset AC override' : `Set AC override to ${val}`,
                  true,
                ),
            )}
          </>
        )}

        {target.type === 'initiative' && (
          <>
            <BreakdownList stat={computed.initiative} isFa={isFa} />
            {canEdit && (
              <button
                type="button"
                onClick={() =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      combat: {
                        ...prev.combat,
                        initiativeAdvantage: !prev.combat.initiativeAdvantage,
                      },
                    }),
                    'Toggled initiative advantage',
                    true,
                  )
                }
                className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
                  sheet.combat.initiativeAdvantage
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-black/45 border-zinc-700 text-zinc-300'
                }`}
              >
                <span>{isFa ? 'برتری در ابتکار عمل (Advantage)' : 'Initiative Advantage'}</span>
                <span>{sheet.combat.initiativeAdvantage ? 'ON' : 'OFF'}</span>
              </button>
            )}
            {renderOverrideControls(
              sheet.combat.initiativeBonus,
              sheet.combat.initiativeOverride,
              (val) =>
                onUpdateSheet(
                  (prev) => ({ ...prev, combat: { ...prev.combat, initiativeBonus: val } }),
                  'Updated initiative bonus',
                ),
              (val) =>
                onUpdateSheet(
                  (prev) => ({ ...prev, combat: { ...prev.combat, initiativeOverride: val } }),
                  'Updated initiative override',
                  true,
                ),
            )}
          </>
        )}

        {target.type === 'speed' && (
          <>
            <BreakdownList stat={computed.speed} isFa={isFa} />
            {canEdit && (
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-black/45 border border-amber-500/20 p-3">
                <label className="flex flex-col gap-1 text-xs text-zinc-300">
                  {isFa ? 'پیاده (ft)' : 'Walk (ft)'}
                  <input
                    type="number"
                    min={0}
                    value={sheet.combat.speedWalk}
                    onChange={(e) =>
                      onUpdateSheet(
                        (prev) => ({
                          ...prev,
                          combat: {
                            ...prev.combat,
                            speedWalk: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                          },
                        }),
                        'Updated walk speed',
                      )
                    }
                    className="rounded-lg bg-black/60 border border-amber-500/25 px-3 py-2 font-mono-num text-sm text-amber-100"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-zinc-300">
                  {isFa ? 'پرواز (ft)' : 'Fly (ft)'}
                  <input
                    type="number"
                    min={0}
                    value={sheet.combat.speedFly ?? 0}
                    onChange={(e) =>
                      onUpdateSheet(
                        (prev) => ({
                          ...prev,
                          combat: {
                            ...prev.combat,
                            speedFly: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                          },
                        }),
                        'Updated fly speed',
                      )
                    }
                    className="rounded-lg bg-black/60 border border-amber-500/25 px-3 py-2 font-mono-num text-sm text-amber-100"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-zinc-300">
                  {isFa ? 'صعود (ft)' : 'Climb (ft)'}
                  <input
                    type="number"
                    min={0}
                    value={sheet.combat.speedClimb ?? 0}
                    onChange={(e) =>
                      onUpdateSheet(
                        (prev) => ({
                          ...prev,
                          combat: {
                            ...prev.combat,
                            speedClimb: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                          },
                        }),
                        'Updated climb speed',
                      )
                    }
                    className="rounded-lg bg-black/60 border border-amber-500/25 px-3 py-2 font-mono-num text-sm text-amber-100"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-zinc-300">
                  {isFa ? 'شنا (ft)' : 'Swim (ft)'}
                  <input
                    type="number"
                    min={0}
                    value={sheet.combat.speedSwim ?? 0}
                    onChange={(e) =>
                      onUpdateSheet(
                        (prev) => ({
                          ...prev,
                          combat: {
                            ...prev.combat,
                            speedSwim: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                          },
                        }),
                        'Updated swim speed',
                      )
                    }
                    className="rounded-lg bg-black/60 border border-amber-500/25 px-3 py-2 font-mono-num text-sm text-amber-100"
                  />
                </label>
              </div>
            )}
            {renderOverrideControls(
              0,
              sheet.combat.speedOverride,
              () => {},
              (val) =>
                onUpdateSheet(
                  (prev) => ({ ...prev, combat: { ...prev.combat, speedOverride: val } }),
                  'Updated walk speed override',
                  true,
                ),
            )}
          </>
        )}

        {target.type === 'hp_max' && (
          <>
            <BreakdownList stat={computed.hpMax} isFa={isFa} />
            {canEdit && (
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-black/45 border border-amber-500/20 p-3">
                <label className="flex flex-col gap-1 text-xs text-zinc-300">
                  {isFa ? 'حداکثر جان پایه' : 'Base Max HP'}
                  <input
                    type="number"
                    min={1}
                    value={sheet.combat.hpMaxBase}
                    onChange={(e) =>
                      onUpdateSheet(
                        (prev) => ({
                          ...prev,
                          combat: {
                            ...prev.combat,
                            hpMaxBase: Math.max(1, Math.trunc(Number(e.target.value) || 1)),
                          },
                        }),
                        'Updated Base Max HP',
                      )
                    }
                    className="rounded-lg bg-black/60 border border-amber-500/25 px-3 py-2 font-mono-num text-sm text-emerald-200"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs text-zinc-300">
                  {isFa ? 'تاس جان (Hit Dice)' : 'Hit Dice'}
                  <input
                    type="text"
                    value={sheet.combat.hitDice}
                    onChange={(e) =>
                      onUpdateSheet(
                        (prev) => ({
                          ...prev,
                          combat: { ...prev.combat, hitDice: e.target.value },
                        }),
                        'Updated Hit Dice',
                      )
                    }
                    className="rounded-lg bg-black/60 border border-amber-500/25 px-3 py-2 font-mono-num text-sm text-amber-100"
                  />
                </label>
              </div>
            )}
            {renderOverrideControls(
              sheet.combat.hpMaxBonus,
              sheet.combat.hpMaxOverride,
              (val) =>
                onUpdateSheet(
                  (prev) => ({ ...prev, combat: { ...prev.combat, hpMaxBonus: val } }),
                  'Updated Max HP bonus',
                ),
              (val) =>
                onUpdateSheet(
                  (prev) => ({ ...prev, combat: { ...prev.combat, hpMaxOverride: val } }),
                  'Updated Max HP override',
                  true,
                ),
            )}
          </>
        )}

        {target.type === 'proficiency' && (
          <>
            <BreakdownList stat={computed.proficiencyBonus} isFa={isFa} />
            {renderOverrideControls(
              0,
              sheet.combat.proficiencyOverride,
              () => {},
              (val) =>
                onUpdateSheet(
                  (prev) => ({ ...prev, combat: { ...prev.combat, proficiencyOverride: val } }),
                  'Updated proficiency override',
                  true,
                ),
            )}
          </>
        )}

        {(target.type === 'spell_dc' || target.type === 'spell_attack') && (
          <>
            <BreakdownList
              stat={target.type === 'spell_dc' ? computed.spellSaveDc : computed.spellAttack}
              isFa={isFa}
            />
            {canEdit && (
              <label className="flex flex-col gap-1 text-xs text-zinc-300">
                {isFa ? 'توانایی اصلی جادوگری' : 'Primary Spellcasting Ability'}
                <select
                  value={sheet.spellcasting.ability}
                  onChange={(e) =>
                    onUpdateSheet(
                      (prev) => ({
                        ...prev,
                        spellcasting: {
                          ...prev.spellcasting,
                          enabled: true,
                          ability: e.target.value as AbilityKey,
                        },
                      }),
                      'Changed spellcasting ability',
                      true,
                    )
                  }
                  className="rounded-lg bg-black/60 border border-violet-400/35 px-3 py-2 text-sm text-violet-100"
                >
                  {ABILITY_DEFINITIONS.map((a) => (
                    <option key={a.key} value={a.key}>
                      {isFa ? ABILITY_FA[a.key].label : a.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {target.type === 'spell_dc'
              ? renderOverrideControls(
                  sheet.spellcasting.saveDcBonus,
                  sheet.spellcasting.saveDcOverride,
                  (val) =>
                    onUpdateSheet(
                      (prev) => ({
                        ...prev,
                        spellcasting: { ...prev.spellcasting, saveDcBonus: val },
                      }),
                      'Updated Spell Save DC bonus',
                    ),
                  (val) =>
                    onUpdateSheet(
                      (prev) => ({
                        ...prev,
                        spellcasting: { ...prev.spellcasting, saveDcOverride: val },
                      }),
                      'Updated Spell Save DC override',
                      true,
                    ),
                )
              : renderOverrideControls(
                  sheet.spellcasting.attackBonus,
                  sheet.spellcasting.attackOverride,
                  (val) =>
                    onUpdateSheet(
                      (prev) => ({
                        ...prev,
                        spellcasting: { ...prev.spellcasting, attackBonus: val },
                      }),
                      'Updated Spell Attack bonus',
                    ),
                  (val) =>
                    onUpdateSheet(
                      (prev) => ({
                        ...prev,
                        spellcasting: { ...prev.spellcasting, attackOverride: val },
                      }),
                      'Updated Spell Attack override',
                      true,
                    ),
                )}
          </>
        )}

        {(target.type === 'passive_perception' ||
          target.type === 'passive_investigation' ||
          target.type === 'passive_insight') && (() => {
          const stat =
            target.type === 'passive_perception'
              ? computed.passiveStats.perception
              : target.type === 'passive_investigation'
                ? computed.passiveStats.investigation
                : computed.passiveStats.insight;
          const ovrVal =
            target.type === 'passive_perception'
              ? sheet.combat.passivePerceptionOverride ?? null
              : target.type === 'passive_investigation'
                ? sheet.combat.passiveInvestigationOverride ?? null
                : sheet.combat.passiveInsightOverride ?? null;
          return (
            <>
              <BreakdownList stat={stat} isFa={isFa} />
              {renderOverrideControls(
                0,
                ovrVal,
                () => {},
                (val) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      combat: {
                        ...prev.combat,
                        ...(target.type === 'passive_perception'
                          ? { passivePerceptionOverride: val }
                          : target.type === 'passive_investigation'
                            ? { passiveInvestigationOverride: val }
                            : { passiveInsightOverride: val }),
                      },
                    }),
                    `Updated ${getTitle()} override`,
                    true,
                  ),
              )}
            </>
          );
        })()}

        {target.type === 'classes_level' && (
          <div className="flex flex-col gap-3">
            <div className="text-xs text-zinc-400">
              {isFa
                ? 'تغییر سطح کلاس‌ها به طور خودکار سطح کل، پاداش تبحر، تاس جان و سهمیه‌های جادو را به‌روزرسانی می‌کند.'
                : 'Updating class levels automatically recalculates total level, proficiency bonus, hit dice, and spell slot progression.'}
            </div>
            <div className="flex flex-col gap-2">
              {sheet.identity.classes.map((cls, idx) => (
                <div
                  key={cls.id}
                  className="rounded-xl bg-black/45 border border-amber-500/20 p-3 flex flex-col gap-2"
                >
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      disabled={!canEdit || !canEditLevels}
                      value={cls.name}
                      onChange={(e) => {
                        const next = sheet.identity.classes.map((c, i) =>
                          i === idx ? { ...c, name: e.target.value } : c,
                        );
                        onUpdateSheet(
                          (prev) => reconcileClassProgression(prev, next),
                          `Updated class name to ${e.target.value}`,
                        );
                      }}
                      className="col-span-5 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-amber-100 disabled:opacity-50"
                      placeholder="Class"
                    />
                    <input
                      type="text"
                      disabled={!canEdit || !canEditLevels}
                      value={cls.subclass}
                      onChange={(e) => {
                        const next = sheet.identity.classes.map((c, i) =>
                          i === idx ? { ...c, subclass: e.target.value } : c,
                        );
                        onUpdateSheet(
                          (prev) => reconcileClassProgression(prev, next, { updateSlots: false }),
                          `Updated subclass to ${e.target.value}`,
                        );
                      }}
                      className="col-span-4 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100 disabled:opacity-50"
                      placeholder="Subclass"
                    />
                    <input
                      type="number"
                      min={1}
                      max={20}
                      disabled={!canEdit || !canEditLevels}
                      value={cls.level}
                      onChange={(e) => {
                        const lvl = Math.max(1, Math.min(20, Math.trunc(Number(e.target.value) || 1)));
                        const next = sheet.identity.classes.map((c, i) =>
                          i === idx ? { ...c, level: lvl } : c,
                        );
                        onUpdateSheet(
                          (prev) => reconcileClassProgression(prev, next),
                          `Changed ${cls.name} level to ${lvl}`,
                          true,
                        );
                      }}
                      className="col-span-3 rounded-lg bg-black/60 border border-amber-500/25 px-2 py-1.5 font-mono-num text-xs font-bold text-amber-200 text-center disabled:opacity-50"
                    />
                  </div>
                </div>
              ))}
            </div>

            {canEdit && canEditLevels && (
              <div className="rounded-xl bg-black/40 border border-emerald-500/25 p-3 flex flex-col gap-2">
                <span className="text-xs font-semibold text-emerald-300">
                  {isFa ? 'افزودن کلاس جدید (Multiclass)' : 'Add Multiclass'}
                </span>
                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    placeholder="Class"
                    className="col-span-4 rounded-lg bg-black/60 border border-zinc-700 px-2 py-1.5 text-xs text-zinc-100"
                  />
                  <input
                    type="text"
                    value={newClassSubclass}
                    onChange={(e) => setNewClassSubclass(e.target.value)}
                    placeholder="Subclass"
                    className="col-span-4 rounded-lg bg-black/60 border border-zinc-700 px-2 py-1.5 text-xs text-zinc-100"
                  />
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={newClassLevel}
                    onChange={(e) => setNewClassLevel(e.target.value)}
                    className="col-span-2 rounded-lg bg-black/60 border border-zinc-700 px-2 py-1.5 text-xs font-mono-num text-amber-100"
                  />
                  <select
                    value={newClassHitDie}
                    onChange={(e) => setNewClassHitDie(e.target.value)}
                    className="col-span-2 rounded-lg bg-black/75 border border-zinc-700 px-1 py-1.5 text-xs text-zinc-100"
                  >
                    <option value="d6">d6</option>
                    <option value="d8">d8</option>
                    <option value="d10">d10</option>
                    <option value="d12">d12</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!newClassName.trim()) return;
                    const added: ClassAllocation = {
                      id: `cls-${crypto.randomUUID().slice(0, 8)}`,
                      name: newClassName.trim(),
                      subclass: newClassSubclass.trim(),
                      level: Math.max(1, Math.min(20, Math.trunc(Number(newClassLevel) || 1))),
                      hitDie: newClassHitDie,
                    };
                    onUpdateSheet(
                      (prev) => reconcileClassProgression(prev, [...prev.identity.classes, added]),
                      `Added class ${added.name} ${added.level}`,
                      true,
                    );
                    setNewClassName('');
                    setNewClassSubclass('');
                    setNewClassLevel('1');
                  }}
                  className="self-end px-3 py-1.5 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/45 border border-emerald-400/45 text-emerald-100 text-xs font-semibold"
                >
                  {isFa ? 'افزودن کلاس' : 'Add Class'}
                </button>
              </div>
            )}
          </div>
        )}

        {target.type === 'defenses' && (
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-xs text-zinc-300">
              <span className="flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-emerald-300" />
                {isFa ? 'مقاومت‌ها (Damage Resistances)' : 'Damage Resistances'}
              </span>
              <input
                type="text"
                disabled={!canEdit}
                value={sheet.combat.resistances ?? ''}
                placeholder="e.g. Fire, Necrotic"
                onChange={(e) =>
                  onUpdateSheet(
                    (prev) => ({ ...prev, combat: { ...prev.combat, resistances: e.target.value } }),
                    'Updated damage resistances',
                  )
                }
                className="rounded-lg bg-black/60 border border-amber-500/25 px-3 py-2 text-sm text-zinc-100 disabled:opacity-50"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-300">
              {isFa ? 'آسیب‌پذیری‌ها (Vulnerabilities)' : 'Damage Vulnerabilities'}
              <input
                type="text"
                disabled={!canEdit}
                value={sheet.combat.damageVulnerabilities ?? ''}
                placeholder="e.g. Radiant"
                onChange={(e) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      combat: { ...prev.combat, damageVulnerabilities: e.target.value },
                    }),
                    'Updated damage vulnerabilities',
                  )
                }
                className="rounded-lg bg-black/60 border border-rose-500/25 px-3 py-2 text-sm text-zinc-100 disabled:opacity-50"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-300">
              {isFa ? 'مصونیت‌ها (Damage Immunities)' : 'Damage Immunities'}
              <input
                type="text"
                disabled={!canEdit}
                value={sheet.combat.damageImmunities ?? ''}
                placeholder="e.g. Poison, Disease"
                onChange={(e) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      combat: { ...prev.combat, damageImmunities: e.target.value },
                    }),
                    'Updated damage immunities',
                  )
                }
                className="rounded-lg bg-black/60 border border-violet-500/25 px-3 py-2 text-sm text-zinc-100 disabled:opacity-50"
              />
            </label>
          </div>
        )}

        {target.type === 'identity_quick' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs text-zinc-300">
              {isFa ? 'نژاد / گونه' : 'Race / Species'}
              <input
                type="text"
                disabled={!canEdit}
                value={sheet.identity.race}
                onChange={(e) =>
                  onUpdateSheet(
                    (prev) => ({ ...prev, identity: { ...prev.identity, race: e.target.value } }),
                    'Updated race',
                  )
                }
                className="rounded-lg bg-black/60 border border-amber-500/25 px-3 py-2 text-sm text-zinc-100 disabled:opacity-50"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-300">
              {isFa ? 'پیشینه (Background)' : 'Background'}
              <input
                type="text"
                disabled={!canEdit}
                value={sheet.identity.background}
                onChange={(e) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      identity: { ...prev.identity, background: e.target.value },
                    }),
                    'Updated background',
                  )
                }
                className="rounded-lg bg-black/60 border border-amber-500/25 px-3 py-2 text-sm text-zinc-100 disabled:opacity-50"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-300">
              {isFa ? 'تجربه (XP)' : 'Experience Points (XP)'}
              <input
                type="number"
                min={0}
                disabled={!canEdit}
                value={sheet.identity.experience}
                onChange={(e) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      identity: {
                        ...prev.identity,
                        experience: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                      },
                    }),
                    'Updated XP',
                  )
                }
                className="rounded-lg bg-black/60 border border-amber-500/25 px-3 py-2 font-mono-num text-sm text-amber-100 disabled:opacity-50"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-300">
              {isFa ? 'تاس جان (Hit Dice)' : 'Hit Dice'}
              <input
                type="text"
                disabled={!canEdit}
                value={sheet.combat.hitDice}
                onChange={(e) =>
                  onUpdateSheet(
                    (prev) => ({ ...prev, combat: { ...prev.combat, hitDice: e.target.value } }),
                    'Updated Hit Dice',
                  )
                }
                className="rounded-lg bg-black/60 border border-amber-500/25 px-3 py-2 font-mono-num text-sm text-amber-100 disabled:opacity-50"
              />
            </label>
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs transition"
          >
            <Check className="w-3.5 h-3.5" />
            {isFa ? 'بستن' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
