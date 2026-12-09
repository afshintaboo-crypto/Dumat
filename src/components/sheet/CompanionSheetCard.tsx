import { useState } from 'react';
import {
  Dices,
  Edit3,
  Eye,
  Flame,
  HeartPulse,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Wind,
  Zap,
} from 'lucide-react';
import {
  ABILITY_DEFINITIONS,
  STANDARD_CONDITIONS,
  applyDamageOrHealToCompanion,
  formatSigned,
} from '../../engine/rulesEngine';
import { rollDiceExpression } from '../../engine/dice';
import type {
  CharacterSheet,
  CompanionActionEntry,
  CompanionCreature,
} from '../../types/codex';
import { CompanionEditorPanel } from './CompanionEditorPanel';
import {
  ABILITY_FA,
  COMPANION_KIND_FA,
  translateCondition,
  translateDamageType,
  translateShortField,
  translateSkillKey,
} from '../../i18n/dndTerms';
import { useI18n } from '../../i18n/I18nContext';

interface CompanionSheetCardProps {
  companion: CompanionCreature;
  sheetFa?: Record<string, { n: string; d?: string }>;
  ownerName: string;
  isDm: boolean;
  statCardUrl: string | null;
  onUpdateCompanion: (
    updater: (c: CompanionCreature) => CompanionCreature,
    summary: string,
    immediate?: boolean,
  ) => void;
  onUpdateOwnerSheet: (
    updater: (prev: CharacterSheet) => CharacterSheet,
    summary: string,
    immediate?: boolean,
  ) => void;
  onDeleteCompanion: () => void;
  onRollD20: (label: string, modifier: number) => Promise<void>;
  onRollExpression: (expression: string, label: string) => Promise<void>;
  onOpenLightbox: (title: string, url: string) => void;
}

