import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Dices,
  Edit3,
  Eye,
  Flame,
  Heart,
  HeartPulse,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  ABILITY_DEFINITIONS,
  STANDARD_CONDITIONS,
  applyDamageOrHealToSummon,
  createDefaultSummonControlRules,
  formatSigned,
  normalizeSummon,
} from '../../engine/rulesEngine';
import { rollDiceExpression } from '../../engine/dice';
import type {
  CharacterSheet,
  SummonActionEntry,
  SummonControlRules,
  SummonCreature,
} from '../../types/codex';
import { OrnateCard } from '../FantasyArt';
import { SummonEditorPanel } from './SummonEditorPanel';

interface SummonsPanelProps {
  sheet: CharacterSheet;
  isDm: boolean;
  signedUrls: Record<string, string>;
  onUpdateSheet: (
    updater: (prev: CharacterSheet) => CharacterSheet,
    summary: string,
    immediate?: boolean,
  ) => void;
  onRollD20: (label: string, modifier: number) => Promise<void>;
  onRollExpression: (expression: string, label: string) => Promise<void>;
}

function formatActionLabel(value: string | null | undefined): string {
  if (!value) return 'Unspecified';
  switch (value) {
    case 'bonus_action':
      return 'Bonus Action';
    case 'action':
      return 'Action';
    case 'reaction':
      return 'Reaction';
    case 'free':
      return 'Free Action';
    default:
      return value;
  }
}

