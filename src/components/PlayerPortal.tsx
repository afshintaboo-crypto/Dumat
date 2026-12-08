import React, { useEffect, useState } from 'react';
import {
  Clock,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { callCodex, detectDeviceLabel } from '../lib/supabase';
import { DumatLogo, OrnateCard } from './FantasyArt';

interface PlayerEntryProps {
  onRequestAccess: (playerName: string, deviceLabel: string) => Promise<void>;
}

export function PlayerEntryGate({ onRequestAccess }: PlayerEntryProps) {
  const [playerName, setPlayerName] = useState('');
  const [deviceLabel, setDeviceLabel] = useState(() => detectDeviceLabel());
  const [roster, setRoster] = useState<Array<{ id: string; display_name: string }>>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    callCodex<{ players: Array<{ id: string; display_name: string }> }>(
      'player.roster',
      {},
      { useDmToken: false, useDeviceToken: false },
    )
      .then((res) => {
        if (active && Array.isArray(res.players)) {
          setRoster(res.players);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!playerName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      await onRequestAccess(playerName.trim(), deviceLabel.trim() || 'Adventurer Device');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send access request.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto py-8 sm:py-12">
      <OrnateCard className="p-6 sm:p-8 flex flex-col gap-5" glow="gold">
        <div className="flex flex-col items-center text-center gap-3">
          <DumatLogo className="w-16 h-16 drop-shadow-[0_0_16px_rgba(212,175,55,0.28)]" />
          <div>
            <h2 className="font-display text-2xl font-bold text-amber-100 tracking-wide">
              Enter the Codex of Dumat
            </h2>
            <p className="font-lore text-base text-zinc-300 mt-1">
              No email or password needed. Enter your player name once, and your Dungeon Master
              will approve this device.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {roster.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-amber-200/90">
                Authorized Campaign Players ({roster.length})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {roster.map((p) => {
                  const selected =
                    playerName.trim().toLowerCase() === p.display_name.toLowerCase();
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setPlayerName(p.display_name);
                        setError(null);
                      }}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                        selected
                          ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                          : 'bg-black/45 border-amber-500/20 text-zinc-300 hover:border-amber-400/50'
                      }`}
                    >
                      {p.display_name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="flex flex-col gap-1.5 text-xs font-medium text-amber-200/90">
            Your Player Name
            <div className="relative">
              <Users className="w-4 h-4 text-amber-300/70 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Select above or type your player name..."
                className="w-full rounded-lg bg-black/60 border border-amber-500/30 pl-9 pr-3 py-2.5 text-base sm:text-sm text-amber-100 focus:outline-none focus:border-amber-400"
              />
            </div>
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-400">
            Device Name (shown to the DM for approval)
            <div className="relative">
              <Smartphone className="w-4 h-4 text-emerald-300/70 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={deviceLabel}
                onChange={(e) => setDeviceLabel(e.target.value)}
                placeholder="e.g. Alex's iPhone"
                className="w-full rounded-lg bg-black/50 border border-zinc-700 pl-9 pr-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-amber-400"
              />
            </div>
          </label>

          {error && (
            <div className="rounded-lg bg-rose-950/50 border border-rose-500/45 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || playerName.trim().length < 2}
            className="mt-1 py-3 px-4 rounded-lg bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 hover:from-amber-500 hover:to-amber-400 text-black font-display font-bold text-sm tracking-wider uppercase flex items-center justify-center gap-2 shadow-lg transition disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            {submitting ? 'Sending Request...' : 'Request Table Access'}
          </button>
        </form>
      </OrnateCard>
    </div>
  );
}

interface PendingApprovalProps {
  playerName: string;
  verificationCode: string;
  status: 'pending' | 'revoked';
  onRefresh: () => Promise<void>;
  onResetDevice: () => void;
}

export function PlayerPendingCard({
  playerName,
  verificationCode,
  status,
  onRefresh,
  onResetDevice,
}: PendingApprovalProps) {
  const [refreshing, setRefreshing] = useState(false);

  return (
    <div className="max-w-lg mx-auto py-8 sm:py-12">
      <OrnateCard className="p-6 sm:p-8 text-center flex flex-col items-center gap-4" glow="emerald">
        {status === 'revoked' ? (
          <div className="p-3.5 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-300">
            <ShieldAlert className="w-8 h-8" />
          </div>
        ) : (
          <div className="p-3.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 animate-pulse">
            <Clock className="w-8 h-8" />
          </div>
        )}

        <div>
          <h2 className="font-display text-2xl font-bold text-amber-100">
            {status === 'revoked' ? 'Device Access Revoked' : `Awaiting DM Approval, ${playerName}`}
          </h2>
          <p className="font-lore text-base text-zinc-300 mt-1">
            {status === 'revoked'
              ? 'This device is no longer authorized. Ask your Dungeon Master or register again.'
              : 'Your Dungeon Master sees your request live. Read them this code if asked:'}
          </p>
        </div>

        {status === 'pending' && (
          <div className="px-6 py-3 rounded-xl bg-black/60 border-2 border-amber-400/50 font-mono-num text-2xl font-bold tracking-widest text-emerald-300 shadow-inner">
            {verificationCode}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <button
            type="button"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              try {
                await onRefresh();
              } finally {
                setRefreshing(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-emerald-200 text-xs font-semibold transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Check Status
          </button>

          <button
            type="button"
            onClick={onResetDevice}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-black/45 border border-zinc-700 text-zinc-300 hover:text-amber-200 text-xs transition"
          >
            <UserCheck className="w-3.5 h-3.5" />
            Switch Player / Reset Device
          </button>
        </div>
      </OrnateCard>
    </div>
  );
}