export function CompanionSheetCard({
  companion,
  sheetFa,
  ownerName,
  isDm,
  statCardUrl,
  onUpdateCompanion,
  onUpdateOwnerSheet,
  onDeleteCompanion,
  onRollD20,
  onRollExpression,
  onOpenLightbox,
}: CompanionSheetCardProps) {
  const { lang, isFa, t, trEntry } = useI18n();
  const [editing, setEditing] = useState(false);
  const [hpDelta, setHpDelta] = useState('5');
  const [customCond, setCustomCond] = useState('');
  const [chargingActive, setChargingActive] = useState(false);

  const trCompMeta = trEntry(sheetFa, `comp:${companion.id}:meta`, companion.name, companion.subtitle ?? '');
  const compDisplayName = trCompMeta.name;
  const metaParts = isFa && sheetFa?.[`comp:${companion.id}:meta`]?.d
    ? sheetFa[`comp:${companion.id}:meta`].d!.split('|').map((s) => s.trim())
    : [];
  const faSubtitle = metaParts[0] || '';
  const faType = metaParts[1] || '';
  const faLangs = metaParts[2] || '';

  if (isDm && editing) {
    return (
      <CompanionEditorPanel
        companion={companion}
        onCancel={() => setEditing(false)}
        onSave={(updated) => {
          onUpdateCompanion(() => updated, `DM updated companion: ${updated.name}`, true);
          setEditing(false);
        }}
      />
    );
  }

  const hpPct =
    companion.hpMax > 0
      ? Math.max(0, Math.min(100, Math.round((companion.hpCurrent / companion.hpMax) * 100)))
      : 0;
  const conditions = companion.conditions ?? [];
  const traits = companion.traits ?? [];
  const actions = companion.actions ?? [];
  const bonusActions = companion.bonusActions ?? [];
  const reactions = companion.reactions ?? [];
  const hasFullBlock = Boolean(companion.abilities || actions.length > 0 || traits.length > 0);

  async function handleRollRecharge(
    group: 'actions' | 'bonusActions' | 'reactions',
    act: CompanionActionEntry,
  ) {
    if (!act.recharge) return;
    const outcome = rollDiceExpression(act.recharge.die || '1d6', 'normal');
    await onRollExpression(
      act.recharge.die || '1d6',
      `${companion.name}: ${act.name} Recharge (${act.recharge.success.join('–')})`,
    );
    const recharged = act.recharge.success.includes(outcome.total);
    onUpdateCompanion(
      (c) => ({
        ...c,
        [group]: (c[group] ?? []).map((item) =>
          item.id === act.id ? { ...item, rechargeAvailable: recharged } : item,
        ),
      }),
      recharged
        ? `${companion.name} recharged ${act.name} (rolled ${outcome.total})`
        : `${companion.name} failed recharge for ${act.name} (rolled ${outcome.total})`,
      true,
    );
  }

  async function handleGrantSerenTempHp(act: CompanionActionEntry) {
    const formula = act.serenSpecial?.temporaryHpFormula || '2d6';
    const trAct = trEntry(sheetFa, `comp:${act.id}`, act.name, act.text);
    const confirmed = window.confirm(
      t('confirmTempHp', {
        owner: ownerName,
        comp: compDisplayName,
        action: trAct.name,
        dice: formula,
      }),
    );
    if (!confirmed) return;

    const outcome = rollDiceExpression(formula, 'normal');
    await onRollExpression(formula, `${compDisplayName}: ${trAct.name} → ${ownerName}`);
    onUpdateOwnerSheet(
      (prev) => ({
        ...prev,
        combat: {
          ...prev.combat,
          hpTemp: Math.max(prev.combat.hpTemp, outcome.total),
        },
      }),
      `${companion.name} granted ${ownerName} ${outcome.total} Temp HP via ${act.name}`,
      true,
    );
  }

  function findAttackByName(name: string | null | undefined): CompanionActionEntry | undefined {
    if (!name) return undefined;
    return actions.find((a) => a.name.toLowerCase() === name.toLowerCase());
  }

  function renderActionList(
    group: 'actions' | 'bonusActions' | 'reactions',
    title: string,
    items: CompanionActionEntry[],
    badgeClass: string,
  ) {
    if (items.length === 0) return null;
    return (
      <div className="flex flex-col gap-2">
        <h5 className="font-display text-xs font-bold uppercase tracking-wider text-amber-200">
          {title}
        </h5>
        {items.map((act) => {
          const trAct = trEntry(sheetFa, `comp:${act.id}`, act.name, act.text);
          const isMultiattack = Boolean(act.attackCount && act.attackName);
          const linkedAttack = isMultiattack
            ? findAttackByName(act.attackName)
            : act.targetConstraint
              ? findAttackByName('Fey Bite')
              : undefined;
          const trLinked = linkedAttack
            ? trEntry(sheetFa, `comp:${linkedAttack.id}`, linkedAttack.name, linkedAttack.text)
            : null;
          const rechargeLabel = act.recharge
            ? act.recharge.success.length === 1
              ? isFa
                ? `بازشارژ ${act.recharge.success[0]}`
                : `Recharge ${act.recharge.success[0]}`
              : isFa
                ? `بازشارژ ${act.recharge.success[0]}–${act.recharge.success[act.recharge.success.length - 1]}`
                : `Recharge ${act.recharge.success[0]}–${act.recharge.success[act.recharge.success.length - 1]}`
            : null;
          const available = act.rechargeAvailable !== false;
          const dmgTypeLabel = translateDamageType(act.damageType ?? '', lang);

          return (
            <div
              key={act.id}
              className="rounded-xl bg-black/45 border border-emerald-500/20 p-3 flex flex-col gap-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-sm text-amber-100">{trAct.name}</span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase border ${badgeClass}`}>
                    {group === 'actions'
                      ? isFa
                        ? 'کنش'
                        : 'Action'
                      : group === 'bonusActions'
                        ? isFa
                          ? 'کنش فرعی'
                          : 'Bonus Action'
                        : isFa
                          ? 'واکنش'
                          : 'Reaction'}
                  </span>
                  {act.automationStatus === 'requires_dm_review' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-500/20 border border-violet-400/50 text-violet-200 text-[10px] font-semibold">
                      {t('dmRulingReroll')}
                    </span>
                  )}
                  {rechargeLabel && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateCompanion(
                          (c) => ({
                            ...c,
                            [group]: (c[group] ?? []).map((item) =>
                              item.id === act.id
                                ? { ...item, rechargeAvailable: !available }
                                : item,
                            ),
                          }),
                          `Toggled ${companion.name} ${act.name} recharge`,
                          true,
                        )
                      }
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition ${
                        available
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                          : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                      }`}
                    >
                      {rechargeLabel}: {available ? t('ready') : t('expended')}
                    </button>
                  )}
                </div>

                {/* Action Roll Controls */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {typeof act.attackBonus === 'number' && (
                    <button
                      type="button"
                      onClick={() =>
                        void onRollD20(`${compDisplayName}: ${trAct.name}`, act.attackBonus!)
                      }
                      className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-100 text-xs font-bold transition"
                    >
                      <Dices className="w-3.5 h-3.5" /> {t('hitBtn')}{' '}
                      <span className="font-mono-num">{formatSigned(act.attackBonus)}</span>
                    </button>
                  )}

                  {act.damageFormula && (
                    <button
                      type="button"
                      onClick={() => {
                        const formula =
                          act.conditionalDamage && chargingActive
                            ? `${act.damageFormula}+${act.conditionalDamage.formula}`
                            : act.damageFormula!;
                        void onRollExpression(
                          formula,
                          `${compDisplayName}: ${trAct.name}${
                            act.conditionalDamage && chargingActive
                              ? isFa
                                ? ' (شارژ!)'
                                : ' (Charging!)'
                              : ''
                          } (${dmgTypeLabel || t('dmgBtn')})`,
                        );
                      }}
                      className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-rose-100 text-xs font-bold transition"
                    >
                      <Flame className="w-3.5 h-3.5" />
                      <span className="font-mono-num">
                        {act.conditionalDamage && chargingActive
                          ? `${act.damageFormula} + ${act.conditionalDamage.formula}`
                          : act.damageFormula}
                      </span>{' '}
                      {dmgTypeLabel}
                    </button>
                  )}

                  {act.extraDamage && (
                    <button
                      type="button"
                      onClick={() =>
                        void onRollExpression(
                          act.extraDamage!.formula,
                          `${compDisplayName}: ${trAct.name} (${translateDamageType(act.extraDamage!.type, lang)})`,
                        )
                      }
                      className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/35 border border-violet-400/50 text-violet-100 text-xs font-bold transition"
                    >
                      <Sparkles className="w-3.5 h-3.5" />{' '}
                      <span className="font-mono-num">+{act.extraDamage.formula}</span>{' '}
                      {translateDamageType(act.extraDamage.type, lang)}
                    </button>
                  )}

                  {act.serenSpecial?.temporaryHpFormula && (
                    <button
                      type="button"
                      onClick={() => void handleGrantSerenTempHp(act)}
                      className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-100 text-xs font-semibold transition"
                    >
                      <HeartPulse className="w-3.5 h-3.5" />{' '}
                      {t('grantTempHpBtn', {
                        owner: ownerName,
                        dice: act.serenSpecial.temporaryHpFormula,
                      })}
                    </button>
                  )}

                  {act.recharge && (
                    <button
                      type="button"
                      onClick={() => void handleRollRecharge(group, act)}
                      className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/35 border border-violet-400/45 text-violet-100 text-[11px] font-semibold transition"
                    >
                      <RefreshCw className="w-3 h-3" /> {t('rollDie', { die: act.recharge.die })}
                    </button>
                  )}
                </div>
              </div>

              {/* Hunty Charging Toggle */}
              {act.conditionalDamage && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-950/30 border border-amber-500/30 px-2.5 py-2 text-xs">
                  <label className="flex items-center gap-2 text-amber-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={chargingActive}
                      onChange={(e) => setChargingActive(e.target.checked)}
                    />
                    <span>
                      {t('chargingToggle', {
                        dist: act.conditionalDamage.minimumStraightMovementFt ?? 20,
                        size: translateShortField(
                          act.conditionalDamage.maximumTargetSize ?? 'Huge',
                          lang,
                        ),
                        dice: act.conditionalDamage.formula,
                        type: translateDamageType(act.conditionalDamage.type, lang),
                      })}
                    </span>
                  </label>
                  {chargingActive && act.conditionalDamage.conditionApplied && (
                    <span className="px-2 py-0.5 rounded bg-rose-500/25 border border-rose-400/50 text-rose-100 text-[10px] font-bold uppercase">
                      {t('appliesProneNoSave')}
                    </span>
                  )}
                </div>
              )}

              {/* Multiattack independent resolution */}
              {isMultiattack && linkedAttack && trLinked && typeof linkedAttack.attackBonus === 'number' && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {Array.from({ length: act.attackCount! }).map((_, idx) => (
                    <div
                      key={idx}
                      className="inline-flex items-center gap-1 rounded-lg bg-black/55 border border-amber-500/25 p-1"
                    >
                      <span className="text-[10px] text-zinc-400 px-1.5">
                        #{idx + 1} {trLinked.name}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void onRollD20(
                            `${compDisplayName}: ${trLinked.name} #${idx + 1}`,
                            linkedAttack.attackBonus!,
                          )
                        }
                        className="px-2 py-1 rounded bg-amber-500/25 hover:bg-amber-500/40 text-amber-100 text-[11px] font-mono-num font-bold"
                      >
                        {formatSigned(linkedAttack.attackBonus!)}
                      </button>
                      {linkedAttack.damageFormula && (
                        <button
                          type="button"
                          onClick={() => {
                            const f =
                              linkedAttack.conditionalDamage && chargingActive && idx === 0
                                ? `${linkedAttack.damageFormula}+${linkedAttack.conditionalDamage.formula}`
                                : linkedAttack.damageFormula!;
                            void onRollExpression(
                              f,
                              `${compDisplayName}: ${trLinked.name} #${idx + 1}`,
                            );
                          }}
                          className="px-2 py-1 rounded bg-rose-500/25 hover:bg-rose-500/40 text-rose-100 text-[11px] font-mono-num font-bold"
                        >
                          {linkedAttack.conditionalDamage && chargingActive && idx === 0
                            ? `${linkedAttack.damageFormula}+${linkedAttack.conditionalDamage.formula}`
                            : linkedAttack.damageFormula}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Vanishing Snap linked Fey Bite */}
              {!isMultiattack && linkedAttack && trLinked && typeof linkedAttack.attackBonus === 'number' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      void onRollD20(
                        `${compDisplayName}: ${trAct.name} (${trLinked.name})`,
                        linkedAttack.attackBonus!,
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/45 text-amber-100 text-xs font-bold"
                  >
                    {trLinked.name}{' '}
                    <span className="font-mono-num">{formatSigned(linkedAttack.attackBonus!)}</span>
                  </button>
                  {linkedAttack.damageFormula && (
                    <button
                      type="button"
                      onClick={() =>
                        void onRollExpression(
                          linkedAttack.damageFormula!,
                          `${compDisplayName}: ${trLinked.name}`,
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/45 text-rose-100 text-xs font-bold"
                    >
                      <span className="font-mono-num">{linkedAttack.damageFormula}</span>{' '}
                      {translateDamageType(linkedAttack.damageType ?? '', lang)}
                    </button>
                  )}
                </div>
              )}

              {act.save && (
                <div className="text-[11px] text-violet-200">
                  {isFa ? 'پرتاب نجات:' : 'Save:'}{' '}
                  <span className="font-mono-num">DC {act.save.dc}</span>{' '}
                  {isFa
                    ? ABILITY_FA[act.save.ability]?.label ?? act.save.ability
                    : act.save.ability.toUpperCase()}
                </div>
              )}

              <p className="text-xs text-zinc-300 leading-relaxed">{trAct.desc}</p>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 flex flex-col gap-4 transition ${
        companion.active
          ? 'bg-black/50 border-emerald-500/35 shadow-[0_0_24px_rgba(16,185,129,0.08)]'
          : 'bg-black/35 border-zinc-800 opacity-80'
      }`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-display text-xl font-bold text-amber-100">{compDisplayName}</h4>
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] uppercase font-semibold">
              {isFa ? COMPANION_KIND_FA[companion.kind] : companion.kind}
            </span>
            {companion.challengeRating !== null && companion.challengeRating !== undefined && (
              <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-mono-num font-bold">
                CR {companion.challengeRating}
              </span>
            )}
            {companion.proficiencyBonus !== null && companion.proficiencyBonus !== undefined && (
              <span className="px-2 py-0.5 rounded bg-violet-500/20 border border-violet-400/40 text-violet-200 text-[10px] font-mono-num font-bold">
                PB {formatSigned(companion.proficiencyBonus)}
              </span>
            )}
          </div>
          <p className="font-lore text-sm text-zinc-300 mt-0.5">
            {isFa && faSubtitle
              ? `${faSubtitle} • `
              : companion.subtitle
                ? `${companion.subtitle} • `
                : ''}
            {isFa && faType
              ? [translateShortField(companion.size, 'fa'), faType].filter(Boolean).join(' • ')
              : [
                  translateShortField(companion.size, lang),
                  translateShortField(companion.creatureType, lang),
                  translateShortField(companion.alignment, lang),
                ]
                  .filter(Boolean)
                  .join(' • ')}
            {companion.statBlockName && companion.statBlockName !== companion.name
              ? ` (${companion.statBlockName})`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onUpdateCompanion(
                (c) => ({ ...c, active: !c.active }),
                `${companion.active ? 'Deactivated' : 'Activated'} ${companion.name}`,
                true,
              )
            }
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
              companion.active
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                : 'bg-zinc-900 border-zinc-700 text-zinc-400'
            }`}
          >
            {companion.active ? t('activeInCombat') : t('inactive')}
          </button>

          {statCardUrl && (
            <button
              type="button"
              onClick={() =>
                onOpenLightbox(`${compDisplayName} — ${t('statCardBtn')}`, statCardUrl)
              }
              className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black/50 hover:bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs font-semibold"
            >
              <Eye className="w-3.5 h-3.5" /> {t('statCardBtn')}
            </button>
          )}

          {isDm && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/45 text-violet-100 text-xs font-semibold"
            >
              <Edit3 className="w-3.5 h-3.5" /> {t('dmEdit')}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  isFa ? `حذف همراه ${compDisplayName}؟` : `Remove companion ${companion.name}?`,
                )
              ) {
                onDeleteCompanion();
              }
            }}
            className="min-h-[38px] p-2 rounded-lg text-zinc-500 hover:text-rose-400"
            title={isFa ? 'حذف همراه' : 'Remove companion'}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Combat Vitals */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-3 rounded-xl bg-black/45 border border-amber-500/25 p-3 flex flex-col justify-between">
          <span className="text-[11px] uppercase tracking-wider text-zinc-400 flex items-center gap-1">
            <Shield className="w-3.5 h-3.5 text-amber-300" /> {t('armorClass')}
          </span>
          <div className="font-mono-num text-3xl font-bold text-amber-100 my-1">
            {companion.ac}
          </div>
          {companion.initiative !== null && companion.initiative !== undefined && (
            <button
              type="button"
              onClick={() =>
                void onRollD20(`${compDisplayName}: ${t('initiative')}`, companion.initiative!)
              }
              className="inline-flex items-center gap-1 text-xs text-emerald-300 hover:text-emerald-200 font-semibold"
            >
              <Zap className="w-3.5 h-3.5" /> {t('initiative')}{' '}
              <span className="font-mono-num">{formatSigned(companion.initiative)}</span>
            </button>
          )}
        </div>

        <div className="sm:col-span-6 rounded-xl bg-black/45 border border-emerald-500/25 p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-emerald-300 flex items-center gap-1">
              <HeartPulse className="w-3.5 h-3.5" /> {t('hitPoints')}{' '}
              {companion.hitDice ? (
                <span className="font-mono-num">({companion.hitDice})</span>
              ) : (
                ''
              )}
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-lg font-bold text-amber-100">
                {companion.hpCurrent} / {companion.hpMax}
                {(companion.hpTemp ?? 0) > 0 ? ` (+${companion.hpTemp})` : ''}
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateCompanion(
                    (c) => ({ ...c, hpCurrent: c.hpMax, hpTemp: 0 }),
                    `Restored ${companion.name} to max HP`,
                    true,
                  )
                }
                className="p-1.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-400 hover:text-emerald-300"
                title={isFa ? 'بازیابی کامل جان' : 'Reset to Max HP'}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="h-2 rounded-full bg-black/70 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all"
              style={{ width: `${hpPct}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <input
              type="number"
              min={1}
              value={hpDelta}
              onChange={(e) => setHpDelta(e.target.value)}
              className="w-16 min-h-[38px] rounded-lg bg-black/60 border border-zinc-700 px-2 py-1 text-base sm:text-xs font-mono-num text-amber-100"
            />
            <button
              type="button"
              onClick={() => {
                const amt = Math.max(1, Math.trunc(Number(hpDelta) || 0));
                onUpdateCompanion(
                  (c) => applyDamageOrHealToCompanion(c, 'damage', amt),
                  `${companion.name} took ${amt} damage`,
                  true,
                );
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/45 text-rose-200 font-semibold"
            >
              {t('dmgBtn')}
            </button>
            <button
              type="button"
              onClick={() => {
                const amt = Math.max(1, Math.trunc(Number(hpDelta) || 0));
                onUpdateCompanion(
                  (c) => applyDamageOrHealToCompanion(c, 'heal', amt),
                  `${companion.name} healed ${amt} HP`,
                  true,
                );
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/45 text-emerald-200 font-semibold"
            >
              {t('healBtn')}
            </button>
            <label className="ms-auto flex items-center gap-1.5 text-[11px] text-cyan-200">
              {t('tempHp')}
              <input
                type="number"
                min={0}
                value={companion.hpTemp ?? 0}
                onChange={(e) =>
                  onUpdateCompanion(
                    (c) => ({
                      ...c,
                      hpTemp: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                    }),
                    `Updated ${companion.name} Temp HP`,
                  )
                }
                className="w-16 min-h-[36px] rounded bg-black/60 border border-cyan-400/35 px-2 py-1 text-base sm:text-xs font-mono-num text-cyan-100"
              />
            </label>
          </div>
        </div>

        <div className="sm:col-span-3 rounded-xl bg-black/45 border border-amber-500/25 p-3 flex flex-col justify-between">
          <span className="text-[11px] uppercase tracking-wider text-zinc-400 flex items-center gap-1">
            <Wind className="w-3.5 h-3.5 text-cyan-300" /> {t('speedsSenses')}
          </span>
          <div className="text-xs text-amber-100 my-1">
            {isFa ? 'پیاده' : 'Walk'}{' '}
            <span className="font-mono-num">{companion.speeds?.walk ?? companion.speed}</span>{' '}
            {isFa ? 'فوت' : 'ft'}
          </div>
          <div className="text-[10px] text-zinc-400 space-y-0.5">
            {companion.senses?.darkvisionFt && (
              <div>
                {isFa ? 'دید در تاریکی' : 'Darkvision'} {companion.senses.darkvisionFt}{' '}
                {isFa ? 'فوت' : 'ft'}
              </div>
            )}
            {companion.senses?.blindsightFt && (
              <div>
                {isFa ? 'بینایی کور' : 'Blindsight'} {companion.senses.blindsightFt}{' '}
                {isFa ? 'فوت' : 'ft'}
                {companion.senses.blindsightCondition
                  ? ` (${translateShortField(companion.senses.blindsightCondition, lang)})`
                  : ''}
              </div>
            )}
            {companion.senses?.passivePerception && (
              <div>
                {isFa ? 'ادراک منفعل' : 'Passive Perception'} {companion.senses.passivePerception}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Ability Scores & Saves */}
      {companion.abilities && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {ABILITY_DEFINITIONS.map((ab) => {
            const stat = companion.abilities![ab.key];
            const saveVal = companion.savingThrows?.[ab.key];
            const abShort = isFa ? ABILITY_FA[ab.key].short : ab.short;
            const abLabel = isFa ? ABILITY_FA[ab.key].label : ab.label;
            return (
              <div
                key={ab.key}
                className="rounded-xl bg-black/45 border border-amber-500/20 p-2 text-center flex flex-col gap-1"
              >
                <span className="text-[10px] font-display font-bold uppercase text-amber-200">
                  {abShort}
                </span>
                <button
                  type="button"
                  onClick={() => void onRollD20(`${compDisplayName}: ${abLabel}`, stat.modifier)}
                  className="font-mono-num text-lg font-bold text-amber-100 hover:text-amber-300"
                >
                  {formatSigned(stat.modifier)}
                </button>
                <span className="text-[10px] text-zinc-400">
                  {t('scoreLabel')} <span className="font-mono-num">{stat.score}</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void onRollD20(
                      `${compDisplayName}: ${isFa ? `نجات ${abShort}` : `${ab.short} Save`}`,
                      saveVal !== undefined ? saveVal : stat.modifier,
                    )
                  }
                  className="mt-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[10px] font-semibold"
                >
                  {isFa ? 'نجات' : 'Save'}{' '}
                  <span className="font-mono-num">
                    {formatSigned(saveVal !== undefined ? saveVal : stat.modifier)}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Skills & Languages */}
      {(Object.keys(companion.skills ?? {}).length > 0 || (companion.languages ?? []).length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {Object.entries(companion.skills ?? {}).map(([k, bonus]) => {
            const skName = translateSkillKey(k, lang);
            return (
              <button
                key={k}
                type="button"
                onClick={() => void onRollD20(`${compDisplayName}: ${skName}`, bonus)}
                className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/50 hover:bg-amber-500/15 border border-amber-500/25 text-xs text-zinc-200"
              >
                <span>{skName}</span>
                <span className="font-mono-num font-bold text-amber-200">{formatSigned(bonus)}</span>
              </button>
            );
          })}
          {(companion.languages ?? []).length > 0 && (
            <span className="text-[11px] text-zinc-400 ms-1">
              {t('languagesColon')}{' '}
              {isFa && faLangs
                ? faLangs
                : companion.languages!.map((l) => translateShortField(l, lang)).join(', ')}
            </span>
          )}
        </div>
      )}

      {/* Defenses */}
      {((companion.damageVulnerabilities?.length ?? 0) > 0 ||
        (companion.damageResistances?.length ?? 0) > 0 ||
        (companion.damageImmunities?.length ?? 0) > 0 ||
        (companion.conditionImmunities?.length ?? 0) > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {(companion.damageVulnerabilities?.length ?? 0) > 0 && (
            <div className="rounded-lg bg-rose-950/30 border border-rose-500/30 px-2.5 py-1.5 text-rose-200">
              <strong>{t('vulnerabilities')}</strong>{' '}
              {companion.damageVulnerabilities!.map((d) => translateShortField(d, lang)).join(', ')}
            </div>
          )}
          {(companion.damageResistances?.length ?? 0) > 0 && (
            <div className="rounded-lg bg-amber-950/30 border border-amber-500/30 px-2.5 py-1.5 text-amber-200">
              <strong>{t('resistancesColon')}</strong>{' '}
              {companion.damageResistances!.map((d) => translateShortField(d, lang)).join(', ')}
            </div>
          )}
          {(companion.damageImmunities?.length ?? 0) > 0 && (
            <div className="rounded-lg bg-emerald-950/30 border border-emerald-500/30 px-2.5 py-1.5 text-emerald-200">
              <strong>{t('damageImmunities')}</strong>{' '}
              {companion.damageImmunities!.map((d) => translateShortField(d, lang)).join(', ')}
            </div>
          )}
          {(companion.conditionImmunities?.length ?? 0) > 0 && (
            <div className="rounded-lg bg-violet-950/30 border border-violet-500/30 px-2.5 py-1.5 text-violet-200">
              <strong>{t('conditionImmunities')}</strong>{' '}
              {companion.conditionImmunities!.map((c) => translateCondition(c, lang)).join(', ')}
            </div>
          )}
        </div>
      )}

      {/* Conditions */}
      <div className="rounded-xl bg-black/40 border border-amber-500/15 p-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-display font-bold uppercase tracking-wider text-amber-200">
            {t('activeConditions', { count: conditions.length })}
          </span>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={customCond}
              onChange={(e) => setCustomCond(e.target.value)}
              placeholder={t('customConditionPlaceholder')}
              className="rounded bg-black/60 border border-zinc-700 px-2 py-1 text-base sm:text-xs text-zinc-200 w-32"
            />
            <button
              type="button"
              onClick={() => {
                const v = customCond.trim();
                if (!v) return;
                onUpdateCompanion(
                  (c) => ({
                    ...c,
                    conditions: (c.conditions ?? []).includes(v)
                      ? c.conditions
                      : [...(c.conditions ?? []), v],
                  }),
                  `Added condition ${v} to ${companion.name}`,
                  true,
                );
                setCustomCond('');
              }}
              className="px-2.5 py-1 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs"
            >
              {t('add')}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          {STANDARD_CONDITIONS.map((cond) => {
            const active = conditions.includes(cond);
            return (
              <button
                key={cond}
                type="button"
                onClick={() =>
                  onUpdateCompanion(
                    (c) => ({
                      ...c,
                      conditions: active
                        ? (c.conditions ?? []).filter((x) => x !== cond)
                        : [...(c.conditions ?? []), cond],
                    }),
                    `Toggled ${cond} on ${companion.name}`,
                    true,
                  )
                }
                className={`px-2 py-0.5 rounded-full text-[10px] border transition ${
                  active
                    ? 'bg-rose-500/25 border-rose-400 text-rose-100 font-semibold'
                    : 'bg-black/40 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {translateCondition(cond, lang)}
              </button>
            );
          })}
          {conditions
            .filter((c) => !STANDARD_CONDITIONS.includes(c as (typeof STANDARD_CONDITIONS)[number]))
            .map((cond) => (
              <button
                key={cond}
                type="button"
                onClick={() =>
                  onUpdateCompanion(
                    (c) => ({
                      ...c,
                      conditions: (c.conditions ?? []).filter((x) => x !== cond),
                    }),
                    `Removed ${cond} from ${companion.name}`,
                    true,
                  )
                }
                className="px-2 py-0.5 rounded-full text-[10px] bg-violet-500/25 border border-violet-400 text-violet-100 font-semibold"
              >
                {cond} ×
              </button>
            ))}
        </div>
      </div>

      {/* Traits & Actions */}
      {hasFullBlock ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-emerald-500/15">
          {traits.length > 0 && (
            <div className="lg:col-span-5 flex flex-col gap-2">
              <h5 className="font-display text-xs font-bold uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />{' '}
                {t('traitsTitle', { count: traits.length })}
              </h5>
              {traits.map((tr) => {
                const trTrait = trEntry(sheetFa, `comp:${tr.id}`, tr.name, tr.text);
                return (
                  <div
                    key={tr.id}
                    className="rounded-xl bg-black/45 border border-amber-500/15 p-3 flex flex-col gap-1"
                  >
                    <span className="font-semibold text-xs text-amber-100">{trTrait.name}</span>
                    <p className="text-xs text-zinc-300 leading-relaxed">{trTrait.desc}</p>
                  </div>
                );
              })}
              {(companion.importNotes?.length ?? 0) > 0 && (
                <div className="rounded-xl bg-amber-950/20 border border-amber-500/25 p-2.5 text-[11px] text-amber-200/80">
                  {companion.importNotes!.map((n, i) => (
                    <div key={i}>• {n}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div
            className={`${traits.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'} flex flex-col gap-4`}
          >
            {renderActionList(
              'actions',
              t('actionsTitle'),
              actions,
              'bg-amber-500/20 border-amber-400/35 text-amber-200',
            )}
            {renderActionList(
              'bonusActions',
              t('bonusActionsTitle'),
              bonusActions,
              'bg-emerald-500/20 border-emerald-400/35 text-emerald-200',
            )}
            {renderActionList(
              'reactions',
              t('reactionsTitle'),
              reactions,
              'bg-violet-500/20 border-violet-400/35 text-violet-200',
            )}
          </div>
        </div>
      ) : (
        companion.attackSummary && (
          <p className="text-xs text-zinc-300">{companion.attackSummary}</p>
        )
      )}

      {/* Configurable Rules Footer */}
      {companion.controlRules && (
        <div className="text-[11px] text-zinc-400 border-t border-white/10 pt-2 flex flex-wrap gap-x-4 gap-y-1">
          <span>
            {t('commandCostLabel')}{' '}
            <strong className="text-zinc-200">
              {companion.controlRules.commandAction
                ? translateShortField(companion.controlRules.commandAction, lang)
                : t('unspecifiedDm')}
            </strong>
          </span>
          <span>
            {t('initiativeRuleLabel')}:{' '}
            <strong className="text-zinc-200">
              {companion.controlRules.initiativeRule
                ? translateShortField(companion.controlRules.initiativeRule, lang)
                : isFa
                  ? 'نامشخص'
                  : 'Unspecified'}
            </strong>
          </span>
          <span>
            {t('recoversLabel')}{' '}
            <strong className="text-zinc-200">
              {companion.controlRules.recoveryRule
                ? translateShortField(companion.controlRules.recoveryRule, lang)
                : isFa
                  ? 'نامشخص'
                  : 'Unspecified'}
            </strong>
          </span>
          {companion.sourceReference && (
            <span>
              {isFa ? 'منبع:' : 'Source:'} {companion.sourceReference}
            </span>
          )}
        </div>
      )}

      <span className="hidden">
        <Swords />
      </span>
    </div>
  );
}
