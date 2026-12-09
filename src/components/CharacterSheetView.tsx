import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Backpack,
  BookOpen,
  Brain,
  Calculator,
  CheckCircle2,
  Crown,
  Dices,
  Dog,
  Edit3,
  Eye,
  Flame,
  Footprints,
  Heart,
  HeartPulse,
  History,
  Info,
  LayoutDashboard,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ScrollText,
  Shield,
  Skull,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Swords,
  Trash2,
  Wand2,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  ABILITY_DEFINITIONS,
  DEFAULT_DASHBOARD_PREFERENCES,
  EXHAUSTION_2014_EFFECTS,
  SKILL_DEFINITIONS,
  STANDARD_CONDITIONS,
  applyRestToSheet,
  computeActionAttackBonus,
  computeActionDamageFormula,
  computeCharacterSheet,
  formatSigned,
  getPermissionsPreset,
  normalizeSheet,
} from '../engine/rulesEngine';
import type {
  CharacterRecord,
  CharacterSheet,
  CrestKey,
  HistoryRecord,
  ModifierTarget,
  PlayerPermissions,
  ProficiencyTier,
  RuleModifier,
  Ruleset,
} from '../types/codex';
import {
  AbilityIcon,
  CREST_OPTIONS,
  CharacterCrest,
  OrnateCard,
  SkillIcon,
} from './FantasyArt';
import { ClassFeaturesDashboard } from './sheet/ClassFeaturesDashboard';
import { CombatActionsPanel } from './sheet/CombatActionsPanel';
import { CompanionsFormsPanel } from './sheet/CompanionsFormsPanel';
import { DashboardCustomizeModal } from './sheet/DashboardCustomizeModal';
import { FeaturesLorePanel } from './sheet/FeaturesLorePanel';
import { InventoryWealthPanel } from './sheet/InventoryWealthPanel';
import { SpellsGrimoirePanel } from './sheet/SpellsGrimoirePanel';
import { StatInspectorModal, type InspectTarget } from './sheet/StatInspectorModal';
import { SummonsPanel } from './sheet/SummonsPanel';
import {
  ABILITY_FA,
  EXHAUSTION_2014_FA,
  PROFICIENCY_TIER_FA,
  SKILL_FA,
  translateCondition,
  translateShortField,
} from '../i18n/dndTerms';
import { useI18n } from '../i18n/I18nContext';
import { callCodex } from '../lib/supabase';
import type { HomebrewEntryRow } from '../types/compendium';

interface CharacterSheetViewProps {
  character: CharacterRecord;
  isDm: boolean;
  globalPermissions?: PlayerPermissions;
  homebrewRows?: HomebrewEntryRow[];
  onSave: (
    characterId: string,
    payload: {
      name: string;
      ruleset: Ruleset;
      sheet: CharacterSheet;
      dmNotes?: string;
      summary: string;
    },
  ) => Promise<void>;
  onRollD20: (label: string, modifier: number) => Promise<void>;
  onRollExpression: (expression: string, label: string) => Promise<void>;
  onLoadHistory?: (characterId: string) => Promise<HistoryRecord[]>;
  onRestoreHistory?: (characterId: string, historyId: string) => Promise<void>;
}

type SheetTab = 'core' | 'combat' | 'spells' | 'inventory' | 'features' | 'companions' | 'summons';

const PROFICIENCY_ORDER: ProficiencyTier[] = ['none', 'half', 'proficient', 'expertise'];

const MODIFIER_TARGETS: Array<{ value: ModifierTarget; label: string }> = [
  { value: 'ac', label: 'Armor Class' },
  { value: 'initiative', label: 'Initiative' },
  { value: 'speed', label: 'Speed' },
  { value: 'hp_max', label: 'Max HP' },
  { value: 'proficiency', label: 'Proficiency Bonus' },
  { value: 'spell_dc', label: 'Spell Save DC' },
  { value: 'spell_attack', label: 'Spell Attack Bonus' },
  ...ABILITY_DEFINITIONS.map((a) => ({
    value: `ability:${a.key}` as ModifierTarget,
    label: `Ability: ${a.label}`,
  })),
  ...ABILITY_DEFINITIONS.map((a) => ({
    value: `save:${a.key}` as ModifierTarget,
    label: `Save: ${a.label}`,
  })),
  ...SKILL_DEFINITIONS.map((s) => ({
    value: `skill:${s.id}` as ModifierTarget,
    label: `Skill: ${s.name}`,
  })),
];

function nextProficiency(current: ProficiencyTier): ProficiencyTier {
  const idx = PROFICIENCY_ORDER.indexOf(current);
  return PROFICIENCY_ORDER[(idx + 1) % PROFICIENCY_ORDER.length];
}

