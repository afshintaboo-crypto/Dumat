import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Crown,
  Dices,
  Languages,
  LogOut,
  Radio,
  Scroll,
  ShieldCheck,
  Sparkles,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { CharacterSheetView } from './components/CharacterSheetView';
import { DiceTray } from './components/DiceTray';
import { DmCommandBar, DmLoginGate } from './components/DmPortal';
import { CharacterCrest, DumatLogo, OrnateCard } from './components/FantasyArt';
import { PlayerEntryGate, PlayerPendingCard } from './components/PlayerPortal';

const CompendiumVault = lazy(() =>
  import('./components/CompendiumVault').then((m) => ({ default: m.CompendiumVault })),
);
import { rollD20, rollDiceExpression } from './engine/dice';
import { useI18n } from './i18n/I18nContext';
import { callCodex, subscribeToCodexSync, tokenStore } from './lib/supabase';
import { getPermissionsPreset } from './engine/rulesEngine';
import type {
  ChangeRequestRecord,
  CharacterRecord,
  CharacterSheet,
  DiceRollRecord,
  HistoryRecord,
  PlayerDeviceRecord,
  PlayerPermissions,
  PlayerRecord,
  RollMode,
  Ruleset,
} from './types/codex';
import type {
  CompendiumEntry,
  CompendiumKind,
  HomebrewEntryRow,
  PlayerNotificationRow,
} from './types/compendium';

type ViewMode = 'player' | 'dm-login' | 'dm';

interface PlayerStatusResponse {
  recognized: boolean;
  status?: 'pending' | 'approved' | 'revoked';
  verificationCode?: string;
  player?: { id: string; displayName: string };
  characters?: CharacterRecord[];
  rolls?: DiceRollRecord[];
  homebrew?: HomebrewEntryRow[];
  notifications?: PlayerNotificationRow[];
  globalPermissions?: PlayerPermissions;
  changeRequests?: ChangeRequestRecord[];
}

interface DmDashboardResponse {
  players: PlayerRecord[];
  devices: PlayerDeviceRecord[];
  characters: CharacterRecord[];
  rolls: DiceRollRecord[];
  homebrew?: HomebrewEntryRow[];
  globalPermissions?: PlayerPermissions;
  changeRequests?: ChangeRequestRecord[];
}

