import React, { useState } from 'react';
import {
  Crosshair,
  Dices,
  Flame,
  Minus,
  Plus,
  Sparkles,
  Swords,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  ABILITY_DEFINITIONS,
  computeActionAttackBonus,
  computeActionDamageFormula,
  formatSigned,
} from '../../engine/rulesEngine';
import type {
  AbilityKey,
  ActionActivation,
  ActionCategory,
  CharacterAction,
  CharacterSheet,
  ComputedCharacter,
  ResourceCounter,
  ResourceRecovery,
} from '../../types/codex';
import { OrnateCard } from '../FantasyArt';
import {
  ABILITY_FA,
  ACTION_CATEGORY_FA,
  ACTIVATION_FA,
  RECOVERY_FA,
  translateDamageType,
  translateShortField,
} from '../../i18n/dndTerms';
import { useI18n } from '../../i18n/I18nContext';

function doubleCritDice(formula: string): string {
  return formula.replace(/(\d*)d(\d+)/gi, (_, countStr: string, sides: string) => {
    const count = countStr ? Math.max(1, parseInt(countStr, 10)) : 1;
    return `${count * 2}d${sides}`;
  });
}

interface CombatActionsPanelProps {
  sheet: CharacterSheet;
  computed: ComputedCharacter;
  onUpdateSheet: (
    updater: (prev: CharacterSheet) => CharacterSheet,
    summary: string,
    immediate?: boolean,
  ) => void;
  onRollD20: (label: string, modifier: number) => Promise<void>;
  onRollExpression: (expression: string, label: string) => Promise<void>;
}

const ACTIVATION_LABELS: Record<ActionActivation, string> = {
  action: 'Action',
  bonus: 'Bonus Action',
  reaction: 'Reaction',
  special: 'Special',
};

