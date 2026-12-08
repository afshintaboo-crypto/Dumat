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
              Class &amp; Homebrew Resource Counters
            </h3>
            <p className="text-[11px] text-zinc-400">
              Action Surge, Ki, Channel Divinity, Rage, Pact Charges—auto-recovered on Rest.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddResource((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-semibold transition"
          >
            <Plus className="w-3.5 h-3.5" /> Add Counter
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
              placeholder="Resource name (e.g. Action Surge)"
              className="sm:col-span-5 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="number"
              min={1}
              value={resMax}
              onChange={(e) => setResMax(e.target.value)}
              placeholder="Max"
              className="sm:col-span-2 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs font-mono-num text-amber-100"
            />
            <select
              value={resRecover}
              onChange={(e) => setResRecover(e.target.value as ResourceRecovery)}
              className="sm:col-span-3 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="short">Short Rest</option>
              <option value="long">Long Rest</option>
              <option value="dawn">At Dawn</option>
              <option value="manual">Manual Only</option>
            </select>
            <select
              value={resColor}
              onChange={(e) => setResColor(e.target.value as ResourceCounter['color'])}
              className="sm:col-span-2 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="gold">Gold</option>
              <option value="emerald">Emerald</option>
              <option value="violet">Violet</option>
              <option value="crimson">Crimson</option>
            </select>
            <div className="sm:col-span-12 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddResource(false)}
                className="text-xs text-zinc-400 hover:text-zinc-200 px-2"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-black text-xs font-bold"
              >
                Save Counter
              </button>
            </div>
          </form>
        )}

        {sheet.resources.length === 0 ? (
          <p className="text-xs text-zinc-500 py-2">
            No custom resource counters yet. Add one for Action Surge, Channel Divinity, or custom
            powers.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {sheet.resources.map((res) => (
              <div
                key={res.id}
                className="rounded-lg bg-black/45 border border-amber-500/20 p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-xs text-amber-100 truncate">{res.name}</div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                    Recovers: {res.recoverOn}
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
                            r.id === res.id ? { ...r, current: Math.min(r.max, r.current + 1) } : r,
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
                    title="Delete resource"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </OrnateCard>

      {/* WEAPONS, ATTACKS & COMBAT ACTIONS */}
      <OrnateCard className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200 flex items-center gap-2">
              <Swords className="w-4 h-4 text-emerald-300" />
              Weapons, Attacks &amp; Combat Actions
            </h3>
            <p className="text-[11px] text-zinc-400">
              To-Hit and Damage auto-calculate from ability scores &amp; proficiency. Click to roll!
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddAction((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/45 text-emerald-200 text-xs font-semibold transition"
          >
            <Plus className="w-3.5 h-3.5" /> Add Attack / Action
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
              placeholder="Attack or action name (e.g. Longsword, Eldritch Blast)"
              className="sm:col-span-5 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-amber-100"
            />
            <select
              value={actActivation}
              onChange={(e) => setActActivation(e.target.value as ActionActivation)}
              className="sm:col-span-3 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="action">Action</option>
              <option value="bonus">Bonus Action</option>
              <option value="reaction">Reaction</option>
              <option value="special">Special</option>
            </select>
            <select
              value={actCategory}
              onChange={(e) => setActCategory(e.target.value as ActionCategory)}
              className="sm:col-span-4 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="weapon">Weapon</option>
              <option value="spell">Spell Attack</option>
              <option value="feature">Class Feature</option>
              <option value="homebrew">Homebrew Power</option>
            </select>

            <select
              value={actAbility}
              onChange={(e) => setActAbility(e.target.value as AbilityKey | 'spell' | 'none')}
              className="sm:col-span-3 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              {ABILITY_DEFINITIONS.map((a) => (
                <option key={a.key} value={a.key}>
                  Hit: {a.short}
                </option>
              ))}
              <option value="spell">Hit: Spell Attack</option>
              <option value="none">No Attack Roll</option>
            </select>

            <label className="sm:col-span-2 flex items-center gap-1.5 text-xs text-zinc-300 px-2">
              <input
                type="checkbox"
                checked={actProficient}
                onChange={(e) => setActProficient(e.target.checked)}
              />
              Proficient
            </label>

            <input
              type="text"
              value={actDmgFormula}
              onChange={(e) => setActDmgFormula(e.target.value)}
              placeholder="Dice (e.g. 1d8)"
              className="sm:col-span-2 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs font-mono-num text-amber-100"
            />
            <select
              value={actDmgAbility}
              onChange={(e) => setActDmgAbility(e.target.value as AbilityKey | 'none')}
              className="sm:col-span-2 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              {ABILITY_DEFINITIONS.map((a) => (
                <option key={a.key} value={a.key}>
                  +{a.short} Dmg
                </option>
              ))}
              <option value="none">+0 Mod</option>
            </select>
            <input
              type="text"
              value={actDmgType}
              onChange={(e) => setActDmgType(e.target.value)}
              placeholder="Type (Slashing, Fire...)"
              className="sm:col-span-3 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />

            <input
              type="text"
              value={actRange}
              onChange={(e) => setActRange(e.target.value)}
              placeholder="Range (e.g. 5 ft / 150 ft)"
              className="sm:col-span-3 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="text"
              value={actNotes}
              onChange={(e) => setActNotes(e.target.value)}
              placeholder="Notes / Weapon mastery / Special effects..."
              className="sm:col-span-6 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <div className="sm:col-span-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddAction(false)}
                className="text-xs text-zinc-400 hover:text-zinc-200 px-2"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-emerald-500 text-black text-xs font-bold"
              >
                Save Action
              </button>
            </div>
          </form>
        )}

        {sheet.actions.length === 0 ? (
          <div className="text-center py-6 text-xs text-zinc-500">
            No weapons or combat actions added yet. Click <strong>Add Attack / Action</strong> above
            to add swords, bows, cantrips, or special abilities!
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {sheet.actions.map((action) => {
              const hitBonus = computeActionAttackBonus(action, computed);
              const dmgFormula = computeActionDamageFormula(action, computed);
              const hasAttack = action.attackAbility !== 'none';

              return (
                <div
                  key={action.id}
                  className="rounded-xl bg-black/40 border border-amber-500/15 hover:border-amber-400/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-amber-100">{action.name}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] uppercase font-semibold bg-amber-500/15 text-amber-200 border border-amber-400/30">
                        {ACTIVATION_LABELS[action.activation]}
                      </span>
                      <span className="text-[11px] text-zinc-400">{action.range}</span>
                    </div>
                    {action.notes && (
                      <p className="text-xs text-zinc-400 mt-1">{action.notes}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {hasAttack && (
                      <button
                        type="button"
                        onClick={() => onRollD20(`${action.name} Attack`, hitBonus)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/45 text-amber-100 font-mono-num text-xs font-bold transition"
                      >
                        <Crosshair className="w-3.5 h-3.5 text-amber-300" />
                        {formatSigned(hitBonus)} to hit
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        onRollExpression(
                          dmgFormula,
                          `${action.name} Damage (${action.damageType})`,
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-100 font-mono-num text-xs font-bold transition"
                    >
                      <Flame className="w-3.5 h-3.5 text-rose-300" />
                      {dmgFormula} {action.damageType}
                      <Dices className="w-3 h-3 opacity-75" />
                    </button>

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
                      title="Delete action"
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