export function App() {
  const { lang, setLang, t } = useI18n();
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    tokenStore.getDmToken() ? 'dm' : 'player',
  );
  const [loading, setLoading] = useState(true);
  const [liveConnected, setLiveConnected] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Player state
  const [playerStatus, setPlayerStatus] = useState<PlayerStatusResponse>({ recognized: false });

  // DM state
  const [dmPlayers, setDmPlayers] = useState<PlayerRecord[]>([]);
  const [dmDevices, setDmDevices] = useState<PlayerDeviceRecord[]>([]);
  const [characters, setCharacters] = useState<CharacterRecord[]>([]);
  const [rolls, setRolls] = useState<DiceRollRecord[]>([]);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [rollMode, setRollMode] = useState<RollMode>('normal');
  const [showCompendium, setShowCompendium] = useState(false);
  const [mobileDiceOpen, setMobileDiceOpen] = useState(false);
  const [homebrewRows, setHomebrewRows] = useState<HomebrewEntryRow[]>([]);
  const [notifications, setNotifications] = useState<PlayerNotificationRow[]>([]);
  const [globalPermissions, setGlobalPermissions] = useState<PlayerPermissions>(() =>
    getPermissionsPreset('standard'),
  );
  const [changeRequests, setChangeRequests] = useState<ChangeRequestRecord[]>([]);

  const refreshPlayer = useCallback(async () => {
    if (!tokenStore.getDeviceToken()) {
      setPlayerStatus({ recognized: false });
      return;
    }
    const data = await callCodex<PlayerStatusResponse>(
      'player.status',
      {},
      { useDmToken: false, useDeviceToken: true },
    );
    setPlayerStatus(data);
    if (data.status === 'approved') {
      const nextChars = data.characters ?? [];
      setCharacters(nextChars);
      setRolls(data.rolls ?? []);
      setHomebrewRows(data.homebrew ?? []);
      setNotifications(data.notifications ?? []);
      if (data.globalPermissions) setGlobalPermissions(data.globalPermissions);
      setChangeRequests(data.changeRequests ?? []);
      setSelectedCharacterId((prev) =>
        prev && nextChars.some((c) => c.id === prev) ? prev : (nextChars[0]?.id ?? null),
      );
    }
  }, []);

  const refreshDm = useCallback(async () => {
    if (!tokenStore.getDmToken()) {
      setViewMode('player');
      return;
    }
    try {
      const data = await callCodex<DmDashboardResponse>(
        'dm.dashboard',
        {},
        { useDmToken: true, useDeviceToken: false },
      );
      setDmPlayers(data.players);
      setDmDevices(data.devices);
      setCharacters(data.characters);
      setRolls(data.rolls);
      setHomebrewRows(data.homebrew ?? []);
      if (data.globalPermissions) setGlobalPermissions(data.globalPermissions);
      setChangeRequests(data.changeRequests ?? []);
      setSelectedCharacterId((prev) =>
        prev && data.characters.some((c) => c.id === prev)
          ? prev
          : (data.characters[0]?.id ?? null),
      );
    } catch {
      tokenStore.setDmToken(null);
      setViewMode('dm-login');
    }
  }, []);

  const refreshActiveView = useCallback(async () => {
    if (viewMode === 'dm') {
      await refreshDm();
    } else if (viewMode === 'player') {
      await refreshPlayer();
    }
  }, [viewMode, refreshDm, refreshPlayer]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await refreshActiveView();
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshActiveView]);

  // Realtime sync across all connected devices
  useEffect(() => {
    setLiveConnected(true);
    const unsubscribe = subscribeToCodexSync(() => {
      void refreshActiveView();
    });
    return () => {
      setLiveConnected(false);
      unsubscribe();
    };
  }, [refreshActiveView]);

  const selectedCharacter = characters.find((c) => c.id === selectedCharacterId) ?? null;

  async function handleDmLogin(secretKey: string) {
    const res = await callCodex<{ dmToken: string }>(
      'dm.login',
      { secretKey, label: 'DM Web Console' },
      { useDmToken: false, useDeviceToken: false },
    );
    tokenStore.setDmToken(res.dmToken);
    setViewMode('dm');
    await refreshDm();
  }

  async function handleDmLogout() {
    await callCodex('dm.logout', {}, { useDmToken: true, useDeviceToken: false }).catch(() => {});
    tokenStore.setDmToken(null);
    setViewMode('player');
    await refreshPlayer();
  }

  async function handleRequestAccess(playerName: string, deviceLabel: string) {
    const res = await callCodex<{
      deviceToken: string;
      status: 'pending' | 'approved' | 'revoked';
      verificationCode: string;
      player: { id: string; displayName: string };
    }>(
      'player.requestAccess',
      { playerName, deviceLabel },
      { useDmToken: false, useDeviceToken: false },
    );
    tokenStore.setDeviceToken(res.deviceToken);
    await refreshPlayer();
  }

  async function handleSaveCharacter(
    characterId: string,
    payload: {
      name: string;
      ruleset: Ruleset;
      sheet: CharacterSheet;
      dmNotes?: string;
      summary: string;
    },
  ) {
    const res = await callCodex<{
      character: CharacterRecord;
      approvalRequired?: boolean;
    }>(
      'character.update',
      {
        characterId,
        name: payload.name,
        ruleset: payload.ruleset,
        sheet: payload.sheet,
        dmNotes: payload.dmNotes,
        summary: payload.summary,
      },
      {
        useDmToken: viewMode === 'dm',
        useDeviceToken: viewMode !== 'dm',
      },
    );
    if (res.approvalRequired) {
      await refreshPlayer();
      throw new Error(
        lang === 'fa'
          ? 'تغییر برای تایید استاد بازی (DM) ارسال شد.'
          : 'Submitted to the Dungeon Master for approval.',
      );
    }
    setCharacters((prev) =>
      prev.map((c) => (c.id === res.character.id ? res.character : c)),
    );
  }

  async function handleRollD20(label: string, modifier: number) {
    const outcome = rollD20(modifier, rollMode);
    const res = await callCodex<{ roll: DiceRollRecord }>(
      'dice.roll',
      {
        characterId: selectedCharacter?.id ?? null,
        characterName:
          selectedCharacter?.name ??
          (viewMode === 'dm' ? 'Dungeon Master' : playerStatus.player?.displayName ?? 'Hero'),
        label,
        expression: outcome.expression,
        mode: outcome.mode,
        rolls: outcome.rolls,
        modifier: outcome.modifier,
        total: outcome.total,
        isSecret: false,
      },
      {
        useDmToken: viewMode === 'dm',
        useDeviceToken: viewMode !== 'dm',
      },
    );
    setRolls((prev) => [res.roll, ...prev].slice(0, 40));
  }

  async function handleRollExpression(expression: string, label: string, isSecret: boolean) {
    const outcome = rollDiceExpression(expression, rollMode);
    const res = await callCodex<{ roll: DiceRollRecord }>(
      'dice.roll',
      {
        characterId: selectedCharacter?.id ?? null,
        characterName:
          selectedCharacter?.name ??
          (viewMode === 'dm' ? 'Dungeon Master' : playerStatus.player?.displayName ?? 'Hero'),
        label,
        expression: outcome.expression,
        mode: outcome.mode,
        rolls: outcome.rolls,
        modifier: outcome.modifier,
        total: outcome.total,
        isSecret,
      },
      {
        useDmToken: viewMode === 'dm',
        useDeviceToken: viewMode !== 'dm',
      },
    );
    setRolls((prev) => [res.roll, ...prev].slice(0, 40));
  }

  async function handleExportBackup() {
    const backup = await callCodex('dm.exportBackup', {}, { useDmToken: true, useDeviceToken: false });
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dumat-codex-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleApplyCompendiumToCharacter(
    characterId: string,
    nextSheet: CharacterSheet,
    summary: string,
    grantTitle: string,
    grantMessage: string,
  ) {
    if (viewMode === 'dm') {
      const res = await callCodex<{ character: CharacterRecord }>(
        'dm.grantToCharacter',
        { characterId, sheet: nextSheet, summary, grantTitle, grantMessage },
        { useDmToken: true, useDeviceToken: false },
      );
      setCharacters((prev) =>
        prev.map((c) => (c.id === res.character.id ? res.character : c)),
      );
      return;
    }

    const target = characters.find((c) => c.id === characterId);
    if (!target) return;
    await handleSaveCharacter(characterId, {
      name: nextSheet.identity.name || target.name,
      ruleset: target.ruleset,
      sheet: nextSheet,
      summary,
    });
  }

  async function handleSaveHomebrew(payload: {
    id?: string;
    kind: CompendiumKind;
    name: string;
    source: string;
    summary: string;
    isPublicToPlayers: boolean;
    data: CompendiumEntry;
  }) {
    await callCodex(
      'dm.saveHomebrew',
      payload,
      { useDmToken: true, useDeviceToken: false },
    );
    await refreshDm();
  }

  async function handleDeleteHomebrew(id: string) {
    await callCodex('dm.deleteHomebrew', { id }, { useDmToken: true, useDeviceToken: false });
    await refreshDm();
  }

  async function handleMarkNotificationsRead(notificationId?: string) {
    await callCodex(
      'notifications.markRead',
      notificationId ? { notificationId } : {},
      { useDmToken: false, useDeviceToken: true },
    );
    setNotifications((prev) =>
      prev.map((n) =>
        !notificationId || n.id === notificationId
          ? { ...n, read_at: new Date().toISOString() }
          : n,
      ),
    );
  }

  const isDmActive = viewMode === 'dm';
  const showPlayerSheet =
    !isDmActive &&
    viewMode === 'player' &&
    playerStatus.recognized &&
    playerStatus.status === 'approved';

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      {/* TOP NAVIGATION BAR */}
      <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top)] backdrop-blur-md bg-[#09090d]/85 border-b border-amber-500/20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <DumatLogo className="w-10 h-10 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg sm:text-xl font-bold tracking-wider text-amber-100 truncate">
                  {t('appTitle')}
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                  <Radio className={`w-3 h-3 ${liveConnected ? 'animate-pulse' : ''}`} />
                  {t('liveSync')}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 truncate">
                {isDmActive
                  ? t('dmSanctumSub')
                  : showPlayerSheet
                    ? t('adventurerLabel', { name: playerStatus.player?.displayName ?? '' })
                    : t('tagline')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 shrink-0">
            {/* LANGUAGE SWITCHER TAB (EN / فارسی) */}
            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center rounded-lg bg-black/60 border border-amber-500/35 p-0.5 text-[11px] font-semibold"
            >
              <span className="hidden md:inline-flex items-center px-1.5 text-amber-300/80">
                <Languages className="w-3.5 h-3.5" />
              </span>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2 py-1 rounded-md transition ${
                  lang === 'en'
                    ? 'bg-amber-500 text-black font-bold'
                    : 'text-zinc-300 hover:text-amber-200'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('fa')}
                className={`px-2.5 py-1 rounded-md transition ${
                  lang === 'fa'
                    ? 'bg-amber-500 text-black font-bold'
                    : 'text-zinc-300 hover:text-amber-200'
                }`}
              >
                فارسی
              </button>
            </div>

            {(isDmActive || showPlayerSheet) && (
              <button
                type="button"
                onClick={() => setShowCompendium((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                  showCompendium
                    ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                    : 'bg-black/45 border-amber-500/30 text-amber-200 hover:border-amber-400/60'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                {isDmActive ? t('compendiumForge') : t('compendium')}
              </button>
            )}

            {showPlayerSheet && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(t('confirmSwitchPlayer'))) {
                    tokenStore.setDeviceToken(null);
                    setPlayerStatus({ recognized: false });
                    setCharacters([]);
                  }
                }}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/45 border border-zinc-800 text-xs text-zinc-400 hover:text-zinc-200 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t('switchPlayer')}
              </button>
            )}

            {isDmActive ? (
              <button
                type="button"
                onClick={() => {
                  setViewMode('player');
                  void refreshPlayer();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-semibold transition"
              >
                <Users className="w-3.5 h-3.5" />
                {t('playerView')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setViewMode(tokenStore.getDmToken() ? 'dm' : 'dm-login')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/45 text-violet-100 text-xs font-semibold transition"
              >
                <Crown className="w-3.5 h-3.5 text-amber-300" />
                {t('dmMode')}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* OFFLINE ALERT BANNER */}
      {!isOnline && (
        <div className="bg-rose-950/90 border-b border-rose-500/50 px-4 py-2 text-center text-xs text-rose-100 flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{t('offlineBanner')}</span>
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 flex flex-col gap-5">
        {/* LIVE PLAYER NOTIFICATION TOASTS (DM Grants & Blessings) */}
        {showPlayerSheet &&
          notifications.filter((n) => !n.read_at).length > 0 && (
            <div className="flex flex-col gap-2">
              {notifications
                .filter((n) => !n.read_at)
                .slice(0, 3)
                .map((note) => (
                  <div
                    key={note.id}
                    className="rounded-xl bg-gradient-to-r from-emerald-950/80 via-amber-950/50 to-violet-950/70 border border-amber-400/60 px-4 py-3 flex items-center justify-between gap-3 shadow-lg"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-amber-400/20 text-amber-300 shrink-0">
                        <Bell className="w-4 h-4 animate-bounce" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-xs font-bold uppercase tracking-wider text-amber-200">
                          {note.title}
                        </div>
                        <div className="text-xs text-zinc-200 truncate">{note.message}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleMarkNotificationsRead(note.id)}
                      className="p-1.5 rounded-lg bg-black/40 text-zinc-300 hover:text-white shrink-0"
                      title="Dismiss notification"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
            </div>
          )}

        {(isDmActive || showPlayerSheet) && showCompendium && (
          <Suspense
            fallback={
              <OrnateCard className="p-6 text-center text-xs text-amber-200">
                Loading Compendium...
              </OrnateCard>
            }
          >
            <CompendiumVault
              isDm={isDmActive}
              characters={characters}
              selectedCharacter={selectedCharacter}
              homebrewRows={homebrewRows}
              onClose={() => setShowCompendium(false)}
              onApplyToCharacter={handleApplyCompendiumToCharacter}
              onSaveHomebrew={handleSaveHomebrew}
              onDeleteHomebrew={handleDeleteHomebrew}
            />
          </Suspense>
        )}

        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-amber-200/80">
            <DumatLogo className="w-14 h-14 animate-pulse" />
            <p className="font-display text-sm tracking-widest uppercase">
              {t('awakening')}
            </p>
          </div>
        ) : viewMode === 'dm-login' ? (
          <DmLoginGate onLogin={handleDmLogin} onCancel={() => setViewMode('player')} />
        ) : isDmActive ? (
          <>
            <DmCommandBar
              players={dmPlayers}
              devices={dmDevices}
              characters={characters}
              selectedCharacterId={selectedCharacterId}
              globalPermissions={globalPermissions}
              changeRequests={changeRequests}
              onSelectCharacter={setSelectedCharacterId}
              onApproveDevice={async (deviceId, status) => {
                await callCodex(
                  'dm.approveDevice',
                  { deviceId, status },
                  { useDmToken: true, useDeviceToken: false },
                );
                await refreshDm();
              }}
              onCreateCharacter={async (payload) => {
                const res = await callCodex<{ character: CharacterRecord }>(
                  'dm.createCharacter',
                  payload,
                  { useDmToken: true, useDeviceToken: false },
                );
                await refreshDm();
                setSelectedCharacterId(res.character.id);
              }}
              onAssignCharacter={async (characterId, playerId) => {
                await callCodex(
                  'dm.assignCharacter',
                  { characterId, playerId },
                  { useDmToken: true, useDeviceToken: false },
                );
                await refreshDm();
              }}
              onDeleteCharacter={async (characterId) => {
                await callCodex(
                  'dm.deleteCharacter',
                  { characterId },
                  { useDmToken: true, useDeviceToken: false },
                );
                await refreshDm();
              }}
              onSaveGlobalPermissions={async (perms) => {
                const res = await callCodex<{ permissions: PlayerPermissions }>(
                  'dm.saveGlobalPermissions',
                  { permissions: perms },
                  { useDmToken: true, useDeviceToken: false },
                );
                setGlobalPermissions(res.permissions);
              }}
              onSetCharacterPermissions={async (characterId, perms) => {
                await callCodex(
                  'dm.setCharacterPermissions',
                  { characterId, permissions: perms },
                  { useDmToken: true, useDeviceToken: false },
                );
                await refreshDm();
              }}
              onReviewChangeRequest={async (requestId, decision) => {
                await callCodex(
                  'dm.reviewChangeRequest',
                  { requestId, decision },
                  { useDmToken: true, useDeviceToken: false },
                );
                await refreshDm();
              }}
              onExportBackup={handleExportBackup}
              onRefreshDm={refreshDm}
              onLogout={handleDmLogout}
            />

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <div className="xl:col-span-9">
                {selectedCharacter ? (
                  <CharacterSheetView
                    character={selectedCharacter}
                    isDm={true}
                    homebrewRows={homebrewRows}
                    onSave={handleSaveCharacter}
                    onRollD20={handleRollD20}
                    onRollExpression={(expr, label) => handleRollExpression(expr, label, false)}
                    onLoadHistory={async (characterId) => {
                      const res = await callCodex<{ history: HistoryRecord[] }>(
                        'dm.getHistory',
                        { characterId },
                        { useDmToken: true, useDeviceToken: false },
                      );
                      return res.history;
                    }}
                    onRestoreHistory={async (characterId, historyId) => {
                      const res = await callCodex<{ character: CharacterRecord }>(
                        'dm.restoreHistory',
                        { characterId, historyId },
                        { useDmToken: true, useDeviceToken: false },
                      );
                      setCharacters((prev) =>
                        prev.map((c) => (c.id === res.character.id ? res.character : c)),
                      );
                    }}
                  />
                ) : (
                  <OrnateCard className="p-10 text-center flex flex-col items-center gap-3">
                    <Sparkles className="w-8 h-8 text-amber-300" />
                    <h3 className="font-display text-lg text-amber-100">
                      {t('forgeFirstTitle')}
                    </h3>
                    <p className="text-sm text-zinc-400 max-w-md">
                      {t('forgeFirstDesc')}
                    </p>
                  </OrnateCard>
                )}
              </div>

              <div className="xl:col-span-3 xl:sticky xl:top-20">
                <DiceTray
                  rolls={rolls}
                  mode={rollMode}
                  onModeChange={setRollMode}
                  isDm={true}
                  onRollExpression={handleRollExpression}
                />
              </div>
            </div>
          </>
        ) : !playerStatus.recognized ? (
          <PlayerEntryGate onRequestAccess={handleRequestAccess} />
        ) : playerStatus.status !== 'approved' ? (
          <PlayerPendingCard
            playerName={playerStatus.player?.displayName ?? 'Adventurer'}
            verificationCode={playerStatus.verificationCode ?? '---'}
            status={playerStatus.status === 'revoked' ? 'revoked' : 'pending'}
            onRefresh={refreshPlayer}
            onResetDevice={() => {
              tokenStore.setDeviceToken(null);
              setPlayerStatus({ recognized: false });
            }}
          />
        ) : (
          <div className="flex flex-col gap-4">
            {/* Character Switcher if player owns multiple characters */}
            {characters.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                {characters.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCharacterId(c.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${
                      c.id === selectedCharacterId
                        ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                        : 'bg-black/45 border-amber-500/15 text-zinc-300 hover:border-amber-400/50'
                    }`}
                  >
                    <CharacterCrest crest={c.sheet.identity.crest ?? 'd20'} className="w-4 h-4" />
                    {c.name}
                    <span className="text-zinc-400 font-mono-num">
                      Lvl {c.sheet.identity.level}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <div className="xl:col-span-9">
                {selectedCharacter ? (
                  <CharacterSheetView
                    character={selectedCharacter}
                    isDm={false}
                    globalPermissions={globalPermissions}
                    homebrewRows={homebrewRows}
                    onSave={handleSaveCharacter}
                    onRollD20={handleRollD20}
                    onRollExpression={(expr, label) => handleRollExpression(expr, label, false)}
                  />
                ) : (
                  <OrnateCard className="p-10 text-center flex flex-col items-center gap-3" glow="emerald">
                    <ShieldCheck className="w-9 h-9 text-emerald-300" />
                    <h3 className="font-display text-xl text-amber-100">
                      {t('noCharAssignedTitle', { name: playerStatus.player?.displayName ?? '' })}
                    </h3>
                    <p className="font-lore text-base text-zinc-300 max-w-md">
                      {t('noCharAssignedDesc')}
                    </p>
                  </OrnateCard>
                )}
              </div>

              <div className="xl:col-span-3 xl:sticky xl:top-20">
                <DiceTray
                  rolls={rolls}
                  mode={rollMode}
                  onModeChange={setRollMode}
                  isDm={false}
                  onRollExpression={handleRollExpression}
                />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* MOBILE ONE-HANDED QUICK DICE BUTTON & DRAWER */}
      {(isDmActive || showPlayerSheet) && (
        <>
          <button
            type="button"
            onClick={() => setMobileDiceOpen(true)}
            className="xl:hidden fixed bottom-5 right-4 z-40 min-h-[48px] px-4 py-2.5 rounded-full bg-gradient-to-r from-amber-600 to-amber-500 text-black font-display font-bold text-xs uppercase tracking-wider shadow-[0_8px_24px_rgba(245,158,11,0.4)] flex items-center gap-2 mb-[env(safe-area-inset-bottom)]"
          >
            <Dices className="w-4 h-4" />
            <span>
              {t('quickDice')}
              {rolls[0] ? ` (${rolls[0].total})` : ''}
            </span>
          </button>

          {mobileDiceOpen && (
            <div
              className="xl:hidden fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end justify-center p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
              onClick={() => setMobileDiceOpen(false)}
            >
              <div
                className="w-full max-w-md max-h-[82vh] overflow-y-auto rounded-2xl bg-[#0e1017] border border-amber-400/45 p-3 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-2 px-1">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-200">
                    {t('quickDiceTitle')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileDiceOpen(false)}
                    className="p-1.5 rounded-lg bg-black/60 text-zinc-300"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <DiceTray
                  rolls={rolls}
                  mode={rollMode}
                  onModeChange={setRollMode}
                  isDm={isDmActive}
                  onRollExpression={handleRollExpression}
                />
              </div>
            </div>
          )}
        </>
      )}

      <footer className="border-t border-amber-500/15 py-3 px-4 text-center text-[11px] text-zinc-500 flex items-center justify-center gap-2">
        <Scroll className="w-3.5 h-3.5 text-amber-400/60" />
        {t('footerText')}
      </footer>
    </div>
  );
}

export default App;