export function CombatActionsPanel({
  sheet,
  computed,
  onUpdateSheet,
  onRollD20,
  onRollExpression,
}: CombatActionsPanelProps) {
  const { lang, isFa, t, trEntry } = useI18n();
  const [showAddAction, setShowAddAction] = useState(false);
  const [actName, setActName] = useState('');
  const [actActivation, setActActivation] = useState<ActionActivation>('action');
  const [actCategory, setActCategory] = useState<ActionCategory>('weapon');
  const [actAbility, setActAbility] = useState<AbilityKey | 'spell' | 'none'>('str');
  const [actProficient, setActProficient] = useState(true);
  const [actDmgFormula, setActDmgFormula] = useState('1d8');
  const [actDmgAbility, setActDmgAbility] = useState<AbilityKey | 'none'>('str');
  const [actDmgType, setActDmgType] = useState('Slashing');
  const [actRange, setActRange] = useState('5 ft');
  const [actNotes, setActNotes] = useState('');

  const [showAddResource, setShowAddResource] = useState(false);
  const [resName, setResName] = useState('');
  const [resMax, setResMax] = useState('2');
  const [resRecover, setResRecover] = useState<ResourceRecovery>('short');
  const [resColor, setResColor] = useState<ResourceCounter['color']>('gold');

  function handleCreateAction(e: React.FormEvent) {
    e.preventDefault();
    if (!actName.trim()) return;
    const nextAction: CharacterAction = {
      id: crypto.randomUUID(),
      name: actName.trim(),
      activation: actActivation,
      category: actCategory,
      attackAbility: actAbility,
      proficient: actProficient,
      attackBonus: 0,
      attackOverride: null,
      damageFormula: actDmgFormula.trim() || '1d6',
      damageAbility: actDmgAbility,
      damageType: actDmgType.trim() || 'Untyped',
      range: actRange.trim() || '5 ft',
      notes: actNotes.trim(),
    };
    onUpdateSheet(
      (prev) => ({ ...prev, actions: [...prev.actions, nextAction] }),
      `Added action: ${nextAction.name}`,
      true,
    );
    setActName('');
    setActNotes('');
    setShowAddAction(false);
  }

  function handleCreateResource(e: React.FormEvent) {
    e.preventDefault();
    if (!resName.trim()) return;
    const maxVal = Math.max(1, Math.trunc(Number(resMax) || 1));
    const nextRes: ResourceCounter = {
      id: crypto.randomUUID(),
      name: resName.trim(),
      current: maxVal,
      max: maxVal,
      recoverOn: resRecover,
      color: resColor,
    };
    onUpdateSheet(
      (prev) => ({ ...prev, resources: [...prev.resources, nextRes] }),
      `Added resource: ${nextRes.name}`,
      true,
    );
    setResName('');
    setShowAddResource(false);
  }

  return (
    <div className="flex flex-col gap-4">
      {/* CUSTOM RESOURCE COUNTERS */}
      <OrnateCard className="p-4" glow="gold">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200 flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-300" />
              {t('resourcesTitle')}
            </h3>
            <p className="text-[11px] text-zinc-400">{t('resourcesDesc')}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddResource((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-semibold transition"
          >
            <Plus className="w-3.5 h-3.5" /> {t('addCounter')}
          </button>
        </div>

        {showAddResource && (
          <form
            onSubmit={handleCreateResource}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2 mb-3 p-3 rounded-lg bg-black/45 border border-amber-500/20"
          >
            <input
              type="text"
              value={resName}
              onChange={(e) => setResName(e.target.value)}
              placeholder={
                isFa ? 'نام منبع (مثلاً امتیاز جادوگری)' : 'Resource name (e.g. Action Surge)'
              }
              className="sm:col-span-5 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="number"
              min={1}
              value={resMax}
              onChange={(e) => setResMax(e.target.value)}
              placeholder={isFa ? 'حداکثر' : 'Max'}
              className="sm:col-span-2 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs font-mono-num text-amber-100"
            />
            <select
              value={resRecover}
              onChange={(e) => setResRecover(e.target.value as ResourceRecovery)}
              className="sm:col-span-3 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="short">{isFa ? RECOVERY_FA.short : 'Short Rest'}</option>
              <option value="long">{isFa ? RECOVERY_FA.long : 'Long Rest'}</option>
              <option value="dawn">{isFa ? RECOVERY_FA.dawn : 'At Dawn'}</option>
              <option value="manual">{isFa ? RECOVERY_FA.manual : 'Manual Only'}</option>
            </select>
            <select
              value={resColor}
              onChange={(e) => setResColor(e.target.value as ResourceCounter['color'])}
              className="sm:col-span-2 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="gold">{isFa ? 'طلایی' : 'Gold'}</option>
              <option value="emerald">{isFa ? 'زمردی' : 'Emerald'}</option>
              <option value="violet">{isFa ? 'بنفش' : 'Violet'}</option>
              <option value="crimson">{isFa ? 'زرشکی' : 'Crimson'}</option>
            </select>
            <div className="sm:col-span-12 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddResource(false)}
                className="text-xs text-zinc-400 hover:text-zinc-200 px-2"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-black text-xs font-bold"
              >
                {isFa ? 'ذخیره شمارنده' : 'Save Counter'}
              </button>
            </div>
          </form>
        )}

        {sheet.resources.length === 0 ? (
          <p className="text-xs text-zinc-500 py-2">{t('noResourcesYet')}</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {sheet.resources.map((res) => {
              const trRes = trEntry(sheet.fa, `res:${res.id}`, res.name);
              return (
                <div
                  key={res.id}
                  className="rounded-lg bg-black/45 border border-amber-500/20 p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-xs text-amber-100 truncate">
                      {trRes.name}
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                      {t('recoversLabel')} {isFa ? RECOVERY_FA[res.recoverOn] : res.recoverOn}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSheet(
                          (prev) => ({
                            ...prev,
                            resources: prev.resources.map((r) =>
                              r.id === res.id ? { ...r, current: Math.max(0, r.current - 1) } : r,
                            ),
                          }),
                          `Spent ${res.name}`,
                          true,
                        )
                      }
                      className="p-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono-num text-sm font-bold text-amber-200 min-w-[3rem] text-center">
                      {res.current} / {res.max}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSheet(
                          (prev) => ({
                            ...prev,
                            resources: prev.resources.map((r) =>
                              r.id === res.id
                                ? { ...r, current: Math.min(r.max, r.current + 1) }
                                : r,
                            ),
                          }),
                          `Restored ${res.name}`,
                          true,
                        )
                      }
                      className="p-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSheet(
                          (prev) => ({
                            ...prev,
                            resources: prev.resources.filter((r) => r.id !== res.id),
                          }),
                          `Removed resource ${res.name}`,
                          true,
                        )
                      }
                      className="p-1 text-zinc-500 hover:text-rose-400"
                      title={isFa ? 'حذف منبع' : 'Delete resource'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </OrnateCard>

      {/* WEAPONS, ATTACKS & COMBAT ACTIONS */}
      <OrnateCard className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200 flex items-center gap-2">
                <Swords className="w-4 h-4 text-emerald-300" />
                {t('weaponsActionsTitle')}
              </h3>
              {sheet.combat.attackActionText && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-semibold text-emerald-200">
                  {isFa
                    ? (sheet.identity.codexId &&
                        sheet.fa?.[`${sheet.identity.codexId}:atkact`]?.n) ||
                      translateShortField(sheet.combat.attackActionText, 'fa')
                    : sheet.combat.attackActionText}
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-400">{t('weaponsActionsDesc')}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddAction((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/45 text-emerald-200 text-xs font-semibold transition"
          >
            <Plus className="w-3.5 h-3.5" /> {t('addAction')}
          </button>
        </div>

        {showAddAction && (
          <form
            onSubmit={handleCreateAction}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 mb-4 p-3.5 rounded-xl bg-black/50 border border-emerald-500/25"
          >
            <input
              type="text"
              value={actName}
              onChange={(e) => setActName(e.target.value)}
              placeholder={
                isFa
                  ? 'نام حمله یا سلاح (مثلاً شمشیر بلند)'
                  : 'Attack or action name (e.g. Longsword, Eldritch Blast)'
              }
              className="sm:col-span-5 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-amber-100"
            />
            <select
              value={actActivation}
              onChange={(e) => setActActivation(e.target.value as ActionActivation)}
              className="sm:col-span-3 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="action">{isFa ? ACTIVATION_FA.action : 'Action'}</option>
              <option value="bonus">{isFa ? ACTIVATION_FA.bonus : 'Bonus Action'}</option>
              <option value="reaction">{isFa ? ACTIVATION_FA.reaction : 'Reaction'}</option>
              <option value="special">{isFa ? ACTIVATION_FA.special : 'Special'}</option>
            </select>
            <select
              value={actCategory}
              onChange={(e) => setActCategory(e.target.value as ActionCategory)}
              className="sm:col-span-4 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="weapon">{isFa ? ACTION_CATEGORY_FA.weapon : 'Weapon'}</option>
              <option value="spell">{isFa ? ACTION_CATEGORY_FA.spell : 'Spell Attack'}</option>
              <option value="feature">{isFa ? ACTION_CATEGORY_FA.feature : 'Class Feature'}</option>
              <option value="homebrew">
                {isFa ? ACTION_CATEGORY_FA.homebrew : 'Homebrew Power'}
              </option>
            </select>

            <select
              value={actAbility}
              onChange={(e) => setActAbility(e.target.value as AbilityKey | 'spell' | 'none')}
              className="sm:col-span-3 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              {ABILITY_DEFINITIONS.map((a) => (
                <option key={a.key} value={a.key}>
                  {isFa ? `حمله: ${ABILITY_FA[a.key].label}` : `Hit: ${a.short}`}
                </option>
              ))}
              <option value="spell">{isFa ? 'حمله: جادویی' : 'Hit: Spell Attack'}</option>
              <option value="none">{isFa ? 'بدون تاس برخورد' : 'No Attack Roll'}</option>
            </select>

            <label className="sm:col-span-2 flex items-center gap-1.5 text-xs text-zinc-300 px-2">
              <input
                type="checkbox"
                checked={actProficient}
                onChange={(e) => setActProficient(e.target.checked)}
              />
              {isFa ? 'متبحر' : 'Proficient'}
            </label>

            <input
              type="text"
              value={actDmgFormula}
              onChange={(e) => setActDmgFormula(e.target.value)}
              placeholder={isFa ? 'تاس (مثلاً 1d8)' : 'Dice (e.g. 1d8)'}
              className="sm:col-span-2 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs font-mono-num text-amber-100"
            />
            <select
              value={actDmgAbility}
              onChange={(e) => setActDmgAbility(e.target.value as AbilityKey | 'none')}
              className="sm:col-span-2 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              {ABILITY_DEFINITIONS.map((a) => (
                <option key={a.key} value={a.key}>
                  +{isFa ? ABILITY_FA[a.key].short : a.short}
                </option>
              ))}
              <option value="none">+0</option>
            </select>
            <input
              type="text"
              value={actDmgType}
              onChange={(e) => setActDmgType(e.target.value)}
              placeholder={isFa ? 'نوع آسیب (برشی، آتش...)' : 'Type (Slashing, Fire...)'}
              className="sm:col-span-3 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />

            <input
              type="text"
              value={actRange}
              onChange={(e) => setActRange(e.target.value)}
              placeholder={isFa ? 'برد (مثلاً 5 فوت)' : 'Range (e.g. 5 ft / 150 ft)'}
              className="sm:col-span-3 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="text"
              value={actNotes}
              onChange={(e) => setActNotes(e.target.value)}
              placeholder={isFa ? 'توضیحات یا اثرات ویژه...' : 'Notes / Weapon mastery / Special effects...'}
              className="sm:col-span-6 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddAction(false)}
                className="text-xs text-zinc-400 hover:text-zinc-200 px-2"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-emerald-500 text-black text-xs font-bold"
              >
                {isFa ? 'ذخیره کنش' : 'Save Action'}
              </button>
            </div>
          </form>
        )}

        {sheet.actions.length === 0 ? (
          <div className="text-center py-6 text-xs text-zinc-500">{t('noActionsYet')}</div>
        ) : (
          <div className="flex flex-col gap-2">
            {sheet.actions.map((action) => {
              const hitBonus = computeActionAttackBonus(action, computed);
              const dmgFormula = computeActionDamageFormula(action, computed);
              const critFormula = doubleCritDice(dmgFormula);
              const hasAttack = action.attackAbility !== 'none';
              const trAct = trEntry(sheet.fa, `act:${action.id}`, action.name, action.notes);
              const dmgTypeLabel = translateDamageType(action.damageType, lang);

              return (
                <div
                  key={action.id}
                  className="rounded-xl bg-black/40 border border-amber-500/15 hover:border-amber-400/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-amber-100">{trAct.name}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] uppercase font-semibold bg-amber-500/15 text-amber-200 border border-amber-400/30">
                        {isFa ? ACTIVATION_FA[action.activation] : ACTIVATION_LABELS[action.activation]}
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        {translateShortField(action.range, lang)}
                      </span>
                    </div>
                    {trAct.desc && <p className="text-xs text-zinc-400 mt-1">{trAct.desc}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {hasAttack && (
                      <button
                        type="button"
                        onClick={() => onRollD20(`${trAct.name} (${t('hitBtn')})`, hitBonus)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/45 text-amber-100 font-mono-num text-xs font-bold transition"
                      >
                        <Crosshair className="w-3.5 h-3.5 text-amber-300" />
                        <span>{formatSigned(hitBonus)}</span>
                        <span className="font-sans text-[11px] font-semibold">
                          {isFa ? 'برخورد' : 'to hit'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        onRollExpression(dmgFormula, `${trAct.name} (${dmgTypeLabel})`)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-100 text-xs font-bold transition"
                    >
                      <Flame className="w-3.5 h-3.5 text-rose-300" />
                      <span className="font-mono-num">{dmgFormula}</span>
                      <span>{dmgTypeLabel}</span>
                      <Dices className="w-3 h-3 opacity-75" />
                    </button>

                    {/\d*d\d+/i.test(dmgFormula) && (
                      <button
                        type="button"
                        onClick={() =>
                          onRollExpression(
                            critFormula,
                            `${trAct.name} ${t('critBtn')} (${dmgTypeLabel})`,
                          )
                        }
                        className="px-2 py-1.5 rounded-lg bg-amber-600/15 hover:bg-amber-600/30 border border-amber-500/35 text-amber-200 text-[11px] font-semibold transition"
                        title={`${t('critBtn')}: ${critFormula}`}
                      >
                        {t('critBtn')}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSheet(
                          (prev) => ({
                            ...prev,
                            actions: prev.actions.filter((a) => a.id !== action.id),
                          }),
                          `Removed action ${action.name}`,
                          true,
                        )
                      }
                      className="p-1.5 text-zinc-500 hover:text-rose-400 transition"
                      title={isFa ? 'حذف کنش' : 'Delete action'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </OrnateCard>

      <span className="hidden">
        <Sparkles />
      </span>
    </div>
  );
}
