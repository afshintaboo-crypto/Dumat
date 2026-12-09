import React, { useState } from 'react';
import {
  Check,
  Crown,
  Download,
  FolderUp,
  KeyRound,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ChangeRequestRecord,
  CharacterRecord,
  PermissionPreset,
  PlayerDeviceRecord,
  PlayerPermissions,
  PlayerRecord,
  Ruleset,
  SignificantChangeType,
} from '../types/codex';
import { getPermissionsPreset } from '../engine/rulesEngine';
import { CharacterCrest, OrnateCard } from './FantasyArt';
import { DmCodexImportCard } from './DmCodexImportCard';
import { useI18n } from '../i18n/I18nContext';

interface DmLoginProps {
  onLogin: (secretKey: string) => Promise<void>;
  onCancel: () => void;
}

export function DmLoginGate({ onLogin, onCancel }: DmLoginProps) {
  const { t, isFa } = useI18n();
  const [secretKey, setSecretKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!secretKey) return;
    setSubmitting(true);
    setError(null);
    try {
      await onLogin(secretKey);
      setSecretKey('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isFa
            ? 'احراز هویت ناموفق بود.'
            : 'Authentication failed.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-md mx-auto py-8">
      <OrnateCard className="p-6 flex flex-col gap-4" glow="violet">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-violet-500/20 border border-violet-400/40 text-violet-200">
            <Crown className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-amber-100">
              {t('dmSanctumTitle')}
            </h2>
            <p className="text-xs text-zinc-400">{t('dmSanctumVerify')}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-xs text-zinc-300">
            {t('dmSecretLabel')}
            <div className="relative">
              <KeyRound className="w-4 h-4 text-amber-300/70 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                autoFocus
                value={secretKey}
                onChange={(e) => setSecretKey(e.target.value)}
                placeholder={t('dmSecretPlaceholder')}
                className="w-full rounded-lg bg-black/60 border border-violet-400/35 ps-9 pe-3 py-2.5 text-sm text-amber-100 focus:outline-none focus:border-amber-400"
              />
            </div>
          </label>

          {error && (
            <div className="rounded-lg bg-rose-950/50 border border-rose-500/45 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-2 rounded-lg text-xs text-zinc-400 hover:text-zinc-200"
            >
              {t('backToPlayer')}
            </button>
            <button
              type="submit"
              disabled={submitting || !secretKey}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-black font-bold text-xs flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <Lock className="w-3.5 h-3.5" />
              {submitting ? t('verifying') : t('unlockDm')}
            </button>
          </div>
        </form>
      </OrnateCard>
    </div>
  );
}

interface DmDashboardProps {
  players: PlayerRecord[];
  devices: PlayerDeviceRecord[];
  characters: CharacterRecord[];
  selectedCharacterId: string | null;
  globalPermissions: PlayerPermissions;
  changeRequests: ChangeRequestRecord[];
  onSelectCharacter: (id: string) => void;
  onApproveDevice: (deviceId: string, status: 'approved' | 'revoked') => Promise<void>;
  onCreateCharacter: (payload: {
    name: string;
    ruleset: Ruleset;
    playerId: string | null;
  }) => Promise<void>;
  onAssignCharacter: (characterId: string, playerId: string | null) => Promise<void>;
  onDeleteCharacter: (characterId: string) => Promise<void>;
  onSaveGlobalPermissions: (perms: PlayerPermissions) => Promise<void>;
  onSetCharacterPermissions: (characterId: string, perms: PlayerPermissions | null) => Promise<void>;
  onReviewChangeRequest: (requestId: string, decision: 'approved' | 'rejected') => Promise<void>;
  onExportBackup: () => Promise<void>;
  onRefreshDm: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export function DmCommandBar({
  players,
  devices,
  characters,
  selectedCharacterId,
  globalPermissions,
  changeRequests,
  onSelectCharacter,
  onApproveDevice,
  onCreateCharacter,
  onAssignCharacter,
  onDeleteCharacter,
  onSaveGlobalPermissions,
  onSetCharacterPermissions,
  onReviewChangeRequest,
  onExportBackup,
  onRefreshDm,
  onLogout,
}: DmDashboardProps) {
  const { t, isFa } = useI18n();
  const [newName, setNewName] = useState('');
  const [newRuleset, setNewRuleset] = useState<Ruleset>('2014');
  const [newPlayerId, setNewPlayerId] = useState('');
  const [creating, setCreating] = useState(false);
  const [showImporter, setShowImporter] = useState(false);
  const [showPermissions, setShowPermissions] = useState(false);

  const pendingDevices = devices.filter((d) => d.status === 'pending');
  const activeDevices = devices.filter((d) => d.status === 'approved');

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      await onCreateCharacter({
        name: newName.trim(),
        ruleset: newRuleset,
        playerId: newPlayerId || null,
      });
      setNewName('');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <OrnateCard className="p-4 sm:p-5" glow="violet">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-violet-500/20 border border-violet-400/40 text-amber-300">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-amber-100">
                {t('dmCenterTitle')}
              </h2>
              <p className="text-xs text-zinc-400">{t('dmCenterSub')}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPermissions((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                showPermissions
                  ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                  : 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-400/35 text-amber-200'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {isFa ? 'مجوزهای بازیکنان' : 'Player Permissions'}
              {changeRequests.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                  {changeRequests.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowImporter((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                showImporter
                  ? 'bg-violet-600/35 border-violet-400 text-violet-100'
                  : 'bg-violet-600/20 hover:bg-violet-600/35 border-violet-400/40 text-violet-200'
              }`}
            >
              <FolderUp className="w-3.5 h-3.5" />
              {t('importCodex')}
            </button>
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-400/40 text-emerald-200 text-xs font-semibold transition"
            >
              <Download className="w-3.5 h-3.5" />
              {t('backupJson')}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/50 hover:bg-rose-950/50 border border-zinc-700 hover:border-rose-500/50 text-zinc-300 hover:text-rose-200 text-xs font-semibold transition"
            >
              <Lock className="w-3.5 h-3.5" />
              {t('lockDm')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Device Approvals */}
          <div className="lg:col-span-5 rounded-xl bg-black/40 border border-amber-500/15 p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-display font-bold uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-emerald-300" />
                {t('deviceApprovals')}
              </h3>
              {pendingDevices.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/25 text-amber-200 border border-amber-400/45 text-[10px] font-bold animate-pulse">
                  {t('pendingBadge', { count: pendingDevices.length })}
                </span>
              )}
            </div>

            {pendingDevices.length === 0 && activeDevices.length === 0 && (
              <p className="text-xs text-zinc-500 py-2">{t('noDevicesYet')}</p>
            )}

            <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto pe-1">
              {pendingDevices.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-amber-500/10 border border-amber-400/40 px-2.5 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-amber-100 truncate">
                      {d.players?.display_name || (isFa ? 'بازیکن' : 'Player')} •{' '}
                      <span className="font-mono-num text-emerald-300">{d.verification_code}</span>
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate">{d.device_label}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onApproveDevice(d.id, 'approved')}
                      className="p-1.5 rounded bg-emerald-600/35 hover:bg-emerald-600/60 text-emerald-200 border border-emerald-400/50 transition"
                      title={isFa ? 'تایید دستگاه' : 'Approve device'}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onApproveDevice(d.id, 'revoked')}
                      className="p-1.5 rounded bg-rose-600/25 hover:bg-rose-600/50 text-rose-200 border border-rose-500/40 transition"
                      title={isFa ? 'رد / لغو دسترسی' : 'Deny / Revoke'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}

              {activeDevices.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-black/40 border border-emerald-500/20 px-2.5 py-1.5 text-xs"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <span className="font-medium text-zinc-200 truncate block">
                        {d.players?.display_name || (isFa ? 'بازیکن' : 'Player')} ({d.device_label})
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onApproveDevice(d.id, 'revoked')}
                    className="text-[11px] text-zinc-400 hover:text-rose-300 shrink-0"
                  >
                    {t('revoke')}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Character Roster & Create */}
          <div className="lg:col-span-7 rounded-xl bg-black/40 border border-amber-500/15 p-3.5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-display font-bold uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-amber-300" />
                {t('partyCodex', { count: characters.length })}
              </h3>
            </div>

            <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t('newCharPlaceholder')}
                className="sm:col-span-5 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-amber-100 focus:outline-none focus:border-amber-400"
              />
              <select
                value={newRuleset}
                onChange={(e) => setNewRuleset(e.target.value as Ruleset)}
                className="sm:col-span-3 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
              >
                <option value="2014">{isFa ? 'قوانین 2014 5e' : '2014 5e'}</option>
                <option value="2024">{isFa ? 'قوانین 2024 5e' : '2024 5e'}</option>
                <option value="homebrew">{isFa ? 'هوم‌برو (سفارشی)' : 'Homebrew'}</option>
              </select>
              <select
                value={newPlayerId}
                onChange={(e) => setNewPlayerId(e.target.value)}
                className="sm:col-span-2 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
              >
                <option value="">{t('unassigned')}</option>
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={creating || !newName.trim()}
                className="sm:col-span-2 rounded-lg bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-black font-bold text-xs py-1.5 px-2 flex items-center justify-center gap-1 transition disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" /> {t('create')}
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pe-1">
              {characters.map((char) => {
                const isSelected = char.id === selectedCharacterId;
                return (
                  <div
                    key={char.id}
                    className={`rounded-lg p-2.5 border transition flex flex-col gap-2 ${
                      isSelected
                        ? 'bg-amber-500/15 border-amber-400/70'
                        : 'bg-black/45 border-amber-500/15 hover:border-amber-400/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectCharacter(char.id)}
                        className="flex items-center gap-2 min-w-0 text-start"
                      >
                        <span className="p-1.5 rounded-lg bg-black/50 border border-amber-500/25 text-amber-300 shrink-0">
                          <CharacterCrest
                            crest={char.sheet.identity.crest ?? 'd20'}
                            className="w-4 h-4"
                          />
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-xs text-amber-100 truncate">
                            {char.name}
                          </div>
                          <div className="text-[11px] text-zinc-400 truncate">
                            {t('lvlShort', { lvl: char.sheet.identity.level })}{' '}
                            {char.sheet.identity.classSummary}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              isFa ? `آرشیو کردن ${char.name}؟` : `Archive ${char.name}?`,
                            )
                          ) {
                            void onDeleteCharacter(char.id);
                          }
                        }}
                        className="text-zinc-500 hover:text-rose-400 p-1 shrink-0"
                        title={isFa ? 'آرشیو شخصیت' : 'Archive character'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 text-[11px]">
                      <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <select
                        value={char.player_id ?? ''}
                        onChange={(e) => onAssignCharacter(char.id, e.target.value || null)}
                        className="flex-1 min-w-0 rounded bg-black/60 border border-zinc-700 px-2 py-1 text-[11px] text-zinc-200"
                      >
                        <option value="">{t('unassignedDmOnly')}</option>
                        {players.map((p) => (
                          <option key={p.id} value={p.id}>
                            {t('playerPrefix', { name: p.display_name })}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {showPermissions && (
          <div className="mt-4 pt-4 border-t border-amber-500/20 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-display font-bold uppercase tracking-wider text-amber-200">
                  {isFa ? 'تنظیمات دسترسی بازیکنان' : 'Global Player Permissions'}
                </h3>
                <p className="text-[11px] text-zinc-400">
                  {isFa
                    ? 'الگوی پیش‌فرض برای تمام بازیکنان (یا شخصی‌سازی برای هر شخصیت)'
                    : 'Default preset for all players (can be overridden per character below).'}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['standard', 'advanced', 'restricted'] as PermissionPreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => void onSaveGlobalPermissions(getPermissionsPreset(preset))}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold capitalize transition ${
                      globalPermissions.preset === preset
                        ? 'bg-amber-500 text-black border-amber-300 font-bold'
                        : 'bg-black/50 border-zinc-700 text-zinc-300 hover:border-amber-400/50'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {(
                [
                  ['canEditAbilities', isFa ? 'ویرایش امتیازهای اصلی' : 'Edit Ability Scores'],
                  ['canEditLevelsAndClasses', isFa ? 'ویرایش سطح و کلاس' : 'Edit Levels & Classes'],
                  ['canEditIdentity', isFa ? 'ویرایش نژاد و زیرکلاس' : 'Edit Race & Subclass'],
                  ['canEditStatOverrides', isFa ? 'بازنویسی آمار و Max HP' : 'Stat & Max HP Overrides'],
                  ['canEditCustomFeatures', isFa ? 'ویرایش توانایی‌های سفارشی' : 'Custom Features'],
                  ['canEditInventory', isFa ? 'مدیریت تجهیزات' : 'Inventory & Items'],
                  ['canEditSpells', isFa ? 'مدیریت جادوها' : 'Spells & Spellbook'],
                  ['canEditNotesAndPortrait', isFa ? 'یادداشت و تصویر چهره' : 'Notes & Portrait'],
                ] as Array<[keyof PlayerPermissions, string]>
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 rounded-lg bg-black/45 border border-zinc-800 px-2.5 py-2 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(globalPermissions[key])}
                    onChange={(e) =>
                      void onSaveGlobalPermissions({
                        ...globalPermissions,
                        preset: 'custom',
                        [key]: e.target.checked,
                      })
                    }
                  />
                  <span className="text-zinc-200">{label}</span>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
              <span className="font-semibold text-amber-200">
                {isFa ? 'نیازمند تایید DM:' : 'Require DM Approval For:'}
              </span>
              {(
                [
                  ['ability_scores', 'Ability Scores'],
                  ['class_levels', 'Class Levels'],
                  ['race_or_subclass', 'Race / Subclass'],
                  ['max_hp_override', 'Max HP'],
                  ['stat_overrides', 'Stat Overrides'],
                  ['custom_features', 'Custom Features'],
                ] as Array<[SignificantChangeType, string]>
              ).map(([reqKey, reqLabel]) => {
                const active = globalPermissions.requireApprovalFor.includes(reqKey);
                return (
                  <button
                    key={reqKey}
                    type="button"
                    onClick={() => {
                      const nextList = active
                        ? globalPermissions.requireApprovalFor.filter((x) => x !== reqKey)
                        : [...globalPermissions.requireApprovalFor, reqKey];
                      void onSaveGlobalPermissions({
                        ...globalPermissions,
                        preset: 'custom',
                        requireApprovalFor: nextList,
                      });
                    }}
                    className={`px-2 py-0.5 rounded border transition ${
                      active
                        ? 'bg-violet-500/25 border-violet-400 text-violet-100'
                        : 'bg-black/40 border-zinc-800 text-zinc-500'
                    }`}
                  >
                    {reqLabel}
                  </button>
                );
              })}
            </div>

            {/* Per-character override */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {characters.map((c) => (
                <div
                  key={`perm-${c.id}`}
                  className="rounded-lg bg-black/40 border border-amber-500/15 px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-amber-100 truncate font-medium">{c.name}</span>
                  <select
                    value={c.player_permissions?.preset ?? 'inherit'}
                    onChange={(e) => {
                      const val = e.target.value;
                      void onSetCharacterPermissions(
                        c.id,
                        val === 'inherit' ? null : getPermissionsPreset(val as PermissionPreset),
                      );
                    }}
                    className="rounded bg-black/70 border border-zinc-700 px-1.5 py-1 text-[11px] text-zinc-200"
                  >
                    <option value="inherit">{isFa ? 'پیش‌فرض' : 'Global'}</option>
                    <option value="standard">Standard</option>
                    <option value="advanced">Advanced</option>
                    <option value="restricted">Restricted</option>
                  </select>
                </div>
              ))}
            </div>

            {/* Pending Approvals */}
            {changeRequests.length > 0 && (
              <div className="rounded-xl bg-amber-950/25 border border-amber-400/40 p-3 flex flex-col gap-2">
                <span className="text-xs font-display font-bold uppercase tracking-wider text-amber-200">
                  {isFa ? 'درخواست‌های در انتظار تایید' : 'Pending Player Change Requests'}
                </span>
                {changeRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-black/50 border border-amber-500/20 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-amber-100">
                        {req.character_name} ({req.player_name}) — {req.summary}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        {req.change_type} • {new Date(req.created_at).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void onReviewChangeRequest(req.id, 'approved')}
                        className="px-2.5 py-1 rounded bg-emerald-600/35 hover:bg-emerald-600/55 border border-emerald-400/50 text-emerald-100 font-semibold"
                      >
                        {isFa ? 'تایید' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onReviewChangeRequest(req.id, 'rejected')}
                        className="px-2.5 py-1 rounded bg-rose-600/30 hover:bg-rose-600/50 border border-rose-400/50 text-rose-100 font-semibold"
                      >
                        {isFa ? 'رد' : 'Decline'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {showImporter && (
          <DmCodexImportCard
            onImportComplete={onRefreshDm}
            onClose={() => setShowImporter(false)}
          />
        )}
      </OrnateCard>

      {/* Suppress unused icon */}
      <span className="hidden">
        <UserPlus />
      </span>
    </div>
  );
}
