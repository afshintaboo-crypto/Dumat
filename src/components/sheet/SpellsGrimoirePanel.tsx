import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Brain,
  ChevronDown,
  ChevronUp,
  Dices,
  Filter,
  Flame,
  Library,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  ABILITY_DEFINITIONS,
  formatSigned,
  inferClassSpellProfile,
} from '../../engine/rulesEngine';
import {
  DEFAULT_SPELL_FILTERS,
  SPELL_CATEGORY_TAGS,
  buildDynamicClassSpellTabs,
  compendiumEntryToLibrarySpell,
  getCastingSourceForSpell,
  homebrewRowToLibrarySpell,
  isSpellReadyToCast,
  matchesSpellFilters,
  type LibrarySpellItem,
  type SpellFilterState,
} from '../../engine/spellUtils';
import { loadStaticCompendium } from '../../engine/compendiumLoader';
import type {
  AbilityKey,
  CharacterSheet,
  ComputedCharacter,
  ResourceRecovery,
  SpellEntry,
} from '../../types/codex';
import type { HomebrewEntryRow } from '../../types/compendium';
import { OrnateCard } from '../FantasyArt';
import { ABILITY_FA, translateSchool, translateShortField } from '../../i18n/dndTerms';
import { useI18n } from '../../i18n/I18nContext';
import { SpellDetailDrawer } from './SpellDetailDrawer';

type SpellSubTab = 'ready' | 'manage' | 'classes' | 'library';

interface SpellsGrimoirePanelProps {
  sheet: CharacterSheet;
  computed: ComputedCharacter;
  isDm?: boolean;
  canEditSpells?: boolean;
  homebrewRows?: HomebrewEntryRow[];
  onUpdateSheet: (
    updater: (prev: CharacterSheet) => CharacterSheet,
    summary: string,
    immediate?: boolean,
  ) => void;
  onRollD20: (label: string, modifier: number) => Promise<void>;
  onRollExpression: (expression: string, label: string) => Promise<void>;
}

