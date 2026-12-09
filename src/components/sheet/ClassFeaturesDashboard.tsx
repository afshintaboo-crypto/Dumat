import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Dices,
  Flame,
  Heart,
  Minus,
  Pin,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Wand2,
  Zap,
} from 'lucide-react';
import {
  groupFeaturesForDashboard,
  type ResolvedFeatureInfo,
} from '../../engine/featureUtils';
import { rollDiceExpression } from '../../engine/dice';
import type {
  CharacterSheet,
  ComputedCharacter,
  FeatureEntry,
  ResourceCounter,
} from '../../types/codex';
import { OrnateCard } from '../FantasyArt';
import { RECOVERY_FA } from '../../i18n/dndTerms';
import { useI18n } from '../../i18n/I18nContext';

interface ClassFeaturesDashboardProps {
  sheet: CharacterSheet;
  computed: ComputedCharacter;
  onUpdateSheet: (
    updater: (prev: CharacterSheet) => CharacterSheet,
    summary: string,
    immediate?: boolean,
  ) => void;
  onRollExpression: (expression: string, label: string) => Promise<void>;
  onJumpToTab?: (tab: 'companions' | 'summons' | 'features') => void;
}

const ACTION_BADGE: Record<string, { label: string; style: string }> = {
  action: {
    label: 'Action',
    style: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  },
  bonus: {
    label: 'Bonus Action',
    style: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
  },
  reaction: {
    label: 'Reaction',
    style: 'bg-violet-500/20 text-violet-200 border-violet-400/40',
  },
  special: {
    label: 'Special',
    style: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
  },
  passive: {
    label: 'Passive',
    style: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  },
};

