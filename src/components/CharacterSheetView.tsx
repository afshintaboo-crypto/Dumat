import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Backpack,
  BookOpen,
  Brain,
  CheckCircle2,
  Crown,
  Dices,
  Dog,
  Edit3,
  Flame,
  Footprints,
  Heart,
  HeartPulse,
  History,
  Moon,
  Plus,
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
  Zap,
} from 'lucide-react';
import {
  ABILITY_DEFINITIONS,
  EXHAUSTION_2014_EFFECTS,
  SKILL_DEFINITIONS,
  STANDARD_CONDITIONS,
  applyRestToSheet,
  computeCharacterSheet,
  formatSigned,
  normalizeSheet,
} from '../engine/rulesEngine';
import type {
  CharacterRecord,
  CharacterSheet,
  CrestKey,
  HistoryRecord,
  ModifierTarget,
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
import { CombatActionsPanel } from './sheet/CombatActionsPanel';
import { CompanionsFormsPanel } from './sheet/CompanionsFormsPanel';
import { FeaturesLorePanel } from './sheet/FeaturesLorePanel';
import { InventoryWealthPanel } from './sheet/InventoryWealthPanel';
import { SpellsGrimoirePanel } from './sheet/SpellsGrimoirePanel';
import { SummonsPanel } from './sheet/SummonsPanel';
import { callCodex } from '../lib/supabase';

interface CharacterSheetViewProps {
  character: CharacterRecord;
  isDm: boolean;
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
  onSave,
  onRollD20,
  onRollExpression,
  onLoadHistory,
  onRestoreHistory,
}: CharacterSheetViewProps) {
  const [sheet, setSheet] = useState<CharacterSheet>(() =>
    normalizeSheet(character.sheet, character.name, character.ruleset),
  );
  const [dmNotes, setDmNotes] = useState<string>(character.dm_notes ?? '');
  const [ruleset, setRuleset] = useState<Ruleset>(character.ruleset);
  const [activeTab, setActiveTab] = useState<SheetTab>('core');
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
      setSaveState('error');
      setSaveError(err instanceof Error ? err.message : 'Could not save changes.');
    }
  }

  function scheduleUpdate(
    updater: (prev: CharacterSheet) => CharacterSheet,
    summary: string,
    immediate = false,
  ) {
    setSheet((prev) => {
      const next = updater(prev);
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

  const filteredSkills = SKILL_DEFINITIONS.filter((s) =>
    s.name.toLowerCase().includes(skillFilter.trim().toLowerCase()),
  );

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

  const tabs: Array<{ id: SheetTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'core', label: 'Core & Skills', icon: <Shield className="w-3.5 h-3.5" /> },
    {
      id: 'combat',
      label: 'Combat & Resources',
      icon: <Swords className="w-3.5 h-3.5" />,
      badge: sheet.actions.length + sheet.resources.length || undefined,
    },
    {
      id: 'spells',
      label: 'Spells & Grimoire',
      icon: <Wand2 className="w-3.5 h-3.5" />,
      badge: sheet.spells.length || undefined,
    },
    {
      id: 'inventory',
      label: 'Inventory & Wealth',
      icon: <Backpack className="w-3.5 h-3.5" />,
      badge: sheet.inventory.length || undefined,
    },
    {
      id: 'features',
      label: 'Features & Lore',
      icon: <ScrollText className="w-3.5 h-3.5" />,
      badge: sheet.features.length || undefined,
    },
    {
      id: 'companions',
      label:
        character.codex_id === 'seren' ||
        sheet.identity.codexId === 'seren' ||
        sheet.companions.length > 0
          ? 'Companions'
          : 'Companions & Forms',
      icon: <Dog className="w-3.5 h-3.5" />,
      badge: sheet.companions.length + sheet.forms.length || undefined,
    },
    ...(showSummonsTab
      ? [
          {
            id: 'summons' as const,
            label: 'Summons',
            icon: <Skull className="w-3.5 h-3.5 text-violet-300" />,
            badge: (sheet.summons ?? []).length || undefined,
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* ACTIVE FORM OR CONCENTRATION ALERT BANNER */}
      {(computed.activeFormName || sheet.spellcasting.concentratingOn) && (
        <div className="flex flex-wrap items-center gap-2.5">
          {computed.activeFormName && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-violet-950/60 border border-violet-400/50 text-xs text-violet-100">
              <Flame className="w-4 h-4 text-violet-300" />
              <span>
                Active Form: <strong>{computed.activeFormName}</strong>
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
                className="underline text-emerald-300 hover:text-emerald-200 ml-1"
              >
                Revert
              </button>
            </div>
          )}

          {sheet.spellcasting.concentratingOn && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-950/55 border border-emerald-400/50 text-xs text-emerald-100">
              <Brain className="w-4 h-4 text-emerald-300" />
              <span>
                Concentrating: <strong>{sheet.spellcasting.concentratingOn}</strong>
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
              <span className="absolute -bottom-2 -right-2 px-2 py-0.5 rounded-full bg-[#0e1017] border border-amber-400/70 text-[11px] font-mono-num font-bold text-amber-200 shadow">
                Lvl {computed.effectiveLevel}
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-amber-100 tracking-wide truncate">
                  {sheet.identity.name}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-violet-500/20 text-violet-200 border border-violet-400/40">
                  {ruleset === 'homebrew' ? 'Homebrew' : `${ruleset} 5e`}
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
                  Inspiration
                </button>
              </div>

              <p className="font-lore text-base sm:text-lg text-zinc-300 mt-1">
                {sheet.identity.race} • {sheet.identity.classSummary}
                {sheet.identity.subclass ? ` (${sheet.identity.subclass})` : ''} •{' '}
                <span className="text-amber-200/80">{sheet.identity.background}</span>
              </p>

              <div className="flex flex-wrap items-center gap-3 mt-2 text-xs">
                {saveState === 'synced' && (
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Synced online (rev #{character.revision})
                  </span>
                )}
                {saveState === 'saving' && (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Save className="w-3.5 h-3.5 animate-pulse" /> Saving to Codex...
                  </span>
                )}
                {saveState === 'dirty' && (
                  <span className="inline-flex items-center gap-1 text-amber-200/80">
                    Pending auto-save...
                  </span>
                )}
                {saveState === 'error' && (
                  <span className="inline-flex items-center gap-1 text-rose-300">
                    <AlertTriangle className="w-3.5 h-3.5" /> {saveError || 'Save failed'}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Action Buttons including Short & Long Rest */}
          <div className="flex flex-wrap items-center gap-2">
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
              title="Recover Short Rest resources & Pact Magic slots"
            >
              <Sun className="w-3.5 h-3.5" />
              Short Rest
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
              title="Restore full HP, spell slots, death saves, and resources"
            >
              <Moon className="w-3.5 h-3.5" />
              Long Rest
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
              Identity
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
              {isDm ? 'DM Overrides' : 'Overrides'}
            </button>

            {isDm && onLoadHistory && (
              <button
                type="button"
                onClick={toggleHistoryDrawer}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border bg-black/40 border-amber-500/25 text-zinc-200 hover:border-emerald-400/60 transition"
              >
                <History className="w-3.5 h-3.5 text-emerald-300" />
                History
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Identity Editor */}
        {editingIdentity && (
          <div className="mt-5 pt-5 border-t border-amber-500/20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              Character Name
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
              Level (1–20)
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
              Race / Species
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
              Ruleset Edition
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
                <option value="homebrew">Custom Homebrew</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              Class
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
              Subclass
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
              Background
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
              Alignment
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
              Portrait Image URL (optional)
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
              <span className="text-xs text-zinc-400">Character Crest Emblem</span>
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
                <History className="w-4 h-4" /> Revision History &amp; 1-Click Restore
              </h3>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="text-xs text-zinc-400 hover:text-zinc-200"
              >
                Close
              </button>
            </div>
            {loadingHistory ? (
              <p className="text-xs text-zinc-400">Loading snapshots...</p>
            ) : historyItems.length === 0 ? (
              <p className="text-xs text-zinc-500">No history snapshots recorded yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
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
                        <RotateCcw className="w-3 h-3" /> Restore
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
              <Shield className="w-4 h-4 text-amber-300" /> Armor Class
            </span>
            {computed.ac.overridden && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-500/25 text-violet-200 border border-violet-400/40">
                Override
              </span>
            )}
          </div>
          <div
            className="mt-2 font-mono-num text-3xl font-bold text-amber-100"
            title={computed.ac.breakdown.join(' | ')}
          >
            {computed.ac.total}
          </div>
          <p className="text-[11px] text-zinc-400 truncate mt-1">
            {computed.ac.breakdown.join(' • ')}
          </p>
        </OrnateCard>

        <OrnateCard className="p-3.5 flex flex-col justify-between codex-panel-hover">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-amber-200/90">
              <Zap className="w-4 h-4 text-emerald-300" /> Initiative
            </span>
            {sheet.combat.initiativeAdvantage && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">
                Adv
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onRollD20('Initiative', computed.initiative.total)}
            className="mt-2 text-left group flex items-baseline gap-2"
            title="Click to roll Initiative"
          >
            <span className="font-mono-num text-3xl font-bold text-emerald-300 group-hover:text-emerald-200 transition">
              {formatSigned(computed.initiative.total)}
            </span>
            <Dices className="w-4 h-4 text-zinc-500 group-hover:text-amber-300 transition" />
          </button>
          <p className="text-[11px] text-zinc-400 truncate mt-1">
            {sheet.combat.initiativeAdvantage ? 'Advantage • Click to roll' : 'Click to roll d20'}
          </p>
        </OrnateCard>

        <OrnateCard className="p-3.5 flex flex-col justify-between codex-panel-hover">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-amber-200/90">
              <Footprints className="w-4 h-4 text-amber-300" /> Speed
            </span>
          </div>
          <div className="mt-2 font-mono-num text-3xl font-bold text-amber-100">
            {computed.speed.total} <span className="text-sm font-sans text-zinc-400">ft</span>
          </div>
          <p className="text-[11px] text-zinc-400 truncate mt-1">
            {[
              `Walk ${computed.speed.total}`,
              sheet.combat.speedFly ? `Fly ${sheet.combat.speedFly}` : '',
              sheet.combat.speedClimb ? `Climb ${sheet.combat.speedClimb}` : '',
              sheet.combat.speedSwim ? `Swim ${sheet.combat.speedSwim}` : '',
            ]
              .filter(Boolean)
              .join(' • ')}
          </p>
        </OrnateCard>

        <OrnateCard className="p-3.5 flex flex-col justify-between codex-panel-hover">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-amber-200/90">
              <Award className="w-4 h-4 text-violet-300" /> Proficiency
            </span>
          </div>
          <div className="mt-2 font-mono-num text-3xl font-bold text-violet-200">
            {formatSigned(computed.proficiencyBonus.total)}
          </div>
          <p className="text-[11px] text-zinc-400 truncate mt-1">
            Level {computed.effectiveLevel} bonus
          </p>
        </OrnateCard>

        <OrnateCard className="p-3.5 col-span-2 flex flex-col justify-between" glow="emerald">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
              <HeartPulse className="w-4 h-4" /> Hit Points
            </span>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-zinc-400">Temp:</span>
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
              <span className="text-zinc-400 font-mono-num text-lg">
                / {computed.hpMax.total}
              </span>
              {sheet.combat.hpTemp > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded bg-violet-500/25 text-violet-200 font-mono-num text-xs">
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
                Dmg
              </button>
              <button
                type="button"
                onClick={() => applyDamageOrHeal('heal')}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-500/50 text-emerald-200 text-xs font-semibold transition"
              >
                Heal
              </button>
            </div>
          </div>

          <div className="mt-2.5 h-2 rounded-full bg-black/60 overflow-hidden border border-white/10">
            <div
              className={`h-full bg-gradient-to-r ${hpBarColor} transition-all duration-300`}
              style={{ width: `${hpPct}%` }}
            />
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[11px] text-zinc-400">
            <div className="flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 text-emerald-400" />
              <span>Saves</span>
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
              <span>Fails</span>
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

      {/* BONUSES & DM OVERRIDES PANEL */}
      {editingOverrides && (
        <OrnateCard className="p-4 sm:p-5" glow="violet">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-violet-200 flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-300" />
              Manual Overrides &amp; Combat Tuning
            </h3>
            <span className="text-xs text-zinc-400">
              Leave Override blank for automatic calculation
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              AC Bonus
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

      {/* ORNATE GRIMOIRE TAB BAR (horizontally scrollable on mobile, wraps on desktop) */}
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

      {/* TAB 1: CORE & SKILLS */}
      {activeTab === 'core' && (
        <div className="flex flex-col gap-4">
          {/* 6 ABILITY SCORES */}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
            {ABILITY_DEFINITIONS.map((def) => {
              const raw = sheet.abilities[def.key];
              const comp = computed.abilities[def.key];
              return (
                <OrnateCard key={def.key} className="p-3.5 flex flex-col gap-2 codex-panel-hover">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold tracking-wider uppercase text-amber-200">
                      <span className="text-amber-300">
                        <AbilityIcon ability={def.key} className="w-4 h-4" />
                      </span>
                      {def.short}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRollD20(`${def.label} Check`, comp.modifier)}
                      className="p-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/25 border border-amber-500/25 text-amber-200 transition"
                      title={`Roll ${def.label} Check`}
                    >
                      <Dices className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRollD20(`${def.label} Check`, comp.modifier)}
                    className="text-center py-1 rounded-lg hover:bg-white/5 transition"
                    title={comp.breakdown.join(' | ')}
                  >
                    <div className="font-mono-num text-3xl font-bold text-amber-100">
                      {formatSigned(comp.modifier)}
                    </div>
                    <div className="text-xs text-zinc-400 font-mono-num">
                      Score <span className="text-zinc-200 font-semibold">{comp.total}</span>
                      {comp.overridden && <span className="ml-1 text-violet-300">(Ovr)</span>}
                    </div>
                  </button>

                  <div className="grid grid-cols-3 gap-1 pt-1 border-t border-white/5 text-[10px] text-zinc-400">
                    <label className="flex flex-col items-center gap-0.5">
                      Base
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
                      Bonus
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
                      Ovr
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
                                    e.target.value === '' ? null : Math.trunc(Number(e.target.value)),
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
                </OrnateCard>
              );
            })}
          </div>

          {/* SAVING THROWS + SKILLS + CONDITIONS + MODIFIERS */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 flex flex-col gap-4">
              <OrnateCard className="p-4">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200 mb-3 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-amber-300" />
                  Saving Throws
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
                  {ABILITY_DEFINITIONS.map((def) => {
                    const save = sheet.savingThrows[def.key];
                    const comp = computed.savingThrows[def.key];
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
                            {def.label}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRollD20(`${def.label} Save`, comp.total)}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-500/10 hover:bg-amber-500/25 text-amber-200 font-mono-num text-xs font-bold transition"
                          title={comp.breakdown.join(' | ')}
                        >
                          {formatSigned(comp.total)}
                          <Dices className="w-3 h-3 opacity-70" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="gold-divider my-3" />

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-black/40 border border-amber-500/15 p-2">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                      Pass. Perc
                    </div>
                    <div className="font-mono-num text-lg font-bold text-amber-100">
                      {computed.passives.perception}
                    </div>
                  </div>
                  <div className="rounded-lg bg-black/40 border border-amber-500/15 p-2">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                      Pass. Inv
                    </div>
                    <div className="font-mono-num text-lg font-bold text-amber-100">
                      {computed.passives.investigation}
                    </div>
                  </div>
                  <div className="rounded-lg bg-black/40 border border-amber-500/15 p-2">
                    <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                      Pass. Ins
                    </div>
                    <div className="font-mono-num text-lg font-bold text-amber-100">
                      {computed.passives.insight}
                    </div>
                  </div>
                </div>
              </OrnateCard>

              {/* CONDITIONS & EXHAUSTION (2014 + 2024) */}
              <OrnateCard className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-rose-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    Conditions &amp; Exhaustion
                  </h3>
                  <span className="text-[11px] font-mono-num text-amber-200">
                    Exhaustion: {sheet.combat.exhaustion}/6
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
                      ? `2024 Rules: ${-2 * sheet.combat.exhaustion} penalty to all d20 tests, -${5 * sheet.combat.exhaustion} ft speed.`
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
                        {cond}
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
                    placeholder="Add custom condition (e.g. Hexed)..."
                    className="flex-1 rounded-lg bg-black/50 border border-zinc-800 px-2.5 py-1 text-xs text-zinc-200"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-amber-200 font-semibold"
                  >
                    Add
                  </button>
                </form>
              </OrnateCard>

              {/* MODULAR HOMEBREW MODIFIERS */}
              <OrnateCard className="p-4" glow="violet">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-violet-200 mb-1 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-300" />
                  Active Blessings, Curses &amp; Modifiers
                </h3>
                <p className="text-[11px] text-zinc-400 mb-3">
                  Modular homebrew effects automatically update every affected stat.
                </p>

                <form onSubmit={handleAddModifier} className="grid grid-cols-12 gap-1.5 mb-3">
                  <input
                    type="text"
                    value={modSource}
                    onChange={(e) => setModSource(e.target.value)}
                    placeholder="Effect name (e.g. Blessing of Dumat)"
                    className="col-span-12 sm:col-span-6 rounded-lg bg-black/50 border border-violet-400/25 px-2.5 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-violet-400"
                  />
                  <select
                    value={modTarget}
                    onChange={(e) => setModTarget(e.target.value as ModifierTarget)}
                    className="col-span-12 sm:col-span-6 rounded-lg bg-black/70 border border-violet-400/25 px-2 py-1.5 text-xs text-zinc-100"
                  >
                    {MODIFIER_TARGETS.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={modMode}
                    onChange={(e) => setModMode(e.target.value as 'add' | 'set')}
                    className="col-span-4 rounded-lg bg-black/70 border border-violet-400/25 px-2 py-1.5 text-xs text-zinc-100"
                  >
                    <option value="add">Add (+/-)</option>
                    <option value="set">Set Value</option>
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
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </form>

                <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto pr-1">
                  {(sheet.modifiers ?? []).length === 0 && (
                    <p className="text-xs text-zinc-500 text-center py-2">
                      No active modifiers yet.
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
                        className="flex items-center gap-2 min-w-0 text-left"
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
                    Skills &amp; Proficiencies
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Click the badge to cycle None → Half → Prof → Expertise. Click roll to cast d20.
                  </p>
                </div>
                <input
                  type="search"
                  value={skillFilter}
                  onChange={(e) => setSkillFilter(e.target.value)}
                  placeholder="Filter skills..."
                  className="sm:w-44 rounded-lg bg-black/50 border border-amber-500/20 px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {filteredSkills.map((def) => {
                  const sk = computed.skills[def.id];
                  const profLabel =
                    sk.proficiency === 'expertise'
                      ? '2x'
                      : sk.proficiency === 'proficient'
                        ? 'P'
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
                          title={`Proficiency: ${sk.proficiency} (click to cycle)`}
                        >
                          {profLabel}
                        </button>
                        <span className="text-amber-200/70 shrink-0">
                          <SkillIcon skillId={def.id} className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-xs font-medium text-zinc-100 truncate">{def.name}</span>
                        <span className="text-[10px] uppercase text-zinc-500 shrink-0">
                          {def.ability}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRollD20(`${def.name} (${def.ability.toUpperCase()})`, sk.total)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/10 hover:bg-amber-500/25 text-amber-200 font-mono-num text-xs font-bold shrink-0 transition"
                        title={sk.breakdown.join(' | ')}
                      >
                        {formatSigned(sk.total)}
                        <Dices className="w-3 h-3 opacity-70" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </OrnateCard>
          </div>
        </div>
      )}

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

      <span className="hidden">
        <BookOpen />
      </span>
    </div>
  );
}