function formatSkillName(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function SummonsPanel({
  sheet,
  isDm,
  signedUrls,
  onUpdateSheet,
  onRollD20,
  onRollExpression,
}: SummonsPanelProps) {
  const summons = sheet.summons ?? [];
  const rules = sheet.summonControlRules ?? createDefaultSummonControlRules();

  const [selectedId, setSelectedId] = useState<string | null>(() => summons[0]?.id ?? null);
  const [editingRules, setEditingRules] = useState(false);
  const [rulesDraft, setRulesDraft] = useState<SummonControlRules>(rules);
  const [editingSummonId, setEditingSummonId] = useState<string | null>(null);
  const [hpInputs, setHpInputs] = useState<Record<string, string>>({});
  const [customCondInputs, setCustomCondInputs] = useState<Record<string, string>>({});
  const [lightboxImage, setLightboxImage] = useState<{ title: string; url: string } | null>(null);

  const selectedSummon = useMemo(
    () => summons.find((s) => s.id === selectedId) ?? summons[0] ?? null,
    [summons, selectedId],
  );

  const activeSummons = useMemo(
    () => summons.filter((s) => s.summoning.active),
    [summons],
  );

  const limitReached =
    rules.simultaneousLimit !== null &&
    rules.simultaneousLimit > 0 &&
    activeSummons.length >= rules.simultaneousLimit;

  function updateSummon(
    summonId: string,
    updater: (s: SummonCreature) => SummonCreature,
    summary: string,
    immediate = true,
  ) {
    onUpdateSheet(
      (prev) => ({
        ...prev,
        summons: (prev.summons ?? []).map((s) => (s.id === summonId ? updater(s) : s)),
      }),
      summary,
      immediate,
    );
  }

  function handleToggleSummonActive(summon: SummonCreature) {
    const nextActive = !summon.summoning.active;
    updateSummon(
      summon.id,
      (s) => ({
        ...s,
        summoning: { ...s.summoning, active: nextActive },
      }),
      nextActive
        ? `Summoned ${summon.name} (${formatActionLabel(sAction(summon, rules))})`
        : `Dismissed ${summon.name}`,
      true,
    );
  }

  function sAction(summon: SummonCreature, r: SummonControlRules): string {
    return summon.summoning.summonAction || r.summonAction || 'bonus_action';
  }

  function handleSaveRules(e: React.FormEvent) {
    e.preventDefault();
    onUpdateSheet(
      (prev) => ({ ...prev, summonControlRules: rulesDraft }),
      'Updated Melly summoning control rules',
      true,
    );
    setEditingRules(false);
  }

  function handleAddCustomSummon() {
    const fresh = normalizeSummon({
      id: `custom-${crypto.randomUUID().slice(0, 8)}`,
      name: 'New Undead Summon',
      creatureType: 'Undead',
      ac: 13,
      hpMax: 22,
      hpCurrent: 22,
    });
    onUpdateSheet(
      (prev) => ({
        ...prev,
        summons: [...(prev.summons ?? []), fresh],
      }),
      `Added custom summon: ${fresh.name}`,
      true,
    );
    setSelectedId(fresh.id);
    setEditingSummonId(fresh.id);
  }

  async function handleRollRecharge(
    summon: SummonCreature,
    group: 'traits' | 'actions' | 'bonusActions' | 'reactions',
    entryId: string,
    entryName: string,
    rechargeExpr: string,
  ) {
    const outcome = rollDiceExpression('1d6', 'normal');
    await onRollExpression('1d6', `${summon.name}: ${entryName} Recharge (${rechargeExpr})`);
    const minNeeded = rechargeExpr.includes('6') && !rechargeExpr.includes('5') ? 6 : 5;
    const recharged = outcome.total >= minNeeded;
    updateSummon(
      summon.id,
      (s) => ({
        ...s,
        [group]: s[group].map((item) =>
          item.id === entryId ? { ...item, rechargeAvailable: recharged } : item,
        ),
      }),
      recharged
        ? `${summon.name} recharged ${entryName} (rolled ${outcome.total})`
        : `${summon.name} failed recharge for ${entryName} (rolled ${outcome.total})`,
      true,
    );
  }

  function resolveUrl(path?: string): string | null {
    if (!path) return null;
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    return signedUrls[path] ?? null;
  }

  function renderActionSection(
    summon: SummonCreature,
    group: 'actions' | 'bonusActions' | 'reactions',
    title: string,
    subtitle: string,
    badgeColor: string,
  ) {
    const items = summon[group];
    if (items.length === 0) return null;

    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h5 className="font-display text-xs font-bold uppercase tracking-wider text-amber-200">
            {title}
          </h5>
          <span className="text-[10px] text-zinc-400">{subtitle}</span>
        </div>
        <div className="flex flex-col gap-2">
          {items.map((item: SummonActionEntry) => {
            const hasRecharge = Boolean(item.recharge);
            const available = item.rechargeAvailable !== false;
            return (
              <div
                key={item.id}
                className="rounded-xl bg-black/45 border border-amber-500/20 p-3 flex flex-col gap-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-amber-100">{item.name}</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase border ${badgeColor}`}>
                      {group === 'actions'
                        ? 'Action'
                        : group === 'bonusActions'
                          ? 'Bonus Action'
                          : 'Reaction'}
                    </span>
                    {item.transcriptionConfidence === 'low' && (
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px]"
                        title="Reconstructed from distorted scan; DM editable"
                      >
                        <AlertTriangle className="w-3 h-3" /> Verified Text
                      </span>
                    )}
                    {hasRecharge && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSummon(
                            summon.id,
                            (s) => ({
                              ...s,
                              [group]: s[group].map((a) =>
                                a.id === item.id ? { ...a, rechargeAvailable: !available } : a,
                              ),
                            }),
                            `Toggled ${summon.name} ${item.name} recharge`,
                          )
                        }
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition ${
                          available
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                        }`}
                      >
                        Recharge {item.recharge}: {available ? 'Ready' : 'Expended'}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {typeof item.attackBonus === 'number' && (
                      <button
                        type="button"
                        onClick={() =>
                          void onRollD20(`${summon.name}: ${item.name} Attack`, item.attackBonus!)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-100 text-xs font-mono-num font-bold transition"
                      >
                        <Dices className="w-3.5 h-3.5" /> Hit {formatSigned(item.attackBonus)}
                      </button>
                    )}
                    {item.damageFormula && (
                      <button
                        type="button"
                        onClick={() =>
                          void onRollExpression(
                            item.damageFormula!,
                            `${summon.name}: ${item.name}${item.damageType ? ` (${item.damageType})` : ''}`,
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-rose-100 text-xs font-mono-num font-bold transition"
                      >
                        <Flame className="w-3.5 h-3.5" /> {item.damageFormula}
                        {item.damageType ? ` ${item.damageType}` : ''}
                      </button>
                    )}
                    {hasRecharge && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleRollRecharge(
                            summon,
                            group,
                            item.id,
                            item.name,
                            item.recharge || '5-6',
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-violet-500/20 hover:bg-violet-500/35 border border-violet-400/45 text-violet-100 text-[11px] font-semibold transition"
                        title="Roll 1d6 to attempt recharge"
                      >
                        <RefreshCw className="w-3 h-3" /> Roll 1d6
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">{item.text}</p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* SUMMONING CONTROL RULES & ACTIVE ROSTER */}
      <OrnateCard className="p-4" glow="violet">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="font-display text-base font-bold uppercase tracking-wider text-violet-200 flex items-center gap-2">
              <Skull className="w-4 h-4 text-violet-300" />
              Undead Summons &amp; Command ({activeSummons.length} Active / {summons.length} Total)
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Summon cost: <strong className="text-amber-200">{formatActionLabel(rules.summonAction)}</strong> •
              Command cost: <strong className="text-amber-200">{formatActionLabel(rules.commandAction)}</strong> •
              Limit:{' '}
              <strong className="text-emerald-200">
                {rules.simultaneousLimit ? `${activeSummons.length} / ${rules.simultaneousLimit}` : 'Unspecified (DM Configurable)'}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDm && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setRulesDraft(rules);
                    setEditingRules((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/45 text-violet-100 text-xs font-semibold transition"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Summoning Rules
                </button>
                <button
                  type="button"
                  onClick={handleAddCustomSummon}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/45 text-emerald-200 text-xs font-semibold transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Summon
                </button>
              </>
            )}
          </div>
        </div>

        {/* Configured Rules Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs mb-3">
          <div className="rounded-lg bg-black/45 border border-violet-400/20 px-2.5 py-2">
            <div className="text-[10px] uppercase text-zinc-500">Simultaneous Limit</div>
            <div className="text-zinc-200 font-semibold">
              {rules.simultaneousLimit ? `${rules.simultaneousLimit} active` : 'Unspecified'}
            </div>
          </div>
          <div className="rounded-lg bg-black/45 border border-violet-400/20 px-2.5 py-2">
            <div className="text-[10px] uppercase text-zinc-500">Duration</div>
            <div className="text-zinc-200 font-semibold">{rules.duration || 'Unspecified'}</div>
          </div>
          <div className="rounded-lg bg-black/45 border border-violet-400/20 px-2.5 py-2">
            <div className="text-[10px] uppercase text-zinc-500">Resource Cost</div>
            <div className="text-zinc-200 font-semibold">{rules.cost || 'Unspecified'}</div>
          </div>
          <div className="rounded-lg bg-black/45 border border-violet-400/20 px-2.5 py-2">
            <div className="text-[10px] uppercase text-zinc-500">Initiative Rule</div>
            <div className="text-zinc-200 font-semibold">{rules.initiativeRule || 'Unspecified'}</div>
          </div>
          <div className="rounded-lg bg-black/45 border border-violet-400/20 px-2.5 py-2">
            <div className="text-[10px] uppercase text-zinc-500">Dismissal Rule</div>
            <div className="text-zinc-200 font-semibold">
              {rules.dismissalAction ? formatActionLabel(rules.dismissalAction) : 'Unspecified'}
            </div>
          </div>
        </div>

        {rules.notes && (
          <p className="text-[11px] text-zinc-400 mb-3 italic">{rules.notes}</p>
        )}

        {/* DM Rule Editor */}
        {isDm && editingRules && (
          <form
            onSubmit={handleSaveRules}
            className="mb-4 p-3.5 rounded-xl bg-black/60 border border-violet-400/35 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs"
          >
            <label className="flex flex-col gap-1 text-zinc-400">
              Summon Action Cost
              <select
                value={rulesDraft.summonAction}
                onChange={(e) => setRulesDraft({ ...rulesDraft, summonAction: e.target.value })}
                className="rounded-lg bg-black/80 border border-violet-400/30 px-2.5 py-1.5 text-amber-100"
              >
                <option value="bonus_action">Bonus Action</option>
                <option value="action">Action</option>
                <option value="reaction">Reaction</option>
                <option value="free">Free Action</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-zinc-400">
              Command Action Cost
              <select
                value={rulesDraft.commandAction}
                onChange={(e) => setRulesDraft({ ...rulesDraft, commandAction: e.target.value })}
                className="rounded-lg bg-black/80 border border-violet-400/30 px-2.5 py-1.5 text-amber-100"
              >
                <option value="bonus_action">Bonus Action</option>
                <option value="action">Action</option>
                <option value="free">Free Action</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-zinc-400">
              Simultaneous Limit (blank = Unspecified)
              <input
                type="number"
                min={1}
                value={rulesDraft.simultaneousLimit ?? ''}
                placeholder="Unspecified"
                onChange={(e) => {
                  const val = e.target.value.trim();
                  setRulesDraft({
                    ...rulesDraft,
                    simultaneousLimit: val ? Math.max(1, Math.trunc(Number(val))) : null,
                  });
                }}
                className="rounded-lg bg-black/70 border border-violet-400/30 px-2.5 py-1.5 font-mono-num text-amber-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-zinc-400">
              Duration
              <input
                type="text"
                value={rulesDraft.duration ?? ''}
                placeholder="e.g. 1 hour, Until 0 HP, Unspecified"
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, duration: e.target.value.trim() || null })
                }
                className="rounded-lg bg-black/70 border border-violet-400/30 px-2.5 py-1.5 text-zinc-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-zinc-400">
              Summoning Cost
              <input
                type="text"
                value={rulesDraft.cost ?? ''}
                placeholder="e.g. Free, 1st-level slot, 1/Long Rest"
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, cost: e.target.value.trim() || null })
                }
                className="rounded-lg bg-black/70 border border-violet-400/30 px-2.5 py-1.5 text-zinc-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-zinc-400">
              Initiative Rule
              <input
                type="text"
                value={rulesDraft.initiativeRule ?? ''}
                placeholder="e.g. Acts on Melly's initiative, Rolls own"
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, initiativeRule: e.target.value.trim() || null })
                }
                className="rounded-lg bg-black/70 border border-violet-400/30 px-2.5 py-1.5 text-zinc-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-zinc-400">
              Dismissal Rule
              <input
                type="text"
                value={rulesDraft.dismissalAction ?? ''}
                placeholder="e.g. Bonus Action, Free Action"
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, dismissalAction: e.target.value.trim() || null })
                }
                className="rounded-lg bg-black/70 border border-violet-400/30 px-2.5 py-1.5 text-zinc-100"
              />
            </label>
            <label className="sm:col-span-2 flex flex-col gap-1 text-zinc-400">
              DM Notes
              <input
                type="text"
                value={rulesDraft.notes}
                onChange={(e) => setRulesDraft({ ...rulesDraft, notes: e.target.value })}
                className="rounded-lg bg-black/70 border border-violet-400/30 px-2.5 py-1.5 text-zinc-100"
              />
            </label>
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingRules(false)}
                className="px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-violet-500 text-white font-bold"
              >
                Save Rules
              </button>
            </div>
          </form>
        )}

        {/* Roster Selector Cards */}
        {summons.length === 0 ? (
          <p className="text-xs text-zinc-500 py-4 text-center">
            No summons attached yet. Import the Dumat Codex or click &ldquo;Add Summon&rdquo; above.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {summons.map((s) => {
              const isSelected = selectedSummon?.id === s.id;
              const thumbUrl =
                resolveUrl(
                  s.appearance === 'living' && s.assets.livingPath
                    ? s.assets.livingPath
                    : s.assets.undeadPath || s.assets.livingPath || s.assets.sheetPath,
                );
              const hpPct = s.hpMax > 0 ? Math.round((s.hpCurrent / s.hpMax) * 100) : 0;

              return (
                <div
                  key={s.id}
                  onClick={() => setSelectedId(s.id)}
                  className={`cursor-pointer rounded-xl p-2.5 border transition flex items-center gap-2.5 ${
                    isSelected
                      ? 'bg-violet-950/50 border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.2)]'
                      : s.summoning.active
                        ? 'bg-emerald-950/25 border-emerald-400/45 hover:border-emerald-300'
                        : 'bg-black/45 border-amber-500/15 hover:border-amber-400/45'
                  }`}
                >
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt={s.name}
                      className="w-12 h-12 rounded-lg object-cover border border-amber-400/40 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-zinc-900 border border-zinc-700 flex items-center justify-center text-violet-300 shrink-0">
                      <Skull className="w-5 h-5" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-xs text-amber-100 truncate">
                        {s.name}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase shrink-0 ${
                          s.summoning.active
                            ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {s.summoning.active ? 'Active' : 'Dormant'}
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate">
                      AC {s.ac} • HP {s.hpCurrent}/{s.hpMax}
                      {s.hpTemp > 0 ? ` (+${s.hpTemp})` : ''}
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-black/70 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all"
                        style={{ width: `${Math.max(0, Math.min(100, hpPct))}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </OrnateCard>

      {/* ACTIVE SUMMON INDEPENDENT CHARACTER SHEET */}
      {selectedSummon && (
        <OrnateCard className="p-4 sm:p-5" glow={selectedSummon.summoning.active ? 'emerald' : 'gold'}>
          {isDm && editingSummonId === selectedSummon.id ? (
            <SummonEditorPanel
              summon={selectedSummon}
              onCancel={() => setEditingSummonId(null)}
              onSave={(updated) => {
                updateSummon(
                  selectedSummon.id,
                  () => updated,
                  `DM updated summon sheet: ${updated.name}`,
                  true,
                );
                setEditingSummonId(null);
              }}
            />
          ) : (
            <div className="flex flex-col gap-5">
              {/* HEADER WITH ARTWORK + APPEARANCE TOGGLE + SUMMON STATUS */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Portrait Column */}
                <div className="lg:col-span-4 flex flex-col gap-2.5">
                  {(() => {
                    const hasLiving = Boolean(selectedSummon.assets.livingPath);
                    const hasUndead = Boolean(selectedSummon.assets.undeadPath);
                    const hasBothForms = hasLiving && hasUndead;
                    const activePath = hasBothForms
                      ? selectedSummon.appearance === 'living'
                        ? selectedSummon.assets.livingPath
                        : selectedSummon.assets.undeadPath
                      : selectedSummon.assets.undeadPath ||
                        selectedSummon.assets.livingPath ||
                        selectedSummon.assets.sheetPath;
                    const activeUrl = resolveUrl(activePath);
                    const statCardPath =
                      selectedSummon.assets.statBlockPath || selectedSummon.assets.sheetPath;
                    const statCardUrl = resolveUrl(statCardPath);

                    return (
                      <>
                        <div className="relative rounded-xl overflow-hidden border-2 border-amber-400/45 bg-black/60 shadow-xl">
                          {activeUrl ? (
                            <img
                              src={activeUrl}
                              alt={`${selectedSummon.name} (${selectedSummon.appearance})`}
                              className="w-full max-h-[420px] object-contain mx-auto bg-black/50"
                            />
                          ) : (
                            <div className="h-64 flex flex-col items-center justify-center gap-2 text-zinc-500 p-4 text-center">
                              <ImageIcon className="w-10 h-10 text-violet-400/50" />
                              <span className="text-xs">
                                {activePath
                                  ? 'Loading protected artwork...'
                                  : 'No artwork uploaded yet'}
                              </span>
                            </div>
                          )}

                          <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider backdrop-blur-md border ${
                                selectedSummon.summoning.active
                                  ? 'bg-emerald-950/80 border-emerald-400 text-emerald-200'
                                  : 'bg-black/75 border-zinc-600 text-zinc-300'
                              }`}
                            >
                              {selectedSummon.summoning.active ? 'Summoned & Active' : 'Dormant'}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {hasBothForms ? (
                            <div className="inline-flex rounded-lg bg-black/60 border border-amber-500/30 p-0.5 text-xs">
                              <button
                                type="button"
                                onClick={() =>
                                  updateSummon(
                                    selectedSummon.id,
                                    (s) => ({ ...s, appearance: 'undead' }),
                                    `Switched ${selectedSummon.name} to Undead appearance`,
                                  )
                                }
                                className={`px-2.5 py-1 rounded-md font-semibold transition ${
                                  selectedSummon.appearance === 'undead'
                                    ? 'bg-violet-600/45 text-violet-100'
                                    : 'text-zinc-400 hover:text-zinc-200'
                                }`}
                              >
                                Undead Form
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateSummon(
                                    selectedSummon.id,
                                    (s) => ({ ...s, appearance: 'living' }),
                                    `Switched ${selectedSummon.name} to Living appearance`,
                                  )
                                }
                                className={`px-2.5 py-1 rounded-md font-semibold transition ${
                                  selectedSummon.appearance === 'living'
                                    ? 'bg-amber-500/35 text-amber-100'
                                    : 'text-zinc-400 hover:text-zinc-200'
                                }`}
                              >
                                Living Form
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-zinc-400">
                              Combined sheet artwork
                            </span>
                          )}

                          {statCardUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxImage({
                                  title: `${selectedSummon.name} — Original Sheet`,
                                  url: statCardUrl,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/50 hover:bg-amber-500/15 border border-amber-500/30 text-amber-200 text-xs font-semibold transition"
                            >
                              <Eye className="w-3.5 h-3.5" /> Stat Card
                            </button>
                          )}
                        </div>
                      </>
                    );
                  })()}
                </div>

                {/* Main Stats Column */}
                <div className="lg:col-span-8 flex flex-col gap-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-2xl font-bold text-amber-100">
                          {selectedSummon.name}
                        </h3>
                        {selectedSummon.challengeRating && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-mono-num">
                            CR {selectedSummon.challengeRating}
                          </span>
                        )}
                        {selectedSummon.proficiencyBonus !== null && (
                          <span className="px-2 py-0.5 rounded-full bg-violet-500/20 border border-violet-400/40 text-violet-200 text-xs font-mono-num">
                            PB {formatSigned(selectedSummon.proficiencyBonus)}
                          </span>
                        )}
                      </div>
                      <p className="font-lore text-sm text-zinc-300 mt-0.5">
                        {selectedSummon.size} {selectedSummon.creatureType}, {selectedSummon.alignment}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleSummonActive(selectedSummon)}
                        disabled={!selectedSummon.summoning.active && limitReached}
                        title={
                          !selectedSummon.summoning.active && limitReached
                            ? `Simultaneous limit (${rules.simultaneousLimit}) reached. Dismiss a summon first.`
                            : ''
                        }
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold border transition ${
                          selectedSummon.summoning.active
                            ? 'bg-rose-600/25 hover:bg-rose-600/40 border-rose-400/50 text-rose-100'
                            : limitReached
                              ? 'bg-zinc-900 border-zinc-700 text-zinc-500 cursor-not-allowed'
                              : 'bg-emerald-500 hover:bg-emerald-400 border-emerald-300 text-black'
                        }`}
                      >
                        {selectedSummon.summoning.active ? (
                          <>
                            <X className="w-3.5 h-3.5" />
                            Dismiss ({formatActionLabel(rules.dismissalAction || selectedSummon.summoning.dismissalAction || 'Unspecified')})
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" />
                            Summon ({formatActionLabel(selectedSummon.summoning.summonAction || rules.summonAction)})
                          </>
                        )}
                      </button>

                      {isDm && (
                        <button
                          type="button"
                          onClick={() => setEditingSummonId(selectedSummon.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/45 text-violet-100 text-xs font-semibold transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> DM Edit Sheet
                        </button>
                      )}
                    </div>
                  </div>

                  {/* AC, HP, Temp HP, Speeds */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-3 rounded-xl bg-black/45 border border-amber-500/25 p-3 flex flex-col justify-between">
                      <span className="text-[11px] uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                        <Shield className="w-3.5 h-3.5 text-amber-300" /> Armor Class
                      </span>
                      <div className="font-mono-num text-3xl font-bold text-amber-100 my-1">
                        {selectedSummon.ac}
                      </div>
                      <span className="text-[11px] text-zinc-400 leading-tight">
                        {selectedSummon.acLabel}
                      </span>
                    </div>

                    <div className="sm:col-span-6 rounded-xl bg-black/45 border border-emerald-500/25 p-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] uppercase tracking-wider text-emerald-300 flex items-center gap-1">
                          <HeartPulse className="w-3.5 h-3.5" /> Hit Points ({selectedSummon.hitDice})
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num text-lg font-bold text-amber-100">
                            {selectedSummon.hpCurrent} / {selectedSummon.hpMax}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateSummon(
                                selectedSummon.id,
                                (s) => ({ ...s, hpCurrent: s.hpMax, hpTemp: 0 }),
                                `Restored ${selectedSummon.name} to full HP`,
                              )
                            }
                            className="p-1 rounded bg-zinc-900 border border-zinc-700 text-zinc-400 hover:text-emerald-300"
                            title="Restore to Max HP"
                          >
                            <RotateCcw className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <div className="h-2 rounded-full bg-black/70 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all"
                          style={{
                            width: `${Math.max(
                              0,
                              Math.min(100, Math.round((selectedSummon.hpCurrent / selectedSummon.hpMax) * 100)),
                            )}%`,
                          }}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <input
                          type="number"
                          min={1}
                          value={hpInputs[selectedSummon.id] ?? '5'}
                          onChange={(e) =>
                            setHpInputs({ ...hpInputs, [selectedSummon.id]: e.target.value })
                          }
                          className="w-16 rounded-lg bg-black/60 border border-zinc-700 px-2 py-1 font-mono-num text-amber-100"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const amt = Math.max(1, Math.trunc(Number(hpInputs[selectedSummon.id] ?? '5') || 0));
                            updateSummon(
                              selectedSummon.id,
                              (s) => applyDamageOrHealToSummon(s, 'damage', amt),
                              `${selectedSummon.name} took ${amt} damage`,
                            );
                          }}
                          className="px-2.5 py-1 rounded-lg bg-rose-600/25 hover:bg-rose-600/40 border border-rose-500/45 text-rose-200 font-semibold"
                        >
                          Damage
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const amt = Math.max(1, Math.trunc(Number(hpInputs[selectedSummon.id] ?? '5') || 0));
                            updateSummon(
                              selectedSummon.id,
                              (s) => applyDamageOrHealToSummon(s, 'heal', amt),
                              `${selectedSummon.name} healed ${amt} HP`,
                            );
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/45 text-emerald-200 font-semibold"
                        >
                          Heal
                        </button>
                        <label className="ml-auto flex items-center gap-1 text-[11px] text-cyan-200">
                          Temp
                          <input
                            type="number"
                            min={0}
                            value={selectedSummon.hpTemp}
                            onChange={(e) =>
                              updateSummon(
                                selectedSummon.id,
                                (s) => ({
                                  ...s,
                                  hpTemp: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                                }),
                                `Updated ${selectedSummon.name} Temp HP`,
                                false,
                              )
                            }
                            className="w-14 rounded bg-black/60 border border-cyan-400/35 px-1.5 py-0.5 font-mono-num text-cyan-100"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="sm:col-span-3 rounded-xl bg-black/45 border border-amber-500/25 p-3 flex flex-col justify-between">
                      <span className="text-[11px] uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                        <Wind className="w-3.5 h-3.5 text-cyan-300" /> Speeds &amp; Senses
                      </span>
                      <div className="text-xs text-amber-100 font-mono-num space-y-0.5 my-1">
                        <div>Walk: {selectedSummon.speeds.walk} ft</div>
                        {selectedSummon.speeds.fly > 0 && (
                          <div>
                            Fly: {selectedSummon.speeds.fly} ft
                            {selectedSummon.speeds.hover ? ' (hover)' : ''}
                          </div>
                        )}
                        {selectedSummon.speeds.climb > 0 && (
                          <div>Climb: {selectedSummon.speeds.climb} ft</div>
                        )}
                        {selectedSummon.speeds.swim > 0 && (
                          <div>Swim: {selectedSummon.speeds.swim} ft</div>
                        )}
                      </div>
                      <span className="text-[10px] text-zinc-400">
                        {selectedSummon.senses.darkvisionFt
                          ? `Darkvision ${selectedSummon.senses.darkvisionFt} ft • `
                          : ''}
                        PP {selectedSummon.senses.passivePerception ?? 10}
                      </span>
                    </div>
                  </div>

                  {/* Clickable Ability Scores */}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {ABILITY_DEFINITIONS.map((ab) => {
                      const stat = selectedSummon.abilities[ab.key];
                      const saveVal = selectedSummon.savingThrows[ab.key];
                      return (
                        <div
                          key={ab.key}
                          className="rounded-xl bg-black/45 border border-amber-500/20 p-2 text-center flex flex-col gap-1"
                        >
                          <span className="text-[10px] font-display font-bold uppercase text-amber-200">
                            {ab.short}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void onRollD20(`${selectedSummon.name}: ${ab.label} Check`, stat.modifier)
                            }
                            className="font-mono-num text-lg font-bold text-amber-100 hover:text-amber-300 transition"
                            title={`Roll ${ab.label} check`}
                          >
                            {formatSigned(stat.modifier)}
                          </button>
                          <span className="text-[10px] font-mono-num text-zinc-400">
                            Score {stat.score}
                          </span>
                          {saveVal !== undefined && (
                            <button
                              type="button"
                              onClick={() =>
                                void onRollD20(`${selectedSummon.name}: ${ab.short} Save`, saveVal)
                              }
                              className="mt-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[10px] font-mono-num font-semibold"
                            >
                              Save {formatSigned(saveVal)}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Skills & Languages */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {Object.entries(selectedSummon.skills).map(([skillKey, bonus]) => (
                      <button
                        key={skillKey}
                        type="button"
                        onClick={() =>
                          void onRollD20(
                            `${selectedSummon.name}: ${formatSkillName(skillKey)}`,
                            bonus,
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/50 hover:bg-amber-500/15 border border-amber-500/25 text-xs text-zinc-200 transition"
                      >
                        <span>{formatSkillName(skillKey)}</span>
                        <span className="font-mono-num font-bold text-amber-200">
                          {formatSigned(bonus)}
                        </span>
                      </button>
                    ))}
                    {selectedSummon.languages.length > 0 && (
                      <span className="text-[11px] text-zinc-400 ml-1">
                        Languages: {selectedSummon.languages.join(', ')}
                      </span>
                    )}
                  </div>

                  {/* Vulnerabilities, Resistances, Immunities */}
                  {(selectedSummon.damageVulnerabilities.length > 0 ||
                    selectedSummon.damageResistances.length > 0 ||
                    selectedSummon.damageImmunities.length > 0 ||
                    selectedSummon.conditionImmunities.length > 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {selectedSummon.damageVulnerabilities.length > 0 && (
                        <div className="rounded-lg bg-rose-950/30 border border-rose-500/30 px-2.5 py-1.5 text-rose-200">
                          <strong>Vulnerabilities:</strong>{' '}
                          {selectedSummon.damageVulnerabilities.join(', ')}
                        </div>
                      )}
                      {selectedSummon.damageResistances.length > 0 && (
                        <div className="rounded-lg bg-amber-950/30 border border-amber-500/30 px-2.5 py-1.5 text-amber-200">
                          <strong>Resistances:</strong> {selectedSummon.damageResistances.join(', ')}
                        </div>
                      )}
                      {selectedSummon.damageImmunities.length > 0 && (
                        <div className="rounded-lg bg-emerald-950/30 border border-emerald-500/30 px-2.5 py-1.5 text-emerald-200">
                          <strong>Damage Immunities:</strong>{' '}
                          {selectedSummon.damageImmunities.join(', ')}
                        </div>
                      )}
                      {selectedSummon.conditionImmunities.length > 0 && (
                        <div className="rounded-lg bg-violet-950/30 border border-violet-500/30 px-2.5 py-1.5 text-violet-200">
                          <strong>Condition Immunities:</strong>{' '}
                          {selectedSummon.conditionImmunities.join(', ')}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Independent Conditions Tracker */}
                  <div className="rounded-xl bg-black/40 border border-amber-500/15 p-3 flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-display font-bold uppercase tracking-wider text-amber-200">
                        Active Conditions ({selectedSummon.conditions.length})
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={customCondInputs[selectedSummon.id] ?? ''}
                          onChange={(e) =>
                            setCustomCondInputs({
                              ...customCondInputs,
                              [selectedSummon.id]: e.target.value,
                            })
                          }
                          placeholder="Custom condition..."
                          className="rounded bg-black/60 border border-zinc-700 px-2 py-1 text-xs text-zinc-200 w-36"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = (customCondInputs[selectedSummon.id] ?? '').trim();
                            if (!val) return;
                            updateSummon(
                              selectedSummon.id,
                              (s) => ({
                                ...s,
                                conditions: s.conditions.includes(val)
                                  ? s.conditions
                                  : [...s.conditions, val],
                              }),
                              `Added condition ${val} to ${selectedSummon.name}`,
                            );
                            setCustomCondInputs({ ...customCondInputs, [selectedSummon.id]: '' });
                          }}
                          className="px-2 py-1 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {STANDARD_CONDITIONS.map((cond) => {
                        const active = selectedSummon.conditions.includes(cond);
                        return (
                          <button
                            key={cond}
                            type="button"
                            onClick={() =>
                              updateSummon(
                                selectedSummon.id,
                                (s) => ({
                                  ...s,
                                  conditions: active
                                    ? s.conditions.filter((c) => c !== cond)
                                    : [...s.conditions, cond],
                                }),
                                `Toggled ${cond} on ${selectedSummon.name}`,
                              )
                            }
                            className={`px-2 py-0.5 rounded-full text-[10px] border transition ${
                              active
                                ? 'bg-rose-500/25 border-rose-400 text-rose-100 font-semibold'
                                : 'bg-black/40 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {cond}
                          </button>
                        );
                      })}
                      {selectedSummon.conditions
                        .filter((c) => !STANDARD_CONDITIONS.includes(c as (typeof STANDARD_CONDITIONS)[number]))
                        .map((cond) => (
                          <button
                            key={cond}
                            type="button"
                            onClick={() =>
                              updateSummon(
                                selectedSummon.id,
                                (s) => ({
                                  ...s,
                                  conditions: s.conditions.filter((x) => x !== cond),
                                }),
                                `Removed ${cond} from ${selectedSummon.name}`,
                              )
                            }
                            className="px-2 py-0.5 rounded-full text-[10px] bg-violet-500/25 border border-violet-400 text-violet-100 font-semibold"
                          >
                            {cond} ×
                          </button>
                        ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* TRAITS, ACTIONS, BONUS ACTIONS, REACTIONS */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-amber-500/15">
                {/* Traits Column */}
                <div className="lg:col-span-5 flex flex-col gap-2">
                  <h5 className="font-display text-xs font-bold uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    Traits ({selectedSummon.traits.length})
                  </h5>
                  {selectedSummon.traits.map((tr) => {
                    const hasRecharge = Boolean(tr.recharge);
                    const available = tr.rechargeAvailable !== false;
                    return (
                      <div
                        key={tr.id}
                        className="rounded-xl bg-black/45 border border-amber-500/15 p-3 flex flex-col gap-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-semibold text-xs text-amber-100">{tr.name}</span>
                          {tr.transcriptionConfidence === 'low' && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px]">
                              <AlertTriangle className="w-3 h-3" /> Verified Text
                            </span>
                          )}
                          {hasRecharge && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateSummon(
                                    selectedSummon.id,
                                    (s) => ({
                                      ...s,
                                      traits: s.traits.map((t) =>
                                        t.id === tr.id ? { ...t, rechargeAvailable: !available } : t,
                                      ),
                                    }),
                                    `Toggled ${selectedSummon.name} ${tr.name} recharge`,
                                  )
                                }
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                  available
                                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                                    : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                                }`}
                              >
                                Recharge {tr.recharge}: {available ? 'Ready' : 'Expended'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleRollRecharge(
                                    selectedSummon,
                                    'traits',
                                    tr.id,
                                    tr.name,
                                    tr.recharge || '5-6',
                                  )
                                }
                                className="px-1.5 py-0.5 rounded bg-violet-500/20 border border-violet-400/40 text-violet-200 text-[10px]"
                              >
                                1d6
                              </button>
                            </div>
                          )}
                        </div>
                        <p className="text-xs text-zinc-300 leading-relaxed">{tr.text}</p>
                      </div>
                    );
                  })}

                  {selectedSummon.importNotes.length > 0 && (
                    <div className="rounded-xl bg-amber-950/20 border border-amber-500/25 p-2.5 text-[11px] text-amber-200/80">
                      {selectedSummon.importNotes.map((n, i) => (
                        <div key={i}>• {n}</div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Actions, Bonus Actions, Reactions Column */}
                <div className="lg:col-span-7 flex flex-col gap-4">
                  <div className="rounded-lg bg-violet-950/25 border border-violet-400/25 px-3 py-2 text-xs text-violet-200 flex items-center gap-2">
                    <Zap className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    Commanding {selectedSummon.name} costs Melly a{' '}
                    <strong>{formatActionLabel(selectedSummon.summoning.commandAction || rules.commandAction)}</strong>.
                  </div>

                  {renderActionSection(
                    selectedSummon,
                    'actions',
                    'Actions',
                    'Attacks & Special Actions',
                    'bg-amber-500/20 border-amber-400/35 text-amber-200',
                  )}
                  {renderActionSection(
                    selectedSummon,
                    'bonusActions',
                    'Bonus Actions',
                    'Swift Maneuvers',
                    'bg-emerald-500/20 border-emerald-400/35 text-emerald-200',
                  )}
                  {renderActionSection(
                    selectedSummon,
                    'reactions',
                    'Reactions',
                    'Triggered Defenses',
                    'bg-violet-500/20 border-violet-400/35 text-violet-200',
                  )}
                </div>
              </div>
            </div>
          )}
        </OrnateCard>
      )}

      {/* STAT CARD LIGHTBOX MODAL */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="max-w-3xl w-full rounded-2xl bg-[#0e1017] border border-amber-400/45 p-4 flex flex-col gap-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-bold text-amber-100">{lightboxImage.title}</h4>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="p-1.5 rounded-lg bg-black/60 text-zinc-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxImage.url}
              alt={lightboxImage.title}
              className="w-full max-h-[80vh] object-contain rounded-xl"
            />
          </div>
        </div>
      )}

      <span className="hidden">
        <CheckCircle2 />
        <Heart />
        <Swords />
      </span>
    </div>
  );
}