export function ClassFeaturesDashboard({
  sheet,
  computed,
  onUpdateSheet,
  onRollExpression,
  onJumpToTab,
}: ClassFeaturesDashboardProps) {
  const { isFa, trEntry } = useI18n();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [expandedDesc, setExpandedDesc] = useState<Record<string, boolean>>({});
  const [layOnHandsAmount, setLayOnHandsAmount] = useState('5');
  const [smiteSlotLevel, setSmiteSlotLevel] = useState('1');
  const [smiteBonusTarget, setSmiteBonusTarget] = useState(false);
  const [showAllPassive, setShowAllPassive] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const groups = groupFeaturesForDashboard(sheet, computed);

  function flashNotice(msg: string) {
    setNotice(msg);
    window.setTimeout(() => setNotice((p) => (p === msg ? null : p)), 4000);
  }

  function spendResource(resId: string, amount = 1, label?: string) {
    const res = sheet.resources.find((r) => r.id === resId);
    if (!res) return false;
    if (res.current < amount) {
      flashNotice(
        isFa
          ? `منبع «${res.name}» کافی نیست (${res.current}/${res.max}).`
          : `Not enough ${res.name} remaining (${res.current}/${res.max}).`,
      );
      return false;
    }
    onUpdateSheet(
      (prev) => ({
        ...prev,
        resources: prev.resources.map((r) =>
          r.id === resId ? { ...r, current: Math.max(0, r.current - amount) } : r,
        ),
      }),
      label || `Used ${res.name} (-${amount})`,
      true,
    );
    return true;
  }

  function adjustResource(res: ResourceCounter, delta: number) {
    onUpdateSheet(
      (prev) => ({
        ...prev,
        resources: prev.resources.map((r) =>
          r.id === res.id
            ? { ...r, current: Math.max(0, Math.min(r.max, r.current + delta)) }
            : r,
        ),
      }),
      `Adjusted ${res.name} (${delta > 0 ? `+${delta}` : delta})`,
      true,
    );
  }

  function spendFeatureUse(feat: FeatureEntry, amount = 1) {
    if (feat.currentUses === null || feat.currentUses === undefined) return true;
    if (feat.currentUses < amount) {
      flashNotice(isFa ? `استفاده‌ای از ${feat.name} باقی نمانده.` : `No uses left for ${feat.name}.`);
      return false;
    }
    onUpdateSheet(
      (prev) => ({
        ...prev,
        features: prev.features.map((f) =>
          f.id === feat.id
            ? { ...f, currentUses: Math.max(0, (f.currentUses ?? 0) - amount) }
            : f,
        ),
      }),
      `Used ${feat.name}`,
      true,
    );
    return true;
  }

  function toggleFeatureActive(feat: FeatureEntry, extraAcBonus?: number) {
    const nextActive = !feat.active;
    if (nextActive && extraAcBonus) {
      // If activating Time's Guardian, deduct a use if linked resource exists
      const res = sheet.resources.find((r) =>
        r.name.toLowerCase().includes(feat.name.replace(/\s*\([^)]*\)/g, '').trim().toLowerCase()),
      );
      if (res && res.current <= 0) {
        flashNotice(`No uses remaining for ${res.name}.`);
        return;
      }
      onUpdateSheet(
        (prev) => ({
          ...prev,
          resources: res
            ? prev.resources.map((r) =>
                r.id === res.id ? { ...r, current: Math.max(0, r.current - 1) } : r,
              )
            : prev.resources,
          features: prev.features.map((f) =>
            f.id === feat.id
              ? {
                  ...f,
                  active: true,
                  mechanicalModifiers:
                    f.mechanicalModifiers && f.mechanicalModifiers.length > 0
                      ? f.mechanicalModifiers
                      : [{ target: 'ac', mode: 'add', value: extraAcBonus }],
                }
              : f,
          ),
        }),
        `Activated ${feat.name} (+${extraAcBonus} AC)`,
        true,
      );
      return;
    }

    onUpdateSheet(
      (prev) => ({
        ...prev,
        features: prev.features.map((f) =>
          f.id === feat.id ? { ...f, active: nextActive } : f,
        ),
      }),
      `${nextActive ? 'Activated' : 'Deactivated'} ${feat.name}`,
      true,
    );
  }

  function renderInteractiveWidget(info: ResolvedFeatureInfo) {
    const { feature: feat, linkedResource, automationKind, diceFormula, saveDc, saveAbility } = info;

    if (automationKind === 'lay_on_hands' && linkedResource) {
      const amt = Math.max(1, Math.trunc(Number(layOnHandsAmount) || 1));
      return (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="px-2 py-1 rounded bg-amber-500/15 border border-amber-400/35 font-mono-num text-xs font-bold text-amber-200">
            Pool: {linkedResource.current}/{linkedResource.max}
          </span>
          <input
            type="number"
            min={1}
            max={linkedResource.max}
            value={layOnHandsAmount}
            onChange={(e) => setLayOnHandsAmount(e.target.value)}
            className="w-14 rounded bg-black/60 border border-zinc-700 px-1.5 py-1 text-center font-mono-num text-xs text-amber-100"
          />
          <button
            type="button"
            onClick={() => {
              if (spendResource(linkedResource.id, amt, `Lay on Hands: healed ${amt} HP`)) {
                flashNotice(isFa ? `${amt} جان درمان شد.` : `Restored ${amt} HP via Lay on Hands.`);
              }
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/35 hover:bg-emerald-600/55 border border-emerald-400/50 text-emerald-100 text-xs font-semibold"
          >
            <Heart className="w-3 h-3" /> {isFa ? 'درمان' : 'Heal'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (spendResource(linkedResource.id, 5, 'Lay on Hands: cured disease/poison (-5)')) {
                flashNotice(isFa ? 'بیماری/سم خنثی شد (-5).' : 'Cured disease or poison (-5 HP from pool).');
              }
            }}
            className="px-2 py-1 rounded-lg bg-sky-600/25 hover:bg-sky-600/45 border border-sky-400/40 text-sky-100 text-[11px] font-semibold"
          >
            {isFa ? 'رفع سم (-۵)' : 'Cure (-5)'}
          </button>
        </div>
      );
    }

    if (automationKind === 'unholy_smite') {
      const eligibleLevels = [1, 2, 3, 4, 5].filter(
        (l) => (sheet.spellcasting.slots[String(l)]?.max ?? 0) > 0,
      );
      const lvl = Math.max(1, Math.min(5, Number(smiteSlotLevel) || 1));
      const baseDice = Math.min(5, 1 + lvl);
      const totalDice = baseDice + (smiteBonusTarget ? 1 : 0);
      return (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <select
            value={smiteSlotLevel}
            onChange={(e) => setSmiteSlotLevel(e.target.value)}
            className="rounded bg-black/65 border border-violet-400/40 px-2 py-1 text-xs font-mono-num text-amber-100"
          >
            {(eligibleLevels.length > 0 ? eligibleLevels : [1, 2, 3]).map((l) => {
              const p = sheet.spellcasting.slots[String(l)] ?? { max: 0, used: 0 };
              return (
                <option key={l} value={l}>
                  Slot L{l} ({p.max - p.used}/{p.max})
                </option>
              );
            })}
          </select>
          <label className="inline-flex items-center gap-1 text-[11px] text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={smiteBonusTarget}
              onChange={(e) => setSmiteBonusTarget(e.target.checked)}
            />
            +1d8 (Celestial/Good Fey/Dragon)
          </label>
          <button
            type="button"
            onClick={() => {
              const pool = sheet.spellcasting.slots[String(lvl)] ?? { used: 0, max: 0 };
              if (pool.used >= pool.max) {
                flashNotice(isFa ? `سهمیه سطح ${lvl} تمام شده است.` : `No Level ${lvl} spell slots left.`);
                return;
              }
              onUpdateSheet(
                (prev) => ({
                  ...prev,
                  spellcasting: {
                    ...prev.spellcasting,
                    slots: {
                      ...prev.spellcasting.slots,
                      [String(lvl)]: { ...pool, used: pool.used + 1 },
                    },
                  },
                }),
                `Unholy Smite (Level ${lvl} slot)`,
                true,
              );
              void onRollExpression(`${totalDice}d8`, `Unholy Smite (${totalDice}d8 Necrotic)`);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600/35 hover:bg-rose-600/55 border border-rose-400/50 text-rose-100 text-xs font-bold"
          >
            <Flame className="w-3 h-3" /> Smite ({totalDice}d8)
          </button>
        </div>
      );
    }

    if (automationKind === 'portent') {
      const rolls = feat.automation?.portentRolls ?? [];
      const used = feat.automation?.portentUsed ?? [];
      return (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              const r1 = rollDiceExpression('1d20').total;
              const r2 = rollDiceExpression('1d20').total;
              onUpdateSheet(
                (prev) => ({
                  ...prev,
                  features: prev.features.map((f) =>
                    f.id === feat.id
                      ? {
                          ...f,
                          automation: {
                            ...f.automation,
                            kind: 'portent',
                            portentRolls: [r1, r2],
                            portentUsed: [false, false],
                          },
                        }
                      : f,
                  ),
                }),
                `Rolled Portent dice: ${r1}, ${r2}`,
                true,
              );
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-600/35 hover:bg-violet-600/55 border border-violet-400/50 text-violet-100 text-xs font-semibold"
          >
            <Dices className="w-3.5 h-3.5" /> {isFa ? 'تاس پیشگویی (2d20)' : 'Roll Portent (2d20)'}
          </button>
          {rolls.map((val, idx) => {
            const isUsed = Boolean(used[idx]);
            return (
              <button
                key={idx}
                type="button"
                onClick={() =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      features: prev.features.map((f) => {
                        if (f.id !== feat.id) return f;
                        const nextUsed = [...(f.automation?.portentUsed ?? [false, false])];
                        nextUsed[idx] = !nextUsed[idx];
                        return {
                          ...f,
                          automation: {
                            ...f.automation,
                            kind: 'portent',
                            portentUsed: nextUsed,
                          },
                        };
                      }),
                    }),
                    `${isUsed ? 'Restored' : 'Consumed'} Portent die (${val})`,
                    true,
                  )
                }
                className={`px-2.5 py-1 rounded-lg border font-mono-num text-xs font-bold transition ${
                  isUsed
                    ? 'bg-black/40 border-zinc-800 text-zinc-500 line-through'
                    : 'bg-amber-500/25 border-amber-300 text-amber-100'
                }`}
                title={isUsed ? 'Click to restore' : 'Click to mark consumed'}
              >
                {val}
              </button>
            );
          })}
        </div>
      );
    }

    if (automationKind === 'sorcery_points' && linkedResource) {
      return (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="px-2 py-1 rounded bg-violet-500/20 border border-violet-400/40 font-mono-num text-xs font-bold text-violet-100">
            {linkedResource.current}/{linkedResource.max} pts
          </span>
          <button
            type="button"
            onClick={() => adjustResource(linkedResource, -1)}
            className="p-1 rounded bg-black/50 border border-zinc-700 text-zinc-200 hover:border-amber-400"
          >
            <Minus className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => adjustResource(linkedResource, 1)}
            className="p-1 rounded bg-black/50 border border-zinc-700 text-zinc-200 hover:border-emerald-400"
          >
            <Plus className="w-3 h-3" />
          </button>
          {[
            { pts: 2, lvl: 1 },
            { pts: 3, lvl: 2 },
            { pts: 5, lvl: 3 },
          ].map((conv) => (
            <button
              key={conv.lvl}
              type="button"
              onClick={() => {
                if (linkedResource.current < conv.pts) {
                  flashNotice(`Need ${conv.pts} Sorcery Points for a Level ${conv.lvl} slot.`);
                  return;
                }
                onUpdateSheet(
                  (prev) => {
                    const key = String(conv.lvl);
                    const pool = prev.spellcasting.slots[key] ?? { used: 0, max: 0 };
                    return {
                      ...prev,
                      resources: prev.resources.map((r) =>
                        r.id === linkedResource.id
                          ? { ...r, current: r.current - conv.pts }
                          : r,
                      ),
                      spellcasting: {
                        ...prev.spellcasting,
                        slots: {
                          ...prev.spellcasting.slots,
                          [key]: {
                            max: pool.max,
                            used: Math.max(0, pool.used - 1),
                          },
                        },
                      },
                    };
                  },
                  `Converted ${conv.pts} Sorcery Points into Level ${conv.lvl} slot`,
                  true,
                );
              }}
              className="px-2 py-0.5 rounded bg-violet-600/25 hover:bg-violet-600/45 border border-violet-400/40 text-[11px] text-violet-100"
              title={`Spend ${conv.pts} Sorcery Points to recover/create a Level ${conv.lvl} slot`}
            >
              {conv.pts}pt &rarr; L{conv.lvl}
            </button>
          ))}
        </div>
      );
    }

    if (automationKind === 'times_guardian') {
      const acMatch = feat.description.match(/\+(\d+)\s*bonus\s*to\s*AC/i);
      const acBonus = acMatch ? Math.trunc(Number(acMatch[1])) : 3;
      return (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {linkedResource && (
            <span className="px-2 py-1 rounded bg-amber-500/15 border border-amber-400/35 font-mono-num text-xs font-bold text-amber-200">
              {linkedResource.current}/{linkedResource.max}
            </span>
          )}
          <button
            type="button"
            onClick={() => toggleFeatureActive(feat, acBonus)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
              feat.active
                ? 'bg-emerald-500/30 border-emerald-300 text-emerald-100'
                : 'bg-violet-600/30 hover:bg-violet-600/50 border-violet-400/45 text-violet-100'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            {feat.active ? `Active (+${acBonus} AC)` : `Use Reaction (+${acBonus} AC)`}
          </button>
        </div>
      );
    }

    if (automationKind === 'wraith_form') {
      return (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {linkedResource && (
            <span className="px-2 py-1 rounded bg-emerald-500/15 border border-emerald-400/35 font-mono-num text-xs font-bold text-emerald-200">
              {linkedResource.current}/{linkedResource.max}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              if (!feat.active && linkedResource && !spendResource(linkedResource.id, 1, 'Activated Wraith Form')) {
                return;
              }
              toggleFeatureActive(feat);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
              feat.active
                ? 'bg-violet-500/35 border-violet-300 text-violet-100'
                : 'bg-black/50 hover:bg-violet-600/30 border-violet-400/40 text-violet-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {feat.active ? 'Wraith Form Active (End)' : 'Activate Wraith Form'}
          </button>
        </div>
      );
    }

    if (automationKind === 'dark_mending') {
      return (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {linkedResource && (
            <span className="px-2 py-1 rounded bg-amber-500/15 border border-amber-400/35 font-mono-num text-xs font-bold text-amber-200">
              {linkedResource.current}/{linkedResource.max}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              if (!linkedResource || spendResource(linkedResource.id, 1, 'Used Dark Mending')) {
                void onRollExpression(diceFormula || '1d6', 'Dark Mending (Heal)');
              }
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-400/45 text-emerald-100 text-xs font-semibold"
          >
            <Heart className="w-3.5 h-3.5" /> Heal ({diceFormula || '1d6'})
          </button>
        </div>
      );
    }

    // Generic interactive controls for any feature with resource, uses, dice, DC, or toggleable modifiers
    return (
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {linkedResource && (
          <>
            <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 font-mono-num text-xs font-bold text-amber-200">
              {linkedResource.current}/{linkedResource.max}
            </span>
            <button
              type="button"
              onClick={() => spendResource(linkedResource.id, 1, `Used ${feat.name}`)}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-100 text-xs font-semibold"
            >
              Use
            </button>
          </>
        )}
        {!linkedResource && feat.maxUses !== null && feat.maxUses !== undefined && (
          <>
            <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 font-mono-num text-xs font-bold text-amber-200">
              {feat.currentUses ?? feat.maxUses}/{feat.maxUses}
            </span>
            <button
              type="button"
              onClick={() => spendFeatureUse(feat, 1)}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-100 text-xs font-semibold"
            >
              Use
            </button>
          </>
        )}
        {diceFormula && (
          <button
            type="button"
            onClick={() => void onRollExpression(diceFormula, feat.name)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/40 border border-rose-400/40 text-rose-100 font-mono-num text-xs font-semibold"
          >
            <Dices className="w-3 h-3" /> {diceFormula}
          </button>
        )}
        {saveDc !== null && (
          <span className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-amber-200 font-mono-num text-[11px]">
            {saveAbility ? `${saveAbility.toUpperCase()} ` : ''}DC {saveDc}
          </span>
        )}
        {feat.mechanicalModifiers && feat.mechanicalModifiers.length > 0 && (
          <button
            type="button"
            onClick={() => toggleFeatureActive(feat)}
            className={`px-2 py-1 rounded-lg border text-[11px] font-semibold ${
              feat.active !== false
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                : 'bg-black/45 border-zinc-700 text-zinc-400'
            }`}
          >
            {feat.active !== false ? 'Active' : 'Inactive'}
          </button>
        )}
        {/companion|beast/i.test(feat.name) && sheet.companions.length > 0 && onJumpToTab && (
          <button
            type="button"
            onClick={() => onJumpToTab('companions')}
            className="px-2 py-1 rounded-lg bg-emerald-600/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-semibold"
          >
            Companions &rarr;
          </button>
        )}
        {/undead|summon/i.test(feat.name) && (sheet.summons?.length ?? 0) > 0 && onJumpToTab && (
          <button
            type="button"
            onClick={() => onJumpToTab('summons')}
            className="px-2 py-1 rounded-lg bg-violet-600/20 border border-violet-400/40 text-violet-200 text-[11px] font-semibold"
          >
            Summons &rarr;
          </button>
        )}
      </div>
    );
  }

  return (
    <OrnateCard className="p-4 flex flex-col gap-3" glow="gold">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200 flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-300" />
            {isFa ? 'توانایی‌های کلاس و منابع' : 'Class Features & Resources'}
          </h3>
          <p className="text-[11px] text-zinc-400">
            {isFa
              ? 'اجرای مستقیم توانایی‌ها، مصرف منابع و پرتاب تاس در نبرد'
              : 'Activate abilities, spend resources, and roll feature dice directly in combat.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAllPassive((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
              showAllPassive
                ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                : 'bg-black/45 border-zinc-700 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {showAllPassive
              ? isFa
                ? 'فقط موارد نبرد'
                : 'Active Only'
              : isFa
                ? 'نمایش همه (با غیرفعال‌ها)'
                : 'Show All Features'}
          </button>
          {onJumpToTab && (
            <button
              type="button"
              onClick={() => onJumpToTab('features')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/50 border border-amber-500/25 text-[11px] text-amber-200 hover:border-amber-400/60"
            >
              <Wand2 className="w-3 h-3" /> {isFa ? 'ویرایشگر پیشرفته' : 'Manage in Features'}
            </button>
          )}
        </div>
      </div>

      {/* Resource Counters Strip */}
      {sheet.resources.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {sheet.resources.map((res) => {
            const trRes = trEntry(sheet.fa, `res:${res.id}`, res.name);
            return (
              <div
                key={res.id}
                className="rounded-xl bg-black/45 border border-amber-500/20 px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-amber-100 truncate">{trRes.name}</div>
                  <div className="text-[10px] text-zinc-400 uppercase">
                    {isFa ? RECOVERY_FA[res.recoverOn] : res.recoverOn}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => adjustResource(res, -1)}
                    className="p-1 rounded bg-black/60 border border-zinc-700 text-zinc-300 hover:text-white"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="font-mono-num text-xs font-bold text-amber-200 min-w-[36px] text-center">
                    {res.current}/{res.max}
                  </span>
                  <button
                    type="button"
                    onClick={() => adjustResource(res, 1)}
                    className="p-1 rounded bg-black/60 border border-zinc-700 text-zinc-300 hover:text-white"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustResource(res, res.max)}
                    className="p-1 rounded text-zinc-500 hover:text-emerald-300"
                    title="Reset to Max"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {notice && (
        <div className="rounded-lg bg-emerald-950/60 border border-emerald-400/50 px-3 py-2 text-xs text-emerald-100">
          {notice}
        </div>
      )}

      {/* Collapsible Per-Class Feature Sections */}
      {groups.length === 0 ? (
        <p className="text-xs text-zinc-500 py-3 text-center">
          {isFa ? 'هنوز ویژگی کلاسی ثبت نشده است.' : 'No class features recorded yet.'}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {groups.map((grp) => {
            const visibleItems = showAllPassive
              ? grp.items
              : grp.items.filter((i) => i.isGameplayRelevant);
            if (visibleItems.length === 0) return null;
            const isCollapsed = Boolean(collapsedGroups[grp.groupKey]);

            return (
              <div
                key={grp.groupKey}
                className="rounded-xl bg-black/35 border border-amber-500/15 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedGroups((p) => ({ ...p, [grp.groupKey]: !p[grp.groupKey] }))
                  }
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white/[0.02] hover:bg-white/[0.04] transition"
                >
                  <div className="flex items-center gap-2 text-start">
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-amber-300" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-amber-300" />
                    )}
                    <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-100">
                      {grp.title}
                    </span>
                    {grp.subtitle && (
                      <span className="text-[11px] text-violet-300">({grp.subtitle})</span>
                    )}
                  </div>
                  <span className="text-[11px] font-mono-num text-zinc-400">
                    {visibleItems.length}
                  </span>
                </button>

                {!isCollapsed && (
                  <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {visibleItems.map((info) => {
                      const feat = info.feature;
                      const trFeat = trEntry(
                        sheet.fa,
                        `feat:${feat.id}`,
                        feat.name,
                        feat.description,
                        feat.name,
                      );
                      const badge = ACTION_BADGE[info.actionType] ?? ACTION_BADGE.passive;
                      const isExp = Boolean(expandedDesc[feat.id]);
                      return (
                        <div
                          key={feat.id}
                          className={`rounded-xl p-3 border flex flex-col gap-1.5 ${
                            feat.active
                              ? 'bg-emerald-950/25 border-emerald-400/45'
                              : 'bg-black/45 border-amber-500/15'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-xs sm:text-sm text-amber-100">
                                  {trFeat.name}
                                </span>
                                <span
                                  className={`px-1.5 py-0.2 rounded border text-[10px] font-semibold ${badge.style}`}
                                >
                                  {badge.label}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSheet(
                                  (prev) => ({
                                    ...prev,
                                    features: prev.features.map((f) =>
                                      f.id === feat.id ? { ...f, pinned: !f.pinned } : f,
                                    ),
                                  }),
                                  `Toggled pin on ${feat.name}`,
                                  true,
                                )
                              }
                              className={`p-1 rounded transition shrink-0 ${
                                feat.pinned
                                  ? 'text-amber-300'
                                  : 'text-zinc-600 hover:text-amber-200'
                              }`}
                              title="Pin to Dashboard"
                            >
                              <Pin className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {trFeat.desc && (
                            <p className="text-[11px] text-zinc-300 leading-relaxed">
                              {trFeat.desc.length > 140 && !isExp
                                ? `${trFeat.desc.slice(0, 130)}…`
                                : trFeat.desc}
                              {trFeat.desc.length > 140 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedDesc((p) => ({ ...p, [feat.id]: !p[feat.id] }))
                                  }
                                  className="ms-1 text-amber-300 underline"
                                >
                                  {isExp ? 'Less' : 'More'}
                                </button>
                              )}
                            </p>
                          )}

                          {renderInteractiveWidget(info)}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </OrnateCard>
  );
}