export function SpellsGrimoirePanel({
  sheet,
  computed,
  isDm = false,
  canEditSpells = true,
  homebrewRows = [],
  onUpdateSheet,
  onRollD20,
  onRollExpression,
}: SpellsGrimoirePanelProps) {
  const { lang, isFa, t, trEntry } = useI18n();
  const [subTab, setSubTab] = useState<SpellSubTab>('ready');
  const [readyLevelFilter, setReadyLevelFilter] = useState<'all' | 'fav' | number>('all');
  const [readyQuery, setReadyQuery] = useState('');
  const [manageQuery, setManageQuery] = useState('');
  const [manageClassFilter, setManageClassFilter] = useState<string>('all');
  const [activeClassTabId, setActiveClassTabId] = useState<string>('');
  const [selectedSpell, setSelectedSpell] = useState<{
    spell: SpellEntry;
    isOnSheet: boolean;
  } | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [castNotice, setCastNotice] = useState<string | null>(null);
  const [showSlotEditor, setShowSlotEditor] = useState(false);

  // Add custom spell form
  const [showAddSpell, setShowAddSpell] = useState(false);
  const [spName, setSpName] = useState('');
  const [spLevel, setSpLevel] = useState('1');
  const [spSchool, setSpSchool] = useState('Evocation');
  const [spTime, setSpTime] = useState('1 Action');
  const [spRange, setSpRange] = useState('60 ft');
  const [spDuration, setSpDuration] = useState('Instantaneous');
  const [spConc, setSpConc] = useState(false);
  const [spRitual, setSpRitual] = useState(false);
  const [spAttackType, setSpAttackType] = useState<SpellEntry['attackType']>('none');
  const [spDamage, setSpDamage] = useState('');
  const [spSourceClass, setSpSourceClass] = useState('');
  const [spDesc, setSpDesc] = useState('');
  const [spHomebrew, setSpHomebrew] = useState(true);

  // Universal Library state
  const [librarySpells, setLibrarySpells] = useState<LibrarySpellItem[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [filters, setFilters] = useState<SpellFilterState>(DEFAULT_SPELL_FILTERS);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [libraryLimit, setLibraryLimit] = useState(40);

  const sc = sheet.spellcasting;

  const dynamicClassTabs = useMemo(
    () => buildDynamicClassSpellTabs(sheet, computed),
    [sheet, computed],
  );

  useEffect(() => {
    if (
      dynamicClassTabs.length > 0 &&
      (!activeClassTabId || !dynamicClassTabs.some((tb) => tb.id === activeClassTabId))
    ) {
      setActiveClassTabId(dynamicClassTabs[0].id);
    }
  }, [dynamicClassTabs, activeClassTabId]);

  useEffect(() => {
    if (subTab !== 'library' || librarySpells.length > 0 || libraryLoading) return;
    let active = true;
    setLibraryLoading(true);
    loadStaticCompendium()
      .then((entries) => {
        if (!active) return;
        const staticSpells = entries
          .map(compendiumEntryToLibrarySpell)
          .filter((x): x is LibrarySpellItem => Boolean(x));
        const hbSpells = homebrewRows
          .map(homebrewRowToLibrarySpell)
          .filter((x): x is LibrarySpellItem => Boolean(x));
        setLibrarySpells([...hbSpells, ...staticSpells]);
      })
      .finally(() => {
        if (active) setLibraryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [subTab, librarySpells.length, libraryLoading, homebrewRows]);

  function showNotice(msg: string) {
    setCastNotice(msg);
    window.setTimeout(() => {
      setCastNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  }

  function handleCastSpell(
    spell: SpellEntry,
    options: { usePact?: boolean; castLevel?: number; customPoolId?: string; sourceClass?: string } = {},
  ) {
    const trSpell = trEntry(
      sheet.fa,
      `spell:${spell.name.toLowerCase()}`,
      spell.name,
      spell.description,
      spell.name,
    );
    const src = getCastingSourceForSpell(spell, computed, options.sourceClass);
    const atkBonus = src?.attackBonus.total ?? computed.spellAttack.total;

    if (spell.level === 0) {
      if (spell.concentration) {
        onUpdateSheet(
          (prev) => ({
            ...prev,
            spellcasting: { ...prev.spellcasting, concentratingOn: spell.name },
          }),
          `Concentrating on ${spell.name}`,
          true,
        );
      }
      if (spell.attackType === 'melee' || spell.attackType === 'ranged') {
        void onRollD20(`${trSpell.name} (${t('spellAtkShort')})`, atkBonus);
      } else if (/^\d*d\d+/.test(spell.damageOrEffect.trim())) {
        void onRollExpression(spell.damageOrEffect.trim(), trSpell.name);
      }
      return;
    }

    const effectiveLevel = Math.max(spell.level, options.castLevel ?? spell.level);
    if (options.usePact) {
      if (sc.pactSlots.used >= sc.pactSlots.max) {
        showNotice(
          isFa
            ? 'سهمیه پیمان (Pact) تمام شده است! پس از استراحت کوتاه بازیابی می‌شود.'
            : 'No Pact Magic slots left! Recover them on a Short Rest.',
        );
        return;
      }
    } else {
      const pool = sc.slots[String(effectiveLevel)] ?? { used: 0, max: 0 };
      if (pool.used >= pool.max) {
        showNotice(t('noSlotsLeft', { lvl: effectiveLevel }));
        return;
      }
    }

    onUpdateSheet(
      (prev) => {
        const nextSc = { ...prev.spellcasting };
        if (options.usePact && nextSc.pactSlots.used < nextSc.pactSlots.max) {
          nextSc.pactSlots = { ...nextSc.pactSlots, used: nextSc.pactSlots.used + 1 };
        } else {
          const key = String(effectiveLevel);
          const pool = nextSc.slots[key] ?? { used: 0, max: 0 };
          if (pool.used < pool.max) {
            nextSc.slots = {
              ...nextSc.slots,
              [key]: { ...pool, used: pool.used + 1 },
            };
          }
        }
        if (spell.concentration) {
          nextSc.concentratingOn = spell.name;
        }
        return { ...prev, spellcasting: nextSc };
      },
      `Cast ${spell.name} (Level ${effectiveLevel})`,
      true,
    );

    if (spell.attackType === 'melee' || spell.attackType === 'ranged') {
      void onRollD20(`${trSpell.name} (${t('spellAtkShort')})`, atkBonus);
    } else if (/^\d*d\d+/.test(spell.damageOrEffect.trim())) {
      void onRollExpression(spell.damageOrEffect.trim(), trSpell.name);
    }
  }

  function handleTogglePrepared(spellId: string) {
    if (!canEditSpells) return;
    onUpdateSheet(
      (prev) => ({
        ...prev,
        spells: prev.spells.map((s) =>
          s.id === spellId && !s.alwaysPrepared ? { ...s, prepared: !s.prepared } : s,
        ),
      }),
      'Toggled spell preparation',
      true,
    );
  }

  function handleToggleSpellbook(spellId: string) {
    if (!canEditSpells) return;
    onUpdateSheet(
      (prev) => ({
        ...prev,
        spells: prev.spells.map((s) =>
          s.id === spellId ? { ...s, inSpellbook: !s.inSpellbook } : s,
        ),
      }),
      'Updated spellbook',
      true,
    );
  }

  function handleToggleFavorite(spellId: string) {
    onUpdateSheet(
      (prev) => ({
        ...prev,
        spells: prev.spells.map((s) =>
          s.id === spellId ? { ...s, favorite: !s.favorite } : s,
        ),
      }),
      'Toggled favorite spell',
      true,
    );
  }

  function handleAddSpellFromLibrary(
    item: LibrarySpellItem,
    asPrepared: boolean,
    asSpellbook: boolean,
  ) {
    if (!canEditSpells) return;
    const defaultClass =
      filters.className !== 'all'
        ? filters.className
        : sheet.identity.classes[0]?.name || item.classes[0] || '';
    const newSpell: SpellEntry = {
      id: crypto.randomUUID(),
      name: item.name,
      level: item.level,
      school: item.school,
      castingTime: item.castingTime,
      range: item.range,
      duration: item.duration,
      concentration: item.concentration,
      ritual: item.ritual,
      prepared: asPrepared || item.level === 0,
      known: true,
      inSpellbook: asSpellbook,
      sourceClass: defaultClass,
      source: item.source,
      attackType: item.attackType,
      saveAbility: item.saveAbility,
      damageOrEffect: item.damageOrEffect,
      damageType: item.damageType,
      tags: item.tags,
      description: item.description,
      isHomebrew: item.isHomebrew,
    };
    onUpdateSheet(
      (prev) => ({
        ...prev,
        spellcasting: { ...prev.spellcasting, enabled: true },
        spells: [...prev.spells, newSpell],
      }),
      `Added spell ${newSpell.name}`,
      true,
    );
    showNotice(
      isFa ? `جادوی «${newSpell.name}» اضافه شد.` : `Added "${newSpell.name}" to your spells.`,
    );
  }

  function handleAddCustomSpell(e: React.FormEvent) {
    e.preventDefault();
    if (!spName.trim() || !canEditSpells) return;
    const newSpell: SpellEntry = {
      id: crypto.randomUUID(),
      name: spName.trim(),
      level: Math.max(0, Math.min(9, Math.trunc(Number(spLevel) || 0))),
      school: spSchool.trim() || 'Evocation',
      castingTime: spTime.trim() || '1 Action',
      range: spRange.trim() || 'Self',
      duration: spDuration.trim() || 'Instantaneous',
      concentration: spConc,
      ritual: spRitual,
      prepared: true,
      known: true,
      sourceClass: spSourceClass || sheet.identity.classes[0]?.name || '',
      attackType: spAttackType,
      damageOrEffect: spDamage.trim(),
      description: spDesc.trim(),
      isHomebrew: spHomebrew,
    };

    onUpdateSheet(
      (prev) => ({
        ...prev,
        spellcasting: { ...prev.spellcasting, enabled: true },
        spells: [...prev.spells, newSpell],
      }),
      `Added custom spell: ${newSpell.name}`,
      true,
    );
    setSpName('');
    setSpDamage('');
    setSpDesc('');
    setShowAddSpell(false);
  }

  const readySpells = useMemo(() => {
    const q = readyQuery.trim().toLowerCase();
    return sheet.spells
      .filter((s) => isSpellReadyToCast(s, sheet, computed))
      .filter((s) => {
        if (readyLevelFilter === 'fav' && !s.favorite) return false;
        if (typeof readyLevelFilter === 'number' && s.level !== readyLevelFilter) return false;
        if (q) {
          const trName = trEntry(
            sheet.fa,
            `spell:${s.name.toLowerCase()}`,
            s.name,
            '',
            s.name,
          ).name.toLowerCase();
          if (
            !s.name.toLowerCase().includes(q) &&
            !trName.includes(q) &&
            !s.description.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  }, [sheet, computed, readyLevelFilter, readyQuery, trEntry]);

  const readyByLevel = useMemo(() => {
    const map = new Map<number, SpellEntry[]>();
    for (const sp of readySpells) {
      const list = map.get(sp.level) ?? [];
      list.push(sp);
      map.set(sp.level, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [readySpells]);

  const manageSpells = useMemo(() => {
    const q = manageQuery.trim().toLowerCase();
    return sheet.spells
      .filter((s) => {
        if (manageClassFilter !== 'all' && (s.sourceClass || 'Granted') !== manageClassFilter) {
          return false;
        }
        if (q) {
          const trName = trEntry(
            sheet.fa,
            `spell:${s.name.toLowerCase()}`,
            s.name,
            '',
            s.name,
          ).name.toLowerCase();
          if (!s.name.toLowerCase().includes(q) && !trName.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  }, [sheet.spells, sheet.fa, manageQuery, manageClassFilter, trEntry]);

  const activeClassTab = dynamicClassTabs.find((tb) => tb.id === activeClassTabId) ?? null;

  const classTabSpells = useMemo(() => {
    if (!activeClassTab) return [];
    return sheet.spells
      .filter((s) => {
        if (activeClassTab.kind === 'granted') {
          return (
            !s.sourceClass ||
            /other|racial|item|patron|granted/i.test(s.sourceClass) ||
            Boolean(s.grantedBy)
          );
        }
        if (activeClassTab.kind === 'spellbook') {
          return s.inSpellbook || s.sourceClass?.toLowerCase() === 'wizard';
        }
        if (activeClassTab.kind === 'subclass') {
          return (
            s.subclass?.toLowerCase() === activeClassTab.subclassName?.toLowerCase() ||
            (s.alwaysPrepared &&
              s.sourceClass?.toLowerCase() === activeClassTab.className?.toLowerCase())
          );
        }
        return s.sourceClass?.toLowerCase() === activeClassTab.className?.toLowerCase();
      })
      .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
  }, [sheet.spells, activeClassTab]);

  const filteredLibrary = useMemo(() => {
    return librarySpells.filter((sp) => matchesSpellFilters(sp, filters));
  }, [librarySpells, filters]);

  const classSourceNames = Array.from(
    new Set(sheet.spells.map((s) => s.sourceClass || 'Granted')),
  );

  const hasWarlock =
    sc.pactSlots.max > 0 ||
    sheet.identity.classes.some((c) => c.name.trim().toLowerCase() === 'warlock');

  const slotLevels = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(
    (lvl) => (sc.slots[String(lvl)]?.max ?? 0) > 0 || showSlotEditor,
  );

  return (
    <div className="flex flex-col gap-4">
      {/* SPELLCASTING OVERVIEW & SHARED SLOTS */}
      <OrnateCard className="p-4" glow="violet">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="p-2 rounded-xl bg-violet-500/20 border border-violet-400/40 text-violet-200">
              <Wand2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-violet-200">
                {t('spellcastingTitle')}
              </h3>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                <select
                  value={sc.ability}
                  onChange={(e) =>
                    onUpdateSheet(
                      (prev) => ({
                        ...prev,
                        spellcasting: {
                          ...prev.spellcasting,
                          enabled: true,
                          ability: e.target.value as AbilityKey,
                        },
                      }),
                      'Changed spellcasting ability',
                      true,
                    )
                  }
                  className="rounded-lg bg-black/60 border border-violet-400/35 px-2 py-1 text-xs text-violet-100"
                >
                  {ABILITY_DEFINITIONS.map((a) => (
                    <option key={a.key} value={a.key}>
                      {isFa ? `توانایی: ${ABILITY_FA[a.key].label}` : `Ability: ${a.label}`}
                    </option>
                  ))}
                </select>
                <span className="px-2 py-1 rounded-lg bg-black/45 border border-amber-500/25 text-amber-200">
                  {t('saveDcLabel')}{' '}
                  <strong className="font-mono-num text-amber-100">
                    {computed.spellSaveDc.total}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => onRollD20(t('spellAtkShort'), computed.spellAttack.total)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/40 text-amber-100 font-semibold"
                >
                  <Dices className="w-3.5 h-3.5" />
                  {t('spellAttackLabel')}{' '}
                  <strong className="font-mono-num">
                    {formatSigned(computed.spellAttack.total)}
                  </strong>
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sc.concentratingOn && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-950/60 border border-emerald-400/50 text-xs text-emerald-100">
                <Brain className="w-3.5 h-3.5 text-emerald-300" />
                <span>{sc.concentratingOn}</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSheet(
                      (prev) => ({
                        ...prev,
                        spellcasting: { ...prev.spellcasting, concentratingOn: '' },
                      }),
                      'Ended concentration',
                      true,
                    )
                  }
                  className="text-rose-300 hover:text-rose-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowSlotEditor((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition ${
                showSlotEditor
                  ? 'bg-violet-500/25 border-violet-400 text-violet-100'
                  : 'bg-black/45 border-zinc-700 text-zinc-300 hover:border-violet-400/50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {isFa ? 'تنظیم سهمیه‌ها' : 'Edit Slots'}
            </button>
          </div>
        </div>

        {/* Per-Class Spellcasting Badges (Multiclass Identity) */}
        {computed.spellSources.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            {computed.spellSources.map((src) => {
              const prepCount = sheet.spells.filter(
                (s) =>
                  s.level > 0 &&
                  !s.alwaysPrepared &&
                  s.prepared &&
                  s.sourceClass?.toLowerCase() === src.className.toLowerCase(),
              ).length;
              return (
                <div
                  key={src.className}
                  className="rounded-lg bg-black/45 border border-violet-400/25 px-3 py-1.5 text-xs flex flex-wrap items-center gap-2"
                >
                  <span className="font-display font-bold text-amber-200">
                    {src.className} {src.level}
                  </span>
                  <span className="text-zinc-400">({src.ability.toUpperCase()})</span>
                  <span className="font-mono-num text-zinc-200">
                    DC {src.saveDc.total} • {formatSigned(src.attackBonus.total)}
                  </span>
                  {src.preparationLimit !== null && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num ${
                        prepCount > src.preparationLimit
                          ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                          : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35'
                      }`}
                    >
                      Prep {prepCount}/{src.preparationLimit}
                    </span>
                  )}
                  {src.isPact && (
                    <span className="px-1.5 py-0.5 rounded bg-violet-500/25 text-violet-200 text-[10px]">
                      Pact Magic
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Shared Spell Slots + Pact Magic */}
        <div className="flex flex-wrap items-center gap-2">
          {slotLevels.map((lvl) => {
            const pool = sc.slots[String(lvl)] ?? { used: 0, max: 0 };
            const remaining = Math.max(0, pool.max - pool.used);
            return (
              <div
                key={`slot-${lvl}`}
                className="rounded-lg bg-black/50 border border-violet-500/25 px-2.5 py-1.5 flex items-center gap-2 text-xs"
              >
                <span className="font-display font-bold text-amber-200">L{lvl}</span>
                {showSlotEditor ? (
                  <input
                    type="number"
                    min={0}
                    max={9}
                    value={pool.max}
                    onChange={(e) => {
                      const nextMax = Math.max(0, Math.min(9, Math.trunc(Number(e.target.value) || 0)));
                      onUpdateSheet(
                        (prev) => ({
                          ...prev,
                          spellcasting: {
                            ...prev.spellcasting,
                            slots: {
                              ...prev.spellcasting.slots,
                              [String(lvl)]: {
                                max: nextMax,
                                used: Math.min(nextMax, prev.spellcasting.slots[String(lvl)]?.used ?? 0),
                              },
                            },
                          },
                        }),
                        `Set Level ${lvl} max spell slots to ${nextMax}`,
                      );
                    }}
                    className="w-11 rounded bg-black/70 border border-violet-400/40 px-1.5 py-0.5 text-center font-mono-num text-xs text-amber-100"
                  />
                ) : (
                  <div className="flex items-center gap-1">
                    {Array.from({ length: pool.max }).map((_, idx) => {
                      const isAvailable = idx < remaining;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            onUpdateSheet(
                              (prev) => {
                                const cur = prev.spellcasting.slots[String(lvl)] ?? { used: 0, max: 0 };
                                const nextUsed = isAvailable
                                  ? Math.min(cur.max, cur.used + 1)
                                  : Math.max(0, cur.used - 1);
                                return {
                                  ...prev,
                                  spellcasting: {
                                    ...prev.spellcasting,
                                    slots: {
                                      ...prev.spellcasting.slots,
                                      [String(lvl)]: { ...cur, used: nextUsed },
                                    },
                                  },
                                };
                              },
                              `Updated L${lvl} spell slot`,
                              true,
                            )
                          }
                          className={`w-3.5 h-3.5 rounded-sm border transition ${
                            isAvailable
                              ? 'bg-violet-400 border-violet-200 shadow-[0_0_6px_rgba(167,139,250,0.5)]'
                              : 'bg-black/60 border-zinc-700'
                          }`}
                          title={isAvailable ? 'Click to expend' : 'Click to restore'}
                        />
                      );
                    })}
                    <span className="font-mono-num text-[11px] text-zinc-400 ms-1">
                      {remaining}/{pool.max}
                    </span>
                  </div>
                )}
              </div>
            );
          })}

          {hasWarlock && (
            <div className="rounded-lg bg-emerald-950/35 border border-emerald-400/35 px-2.5 py-1.5 flex items-center gap-2 text-xs">
              <span className="font-display font-bold text-emerald-300">
                Pact (L{sc.pactSlots.level})
              </span>
              {showSlotEditor ? (
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={sc.pactSlots.level}
                    onChange={(e) =>
                      onUpdateSheet(
                        (prev) => ({
                          ...prev,
                          spellcasting: {
                            ...prev.spellcasting,
                            pactSlots: {
                              ...prev.spellcasting.pactSlots,
                              level: Math.max(1, Math.min(5, Math.trunc(Number(e.target.value) || 1))),
                            },
                          },
                        }),
                        'Updated Pact slot level',
                      )
                    }
                    className="w-10 rounded bg-black/70 border border-emerald-400/40 px-1 py-0.5 text-center font-mono-num text-xs text-emerald-100"
                    title="Pact Slot Level"
                  />
                  <input
                    type="number"
                    min={0}
                    max={6}
                    value={sc.pactSlots.max}
                    onChange={(e) => {
                      const nextMax = Math.max(0, Math.min(6, Math.trunc(Number(e.target.value) || 0)));
                      onUpdateSheet(
                        (prev) => ({
                          ...prev,
                          spellcasting: {
                            ...prev.spellcasting,
                            pactSlots: {
                              ...prev.spellcasting.pactSlots,
                              max: nextMax,
                              used: Math.min(nextMax, prev.spellcasting.pactSlots.used),
                            },
                          },
                        }),
                        'Updated Pact max slots',
                      );
                    }}
                    className="w-10 rounded bg-black/70 border border-emerald-400/40 px-1 py-0.5 text-center font-mono-num text-xs text-emerald-100"
                    title="Max Pact Slots"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-1">
                  {Array.from({ length: sc.pactSlots.max }).map((_, idx) => {
                    const rem = Math.max(0, sc.pactSlots.max - sc.pactSlots.used);
                    const avail = idx < rem;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          onUpdateSheet(
                            (prev) => {
                              const cur = prev.spellcasting.pactSlots;
                              return {
                                ...prev,
                                spellcasting: {
                                  ...prev.spellcasting,
                                  pactSlots: {
                                    ...cur,
                                    used: avail
                                      ? Math.min(cur.max, cur.used + 1)
                                      : Math.max(0, cur.used - 1),
                                  },
                                },
                              };
                            },
                            'Updated Pact slot',
                            true,
                          )
                        }
                        className={`w-3.5 h-3.5 rounded-full border transition ${
                          avail
                            ? 'bg-emerald-400 border-emerald-200'
                            : 'bg-black/60 border-zinc-700'
                        }`}
                      />
                    );
                  })}
                  <span className="font-mono-num text-[11px] text-emerald-200 ms-1">
                    {Math.max(0, sc.pactSlots.max - sc.pactSlots.used)}/{sc.pactSlots.max}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Custom Homebrew Spell Pools */}
          {(sc.customPools ?? []).map((pool) => {
            const rem = Math.max(0, pool.max - pool.used);
            return (
              <div
                key={pool.id}
                className="rounded-lg bg-amber-950/35 border border-amber-400/35 px-2.5 py-1.5 flex items-center gap-2 text-xs"
              >
                <span className="font-semibold text-amber-200">{pool.name}</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSheet(
                      (prev) => ({
                        ...prev,
                        spellcasting: {
                          ...prev.spellcasting,
                          customPools: (prev.spellcasting.customPools ?? []).map((p) =>
                            p.id === pool.id
                              ? { ...p, used: p.used < p.max ? p.used + 1 : 0 }
                              : p,
                          ),
                        },
                      }),
                      `Updated ${pool.name}`,
                      true,
                    )
                  }
                  className="font-mono-num text-amber-100 font-bold px-1.5 py-0.5 rounded bg-black/50"
                >
                  {rem}/{pool.max}
                </button>
              </div>
            );
          })}

          {showSlotEditor && (
            <button
              type="button"
              onClick={() => {
                const name = window.prompt(
                  isFa ? 'نام مخزن سهمیه سفارشی:' : 'Custom spell pool name (e.g. Blood Slots):',
                );
                if (!name?.trim()) return;
                const max = Math.max(
                  1,
                  Math.trunc(Number(window.prompt('Maximum uses:', '2')) || 2),
                );
                onUpdateSheet(
                  (prev) => ({
                    ...prev,
                    spellcasting: {
                      ...prev.spellcasting,
                      customPools: [
                        ...(prev.spellcasting.customPools ?? []),
                        {
                          id: crypto.randomUUID(),
                          name: name.trim(),
                          used: 0,
                          max,
                          recoverOn: 'long' as ResourceRecovery,
                        },
                      ],
                    },
                  }),
                  `Added custom spell pool: ${name.trim()}`,
                  true,
                );
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-semibold"
            >
              <Plus className="w-3 h-3" /> {isFa ? 'مخزن سفارشی' : 'Custom Pool'}
            </button>
          )}
        </div>

        {castNotice && (
          <div className="mt-3 rounded-lg bg-amber-950/60 border border-amber-400/50 px-3 py-2 text-xs text-amber-100">
            {castNotice}
          </div>
        )}
      </OrnateCard>

      {/* 4 INTERNAL SPELL SUB-TABS */}
      <div className="flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            {
              id: 'ready',
              label: isFa ? 'آماده اجرا' : 'Ready to Cast',
              icon: <Flame className="w-3.5 h-3.5" />,
              badge: sheet.spells.filter((s) => isSpellReadyToCast(s, sheet, computed)).length,
            },
            {
              id: 'manage',
              label: isFa ? 'آماده‌سازی و مدیریت' : 'Prepare & Manage',
              icon: <BookOpen className="w-3.5 h-3.5" />,
              badge: sheet.spells.length,
            },
            {
              id: 'classes',
              label: isFa ? 'فهرست کلاس‌ها' : 'Class & Subclass Lists',
              icon: <Sparkles className="w-3.5 h-3.5" />,
              badge: dynamicClassTabs.length,
            },
            {
              id: 'library',
              label: isFa ? 'کتابخانه جامع جادوها' : 'Universal Spell Library',
              icon: <Library className="w-3.5 h-3.5" />,
            },
          ] as Array<{ id: SpellSubTab; label: string; icon: React.ReactNode; badge?: number }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`shrink-0 min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-display font-bold uppercase tracking-wider transition ${
              subTab === tab.id
                ? 'bg-violet-600/35 border-violet-300 text-violet-100'
                : 'bg-black/45 border-amber-500/15 text-zinc-400 hover:text-amber-100'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span className="px-1.5 py-0.2 rounded-full bg-black/60 text-[10px] font-mono-num text-amber-200">
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* A. READY TO CAST (DEFAULT GAMEPLAY VIEW) */}
      {subTab === 'ready' && (
        <OrnateCard className="p-4 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReadyLevelFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-xs border transition ${
                  readyLevelFilter === 'all'
                    ? 'bg-violet-500/30 border-violet-400 text-violet-100 font-semibold'
                    : 'bg-black/40 border-zinc-800 text-zinc-400'
                }`}
              >
                {t('allSpells')}
              </button>
              <button
                type="button"
                onClick={() => setReadyLevelFilter('fav')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs border transition ${
                  readyLevelFilter === 'fav'
                    ? 'bg-amber-500/25 border-amber-400 text-amber-100 font-semibold'
                    : 'bg-black/40 border-zinc-800 text-zinc-400'
                }`}
              >
                <Star className="w-3 h-3" /> {isFa ? 'محبوب' : 'Favorites'}
              </button>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
                .filter((lvl) =>
                  sheet.spells.some(
                    (s) => s.level === lvl && isSpellReadyToCast(s, sheet, computed),
                  ),
                )
                .map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setReadyLevelFilter(lvl)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono-num border transition ${
                      readyLevelFilter === lvl
                        ? 'bg-violet-500/30 border-violet-400 text-violet-100 font-semibold'
                        : 'bg-black/40 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    {lvl === 0 ? t('cantrip') : `L${lvl}`}
                  </button>
                ))}
            </div>

            <div className="relative sm:w-56">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute start-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={readyQuery}
                onChange={(e) => setReadyQuery(e.target.value)}
                placeholder={t('searchSpellsPlaceholder')}
                className="w-full rounded-lg bg-black/55 border border-violet-400/25 ps-8 pe-3 py-1.5 text-xs text-zinc-100"
              />
            </div>
          </div>

          {readyByLevel.length === 0 ? (
            <div className="text-center py-8 text-xs text-zinc-400 flex flex-col items-center gap-2">
              <p>
                {isFa
                  ? 'هیچ جادوی آماده‌ای پیدا نشد. از بخش «آماده‌سازی و مدیریت» جادوها را آماده کنید.'
                  : 'No ready-to-cast spells match this filter. Prepare or learn spells in Prepare & Manage.'}
              </p>
              <button
                type="button"
                onClick={() => setSubTab('manage')}
                className="px-3 py-1.5 rounded-lg bg-violet-600/30 border border-violet-400/40 text-violet-100 font-semibold"
              >
                {isFa ? 'رفتن به آماده‌سازی' : 'Open Prepare & Manage'}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {readyByLevel.map(([lvl, spells]) => (
                <div key={`lvl-grp-${lvl}`} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between border-b border-violet-500/20 pb-1">
                    <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-200">
                      {lvl === 0 ? (isFa ? 'جادوهای پایه (Cantrips)' : 'Cantrips') : `Level ${lvl}`}
                    </span>
                    {lvl > 0 && (sc.slots[String(lvl)]?.max ?? 0) > 0 && (
                      <span className="text-[11px] font-mono-num text-violet-200">
                        {sc.slots[String(lvl)].max - sc.slots[String(lvl)].used}/
                        {sc.slots[String(lvl)].max} slots
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {spells.map((sp) => {
                      const trSp = trEntry(
                        sheet.fa,
                        `spell:${sp.name.toLowerCase()}`,
                        sp.name,
                        sp.description,
                        sp.name,
                      );
                      const src = getCastingSourceForSpell(sp, computed);
                      const atk = src?.attackBonus.total ?? computed.spellAttack.total;
                      const dc = src?.saveDc.total ?? computed.spellSaveDc.total;
                      const isExp = Boolean(expandedIds[sp.id]);

                      return (
                        <div
                          key={sp.id}
                          className="rounded-xl bg-black/45 border border-violet-500/20 p-3 flex flex-col gap-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedSpell({ spell: sp, isOnSheet: true })}
                              className="text-start min-w-0 group"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-sm text-amber-100 group-hover:text-amber-300 transition">
                                  {trSp.name}
                                </span>
                                {sp.favorite && (
                                  <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                                )}
                                {sp.concentration && (
                                  <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 border border-emerald-400/40 text-[10px] text-emerald-200">
                                    C
                                  </span>
                                )}
                                {sp.ritual && (
                                  <span className="px-1.5 py-0.2 rounded bg-amber-500/20 border border-amber-400/40 text-[10px] text-amber-200">
                                    R
                                  </span>
                                )}
                                {sp.alwaysPrepared && (
                                  <span className="px-1.5 py-0.2 rounded bg-violet-500/20 border border-violet-400/40 text-[10px] text-violet-200">
                                    Always
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-zinc-400 mt-0.5">
                                {translateShortField(sp.castingTime, lang)} •{' '}
                                {translateShortField(sp.range, lang)}
                                {sp.sourceClass ? ` • ${sp.sourceClass}` : ''}
                              </div>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleCastSpell(sp)}
                                className="px-2.5 py-1.5 rounded-lg bg-violet-600/35 hover:bg-violet-600/55 border border-violet-400/50 text-violet-100 text-xs font-bold transition"
                              >
                                {isFa ? 'اجرا' : 'Cast'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedIds((p) => ({ ...p, [sp.id]: !p[sp.id] }))
                                }
                                className="p-1.5 rounded-lg bg-black/50 text-zinc-400 hover:text-zinc-100"
                                title={isFa ? 'نمایش شرح' : 'Expand description'}
                              >
                                {isExp ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>

                          {(sp.attackType !== 'none' || /^\d*d\d+/.test(sp.damageOrEffect.trim())) && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              {(sp.attackType === 'melee' || sp.attackType === 'ranged') && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onRollD20(`${trSp.name} (${t('spellAtkShort')})`, atk)
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/35 text-amber-100 font-mono-num font-semibold"
                                >
                                  <Dices className="w-3 h-3" /> {formatSigned(atk)}
                                </button>
                              )}
                              {sp.attackType === 'save' && (
                                <span className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-amber-200 font-mono-num">
                                  DC {dc}
                                </span>
                              )}
                              {/^\d*d\d+/.test(sp.damageOrEffect.trim()) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onRollExpression(sp.damageOrEffect.trim(), trSp.name)
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600/20 hover:bg-rose-600/40 border border-rose-400/40 text-rose-100 font-mono-num font-semibold"
                                >
                                  <Dices className="w-3 h-3" /> {sp.damageOrEffect}
                                </button>
                              )}
                            </div>
                          )}

                          {isExp && (
                            <div className="text-xs text-zinc-300 leading-relaxed pt-2 border-t border-white/10 whitespace-pre-wrap">
                              {trSp.desc}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </OrnateCard>
      )}

      {/* B. PREPARE & MANAGE SPELLS */}
      {subTab === 'manage' && (
        <OrnateCard className="p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={manageQuery}
                onChange={(e) => setManageQuery(e.target.value)}
                placeholder={t('searchSpellsPlaceholder')}
                className="sm:w-52 rounded-lg bg-black/55 border border-violet-400/25 px-3 py-1.5 text-xs text-zinc-100"
              />
              <select
                value={manageClassFilter}
                onChange={(e) => setManageClassFilter(e.target.value)}
                className="rounded-lg bg-black/70 border border-violet-400/25 px-2.5 py-1.5 text-xs text-zinc-200"
              >
                <option value="all">{isFa ? 'همه کلاس‌ها' : 'All Classes'}</option>
                {classSourceNames.map((cn) => (
                  <option key={cn} value={cn}>
                    {cn}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isDm && (
                <label className="inline-flex items-center gap-1.5 text-xs text-violet-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(sc.dmOverrideKnownRules)}
                    onChange={(e) =>
                      onUpdateSheet(
                        (prev) => ({
                          ...prev,
                          spellcasting: {
                            ...prev.spellcasting,
                            dmOverrideKnownRules: e.target.checked,
                          },
                        }),
                        'Toggled DM spell rule override',
                        true,
                      )
                    }
                  />
                  {isFa ? 'بازنویسی قوانین کلاس (DM)' : 'DM Override Class Limits'}
                </label>
              )}
              {canEditSpells && (
                <button
                  type="button"
                  onClick={() => setShowAddSpell((v) => !v)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600/30 hover:bg-violet-600/45 border border-violet-400/45 text-violet-100 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> {t('addSpell')}
                </button>
              )}
            </div>
          </div>

          {showAddSpell && (
            <form
              onSubmit={handleAddCustomSpell}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl bg-black/50 border border-violet-400/30"
            >
              <input
                type="text"
                value={spName}
                onChange={(e) => setSpName(e.target.value)}
                placeholder="Spell name..."
                className="sm:col-span-4 rounded-lg bg-black/60 border border-zinc-700 px-2.5 py-1.5 text-xs text-amber-100"
              />
              <select
                value={spLevel}
                onChange={(e) => setSpLevel(e.target.value)}
                className="sm:col-span-2 rounded-lg bg-black/75 border border-zinc-700 px-2 py-1.5 text-xs text-zinc-100"
              >
                <option value="0">Cantrip</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => (
                  <option key={l} value={l}>
                    Level {l}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={spSchool}
                onChange={(e) => setSpSchool(e.target.value)}
                placeholder="School"
                className="sm:col-span-3 rounded-lg bg-black/60 border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-100"
              />
              <input
                type="text"
                value={spSourceClass}
                onChange={(e) => setSpSourceClass(e.target.value)}
                placeholder="Class (e.g. Sorcerer)"
                className="sm:col-span-3 rounded-lg bg-black/60 border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-100"
              />
              <input
                type="text"
                value={spTime}
                onChange={(e) => setSpTime(e.target.value)}
                placeholder="Casting Time"
                className="sm:col-span-3 rounded-lg bg-black/60 border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-100"
              />
              <input
                type="text"
                value={spRange}
                onChange={(e) => setSpRange(e.target.value)}
                placeholder="Range"
                className="sm:col-span-3 rounded-lg bg-black/60 border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-100"
              />
              <input
                type="text"
                value={spDuration}
                onChange={(e) => setSpDuration(e.target.value)}
                placeholder="Duration"
                className="sm:col-span-3 rounded-lg bg-black/60 border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-100"
              />
              <select
                value={spAttackType}
                onChange={(e) => setSpAttackType(e.target.value as SpellEntry['attackType'])}
                className="sm:col-span-3 rounded-lg bg-black/75 border border-zinc-700 px-2 py-1.5 text-xs text-zinc-100"
              >
                <option value="none">No Attack Roll</option>
                <option value="ranged">Ranged Spell Attack</option>
                <option value="melee">Melee Spell Attack</option>
                <option value="save">Saving Throw</option>
              </select>
              <input
                type="text"
                value={spDamage}
                onChange={(e) => setSpDamage(e.target.value)}
                placeholder="Damage / Healing formula (e.g. 3d8)"
                className="sm:col-span-4 rounded-lg bg-black/60 border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-100"
              />
              <div className="sm:col-span-8 flex flex-wrap items-center gap-3 text-xs text-zinc-300">
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={spConc} onChange={(e) => setSpConc(e.target.checked)} />
                  Concentration
                </label>
                <label className="flex items-center gap-1">
                  <input type="checkbox" checked={spRitual} onChange={(e) => setSpRitual(e.target.checked)} />
                  Ritual
                </label>
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={spHomebrew}
                    onChange={(e) => setSpHomebrew(e.target.checked)}
                  />
                  Homebrew
                </label>
              </div>
              <textarea
                rows={2}
                value={spDesc}
                onChange={(e) => setSpDesc(e.target.value)}
                placeholder="Full spell description..."
                className="sm:col-span-12 rounded-lg bg-black/60 border border-zinc-700 p-2 text-xs text-zinc-100"
              />
              <div className="sm:col-span-12 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddSpell(false)}
                  className="text-xs text-zinc-400 px-2"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-black text-xs font-bold"
                >
                  Save Spell
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {manageSpells.map((sp) => {
              const trSp = trEntry(
                sheet.fa,
                `spell:${sp.name.toLowerCase()}`,
                sp.name,
                sp.description,
                sp.name,
              );
              const casterProfile = sp.sourceClass
                ? inferClassSpellProfile(sp.sourceClass)
                : { casterType: 'granted' as const };
              const canPrepare =
                sp.level > 0 &&
                !sp.alwaysPrepared &&
                (casterProfile.casterType === 'prepared' ||
                  casterProfile.casterType === 'spellbook' ||
                  sc.dmOverrideKnownRules);

              return (
                <div
                  key={sp.id}
                  className="rounded-xl bg-black/45 border border-amber-500/15 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSpell({ spell: sp, isOnSheet: true })}
                    className="text-start min-w-0 flex-1"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono-num text-[11px] text-violet-300 font-bold">
                        {sp.level === 0 ? 'C' : `L${sp.level}`}
                      </span>
                      <span className="font-semibold text-amber-100 truncate">{trSp.name}</span>
                      {sp.alwaysPrepared && (
                        <span className="px-1.5 py-0.2 rounded bg-violet-500/25 text-violet-200 text-[10px]">
                          Always
                        </span>
                      )}
                      {sp.inSpellbook && (
                        <span className="px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-200 text-[10px]">
                          Spellbook
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-400 truncate">
                      {translateSchool(sp.school, lang)}
                      {sp.sourceClass ? ` • ${sp.sourceClass}` : ''}
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(sp.id)}
                      className={`p-1.5 rounded-lg transition ${
                        sp.favorite ? 'text-amber-300' : 'text-zinc-600 hover:text-amber-200'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${sp.favorite ? 'fill-amber-300' : ''}`} />
                    </button>
                    {canPrepare && canEditSpells && (
                      <button
                        type="button"
                        onClick={() => handleTogglePrepared(sp.id)}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition ${
                          sp.prepared
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                            : 'bg-black/50 border-zinc-700 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {sp.prepared ? 'Prepared' : 'Prepare'}
                      </button>
                    )}
                    {canEditSpells && (isDm || sc.dmOverrideKnownRules || sp.isHomebrew) && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSheet(
                            (prev) => ({
                              ...prev,
                              spells: prev.spells.filter((x) => x.id !== sp.id),
                            }),
                            `Removed spell ${sp.name}`,
                            true,
                          )
                        }
                        className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </OrnateCard>
      )}

      {/* C. DYNAMIC CLASS & SUBCLASS SPELL LISTS */}
      {subTab === 'classes' && (
        <OrnateCard className="p-4 flex flex-col gap-3">
          {dynamicClassTabs.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-6">
              {isFa
                ? 'کلاس یا جادویی برای نمایش فهرست کلاس‌ها یافت نشد.'
                : 'No spellcasting classes or granted spell lists detected yet.'}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5 border-b border-violet-500/20 pb-2">
                {dynamicClassTabs.map((tb) => (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setActiveClassTabId(tb.id)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                      activeClassTabId === tb.id
                        ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                        : 'bg-black/45 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {tb.label}
                  </button>
                ))}
              </div>

              {classTabSpells.length === 0 ? (
                <div className="text-center py-6 text-xs text-zinc-400">
                  {isFa
                    ? 'جادویی در این بخش ثبت نشده است. می‌توانید از کتابخانه جامع اضافه کنید.'
                    : 'No spells currently listed under this class/subclass tab. Add spells from the Universal Spell Library.'}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {classTabSpells.map((sp) => {
                    const trSp = trEntry(
                      sheet.fa,
                      `spell:${sp.name.toLowerCase()}`,
                      sp.name,
                      sp.description,
                      sp.name,
                    );
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => setSelectedSpell({ spell: sp, isOnSheet: true })}
                        className="rounded-xl bg-black/45 hover:bg-black/65 border border-violet-500/20 px-3 py-2.5 flex items-center justify-between gap-2 text-start text-xs transition"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-amber-100 truncate">
                            {sp.level === 0 ? 'Cantrip' : `L${sp.level}`} • {trSp.name}
                          </div>
                          <div className="text-[11px] text-zinc-400 truncate">
                            {translateSchool(sp.school, lang)} •{' '}
                            {translateShortField(sp.castingTime, lang)}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                            sp.alwaysPrepared
                              ? 'bg-violet-500/25 text-violet-200'
                              : sp.prepared || sp.level === 0
                                ? 'bg-emerald-500/20 text-emerald-200'
                                : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {sp.alwaysPrepared
                            ? 'Always'
                            : sp.prepared || sp.level === 0
                              ? 'Ready'
                              : 'Known'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </OrnateCard>
      )}

      {/* D. UNIVERSAL SPELL LIBRARY */}
      {subTab === 'library' && (
        <OrnateCard className="p-4 flex flex-col gap-3">
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute start-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={filters.query}
                  onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
                  placeholder={
                    isFa
                      ? 'جستجو در نام و توضیحات بیش از ۱۱۰۰ جادو...'
                      : 'Search name or description across 1,100+ spells...'
                  }
                  className="w-full rounded-lg bg-black/55 border border-violet-400/30 ps-8 pe-3 py-1.5 text-xs text-zinc-100"
                />
              </div>

              <select
                value={filters.levelMode}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    levelMode: e.target.value as SpellFilterState['levelMode'],
                  }))
                }
                className="rounded-lg bg-black/70 border border-zinc-700 px-2 py-1.5 text-xs text-zinc-200"
              >
                <option value="all">Any Level</option>
                <option value="max">Level &le;</option>
                <option value="exact">Exact Level</option>
              </select>

              {filters.levelMode !== 'all' && (
                <select
                  value={filters.levelValue}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, levelValue: Number(e.target.value) }))
                  }
                  className="rounded-lg bg-black/70 border border-zinc-700 px-2 py-1.5 text-xs font-mono-num text-amber-100"
                >
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => (
                    <option key={l} value={l}>
                      {l === 0 ? 'Cantrip' : `L${l}`}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={filters.className}
                onChange={(e) => setFilters((f) => ({ ...f, className: e.target.value }))}
                className="rounded-lg bg-black/70 border border-zinc-700 px-2 py-1.5 text-xs text-zinc-200"
              >
                <option value="all">All Classes</option>
                {['Bard', 'Cleric', 'Druid', 'Paladin', 'Ranger', 'Sorcerer', 'Warlock', 'Wizard'].map(
                  (c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ),
                )}
              </select>

              <select
                value={filters.damageType}
                onChange={(e) => setFilters((f) => ({ ...f, damageType: e.target.value }))}
                className="rounded-lg bg-black/70 border border-zinc-700 px-2 py-1.5 text-xs text-zinc-200"
              >
                <option value="all">Any Damage</option>
                {[
                  'Acid',
                  'Cold',
                  'Fire',
                  'Force',
                  'Lightning',
                  'Necrotic',
                  'Poison',
                  'Psychic',
                  'Radiant',
                  'Thunder',
                ].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                value={filters.concentration}
                onChange={(e) =>
                  setFilters((f) => ({
                    ...f,
                    concentration: e.target.value as SpellFilterState['concentration'],
                  }))
                }
                className="rounded-lg bg-black/70 border border-zinc-700 px-2 py-1.5 text-xs text-zinc-200"
              >
                <option value="any">Concentration: Any</option>
                <option value="no">No Concentration</option>
                <option value="yes">Concentration Only</option>
              </select>

              <button
                type="button"
                onClick={() => setShowAdvancedFilters((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                  showAdvancedFilters
                    ? 'bg-violet-500/25 border-violet-400 text-violet-100'
                    : 'bg-black/50 border-zinc-700 text-zinc-300'
                }`}
              >
                <Filter className="w-3.5 h-3.5" />
                {isFa ? 'فیلترهای پیشرفته' : 'Advanced'}
              </button>

              <button
                type="button"
                onClick={() => setFilters(DEFAULT_SPELL_FILTERS)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/50 border border-zinc-700 text-xs text-zinc-400 hover:text-amber-200"
              >
                <RotateCcw className="w-3 h-3" /> {isFa ? 'پاک کردن' : 'Clear All'}
              </button>
            </div>

            {/* Category Tags */}
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setFilters((f) => ({ ...f, tag: 'all' }))}
                className={`px-2 py-0.5 rounded text-[11px] border ${
                  filters.tag === 'all'
                    ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                    : 'bg-black/40 border-zinc-800 text-zinc-400'
                }`}
              >
                All Categories
              </button>
              {SPELL_CATEGORY_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, tag }))}
                  className={`px-2 py-0.5 rounded text-[11px] border ${
                    filters.tag === tag
                      ? 'bg-amber-500/25 border-amber-400 text-amber-100'
                      : 'bg-black/40 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>

            {showAdvancedFilters && (
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 p-3 rounded-xl bg-black/45 border border-violet-500/20 text-xs">
                <select
                  value={filters.school}
                  onChange={(e) => setFilters((f) => ({ ...f, school: e.target.value }))}
                  className="rounded-lg bg-black/70 border border-zinc-700 px-2 py-1.5 text-zinc-200"
                >
                  <option value="all">All Schools</option>
                  {[
                    'Abjuration',
                    'Conjuration',
                    'Divination',
                    'Enchantment',
                    'Evocation',
                    'Illusion',
                    'Necromancy',
                    'Transmutation',
                  ].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <select
                  value={filters.saveAbility}
                  onChange={(e) => setFilters((f) => ({ ...f, saveAbility: e.target.value }))}
                  className="rounded-lg bg-black/70 border border-zinc-700 px-2 py-1.5 text-zinc-200"
                >
                  <option value="all">Any Save</option>
                  {ABILITY_DEFINITIONS.map((a) => (
                    <option key={a.key} value={a.key}>
                      {a.short} Save
                    </option>
                  ))}
                </select>
                <select
                  value={filters.castingTime}
                  onChange={(e) => setFilters((f) => ({ ...f, castingTime: e.target.value }))}
                  className="rounded-lg bg-black/70 border border-zinc-700 px-2 py-1.5 text-zinc-200"
                >
                  <option value="all">Any Casting Time</option>
                  <option value="1 action">1 Action</option>
                  <option value="1 bonus action">1 Bonus Action</option>
                  <option value="1 reaction">1 Reaction</option>
                  <option value="minute">1+ Minute</option>
                </select>
                <select
                  value={filters.ritual}
                  onChange={(e) =>
                    setFilters((f) => ({
                      ...f,
                      ritual: e.target.value as SpellFilterState['ritual'],
                    }))
                  }
                  className="rounded-lg bg-black/70 border border-zinc-700 px-2 py-1.5 text-zinc-200"
                >
                  <option value="any">Ritual: Any</option>
                  <option value="yes">Ritual Only</option>
                  <option value="no">Non-Ritual</option>
                </select>
                <select
                  value={filters.attackType}
                  onChange={(e) =>
                    setFilters((f) => ({
                      ...f,
                      attackType: e.target.value as SpellFilterState['attackType'],
                    }))
                  }
                  className="rounded-lg bg-black/70 border border-zinc-700 px-2 py-1.5 text-zinc-200"
                >
                  <option value="all">Any Attack Type</option>
                  <option value="melee">Melee Attack</option>
                  <option value="ranged">Ranged Attack</option>
                  <option value="save">Saving Throw</option>
                  <option value="none">Utility / No Roll</option>
                </select>
                <label className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-black/50 border border-zinc-800 text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filters.homebrewOnly}
                    onChange={(e) =>
                      setFilters((f) => ({ ...f, homebrewOnly: e.target.checked }))
                    }
                  />
                  Homebrew Only
                </label>
              </div>
            )}
          </div>

          {libraryLoading ? (
            <div className="py-10 text-center text-xs text-amber-200">
              Loading Universal Spell Library...
            </div>
          ) : (
            <>
              <div className="text-[11px] text-zinc-400">
                Showing {Math.min(libraryLimit, filteredLibrary.length)} of {filteredLibrary.length}{' '}
                matching spells
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {filteredLibrary.slice(0, libraryLimit).map((item) => {
                  const asSpellEntry: SpellEntry = {
                    id: item.id,
                    name: item.name,
                    level: item.level,
                    school: item.school,
                    castingTime: item.castingTime,
                    range: item.range,
                    duration: item.duration,
                    concentration: item.concentration,
                    ritual: item.ritual,
                    prepared: false,
                    attackType: item.attackType,
                    saveAbility: item.saveAbility,
                    damageOrEffect: item.damageOrEffect,
                    damageType: item.damageType,
                    tags: item.tags,
                    description: item.description,
                    source: item.source,
                    isHomebrew: item.isHomebrew,
                  };
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl bg-black/45 border border-amber-500/15 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedSpell({ spell: asSpellEntry, isOnSheet: false })}
                        className="text-start min-w-0 flex-1"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono-num text-violet-300 font-bold">
                            {item.level === 0 ? 'C' : `L${item.level}`}
                          </span>
                          <span className="font-semibold text-amber-100 truncate">
                            {item.name}
                          </span>
                          {item.isHomebrew && (
                            <span className="px-1 py-0.2 rounded bg-fuchsia-500/20 text-fuchsia-200 text-[10px]">
                              HB
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">
                          {item.school} • {item.castingTime} • {item.classes.slice(0, 3).join(', ')}
                        </div>
                      </button>

                      {canEditSpells && (
                        <button
                          type="button"
                          onClick={() => handleAddSpellFromLibrary(item, true, false)}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-100 text-[11px] font-semibold shrink-0"
                        >
                          + {isFa ? 'افزودن' : 'Add'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              {filteredLibrary.length > libraryLimit && (
                <button
                  type="button"
                  onClick={() => setLibraryLimit((l) => l + 40)}
                  className="self-center px-4 py-2 rounded-xl bg-black/50 border border-amber-500/25 text-xs text-amber-200 hover:border-amber-400/60"
                >
                  Show More ({filteredLibrary.length - libraryLimit} remaining)
                </button>
              )}
            </>
          )}
        </OrnateCard>
      )}

      {/* E. SPELL DETAILS DRAWER */}
      {selectedSpell && (
        <SpellDetailDrawer
          spell={selectedSpell.spell}
          sheet={sheet}
          computed={computed}
          canEdit={isDm}
          canEditSpells={canEditSpells}
          isOnSheet={selectedSpell.isOnSheet}
          onCast={handleCastSpell}
          onTogglePrepared={handleTogglePrepared}
          onToggleSpellbook={handleToggleSpellbook}
          onToggleFavorite={handleToggleFavorite}
          onAddToSheet={(sp, prep, sb) => {
            const libItem = librarySpells.find((x) => x.name === sp.name);
            if (libItem) handleAddSpellFromLibrary(libItem, prep, sb);
          }}
          onUpdateSpellNotes={(id, notes) =>
            onUpdateSheet(
              (prev) => ({
                ...prev,
                spells: prev.spells.map((s) =>
                  s.id === id ? { ...s, personalNotes: notes } : s,
                ),
              }),
              'Updated spell notes',
              true,
            )
          }
          onRollD20={onRollD20}
          onRollExpression={onRollExpression}
          onClose={() => setSelectedSpell(null)}
        />
      )}
    </div>
  );
}
