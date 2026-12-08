import React, { useState } from 'react';
import {
  Dices,
  EyeOff,
  Flame,
  History,
  Send,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { rollDiceExpression } from '../engine/dice';
import { formatSigned } from '../engine/rulesEngine';
import type { DiceRollRecord, RollMode } from '../types/codex';
import { OrnateCard } from './FantasyArt';

interface DiceTrayProps {
  rolls: DiceRollRecord[];
  mode: RollMode;
  onModeChange: (mode: RollMode) => void;
  isDm: boolean;
  onRollExpression: (expression: string, label: string, isSecret: boolean) => Promise<void>;
}

const QUICK_DICE = ['1d4', '1d6', '1d8', '1d10', '1d12', '1d20', '1d100'];

export function DiceTray({
  rolls,
  mode,
  onModeChange,
  isDm,
  onRollExpression,
}: DiceTrayProps) {
  const [customExpr, setCustomExpr] = useState('1d20+5');
  const [customLabel, setCustomLabel] = useState('Custom Roll');
  const [isSecret, setIsSecret] = useState(false);
  const [rolling, setRolling] = useState(false);

  async function triggerRoll(expr: string, label: string) {
    setRolling(true);
    try {
      await onRollExpression(expr, label, isDm && isSecret);
    } finally {
      setRolling(false);
    }
  }

  async function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customExpr.trim()) return;
    await triggerRoll(customExpr.trim(), customLabel.trim() || 'Custom Roll');
  }

  const latest = rolls[0];
  const latestOutcome = latest ? rollDiceExpression(latest.expression, latest.mode) : null;
  void latestOutcome;

  return (
    <OrnateCard className="p-4 flex flex-col gap-4" glow="violet">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-violet-500/15 border border-violet-400/30 text-violet-300">
            <Dices className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold tracking-wider uppercase text-amber-200">
              Arcane Dice Tray
            </h3>
            <p className="text-xs text-zinc-400">Live shared table log</p>
          </div>
        </div>

        {isDm && (
          <button
            type="button"
            onClick={() => setIsSecret((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition ${
              isSecret
                ? 'bg-violet-600/30 border-violet-400 text-violet-200'
                : 'bg-zinc-900/70 border-zinc-700 text-zinc-400 hover:text-zinc-200'
            }`}
            title="Hide this roll from players"
          >
            <EyeOff className="w-3.5 h-3.5" />
            {isSecret ? 'DM Secret' : 'Public'}
          </button>
        )}
      </div>

      {/* Advantage / Normal / Disadvantage toggle */}
      <div className="grid grid-cols-3 gap-1.5 bg-black/40 p-1 rounded-lg border border-amber-500/15">
        <button
          type="button"
          onClick={() => onModeChange('advantage')}
          className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-xs font-semibold transition ${
            mode === 'advantage'
              ? 'bg-emerald-600/30 text-emerald-200 border border-emerald-400/50 shadow-sm'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          Adv
        </button>
        <button
          type="button"
          onClick={() => onModeChange('normal')}
          className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-xs font-semibold transition ${
            mode === 'normal'
              ? 'bg-amber-500/20 text-amber-200 border border-amber-400/50'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Normal
        </button>
        <button
          type="button"
          onClick={() => onModeChange('disadvantage')}
          className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-xs font-semibold transition ${
            mode === 'disadvantage'
              ? 'bg-rose-600/30 text-rose-200 border border-rose-400/50'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <TrendingDown className="w-3.5 h-3.5" />
          Dis
        </button>
      </div>

      {/* Quick Polyhedral Dice */}
      <div className="grid grid-cols-4 sm:grid-cols-7 lg:grid-cols-4 gap-1.5">
        {QUICK_DICE.map((die) => (
          <button
            key={die}
            type="button"
            disabled={rolling}
            onClick={() => triggerRoll(die, `${die.toUpperCase()} Roll`)}
            className="py-2 px-2 rounded-lg bg-[#141620] hover:bg-amber-500/15 border border-amber-500/25 hover:border-amber-400/60 text-xs font-mono-num font-semibold text-amber-100 transition active:scale-95 disabled:opacity-50"
          >
            {die.replace('1', '')}
          </button>
        ))}
      </div>

      {/* Custom Formula */}
      <form onSubmit={handleCustomSubmit} className="flex flex-col gap-2">
        <div className="flex gap-2">
          <input
            type="text"
            value={customExpr}
            onChange={(e) => setCustomExpr(e.target.value)}
            placeholder="e.g. 2d6+4"
            className="w-28 rounded-lg bg-black/50 border border-amber-500/25 px-2.5 py-1.5 text-xs font-mono-num text-amber-100 focus:outline-none focus:border-amber-400"
          />
          <input
            type="text"
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
            placeholder="Label (e.g. Greatsword)"
            className="flex-1 min-w-0 rounded-lg bg-black/50 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            disabled={rolling}
            className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-black font-semibold text-xs flex items-center gap-1 transition disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            Roll
          </button>
        </div>
      </form>

      <div className="gold-divider" />

      {/* Live Feed */}
      <div className="flex items-center justify-between text-xs text-zinc-400">
        <span className="flex items-center gap-1.5 font-medium text-amber-200/80">
          <History className="w-3.5 h-3.5" />
          Recent Table Rolls
        </span>
        <span>{rolls.length} logged</span>
      </div>

      <div className="flex flex-col gap-2 max-h-[340px] overflow-y-auto pr-1">
        {rolls.length === 0 && (
          <div className="text-center py-6 text-xs text-zinc-500">
            Click any ability, skill, saving throw, or die above to cast your first roll.
          </div>
        )}

        {rolls.map((roll) => {
          const isD20 = roll.expression.includes('d20');
          const kept =
            roll.mode === 'advantage'
              ? Math.max(...roll.rolls)
              : roll.mode === 'disadvantage'
                ? Math.min(...roll.rolls)
                : roll.rolls[0];
          const isNat20 = isD20 && kept === 20;
          const isNat1 = isD20 && kept === 1;

          return (
            <div
              key={roll.id}
              className={`rounded-lg px-3 py-2 border text-xs transition ${
                isNat20
                  ? 'bg-emerald-950/40 border-emerald-400/50'
                  : isNat1
                    ? 'bg-rose-950/35 border-rose-500/45'
                    : 'bg-black/35 border-amber-500/15'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-amber-100 truncate">
                      {roll.character_name}
                    </span>
                    {roll.is_secret && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-violet-500/25 text-violet-200 text-[10px] border border-violet-400/40">
                        <EyeOff className="w-2.5 h-2.5" /> Secret
                      </span>
                    )}
                    {isNat20 && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                        <Sparkles className="w-2.5 h-2.5" /> NAT 20
                      </span>
                    )}
                    {isNat1 && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-bold">
                        <ShieldAlert className="w-2.5 h-2.5" /> NAT 1
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {roll.label} • <span className="font-mono-num">[{roll.rolls.join(', ')}]</span>
                    {roll.modifier !== 0 ? ` ${formatSigned(roll.modifier)}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1 font-mono-num text-lg font-bold text-amber-200 shrink-0">
                  {isNat20 && <Flame className="w-4 h-4 text-emerald-400" />}
                  {roll.total}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </OrnateCard>
  );
}