export function CharacterSheetView({
  character,
  isDm,
  globalPermissions,
  homebrewRows = [],
  onSave,
  onRollD20,
  onRollExpression,
  onLoadHistory,
  onRestoreHistory,
}: CharacterSheetViewProps) {
  const { lang, isFa, t, trEntry } = useI18n();
  const effectivePermissions = useMemo<PlayerPermissions>(
    () =>
      isDm
        ? getPermissionsPreset('advanced')
        : character.player_permissions ?? globalPermissions ?? getPermissionsPreset('standard'),
    [isDm, character.player_permissions, globalPermissions],
  );
  const [sheet, setSheet] = useState<CharacterSheet>(() =>
    normalizeSheet(character.sheet, character.name, character.ruleset),
  );
  const [dmNotes, setDmNotes] = useState<string>(character.dm_notes ?? '');
  const [ruleset, setRuleset] = useState<Ruleset>(character.ruleset);
  const [activeTab, setActiveTab] = useState<SheetTab>('core');
  const [editStatsMode, setEditStatsMode] = useState<boolean>(false);
  const [showDashboardCustomize, setShowDashboardCustomize] = useState<boolean>(false);
  const [inspectTarget, setInspectTarget] = useState<InspectTarget | null>(null);
  const [undoStack, setUndoStack] = useState<Array<{ sheet: CharacterSheet; summary: string }>>([]);
  const [showAddModifier, setShowAddModifier] = useState<boolean>(false);
  const [saveState, setSaveState] = useState<'synced' | 'saving' | 'dirty' | 'error'>('synced');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [editingOverrides, setEditingOverrides] = useState(false);
  const [hpDelta, setHpDelta] = useState('5');
  const [skillFilter, setSkillFilter] = useState('');
  const [customCondition, setCustomCondition] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [historyItems, setHistoryItems] = useState<HistoryRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});

  // Homebrew modifier builder form
  const [modSource, setModSource] = useState('');
  const [modTarget, setModTarget] = useState<ModifierTarget>('ac');
  const [modMode, setModMode] = useState<'add' | 'set'>('add');
  const [modValue, setModValue] = useState('1');

  const lastSyncedRevRef = useRef<number>(character.revision);
  const lastCharacterIdRef = useRef<string>(character.id);
  const debounceTimerRef = useRef<number | null>(null);
  const lastFailedSummaryRef = useRef<string>('Saved character sheet');

  useEffect(() => {
    if (
      character.id !== lastCharacterIdRef.current ||
      character.revision !== lastSyncedRevRef.current
    ) {
      lastCharacterIdRef.current = character.id;
      lastSyncedRevRef.current = character.revision;
      setSheet(normalizeSheet(character.sheet, character.name, character.ruleset));
      setDmNotes(character.dm_notes ?? '');
      setRuleset(character.ruleset);
      setSaveState('synced');
    }
  }, [character]);

  const summonAssetPathsKey = useMemo(() => {
    const paths = new Set<string>();
    for (const s of sheet.summons ?? []) {
      if (s.assets?.livingPath) paths.add(s.assets.livingPath);
      if (s.assets?.undeadPath) paths.add(s.assets.undeadPath);
      if (s.assets?.statBlockPath) paths.add(s.assets.statBlockPath);
      if (s.assets?.sheetPath) paths.add(s.assets.sheetPath);
    }
    for (const c of sheet.companions ?? []) {
      if (c.assets?.statBlockPath) paths.add(c.assets.statBlockPath);
      if (c.assets?.portraitPath) paths.add(c.assets.portraitPath);
    }
    return Array.from(paths).sort().join('|');
  }, [sheet.summons, sheet.companions]);

  useEffect(() => {
    if (!summonAssetPathsKey) return;
    const paths = summonAssetPathsKey.split('|').filter(Boolean);
    if (paths.length === 0) return;

    let cancelled = false;
    callCodex<{ urls: Record<string, string> }>(
      'asset.getSignedUrls',
      { paths },
      { useDmToken: isDm, useDeviceToken: !isDm },
    )
      .then((res) => {
        if (!cancelled && res?.urls) {
          setSignedUrls((prev) => ({ ...prev, ...res.urls }));
        }
      })
      .catch(() => {
        // Signed URLs may be unavailable before storage migration/upload
      });

    return () => {
      cancelled = true;
    };
  }, [summonAssetPathsKey, isDm]);

  const computed = useMemo(() => computeCharacterSheet(sheet, ruleset), [sheet, ruleset]);

  async function commitSave(
    nextSheet: CharacterSheet,
    nextRuleset: Ruleset,
    nextDmNotes: string,
    summary: string,
  ) {
    setSaveState('saving');
    setSaveError(null);
    try {
      await onSave(character.id, {
        name: nextSheet.identity.name.trim() || character.name,
        ruleset: nextRuleset,
        sheet: nextSheet,
        dmNotes: isDm ? nextDmNotes : undefined,
        summary,
      });
      setSaveState('synced');
    } catch (err) {
      lastFailedSummaryRef.current = summary;
      setSaveState('error');
      setSaveError(err instanceof Error ? err.message : t('saveFailed'));
    }
  }

  function scheduleUpdate(
    updater: (prev: CharacterSheet) => CharacterSheet,
    summary: string,
    immediate = false,
    recordUndo = true,
  ) {
    setSheet((prev) => {
      const next = updater(prev);
      if (recordUndo && next !== prev) {
        setUndoStack((stack) => [...stack.slice(-24), { sheet: prev, summary }]);
      }
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);

      if (immediate) {
        void commitSave(next, ruleset, dmNotes, summary);
      } else {
        setSaveState('dirty');
        debounceTimerRef.current = window.setTimeout(() => {
          void commitSave(next, ruleset, dmNotes, summary);
        }, 650);
      }
      return next;
    });
  }

  function handleUndo() {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((stack) => stack.slice(0, -1));
    scheduleUpdate(() => last.sheet, `Undo: ${last.summary}`, true, false);
  }

  function applyDamageOrHeal(kind: 'damage' | 'heal') {
    const amount = Math.max(0, Math.trunc(Number(hpDelta) || 0));
    if (amount <= 0) return;

    scheduleUpdate(
      (prev) => {
        let current = prev.combat.hpCurrent;
        let temp = prev.combat.hpTemp;
        const maxHp = computeCharacterSheet(prev, ruleset).hpMax.total;

        if (kind === 'damage') {
          const absorbed = Math.min(temp, amount);
          temp -= absorbed;
          const remaining = amount - absorbed;
          current = Math.max(0, current - remaining);
        } else {
          current = Math.min(maxHp, current + amount);
        }

        return {
          ...prev,
          combat: { ...prev.combat, hpCurrent: current, hpTemp: temp },
        };
      },
      kind === 'damage' ? `Took ${amount} damage` : `Healed ${amount} HP`,
      true,
    );
  }

  function handleAddModifier(e: React.FormEvent) {
    e.preventDefault();
    const cleanSource = modSource.trim();
    const numericVal = Math.trunc(Number(modValue) || 0);
    if (!cleanSource) return;

    const newMod: RuleModifier = {
      id: crypto.randomUUID(),
      source: cleanSource,
      target: modTarget,
      mode: modMode,
      value: numericVal,
      active: true,
    };

    scheduleUpdate(
      (prev) => ({ ...prev, modifiers: [...(prev.modifiers ?? []), newMod] }),
      `Added modifier: ${cleanSource}`,
      true,
    );
    setModSource('');
  }

  function toggleCondition(cond: string) {
    scheduleUpdate(
      (prev) => {
        const exists = prev.conditions.includes(cond);
        return {
          ...prev,
          conditions: exists
            ? prev.conditions.filter((c) => c !== cond)
            : [...prev.conditions, cond],
        };
      },
      `Toggled condition: ${cond}`,
      true,
    );
  }

  async function toggleHistoryDrawer() {
    const nextOpen = !showHistory;
    setShowHistory(nextOpen);
    if (nextOpen && onLoadHistory) {
      setLoadingHistory(true);
      try {
        const items = await onLoadHistory(character.id);
        setHistoryItems(items);
      } finally {
        setLoadingHistory(false);
      }
    }
  }

  const hpPct =
    computed.hpMax.total > 0
      ? Math.max(0, Math.min(100, Math.round((sheet.combat.hpCurrent / computed.hpMax.total) * 100)))
      : 0;

  const hpBarColor =
    hpPct > 55
      ? 'from-emerald-600 to-emerald-400'
      : hpPct > 25
        ? 'from-amber-600 to-amber-400'
        : 'from-rose-700 to-rose-500';

  const filteredSkills = SKILL_DEFINITIONS.filter((s) => {
    const q = skillFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      SKILL_FA[s.id].toLowerCase().includes(q) ||
      s.ability.toLowerCase().includes(q) ||
      ABILITY_FA[s.ability].label.toLowerCase().includes(q)
    );
  });

  const showSummonsTab =
    (sheet.summons?.length ?? 0) > 0 ||
    Boolean(sheet.summonControlRules) ||
    character.codex_id === 'melly' ||
    sheet.identity.codexId === 'melly' ||
    sheet.identity.name.trim().toLowerCase() === 'melly';

  useEffect(() => {
    if (activeTab === 'summons' && !showSummonsTab) {
      setActiveTab('core');
    }
  }, [activeTab, showSummonsTab]);

  const activeSummonsCount = (sheet.summons ?? []).filter((s) => s.summoning.active).length;
  const totalSummonsCount = (sheet.summons ?? []).length;

  const quickAttacks = useMemo(
    () =>
      sheet.actions
        .filter((a) => a.attackAbility !== 'none' || Boolean(a.damageFormula?.trim()))
        .slice(0, 4),
    [sheet.actions],
  );

  const hasSpellcasting =
    sheet.spells.length > 0 ||
    sheet.spellcasting.saveDcOverride !== null ||
    sheet.spellcasting.attackOverride !== null ||
    Object.values(sheet.spellcasting.slots ?? {}).some((s) => (s?.max ?? 0) > 0) ||
    (sheet.spellcasting.pactSlots?.max ?? 0) > 0;

  const codexPrefix = character.codex_id || sheet.identity.codexId || '';

  const tabs: Array<{ id: SheetTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'core', label: t('tabCore'), icon: <Shield className="w-3.5 h-3.5" /> },
    {
      id: 'combat',
      label: t('tabCombat'),
      icon: <Swords className="w-3.5 h-3.5" />,
      badge: sheet.actions.length + sheet.resources.length || undefined,
    },
    {
      id: 'spells',
      label: t('tabSpells'),
      icon: <Wand2 className="w-3.5 h-3.5" />,
      badge: sheet.spells.length || undefined,
    },
    {
      id: 'inventory',
      label: t('tabInventory'),
      icon: <Backpack className="w-3.5 h-3.5" />,
      badge: sheet.inventory.length || undefined,
    },
    {
      id: 'features',
      label: t('tabFeatures'),
      icon: <ScrollText className="w-3.5 h-3.5" />,
      badge: sheet.features.length || undefined,
    },
    {
      id: 'companions',
      label:
        character.codex_id === 'seren' ||
        sheet.identity.codexId === 'seren' ||
        sheet.companions.length > 0
          ? t('tabCompanions')
          : t('tabCompanionsForms'),
      icon: <Dog className="w-3.5 h-3.5" />,
      badge: sheet.companions.length + sheet.forms.length || undefined,
    },
    ...(showSummonsTab
      ? [
          {
            id: 'summons' as const,
            label: t('tabSummons'),
            icon: <Skull className="w-3.5 h-3.5 text-violet-300" />,
            badge: (sheet.summons ?? []).length || undefined,
          },
        ]
      : []),
  ];

  const activeTabHint =
    activeTab === 'core'
      ? t('hintCore')
      : activeTab === 'combat'
        ? t('hintCombat')
        : activeTab === 'spells'
          ? t('hintSpells')
          : activeTab === 'inventory'
            ? t('hintInventory')
            : activeTab === 'features'
              ? t('hintFeatures')
              : activeTab === 'companions'
                ? t('hintCompanions')
                : t('hintSummons');

  function localizeAcBreakdown(items: string[]): string {
    if (!isFa) return items.join(' • ');
    const armorTr = codexPrefix ? sheet.fa?.[`${codexPrefix}:armor`]?.n : undefined;
    if (armorTr && items.length <= 2) {
      return armorTr;
    }
    return items.map((s) => translateShortField(s, 'fa')).join(' • ');
  }

  return (
    <div className="flex flex-col gap-5">
      {/* ACTIVE FORM OR CONCENTRATION ALERT BANNER */}
      {(computed.activeFormName || sheet.spellcasting.concentratingOn) && (
        <div className="flex flex-wrap items-center gap-2.5">
          {computed.activeFormName && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-violet-950/60 border border-violet-400/50 text-xs text-violet-100">
              <Flame className="w-4 h-4 text-violet-300" />
              <span>
                {t('activeForm')} <strong>{computed.activeFormName}</strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  scheduleUpdate(
                    (prev) => ({ ...prev, activeFormId: null }),
                    'Reverted to true form',
                    true,
                  )
                }
                className="underline text-emerald-300 hover:text-emerald-200 ms-1"
              >
                {t('revert')}
              </button>
            </div>
          )}

          {sheet.spellcasting.concentratingOn && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-950/55 border border-emerald-400/50 text-xs text-emerald-100">
              <Brain className="w-4 h-4 text-emerald-300" />
              <span>
                {t('concentrating')}{' '}
                <strong>
                  {
                    trEntry(
                      sheet.fa,
                      `spell:${sheet.spellcasting.concentratingOn.toLowerCase()}`,
                      sheet.spellcasting.concentratingOn,
                    ).name
                  }
                </strong>
              </span>
            </div>
          )}
        </div>
      )}

      {/* HERO BANNER */}
      <OrnateCard className="p-4 sm:p-6" glow="gold">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="relative shrink-0">
              {sheet.identity.portraitUrl ? (
                <img
                  src={sheet.identity.portraitUrl}
                  alt={sheet.identity.name}
                  className="w-18 h-18 sm:w-22 sm:h-22 rounded-xl object-cover border-2 border-amber-400/60 shadow-lg"
                />
              ) : (
                <div className="w-18 h-18 sm:w-22 sm:h-22 rounded-xl bg-gradient-to-br from-[#1f2232] via-[#13141d] to-[#0a0b10] border-2 border-amber-400/50 flex items-center justify-center text-amber-300 shadow-inner">
                  <CharacterCrest crest={sheet.identity.crest ?? 'd20'} className="w-10 h-10" />
                </div>
              )}
              <button
                type="button"
                onClick={() => setInspectTarget({ type: 'classes_level' })}
                title={isFa ? 'ویرایش سطح و کلاس‌ها' : 'Edit Level & Classes'}
                className="absolute -bottom-2 -end-2 px-2 py-0.5 rounded-full bg-[#0e1017] border border-amber-400/70 hover:border-amber-300 text-[11px] font-mono-num font-bold text-amber-200 shadow transition"
              >
                {t('lvlShort', { lvl: computed.effectiveLevel })}
              </button>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-amber-100 tracking-wide truncate">
                  {sheet.identity.name}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-violet-500/20 text-violet-200 border border-violet-400/40">
                  {ruleset === 'homebrew' ? (isFa ? 'سفارشی' : 'Homebrew') : `${ruleset} 5e`}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    scheduleUpdate(
                      (prev) => ({
                        ...prev,
                        combat: { ...prev.combat, inspiration: !prev.combat.inspiration },
                      }),
                      sheet.combat.inspiration
                        ? 'Spent Heroic Inspiration'
                        : 'Gained Heroic Inspiration',
                      true,
                    )
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border transition ${
                    sheet.combat.inspiration
                      ? 'bg-amber-400/20 border-amber-300 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.3)]'
                      : 'bg-black/40 border-zinc-700 text-zinc-400 hover:text-amber-200'
                  }`}
                >
                  <Star
                    className={`w-3.5 h-3.5 ${sheet.combat.inspiration ? 'fill-amber-300 text-amber-300' : ''}`}
                  />
                  {t('inspiration')}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setInspectTarget({ type: 'identity_quick' })}
                className="font-lore text-base sm:text-lg text-zinc-300 hover:text-amber-100 mt-1 text-start transition"
                title={isFa ? 'کلیک برای ویرایش نژاد، کلاس و پیشینه' : 'Click to edit race, background & XP'}
              >
                {translateShortField(sheet.identity.race, lang)} •{' '}
                {translateShortField(sheet.identity.classSummary, lang)}
                {sheet.identity.subclass
                  ? ` (${translateShortField(sheet.identity.subclass, lang)})`
                  : ''}{' '}
                •{' '}
                <span className="text-amber-200/80">
                  {translateShortField(sheet.identity.background, lang)}
                </span>
              </button>

              <div className="flex flex-wrap items-center gap-3 mt-2 text-xs">
                {saveState === 'synced' && (
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />{' '}
                    {t('syncedOnline', { rev: character.revision })}
                  </span>
                )}
                {saveState === 'saving' && (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Save className="w-3.5 h-3.5 animate-pulse" /> {t('savingCodex')}
                  </span>
                )}
                {saveState === 'dirty' && (
                  <span className="inline-flex items-center gap-1 text-amber-200/80">
                    {t('pendingAutoSave')}
                  </span>
                )}
                {saveState === 'error' && (
                  <span className="inline-flex items-center gap-2 text-rose-300">
                    <AlertTriangle className="w-3.5 h-3.5" /> {saveError || t('saveFailed')}
                    <button
                      type="button"
                      onClick={() =>
                        void commitSave(sheet, ruleset, dmNotes, lastFailedSummaryRef.current)
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/50 text-rose-100 font-semibold transition"
                    >
                      <RefreshCw className="w-3 h-3" /> {t('retrySave')}
                    </button>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Action Buttons including Play/Edit Mode, Short & Long Rest */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditStatsMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition ${
                editStatsMode
                  ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                  : 'bg-sky-600/20 hover:bg-sky-600/30 border-sky-400/45 text-sky-100'
              }`}
              title={editStatsMode ? t('editStatsHint') : t('playModeHint')}
            >
              {editStatsMode ? (
                <>
                  <Wrench className="w-3.5 h-3.5 text-amber-300" />
                  {isFa ? 'حالت ویرایش' : 'Edit Mode'}
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-sky-300" />
                  {isFa ? 'حالت بازی' : 'Gameplay Mode'}
                </>
              )}
            </button>

            {(isDm || effectivePermissions.canCustomizeDashboard) && (
              <button
                type="button"
                onClick={() => setShowDashboardCustomize(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border bg-black/40 border-amber-500/25 text-zinc-200 hover:border-amber-400/60 transition"
                title={isFa ? 'شخصی‌سازی داشبورد' : 'Customize Dashboard'}
              >
                <LayoutDashboard className="w-3.5 h-3.5 text-amber-300" />
                <span className="hidden sm:inline">{isFa ? 'چیدمان' : 'Layout'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                scheduleUpdate(
                  (prev) => applyRestToSheet(prev, 'short'),
                  'Completed Short Rest',
                  true,
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border bg-emerald-600/20 hover:bg-emerald-600/35 border-emerald-400/45 text-emerald-200 transition"
              title={
                isFa
                  ? 'بازیابی منابع استراحت کوتاه و سهمیه‌های پیمان'
                  : 'Recover Short Rest resources & Pact Magic slots'
              }
            >
              <Sun className="w-3.5 h-3.5" />
              {t('shortRest')}
            </button>

            <button
              type="button"
              onClick={() =>
                scheduleUpdate(
                  (prev) => applyRestToSheet(prev, 'long'),
                  'Completed Long Rest',
                  true,
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border bg-violet-600/20 hover:bg-violet-600/35 border-violet-400/45 text-violet-100 transition"
              title={
                isFa
                  ? 'بازیابی کامل جان، سهمیه‌های جادو، پرتاب‌های نجات مرگ و منابع'
                  : 'Restore full HP, spell slots, death saves, and resources'
              }
            >
              <Moon className="w-3.5 h-3.5" />
              {t('longRest')}
            </button>

            <button
              type="button"
              onClick={() => setEditingIdentity((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition ${
                editingIdentity
                  ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                  : 'bg-black/40 border-amber-500/25 text-zinc-200 hover:border-amber-400/60'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5 text-amber-300" />
              {t('identity')}
            </button>

            <button
              type="button"
              onClick={() => setEditingOverrides((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition ${
                editingOverrides
                  ? 'bg-violet-500/25 border-violet-400 text-violet-100'
                  : 'bg-black/40 border-amber-500/25 text-zinc-200 hover:border-violet-400/60'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 text-violet-300" />
              {isDm ? t('dmOverrides') : t('overrides')}
            </button>

            {undoStack.length > 0 && (
              <button
                type="button"
                onClick={handleUndo}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/45 text-amber-200 transition"
                title={undoStack[undoStack.length - 1]?.summary}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {isFa ? `واگرد (${undoStack.length})` : `Undo (${undoStack.length})`}
              </button>
            )}

            {isDm && onLoadHistory && (
              <button
                type="button"
                onClick={toggleHistoryDrawer}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border bg-black/40 border-amber-500/25 text-zinc-200 hover:border-emerald-400/60 transition"
              >
                <History className="w-3.5 h-3.5 text-emerald-300" />
                {t('history')}
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Identity Editor */}
        {editingIdentity && (
          <div className="mt-5 pt-5 border-t border-amber-500/20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              {isFa ? 'نام شخصیت' : 'Character Name'}
              <input
                type="text"
                value={sheet.identity.name}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      identity: { ...prev.identity, name: e.target.value },
                    }),
                    'Updated character name',
                  )
                }
                className="rounded-lg bg-black/50 border border-amber-500/25 px-3 py-2 text-sm text-amber-100 focus:outline-none focus:border-amber-400"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              {isFa ? 'سطح (۱ تا ۲۰)' : 'Level (1–20)'}
              <input
                type="number"
                min={1}
                max={20}
                value={sheet.identity.level}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      identity: {
                        ...prev.identity,
                        level: Math.max(1, Math.min(20, Math.trunc(Number(e.target.value) || 1))),
                      },
                    }),
                    'Changed character level',
                  )
                }
                className="rounded-lg bg-black/50 border border-amber-500/25 px-3 py-2 text-sm font-mono-num text-amber-100 focus:outline-none focus:border-amber-400"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              {isFa ? 'نژاد / گونه' : 'Race / Species'}
              <input
                type="text"
                value={sheet.identity.race}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      identity: { ...prev.identity, race: e.target.value },
                    }),
                    'Updated race/species',
                  )
                }
                className="rounded-lg bg-black/50 border border-amber-500/25 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              {isFa ? 'نسخه قوانین' : 'Ruleset Edition'}
              <select
                value={ruleset}
                onChange={(e) => {
                  const nextR = e.target.value as Ruleset;
                  setRuleset(nextR);
                  const nextSheet = { ...sheet, meta: { ...sheet.meta, ruleset: nextR } };
                  setSheet(nextSheet);
                  void commitSave(nextSheet, nextR, dmNotes, `Switched ruleset to ${nextR}`);
                }}
                className="rounded-lg bg-black/70 border border-amber-500/25 px-3 py-2 text-sm text-amber-100 focus:outline-none focus:border-amber-400"
              >
                <option value="2014">D&amp;D 5e (2014)</option>
                <option value="2024">D&amp;D 5e (2024)</option>
                <option value="homebrew">{isFa ? 'هوم‌برو (سفارشی)' : 'Custom Homebrew'}</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              {isFa ? 'کلاس' : 'Class'}
              <input
                type="text"
                value={sheet.identity.classSummary}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      identity: { ...prev.identity, classSummary: e.target.value },
                    }),
                    'Updated class',
                  )
                }
                className="rounded-lg bg-black/50 border border-amber-500/25 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              {isFa ? 'زیرکلاس' : 'Subclass'}
              <input
                type="text"
                value={sheet.identity.subclass}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      identity: { ...prev.identity, subclass: e.target.value },
                    }),
                    'Updated subclass',
                  )
                }
                className="rounded-lg bg-black/50 border border-amber-500/25 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              {isFa ? 'پیشینه (Background)' : 'Background'}
              <input
                type="text"
                value={sheet.identity.background}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      identity: { ...prev.identity, background: e.target.value },
                    }),
                    'Updated background',
                  )
                }
                className="rounded-lg bg-black/50 border border-amber-500/25 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              {isFa ? 'گرایش (Alignment)' : 'Alignment'}
              <input
                type="text"
                value={sheet.identity.alignment}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      identity: { ...prev.identity, alignment: e.target.value },
                    }),
                    'Updated alignment',
                  )
                }
                className="rounded-lg bg-black/50 border border-amber-500/25 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              {isFa ? 'لینک تصویر چهره (اختیاری)' : 'Portrait Image URL (optional)'}
              <input
                type="url"
                value={sheet.identity.portraitUrl}
                placeholder="https://..."
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      identity: { ...prev.identity, portraitUrl: e.target.value },
                    }),
                    'Updated portrait URL',
                  )
                }
                className="rounded-lg bg-black/50 border border-amber-500/25 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
              />
            </label>

            <div className="sm:col-span-2 lg:col-span-4 flex flex-col gap-1.5">
              <span className="text-xs text-zinc-400">
                {isFa ? 'نشان شخصیت' : 'Character Crest Emblem'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {CREST_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() =>
                      scheduleUpdate(
                        (prev) => ({
                          ...prev,
                          identity: { ...prev.identity, crest: opt.key as CrestKey },
                        }),
                        `Changed crest to ${opt.label}`,
                        true,
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border transition ${
                      sheet.identity.crest === opt.key
                        ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                        : 'bg-black/40 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span className={opt.accent}>
                      <CharacterCrest crest={opt.key} className="w-4 h-4" />
                    </span>
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* DM History & Restore Drawer */}
        {isDm && showHistory && (
          <div className="mt-5 pt-5 border-t border-emerald-500/25">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-2">
                <History className="w-4 h-4" />{' '}
                {isFa ? 'تاریخچه نسخه‌ها و بازیابی سریع' : 'Revision History & 1-Click Restore'}
              </h3>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="text-xs text-zinc-400 hover:text-zinc-200"
              >
                {t('closeBtn')}
              </button>
            </div>
            {loadingHistory ? (
              <p className="text-xs text-zinc-400">
                {isFa ? 'در حال بارگذاری تاریخچه...' : 'Loading snapshots...'}
              </p>
            ) : historyItems.length === 0 ? (
              <p className="text-xs text-zinc-500">
                {isFa ? 'هنوز نسخه‌ای ثبت نشده است.' : 'No history snapshots recorded yet.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-60 overflow-y-auto pe-1">
                {historyItems.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-black/45 border border-amber-500/15 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-amber-100 truncate">
                        Rev #{h.revision} — {h.summary}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        {h.actor_name} ({h.actor_role.toUpperCase()}) •{' '}
                        {new Date(h.created_at).toLocaleString()}
                      </div>
                    </div>
                    {onRestoreHistory && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onRestoreHistory(character.id, h.id);
                          setShowHistory(false);
                        }}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-200 border border-emerald-400/40 transition"
                      >
                        <RotateCcw className="w-3 h-3" /> {isFa ? 'بازیابی' : 'Restore'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </OrnateCard>

      {/* COMBAT VITALS STRIP */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-6 gap-3">
        <OrnateCard className="p-3.5 flex flex-col justify-between codex-panel-hover">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-amber-200/90">
              <Shield className="w-4 h-4 text-amber-300" /> {t('armorClass')}
            </span>
            {computed.ac.overridden && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-500/25 text-violet-200 border border-violet-400/40">
                {t('overrideTag')}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setInspectTarget({ type: 'ac' })}
            className="mt-2 text-start font-mono-num text-3xl font-bold text-amber-100 hover:text-amber-300 transition flex items-baseline gap-2"
            title={computed.ac.breakdown.join(' | ')}
          >
            <span>{computed.ac.total}</span>
            <Calculator className="w-3.5 h-3.5 text-zinc-500" />
          </button>
          <p className="text-[11px] text-zinc-400 truncate mt-1">
            {localizeAcBreakdown(computed.ac.breakdown)}
          </p>
        </OrnateCard>

        <OrnateCard className="p-3.5 flex flex-col justify-between codex-panel-hover">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-amber-200/90">
              <Zap className="w-4 h-4 text-emerald-300" /> {t('initiative')}
            </span>
            <div className="flex items-center gap-1">
              {sheet.combat.initiativeAdvantage && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">
                  {t('advShort')}
                </span>
              )}
              <button
                type="button"
                onClick={() => setInspectTarget({ type: 'initiative' })}
                className="p-1 rounded hover:bg-white/10 text-zinc-400 hover:text-amber-200"
                title={isFa ? 'جزئیات و ویرایش' : 'Inspect / Edit'}
              >
                <Calculator className="w-3 h-3" />
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onRollD20(t('initiative'), computed.initiative.total)}
            className="mt-2 text-start group flex items-baseline gap-2"
            title={t('clickToRollD20')}
          >
            <span className="font-mono-num text-3xl font-bold text-emerald-300 group-hover:text-emerald-200 transition">
              {formatSigned(computed.initiative.total)}
            </span>
            <Dices className="w-4 h-4 text-zinc-500 group-hover:text-amber-300 transition" />
          </button>
          <p className="text-[11px] text-zinc-400 truncate mt-1">
            {sheet.combat.initiativeAdvantage ? t('advClickToRoll') : t('clickToRollD20')}
          </p>
        </OrnateCard>

        <OrnateCard className="p-3.5 flex flex-col justify-between codex-panel-hover">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-amber-200/90">
              <Footprints className="w-4 h-4 text-amber-300" /> {t('speed')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setInspectTarget({ type: 'speed' })}
            className="mt-2 text-start font-mono-num text-3xl font-bold text-amber-100 hover:text-amber-300 transition flex items-baseline gap-2"
          >
            <span>
              {computed.speed.total}{' '}
              <span className="text-sm font-sans text-zinc-400">{isFa ? 'فوت' : 'ft'}</span>
            </span>
            <Calculator className="w-3.5 h-3.5 text-zinc-500" />
          </button>
          <p className="text-[11px] text-zinc-400 truncate mt-1">
            {[
              `${isFa ? 'پیاده' : 'Walk'} ${computed.speed.total}`,
              sheet.combat.speedFly ? `${isFa ? 'پرواز' : 'Fly'} ${computed.speedFly.total}` : '',
              sheet.combat.speedClimb
                ? `${isFa ? 'صعود' : 'Climb'} ${computed.speedClimb.total}`
                : '',
              sheet.combat.speedSwim ? `${isFa ? 'شنا' : 'Swim'} ${computed.speedSwim.total}` : '',
            ]
              .filter(Boolean)
              .join(' • ')}
          </p>
        </OrnateCard>

        <OrnateCard className="p-3.5 flex flex-col justify-between codex-panel-hover">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-amber-200/90">
              <Award className="w-4 h-4 text-violet-300" /> {t('proficiency')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setInspectTarget({ type: 'proficiency' })}
            className="mt-2 text-start font-mono-num text-3xl font-bold text-violet-200 hover:text-violet-100 transition flex items-baseline gap-2"
          >
            <span>{formatSigned(computed.proficiencyBonus.total)}</span>
            <Calculator className="w-3.5 h-3.5 text-zinc-500" />
          </button>
          <p className="text-[11px] text-zinc-400 truncate mt-1">
            {t('levelBonus', { lvl: computed.effectiveLevel })}
          </p>
        </OrnateCard>

        <OrnateCard
          className={`p-3.5 col-span-2 flex flex-col justify-between ${
            sheet.combat.hpCurrent === 0 ? 'ring-2 ring-rose-500/70' : ''
          }`}
          glow="emerald"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
              <HeartPulse className="w-4 h-4" /> {t('hitPoints')}
            </span>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-zinc-400">{t('tempHp')}</span>
              <input
                type="number"
                min={0}
                value={sheet.combat.hpTemp}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      combat: {
                        ...prev.combat,
                        hpTemp: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                      },
                    }),
                    'Updated temporary HP',
                  )
                }
                className="w-14 rounded bg-black/50 border border-violet-400/35 px-2 py-0.5 text-center font-mono-num text-violet-200 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-2 flex items-baseline justify-between gap-3">
            <div className="flex items-baseline gap-1.5">
              <input
                type="number"
                min={0}
                value={sheet.combat.hpCurrent}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      combat: {
                        ...prev.combat,
                        hpCurrent: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                      },
                    }),
                    'Adjusted current HP',
                  )
                }
                className="w-20 rounded-lg bg-black/50 border border-amber-500/25 px-2 py-1 font-mono-num text-2xl font-bold text-amber-100 focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={() => setInspectTarget({ type: 'hp_max' })}
                className="text-zinc-400 hover:text-emerald-200 font-mono-num text-lg transition"
                title={isFa ? 'ویرایش حداکثر جان و تاس جان' : 'Inspect / Edit Max HP & Hit Dice'}
              >
                / {computed.hpMax.total}
              </button>
              {sheet.combat.hpTemp > 0 && (
                <span className="ms-1 px-1.5 py-0.5 rounded bg-violet-500/25 text-violet-200 font-mono-num text-xs">
                  +{sheet.combat.hpTemp}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              <input
                type="number"
                min={1}
                value={hpDelta}
                onChange={(e) => setHpDelta(e.target.value)}
                className="w-12 rounded-lg bg-black/50 border border-zinc-700 px-1.5 py-1.5 text-center font-mono-num text-xs text-zinc-100"
              />
              <button
                type="button"
                onClick={() => applyDamageOrHeal('damage')}
                className="px-2.5 py-1.5 rounded-lg bg-rose-600/30 hover:bg-rose-600/50 border border-rose-500/50 text-rose-200 text-xs font-semibold transition"
              >
                {t('dmgBtn')}
              </button>
              <button
                type="button"
                onClick={() => applyDamageOrHeal('heal')}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-500/50 text-emerald-200 text-xs font-semibold transition"
              >
                {t('healBtn')}
              </button>
            </div>
          </div>

          <div className="mt-2.5 h-2 rounded-full bg-black/60 overflow-hidden border border-white/10">
            <div
              className={`h-full bg-gradient-to-r ${hpBarColor} transition-all duration-300`}
              style={{ width: `${hpPct}%` }}
            />
          </div>

          {sheet.combat.hpCurrent === 0 && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-rose-950/60 border border-rose-500/60 px-2.5 py-1 text-[11px] text-rose-100">
              <span className="font-semibold animate-pulse">{t('deathSavesAlert')}</span>
              <button
                type="button"
                onClick={() => onRollD20(isFa ? 'پرتاب نجات مرگ' : 'Death Save', 0)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600/45 hover:bg-rose-600/70 border border-rose-300/60 text-white font-bold transition"
              >
                <Dices className="w-3 h-3" /> d20
              </button>
            </div>
          )}

          <div className="mt-2.5 flex items-center justify-between text-[11px] text-zinc-400">
            <div className="flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 text-emerald-400" />
              <span>{t('saves')}</span>
              {[1, 2, 3].map((n) => (
                <button
                  key={`succ-${n}`}
                  type="button"
                  onClick={() =>
                    scheduleUpdate(
                      (prev) => ({
                        ...prev,
                        combat: {
                          ...prev.combat,
                          deathSaves: {
                            ...prev.combat.deathSaves,
                            successes: prev.combat.deathSaves.successes === n ? n - 1 : n,
                          },
                        },
                      }),
                      'Updated death save successes',
                      true,
                    )
                  }
                  className={`w-3.5 h-3.5 rounded-full border transition ${
                    sheet.combat.deathSaves.successes >= n
                      ? 'bg-emerald-400 border-emerald-300'
                      : 'border-zinc-600 hover:border-emerald-400'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <Skull className="w-3.5 h-3.5 text-rose-400" />
              <span>{t('fails')}</span>
              {[1, 2, 3].map((n) => (
                <button
                  key={`fail-${n}`}
                  type="button"
                  onClick={() =>
                    scheduleUpdate(
                      (prev) => ({
                        ...prev,
                        combat: {
                          ...prev.combat,
                          deathSaves: {
                            ...prev.combat.deathSaves,
                            failures: prev.combat.deathSaves.failures === n ? n - 1 : n,
                          },
                        },
                      }),
                      'Updated death save failures',
                      true,
                    )
                  }
                  className={`w-3.5 h-3.5 rounded-full border transition ${
                    sheet.combat.deathSaves.failures >= n
                      ? 'bg-rose-500 border-rose-300'
                      : 'border-zinc-600 hover:border-rose-400'
                  }`}
                />
              ))}
            </div>
          </div>
        </OrnateCard>
      </div>

      {/* QUICK COMBAT ACTION BAR (1-click attacks, spell stats, summons/companions jump) */}
      {(quickAttacks.length > 0 ||
        hasSpellcasting ||
        showSummonsTab ||
        sheet.companions.length > 0) && (
        <div className="rounded-xl bg-black/45 border border-amber-500/20 px-3.5 py-2.5 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-display font-bold uppercase tracking-wider text-amber-300/90 me-1">
            <Swords className="w-3.5 h-3.5" /> {t('quickBarTitle')}
          </span>

          {quickAttacks.map((act) => {
            const trAct = trEntry(sheet.fa, `act:${act.id}`, act.name, act.notes);
            const hasAttack = act.attackAbility !== 'none';
            const atkBonus = computeActionAttackBonus(act, computed);
            const dmgFormula = computeActionDamageFormula(act, computed);
            return (
              <div
                key={`quick-${act.id}`}
                className="inline-flex items-center gap-1 rounded-lg bg-white/[0.04] border border-amber-500/20 px-2 py-1 text-xs"
              >
                <span className="font-semibold text-amber-100 max-w-[140px] truncate">
                  {trAct.name}
                </span>
                {hasAttack && (
                  <button
                    type="button"
                    onClick={() => onRollD20(`${trAct.name} (${t('hitBtn')})`, atkBonus)}
                    className="px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-100 font-mono-num text-[11px] font-bold transition"
                  >
                    {formatSigned(atkBonus)}
                  </button>
                )}
                {dmgFormula && (
                  <button
                    type="button"
                    onClick={() => onRollExpression(dmgFormula, `${trAct.name} (${t('dmgBtn')})`)}
                    className="px-1.5 py-0.5 rounded bg-rose-600/25 hover:bg-rose-600/45 border border-rose-400/45 text-rose-100 font-mono-num text-[11px] font-bold transition"
                  >
                    {dmgFormula}
                  </button>
                )}
              </div>
            );
          })}

          {hasSpellcasting && (
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-violet-950/40 border border-violet-400/35 px-2.5 py-1 text-xs">
              <Wand2 className="w-3.5 h-3.5 text-violet-300" />
              <button
                type="button"
                onClick={() => setInspectTarget({ type: 'spell_dc' })}
                className="text-zinc-300 hover:text-amber-100 transition"
                title={computed.spellSaveDc.breakdown.join(' | ')}
              >
                {t('spellDcShort')}:{' '}
                <strong className="font-mono-num text-amber-200">{computed.spellSaveDc.total}</strong>
              </button>
              <span className="text-zinc-600">•</span>
              <button
                type="button"
                onClick={() => onRollD20(t('spellAtkShort'), computed.spellAttack.total)}
                className="inline-flex items-center gap-1 text-violet-200 hover:text-amber-200 font-semibold transition"
                title={computed.spellAttack.breakdown.join(' | ')}
              >
                {t('spellAtkShort')}:{' '}
                <span className="font-mono-num font-bold text-emerald-300">
                  {formatSigned(computed.spellAttack.total)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setInspectTarget({ type: 'spell_attack' })}
                className="p-0.5 text-zinc-400 hover:text-amber-200"
                title={isFa ? 'جزئیات حمله جادویی' : 'Inspect Spell Attack'}
              >
                <Calculator className="w-3 h-3" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setInspectTarget({ type: 'defenses' })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-black/50 hover:bg-white/10 border border-amber-500/20 px-2.5 py-1 text-xs text-zinc-300 hover:text-amber-100 transition"
          >
            <Shield className="w-3.5 h-3.5 text-emerald-300" />
            <span>
              {sheet.combat.resistances || sheet.combat.damageImmunities || sheet.combat.damageVulnerabilities
                ? [
                    sheet.combat.resistances ? `Res: ${sheet.combat.resistances}` : '',
                    sheet.combat.damageImmunities ? `Imm: ${sheet.combat.damageImmunities}` : '',
                    sheet.combat.damageVulnerabilities ? `Vuln: ${sheet.combat.damageVulnerabilities}` : '',
                  ]
                    .filter(Boolean)
                    .join(' • ')
                : isFa
                  ? 'مقاومت‌ها و مصونیت‌ها'
                  : 'Resistances / Immunities'}
            </span>
          </button>

          {showSummonsTab && (
            <button
              type="button"
              onClick={() => setActiveTab('summons')}
              className={`ms-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                activeTab === 'summons'
                  ? 'bg-violet-600/40 border-violet-300 text-violet-100'
                  : 'bg-violet-600/20 hover:bg-violet-600/35 border-violet-400/45 text-violet-200'
              }`}
            >
              <Skull className="w-3.5 h-3.5" />
              {t('openSummons', { active: activeSummonsCount, total: totalSummonsCount })}
            </button>
          )}

          {sheet.companions.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('companions')}
              className={`${showSummonsTab ? '' : 'ms-auto'} inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                activeTab === 'companions'
                  ? 'bg-emerald-600/40 border-emerald-300 text-emerald-100'
                  : 'bg-emerald-600/20 hover:bg-emerald-600/35 border-emerald-400/45 text-emerald-200'
              }`}
            >
              <Dog className="w-3.5 h-3.5" />
              {t('openCompanions', { count: sheet.companions.length })}
            </button>
          )}
        </div>
      )}

      {/* BONUSES & DM OVERRIDES PANEL */}
      {editingOverrides && (
        <OrnateCard className="p-4 sm:p-5" glow="violet">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-violet-200 flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-300" />
              {isFa ? 'بازنویسی‌های دستی و تنظیم آمار نبرد' : 'Manual Overrides & Combat Tuning'}
            </h3>
            <span className="text-xs text-zinc-400">
              {isFa
                ? 'برای محاسبه خودکار، فیلد بازنویسی را خالی بگذارید'
                : 'Leave Override blank for automatic calculation'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              {isFa ? 'پاداش زره (AC)' : 'AC Bonus'}
              <input
                type="number"
                value={sheet.combat.acBonus}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      combat: { ...prev.combat, acBonus: Math.trunc(Number(e.target.value) || 0) },
                    }),
                    'Updated AC bonus',
                  )
                }
                className="rounded-lg bg-black/50 border border-amber-500/25 px-2.5 py-1.5 font-mono-num text-sm text-amber-100"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-violet-300">
              AC Override
              <input
                type="number"
                placeholder="Auto"
                value={sheet.combat.acOverride ?? ''}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      combat: {
                        ...prev.combat,
                        acOverride: e.target.value === '' ? null : Math.trunc(Number(e.target.value)),
                      },
                    }),
                    'Set AC manual override',
                  )
                }
                className="rounded-lg bg-black/50 border border-violet-400/35 px-2.5 py-1.5 font-mono-num text-sm text-violet-100"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              Base Max HP
              <input
                type="number"
                min={1}
                value={sheet.combat.hpMaxBase}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      combat: {
                        ...prev.combat,
                        hpMaxBase: Math.max(1, Math.trunc(Number(e.target.value) || 1)),
                      },
                    }),
                    'Updated base Max HP',
                  )
                }
                className="rounded-lg bg-black/50 border border-amber-500/25 px-2.5 py-1.5 font-mono-num text-sm text-emerald-200"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-violet-300">
              Max HP Override
              <input
                type="number"
                placeholder="Auto"
                value={sheet.combat.hpMaxOverride ?? ''}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      combat: {
                        ...prev.combat,
                        hpMaxOverride:
                          e.target.value === '' ? null : Math.trunc(Number(e.target.value)),
                      },
                    }),
                    'Set Max HP override',
                  )
                }
                className="rounded-lg bg-black/50 border border-violet-400/35 px-2.5 py-1.5 font-mono-num text-sm text-violet-100"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              Walk Speed (ft)
              <input
                type="number"
                min={0}
                value={sheet.combat.speedWalk}
                onChange={(e) =>
                  scheduleUpdate(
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
                className="rounded-lg bg-black/50 border border-amber-500/25 px-2.5 py-1.5 font-mono-num text-sm text-amber-100"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              Initiative Bonus
              <input
                type="number"
                value={sheet.combat.initiativeBonus}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      combat: {
                        ...prev.combat,
                        initiativeBonus: Math.trunc(Number(e.target.value) || 0),
                      },
                    }),
                    'Updated initiative bonus',
                  )
                }
                className="rounded-lg bg-black/50 border border-amber-500/25 px-2.5 py-1.5 font-mono-num text-sm text-amber-100"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-violet-300">
              Initiative Override
              <input
                type="number"
                placeholder="Auto"
                value={sheet.combat.initiativeOverride ?? ''}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      combat: {
                        ...prev.combat,
                        initiativeOverride:
                          e.target.value === '' ? null : Math.trunc(Number(e.target.value)),
                      },
                    }),
                    'Set initiative override',
                  )
                }
                className="rounded-lg bg-black/50 border border-violet-400/35 px-2.5 py-1.5 font-mono-num text-sm text-violet-100"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-violet-300">
              Proficiency Override
              <input
                type="number"
                placeholder="Auto"
                value={sheet.combat.proficiencyOverride ?? ''}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      combat: {
                        ...prev.combat,
                        proficiencyOverride:
                          e.target.value === '' ? null : Math.trunc(Number(e.target.value)),
                      },
                    }),
                    'Set proficiency override',
                  )
                }
                className="rounded-lg bg-black/50 border border-violet-400/35 px-2.5 py-1.5 font-mono-num text-sm text-violet-100"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-violet-300">
              Spell DC Override
              <input
                type="number"
                placeholder="Auto"
                value={sheet.spellcasting.saveDcOverride ?? ''}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      spellcasting: {
                        ...prev.spellcasting,
                        saveDcOverride:
                          e.target.value === '' ? null : Math.trunc(Number(e.target.value)),
                      },
                    }),
                    'Set Spell Save DC override',
                  )
                }
                className="rounded-lg bg-black/50 border border-violet-400/35 px-2.5 py-1.5 font-mono-num text-sm text-violet-100"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              Fly Speed (ft)
              <input
                type="number"
                min={0}
                value={sheet.combat.speedFly ?? 0}
                onChange={(e) =>
                  scheduleUpdate(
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
                className="rounded-lg bg-black/50 border border-amber-500/25 px-2.5 py-1.5 font-mono-num text-sm text-amber-100"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              Vision / Senses
              <input
                type="text"
                placeholder="e.g. Darkvision 60 ft"
                value={sheet.combat.vision ?? ''}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      combat: { ...prev.combat, vision: e.target.value },
                    }),
                    'Updated vision/senses',
                  )
                }
                className="rounded-lg bg-black/50 border border-amber-500/25 px-2.5 py-1.5 text-sm text-zinc-100"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              Damage Resistances
              <input
                type="text"
                placeholder="e.g. Fire"
                value={sheet.combat.resistances ?? ''}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      combat: { ...prev.combat, resistances: e.target.value },
                    }),
                    'Updated damage resistances',
                  )
                }
                className="rounded-lg bg-black/50 border border-amber-500/25 px-2.5 py-1.5 text-sm text-zinc-100"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs text-violet-300">
              Spell Attack Override
              <input
                type="number"
                placeholder="Auto"
                value={sheet.spellcasting.attackOverride ?? ''}
                onChange={(e) =>
                  scheduleUpdate(
                    (prev) => ({
                      ...prev,
                      spellcasting: {
                        ...prev.spellcasting,
                        attackOverride:
                          e.target.value === '' ? null : Math.trunc(Number(e.target.value)),
                      },
                    }),
                    'Set Spell Attack override',
                  )
                }
                className="rounded-lg bg-black/50 border border-violet-400/35 px-2.5 py-1.5 font-mono-num text-sm text-violet-100"
              />
            </label>
          </div>
        </OrnateCard>
      )}

      {/* MOBILE STICKY HP BAR */}
      <div className="md:hidden sticky top-[62px] z-20 rounded-xl bg-[#0e1017]/95 backdrop-blur-md border border-emerald-500/35 px-3 py-2 flex items-center justify-between gap-2 shadow-lg">
        <div className="flex items-center gap-2 text-xs">
          <HeartPulse className="w-4 h-4 text-emerald-300 shrink-0" />
          <span className="font-mono-num font-bold text-amber-100 text-sm">
            {sheet.combat.hpCurrent} / {computed.hpMax.total}
          </span>
          {sheet.combat.hpTemp > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-violet-500/25 text-violet-200 font-mono-num text-[11px]">
              +{sheet.combat.hpTemp}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyDamageOrHeal('damage')}
            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-rose-600/35 border border-rose-500/50 text-rose-100 text-xs font-semibold"
          >
            -{hpDelta}
          </button>
          <button
            type="button"
            onClick={() => applyDamageOrHeal('heal')}
            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-emerald-600/35 border border-emerald-500/50 text-emerald-100 text-xs font-semibold"
          >
            +{hpDelta}
          </button>
        </div>
      </div>

      {/* ORNATE GRIMOIRE TAB BAR (horizontally scrollable on mobile, wraps on desktop) */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-nowrap sm:flex-wrap items-center gap-2 border-b border-amber-500/20 pb-2 overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-display font-bold tracking-wider uppercase border transition ${
                  isActive
                    ? 'bg-gradient-to-r from-amber-500/25 to-violet-500/20 border-amber-400 text-amber-100 shadow-[0_0_16px_rgba(212,175,55,0.18)]'
                    : 'bg-black/40 border-amber-500/15 text-zinc-400 hover:text-amber-100 hover:border-amber-400/40'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className="px-1.5 py-0.2 rounded-full bg-black/60 text-[10px] font-mono-num text-amber-200 border border-amber-500/25">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Friendly 1-line Tab Guide */}
        <div className="flex items-center gap-2 rounded-lg bg-amber-500/[0.06] border border-amber-500/15 px-3 py-1.5 text-xs text-zinc-300">
          <Info className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>{activeTabHint}</span>
        </div>
      </div>

      {/* TAB 1: CORE & SKILLS */}
      {activeTab === 'core' && (() => {
        const prefs = {
          ...DEFAULT_DASHBOARD_PREFERENCES,
          ...(sheet.dashboard ?? {}),
          sectionOrder:
            sheet.dashboard?.sectionOrder && sheet.dashboard.sectionOrder.length > 0
              ? sheet.dashboard.sectionOrder
              : DEFAULT_DASHBOARD_PREFERENCES.sectionOrder,
        };
        const orderOf = (id: string) => {
          const i = prefs.sectionOrder.indexOf(id);
          return i === -1 ? 99 : i;
        };
        const isHidden = (id: string) => prefs.hiddenSections.includes(id);

        return (
        <div className="flex flex-col gap-4">
          {/* 6 ABILITY SCORES */}
          {!isHidden('abilities') && (
          <div style={{ order: orderOf('abilities') }} className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
            {ABILITY_DEFINITIONS.map((def) => {
              const raw = sheet.abilities[def.key];
              const comp = computed.abilities[def.key];
              const abilityLabel = isFa ? ABILITY_FA[def.key].label : def.label;
              const abilityShort = isFa ? ABILITY_FA[def.key].short : def.short;
              return (
                <OrnateCard key={def.key} className="p-3.5 flex flex-col gap-2 codex-panel-hover">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold tracking-wider uppercase text-amber-200">
                      <span className="text-amber-300">
                        <AbilityIcon ability={def.key} className="w-4 h-4" />
                      </span>
                      {abilityShort}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setInspectTarget({ type: 'ability', key: def.key })}
                        className="p-1.5 rounded-lg bg-black/40 hover:bg-white/10 border border-zinc-700/70 text-zinc-300 hover:text-amber-200 transition"
                        title={isFa ? 'جزئیات و ویرایش' : 'Inspect / Edit'}
                      >
                        <Calculator className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRollD20(
                            isFa ? `آزمون ${abilityLabel}` : `${def.label} Check`,
                            comp.modifier,
                          )
                        }
                        className="p-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/25 border border-amber-500/25 text-amber-200 transition"
                        title={isFa ? `تاس ${abilityLabel}` : `Roll ${def.label} Check`}
                      >
                        <Dices className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      isDm && editStatsMode
                        ? setInspectTarget({ type: 'ability', key: def.key })
                        : onRollD20(
                            isFa ? `آزمون ${abilityLabel}` : `${def.label} Check`,
                            comp.modifier,
                          )
                    }
                    className="text-center py-1.5 rounded-lg hover:bg-white/5 transition"
                    title={comp.breakdown.join(' | ')}
                  >
                    <div className="font-mono-num text-3xl font-bold text-amber-100">
                      {formatSigned(comp.modifier)}
                    </div>
                    <div className="text-xs text-zinc-400">
                      {t('scoreLabel')}{' '}
                      <span className="font-mono-num text-zinc-200 font-semibold">
                        {comp.total}
                      </span>
                      {comp.overridden && (
                        <span className="ms-1 text-violet-300">({t('ovrLabel')})</span>
                      )}
                    </div>
                  </button>

                  {editStatsMode && (
                    <div className="grid grid-cols-3 gap-1 pt-1 border-t border-white/5 text-[10px] text-zinc-400">
                      <label className="flex flex-col items-center gap-0.5">
                        {t('baseLabel')}
                        <input
                          type="number"
                          min={1}
                          max={40}
                          value={raw.base}
                          onChange={(e) =>
                            scheduleUpdate(
                              (prev) => ({
                                ...prev,
                                abilities: {
                                  ...prev.abilities,
                                  [def.key]: {
                                    ...prev.abilities[def.key],
                                    base: Math.max(1, Math.trunc(Number(e.target.value) || 10)),
                                  },
                                },
                              }),
                              `Updated ${def.short} base score`,
                            )
                          }
                          className="w-full rounded bg-black/50 border border-zinc-800 px-1 py-0.5 text-center font-mono-num text-xs text-zinc-100"
                        />
                      </label>
                      <label className="flex flex-col items-center gap-0.5">
                        {t('bonusLabel')}
                        <input
                          type="number"
                          value={raw.bonus}
                          onChange={(e) =>
                            scheduleUpdate(
                              (prev) => ({
                                ...prev,
                                abilities: {
                                  ...prev.abilities,
                                  [def.key]: {
                                    ...prev.abilities[def.key],
                                    bonus: Math.trunc(Number(e.target.value) || 0),
                                  },
                                },
                              }),
                              `Updated ${def.short} bonus`,
                            )
                          }
                          className="w-full rounded bg-black/50 border border-zinc-800 px-1 py-0.5 text-center font-mono-num text-xs text-emerald-200"
                        />
                      </label>
                      <label className="flex flex-col items-center gap-0.5 text-violet-300">
                        {t('ovrLabel')}
                        <input
                          type="number"
                          placeholder="-"
                          value={raw.override ?? ''}
                          onChange={(e) =>
                            scheduleUpdate(
                              (prev) => ({
                                ...prev,
                                abilities: {
                                  ...prev.abilities,
                                  [def.key]: {
                                    ...prev.abilities[def.key],
                                    override:
                                      e.target.value === ''
                                        ? null
                                        : Math.trunc(Number(e.target.value)),
                                  },
                                },
                              }),
                              `Set ${def.short} override`,
                            )
                          }
                          className="w-full rounded bg-black/50 border border-violet-500/30 px-1 py-0.5 text-center font-mono-num text-xs text-violet-200"
                        />
                      </label>
                    </div>
                  )}
                </OrnateCard>
              );
            })}
          </div>
          )}

          {/* CLASS FEATURES & RESOURCES (INTERACTIVE) */}
          {!isHidden('features') && (
          <div style={{ order: orderOf('features') }}>
            <ClassFeaturesDashboard
              sheet={sheet}
              computed={computed}
              onUpdateSheet={scheduleUpdate}
              onRollExpression={onRollExpression}
              onJumpToTab={(tb) => setActiveTab(tb)}
            />
          </div>
          )}

          {/* SAVING THROWS + SKILLS + CONDITIONS + MODIFIERS */}
          {!isHidden('saves_skills') && (
          <div style={{ order: orderOf('saves_skills') }} className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 flex flex-col gap-4">
              <OrnateCard className="p-4">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200 mb-3 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-amber-300" />
                  {t('savingThrowsTitle')}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
                  {ABILITY_DEFINITIONS.map((def) => {
                    const save = sheet.savingThrows[def.key];
                    const comp = computed.savingThrows[def.key];
                    const abilityLabel = isFa ? ABILITY_FA[def.key].label : def.label;
                    return (
                      <div
                        key={def.key}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-black/35 border border-amber-500/10 hover:border-amber-400/35 transition"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              scheduleUpdate(
                                (prev) => ({
                                  ...prev,
                                  savingThrows: {
                                    ...prev.savingThrows,
                                    [def.key]: {
                                      ...prev.savingThrows[def.key],
                                      proficient: !prev.savingThrows[def.key].proficient,
                                    },
                                  },
                                }),
                                `Toggled ${def.short} save proficiency`,
                                true,
                              )
                            }
                            className={`w-4 h-4 rounded-full border flex items-center justify-center transition ${
                              save.proficient
                                ? 'bg-emerald-500 border-emerald-300 text-black'
                                : 'border-zinc-600 hover:border-emerald-400'
                            }`}
                          >
                            {save.proficient && (
                              <span className="w-1.5 h-1.5 rounded-full bg-black" />
                            )}
                          </button>
                          <span className="text-zinc-400">
                            <AbilityIcon ability={def.key} className="w-3.5 h-3.5" />
                          </span>
                          <span className="text-xs font-medium text-zinc-200 truncate">
                            {abilityLabel}
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setInspectTarget({ type: 'save', key: def.key })}
                            className="p-1 rounded text-zinc-500 hover:text-amber-200 transition"
                            title={isFa ? 'جزئیات و ویرایش' : 'Inspect / Edit'}
                          >
                            <Calculator className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onRollD20(
                                isFa ? `نجات ${abilityLabel}` : `${def.label} Save`,
                                comp.total,
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-500/10 hover:bg-amber-500/25 text-amber-200 font-mono-num text-xs font-bold transition"
                            title={comp.breakdown.join(' | ')}
                          >
                            {formatSigned(comp.total)}
                            <Dices className="w-3 h-3 opacity-70" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="gold-divider my-3" />

                <div className="grid grid-cols-3 gap-2 text-center">
                  <button
                    type="button"
                    onClick={() => setInspectTarget({ type: 'passive_perception' })}
                    className="rounded-lg bg-black/40 hover:bg-black/60 border border-amber-500/15 hover:border-amber-400/40 p-2 transition"
                  >
                    <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                      {t('passivePerception')}
                    </div>
                    <div className="font-mono-num text-lg font-bold text-amber-100">
                      {computed.passives.perception}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectTarget({ type: 'passive_investigation' })}
                    className="rounded-lg bg-black/40 hover:bg-black/60 border border-amber-500/15 hover:border-amber-400/40 p-2 transition"
                  >
                    <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                      {t('passiveInvestigation')}
                    </div>
                    <div className="font-mono-num text-lg font-bold text-amber-100">
                      {computed.passives.investigation}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectTarget({ type: 'passive_insight' })}
                    className="rounded-lg bg-black/40 hover:bg-black/60 border border-amber-500/15 hover:border-amber-400/40 p-2 transition"
                  >
                    <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                      {t('passiveInsight')}
                    </div>
                    <div className="font-mono-num text-lg font-bold text-amber-100">
                      {computed.passives.insight}
                    </div>
                  </button>
                </div>
              </OrnateCard>

              {/* CONDITIONS & EXHAUSTION (2014 + 2024) */}
              <OrnateCard className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-rose-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    {t('conditionsExhaustion')}
                  </h3>
                  <span className="text-[11px] font-mono-num text-amber-200">
                    {t('exhaustionLevel')}: {sheet.combat.exhaustion}/6
                  </span>
                </div>

                <div className="flex items-center gap-1.5 mb-2">
                  {[0, 1, 2, 3, 4, 5, 6].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() =>
                        scheduleUpdate(
                          (prev) => ({
                            ...prev,
                            combat: { ...prev.combat, exhaustion: lvl },
                          }),
                          `Set exhaustion to level ${lvl}`,
                          true,
                        )
                      }
                      className={`flex-1 py-1 rounded text-xs font-mono-num font-bold border transition ${
                        sheet.combat.exhaustion === lvl
                          ? lvl === 0
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                            : 'bg-rose-600/35 border-rose-400 text-rose-100'
                          : 'bg-black/40 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
                {sheet.combat.exhaustion > 0 && (
                  <p className="text-[11px] text-rose-200/90 mb-2.5">
                    {ruleset === '2024'
                      ? isFa
                        ? `قوانین 2024: جریمه ${-2 * sheet.combat.exhaustion} در همه آزمون‌های d20 و کاهش ${5 * sheet.combat.exhaustion} فوت سرعت.`
                        : `2024 Rules: ${-2 * sheet.combat.exhaustion} penalty to all d20 tests, -${5 * sheet.combat.exhaustion} ft speed.`
                      : isFa
                        ? `قوانین 2014: ${EXHAUSTION_2014_FA[sheet.combat.exhaustion]}`
                        : `2014 Rules: ${EXHAUSTION_2014_EFFECTS[sheet.combat.exhaustion]}`}
                  </p>
                )}

                <div className="flex flex-wrap gap-1 mb-2.5">
                  {STANDARD_CONDITIONS.map((cond) => {
                    const active = sheet.conditions.includes(cond);
                    return (
                      <button
                        key={cond}
                        type="button"
                        onClick={() => toggleCondition(cond)}
                        className={`px-2 py-0.5 rounded text-[11px] border transition ${
                          active
                            ? 'bg-rose-600/30 border-rose-400 text-rose-100 font-semibold'
                            : 'bg-black/35 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {translateCondition(cond, lang)}
                      </button>
                    );
                  })}
                  {sheet.conditions
                    .filter((c) => !(STANDARD_CONDITIONS as readonly string[]).includes(c))
                    .map((custom) => (
                      <button
                        key={custom}
                        type="button"
                        onClick={() => toggleCondition(custom)}
                        className="px-2 py-0.5 rounded text-[11px] border bg-violet-600/30 border-violet-400 text-violet-100 font-semibold"
                      >
                        {custom} ×
                      </button>
                    ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const c = customCondition.trim();
                    if (!c) return;
                    if (!sheet.conditions.includes(c)) toggleCondition(c);
                    setCustomCondition('');
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={customCondition}
                    onChange={(e) => setCustomCondition(e.target.value)}
                    placeholder={t('customConditionPlaceholder')}
                    className="flex-1 rounded-lg bg-black/50 border border-zinc-800 px-2.5 py-1 text-xs text-zinc-200"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-amber-200 font-semibold"
                  >
                    {t('add')}
                  </button>
                </form>
              </OrnateCard>

              {/* MODULAR HOMEBREW MODIFIERS */}
              <OrnateCard className="p-4" glow="violet">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-violet-200 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-violet-300" />
                    {t('activeModifiersTitle')}
                  </h3>
                  {!editStatsMode && (
                    <button
                      type="button"
                      onClick={() => setShowAddModifier((v) => !v)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-600/25 hover:bg-violet-600/45 border border-violet-400/40 text-violet-100 text-[11px] font-semibold transition"
                    >
                      <Plus className="w-3 h-3" /> {t('add')}
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-zinc-400 mb-3">{t('activeModifiersDesc')}</p>

                {(editStatsMode || showAddModifier) && (
                  <form onSubmit={handleAddModifier} className="grid grid-cols-12 gap-1.5 mb-3">
                    <input
                      type="text"
                      value={modSource}
                      onChange={(e) => setModSource(e.target.value)}
                      placeholder={
                        isFa ? 'نام اثر (مثلاً برکت دومات)' : 'Effect name (e.g. Blessing of Dumat)'
                      }
                      className="col-span-12 sm:col-span-6 rounded-lg bg-black/50 border border-violet-400/25 px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-violet-400"
                    />
                    <select
                      value={modTarget}
                      onChange={(e) => setModTarget(e.target.value as ModifierTarget)}
                      className="col-span-12 sm:col-span-6 rounded-lg bg-black/70 border border-violet-400/25 px-2 py-1.5 text-xs text-zinc-100"
                    >
                      {MODIFIER_TARGETS.map((mt) => (
                        <option key={mt.value} value={mt.value}>
                          {mt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={modMode}
                      onChange={(e) => setModMode(e.target.value as 'add' | 'set')}
                      className="col-span-4 rounded-lg bg-black/70 border border-violet-400/25 px-2 py-1.5 text-xs text-zinc-100"
                    >
                      <option value="add">{isFa ? 'افزودن (+/-)' : 'Add (+/-)'}</option>
                      <option value="set">{isFa ? 'تنظیم مقدار' : 'Set Value'}</option>
                    </select>
                    <input
                      type="number"
                      value={modValue}
                      onChange={(e) => setModValue(e.target.value)}
                      className="col-span-4 rounded-lg bg-black/50 border border-violet-400/25 px-2 py-1.5 text-xs font-mono-num text-amber-100"
                    />
                    <button
                      type="submit"
                      className="col-span-4 rounded-lg bg-violet-600/35 hover:bg-violet-600/55 border border-violet-400/50 text-violet-100 text-xs font-semibold flex items-center justify-center gap-1 transition"
                    >
                      <Plus className="w-3.5 h-3.5" /> {t('add')}
                    </button>
                  </form>
                )}

                <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto pe-1">
                  {(sheet.modifiers ?? []).length === 0 && (
                    <p className="text-xs text-zinc-500 text-center py-2">
                      {t('noModifiersYet')}
                    </p>
                  )}
                  {(sheet.modifiers ?? []).map((mod) => (
                    <div
                      key={mod.id}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                        mod.active
                          ? 'bg-violet-950/30 border-violet-400/35 text-zinc-100'
                          : 'bg-black/30 border-zinc-800 text-zinc-500'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          scheduleUpdate(
                            (prev) => ({
                              ...prev,
                              modifiers: prev.modifiers.map((m) =>
                                m.id === mod.id ? { ...m, active: !m.active } : m,
                              ),
                            }),
                            `Toggled modifier ${mod.source}`,
                            true,
                          )
                        }
                        className="flex items-center gap-2 min-w-0 text-start"
                      >
                        <span
                          className={`w-3 h-3 rounded-sm border shrink-0 ${
                            mod.active ? 'bg-emerald-400 border-emerald-300' : 'border-zinc-600'
                          }`}
                        />
                        <span className="truncate font-medium">{mod.source}</span>
                        <span className="text-[11px] font-mono-num text-amber-200/80 shrink-0">
                          ({mod.target}{' '}
                          {mod.mode === 'set' ? `= ${mod.value}` : formatSigned(mod.value)})
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          scheduleUpdate(
                            (prev) => ({
                              ...prev,
                              modifiers: prev.modifiers.filter((m) => m.id !== mod.id),
                            }),
                            `Removed modifier ${mod.source}`,
                            true,
                          )
                        }
                        className="text-zinc-500 hover:text-rose-400 transition shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </OrnateCard>
            </div>

            {/* 18 Skills List */}
            <OrnateCard className="lg:col-span-7 p-4 flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200 flex items-center gap-2">
                    <Award className="w-4 h-4 text-emerald-300" />
                    {t('skillsProfTitle')}
                  </h3>
                  <p className="text-[11px] text-zinc-400">{t('skillsProfDesc')}</p>
                </div>
                <input
                  type="search"
                  value={skillFilter}
                  onChange={(e) => setSkillFilter(e.target.value)}
                  placeholder={t('filterSkillsPlaceholder')}
                  className="sm:w-44 rounded-lg bg-black/50 border border-amber-500/20 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {filteredSkills.map((def) => {
                  const sk = computed.skills[def.id];
                  const skillName = isFa ? SKILL_FA[def.id] : def.name;
                  const abilShort = isFa ? ABILITY_FA[def.ability].short : def.ability;
                  const profLabel =
                    sk.proficiency === 'expertise'
                      ? '2x'
                      : sk.proficiency === 'proficient'
                        ? isFa
                          ? 'ت'
                          : 'P'
                        : sk.proficiency === 'half'
                          ? '½'
                          : '·';

                  const profStyle =
                    sk.proficiency === 'expertise'
                      ? 'bg-amber-400/25 border-amber-300 text-amber-200'
                      : sk.proficiency === 'proficient'
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : sk.proficiency === 'half'
                          ? 'bg-violet-500/20 border-violet-400/60 text-violet-200'
                          : 'bg-black/40 border-zinc-700 text-zinc-500';

                  return (
                    <div
                      key={def.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-black/35 border border-amber-500/10 hover:border-amber-400/35 transition"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            scheduleUpdate(
                              (prev) => ({
                                ...prev,
                                skills: {
                                  ...prev.skills,
                                  [def.id]: {
                                    ...prev.skills[def.id],
                                    proficiency: nextProficiency(prev.skills[def.id].proficiency),
                                  },
                                },
                              }),
                              `Updated ${def.name} proficiency`,
                              true,
                            )
                          }
                          className={`w-6 h-6 rounded-md border text-[11px] font-bold flex items-center justify-center shrink-0 transition ${profStyle}`}
                          title={
                            isFa
                              ? `تبحر: ${PROFICIENCY_TIER_FA[sk.proficiency]}`
                              : `Proficiency: ${sk.proficiency} (click to cycle)`
                          }
                        >
                          {profLabel}
                        </button>
                        <span className="text-amber-200/70 shrink-0">
                          <SkillIcon skillId={def.id} className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-xs font-medium text-zinc-100 truncate">
                          {skillName}
                        </span>
                        <span className="text-[10px] uppercase text-zinc-500 shrink-0">
                          {abilShort}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setInspectTarget({ type: 'skill', id: def.id })}
                          className="p-1 rounded text-zinc-500 hover:text-amber-200 transition"
                          title={isFa ? 'جزئیات و ویرایش' : 'Inspect / Edit'}
                        >
                          <Calculator className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onRollD20(`${skillName} (${abilShort.toUpperCase()})`, sk.total)
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 hover:bg-amber-500/25 text-amber-200 font-mono-num text-xs font-bold shrink-0 transition"
                          title={sk.breakdown.join(' | ')}
                        >
                          {formatSigned(sk.total)}
                          <Dices className="w-3 h-3 opacity-70" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </OrnateCard>
          </div>
          )}
        </div>
        );
      })()}

      {/* TAB 2: COMBAT & RESOURCES */}
      {activeTab === 'combat' && (
        <CombatActionsPanel
          sheet={sheet}
          computed={computed}
          onUpdateSheet={scheduleUpdate}
          onRollD20={onRollD20}
          onRollExpression={onRollExpression}
        />
      )}

      {/* TAB 3: SPELLS & GRIMOIRE */}
      {activeTab === 'spells' && (
        <SpellsGrimoirePanel
          sheet={sheet}
          computed={computed}
          isDm={isDm}
          canEditSpells={isDm || effectivePermissions.canEditSpells}
          homebrewRows={homebrewRows}
          onUpdateSheet={scheduleUpdate}
          onRollD20={onRollD20}
          onRollExpression={onRollExpression}
        />
      )}

      {/* TAB 4: INVENTORY & WEALTH */}
      {activeTab === 'inventory' && (
        <InventoryWealthPanel
          sheet={sheet}
          computed={computed}
          onUpdateSheet={scheduleUpdate}
        />
      )}

      {/* TAB 5: FEATURES, BLESSINGS, HIDDEN ABILITIES & LORE */}
      {activeTab === 'features' && (
        <FeaturesLorePanel
          sheet={sheet}
          isDm={isDm}
          canEditCustomFeatures={isDm || effectivePermissions.canEditCustomFeatures}
          dmNotes={dmNotes}
          onUpdateDmNotes={(nextNotes) => {
            setDmNotes(nextNotes);
            setSaveState('dirty');
            if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = window.setTimeout(() => {
              void commitSave(sheet, ruleset, nextNotes, 'Updated secret DM notes');
            }, 650);
          }}
          onUpdateSheet={scheduleUpdate}
        />
      )}

      {/* TAB 6: COMPANIONS, TRANSFORMATIONS & MULTICLASS */}
      {activeTab === 'companions' && (
        <CompanionsFormsPanel
          sheet={sheet}
          computed={computed}
          isDm={isDm}
          signedUrls={signedUrls}
          onUpdateSheet={scheduleUpdate}
          onRollD20={onRollD20}
          onRollExpression={onRollExpression}
        />
      )}

      {/* TAB 7: MELLY'S SUMMONS */}
      {activeTab === 'summons' && showSummonsTab && (
        <SummonsPanel
          sheet={sheet}
          isDm={isDm}
          signedUrls={signedUrls}
          onUpdateSheet={scheduleUpdate}
          onRollD20={onRollD20}
          onRollExpression={onRollExpression}
        />
      )}

      {inspectTarget && (
        <StatInspectorModal
          target={inspectTarget}
          sheet={sheet}
          computed={computed}
          canEdit={isDm || editStatsMode}
          canEditAbilities={isDm || effectivePermissions.canEditAbilities}
          canEditLevels={isDm || effectivePermissions.canEditLevelsAndClasses}
          canEditOverrides={isDm || effectivePermissions.canEditStatOverrides}
          onUpdateSheet={scheduleUpdate}
          onClose={() => setInspectTarget(null)}
        />
      )}

      {showDashboardCustomize && (
        <DashboardCustomizeModal
          sheet={sheet}
          onUpdateSheet={scheduleUpdate}
          onClose={() => setShowDashboardCustomize(false)}
        />
      )}

      <span className="hidden">
        <BookOpen />
      </span>
    </div>
  );
}
