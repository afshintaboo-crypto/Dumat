import React, { useState } from 'react';
import {
  BookOpen,
  Brain,
  Check,
  Dices,
  Flame,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { ABILITY_DEFINITIONS, formatSigned } from '../../engine/rulesEngine';
import type {
  AbilityKey,
  CharacterSheet,
  ComputedCharacter,
  SpellEntry,
} from '../../types/codex';
import { OrnateCard } from '../FantasyArt';
import { ABILITY_FA, translateSchool, translateShortField } from '../../i18n/dndTerms';
import { useI18n } from '../../i18n/I18nContext';

interface SpellsGrimoirePanelProps {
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

export function SpellsGrimoirePanel({
  sheet,
  computed,
  onUpdateSheet,
  onRollD20,
  onRollExpression,
}: SpellsGrimoirePanelProps) {
  const { lang, isFa, t, trEntry } = useI18n();
  const [filterLevel, setFilterLevel] = useState<'all' | 'prepared' | number>('all');
  const [filterClass, setFilterClass] = useState<string>('all');
  const [spellQuery, setSpellQuery] = useState('');
  const [expandedSpells, setExpandedSpells] = useState<Record<string, boolean>>({});
  const [upcastLevelMap, setUpcastLevelMap] = useState<Record<string, number>>({});
  const [castNotice, setCastNotice] = useState<string | null>(null);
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
  const [spDesc, setSpDesc] = useState('');
  const [spHomebrew, setSpHomebrew] = useState(false);

  const sc = sheet.spellcasting;

  function handleAddSpell(e: React.FormEvent) {
    e.preventDefault();
    if (!spName.trim()) return;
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
      `Added spell: ${newSpell.name}`,
      true,
    );
    setSpName('');
    setSpDamage('');
    setSpDesc('');
    setShowAddSpell(false);
  }

  function showNotice(msg: string) {
    setCastNotice(msg);
    window.setTimeout(() => {
      setCastNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  }

  function handleCastSpell(spell: SpellEntry, usePact = false, castLevelOverride?: number) {
    const trSpell = trEntry(
      sheet.fa,
      `spell:${spell.name.toLowerCase()}`,
      spell.name,
      spell.description,
      spell.name,
    );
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
        void onRollD20(`${trSpell.name} (${t('spellAtkShort')})`, computed.spellAttack.total);
      } else if (/^\d*d\d+/.test(spell.damageOrEffect.trim())) {
        void onRollExpression(spell.damageOrEffect.trim(), `${trSpell.name}`);
      }
      return;
    }

    const effectiveLevel = Math.max(spell.level, castLevelOverride ?? spell.level);
    if (usePact) {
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
        if (usePact && nextSc.pactSlots.used < nextSc.pactSlots.max) {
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
      void onRollD20(`${trSpell.name} (${t('spellAtkShort')})`, computed.spellAttack.total);
    }
  }

  const classSources = Array.from(
    new Set(sheet.spells.map((s) => s.sourceClass).filter((v): v is string => Boolean(v))),
  );

  const visibleSpells = sheet.spells
    .filter((s) => {
      if (filterLevel === 'prepared' && !(s.prepared || s.alwaysPrepared || s.level === 0)) {
        return false;
      }
      if (typeof filterLevel === 'number' && s.level !== filterLevel) return false;
      if (filterClass !== 'all' && s.sourceClass !== filterClass) return false;
      const q = spellQuery.trim().toLowerCase();
      if (q) {
        const trName = trEntry(
          sheet.fa,
          `spell:${s.name.toLowerCase()}`,
          s.name,
          '',
          s.name,
        ).name.toLowerCase();
        if (!s.name.toLowerCase().includes(q) && !trName.includes(q)) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));

  return (
    <div className="flex flex-col gap-4">
      {/* SPELLCASTING STATS & CONCENTRATION */}
      <OrnateCard className="p-4" glow="violet">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="p-2.5 rounded-xl bg-violet-500/20 border border-violet-400/40 text-violet-200">
              <Wand2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-violet-200">
                {t('spellcastingTitle')}
              </h3>
              <div className="flex flex-wrap items-center gap-2 mt-1">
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
                <span className="px-2.5 py-1 rounded-lg bg-black/45 border border-amber-500/25 text-xs text-amber-200">
                  {t('saveDcLabel')}{' '}
                  <strong className="font-mono-num">{computed.spellSaveDc.total}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onRollD20(t('spellAtkShort'), computed.spellAttack.total)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/45 text-xs text-violet-100 font-bold transition"
                >
                  <span>{t('spellAttackLabel')}</span>
                  <span className="font-mono-num">{formatSigned(computed.spellAttack.total)}</span>
                  <Dices className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          {/* Concentration Tracker */}
          <div className="flex items-center gap-2">
            <div
              className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs ${
                sc.concentratingOn
                  ? 'bg-emerald-950/45 border-emerald-400/60 text-emerald-200'
                  : 'bg-black/40 border-zinc-800 text-zinc-400'
              }`}
            >
              <Brain className="w-4 h-4 text-emerald-300 shrink-0" />
              <input
                type="text"
                value={sc.concentratingOn}
                onChange={(e) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      spellcasting: { ...prev.spellcasting, concentratingOn: e.target.value },
                    }),
                    'Updated concentration',
                  )
                }
                placeholder={t('notConcentrating')}
                className="bg-transparent focus:outline-none text-xs w-36 sm:w-44 text-emerald-100 placeholder:text-zinc-500"
              />
              {sc.concentratingOn && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSheet(
                      (prev) => ({
                        ...prev,
                        spellcasting: { ...prev.spellcasting, concentratingOn: '' },
                      }),
                      'Dropped concentration',
                      true,
                    )
                  }
                  className="text-zinc-400 hover:text-rose-300"
                  title={isFa ? 'قطع تمرکز' : 'Drop concentration'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Multiclass Spellcasting Sources */}
        {sc.sources && sc.sources.length > 0 && (
          <div className="mt-3 pt-3 border-t border-violet-500/15 flex flex-wrap gap-2">
            {sc.sources.map((src) => (
              <div
                key={src.className}
                className="px-2.5 py-1 rounded-lg bg-black/45 border border-violet-400/25 text-[11px] text-zinc-200 flex items-center gap-2"
              >
                <span className="font-semibold text-amber-200">
                  {translateShortField(src.className, lang)}
                </span>
                {src.ability && (
                  <span className="uppercase text-zinc-400">
                    {isFa ? ABILITY_FA[src.ability]?.short ?? src.ability : src.ability}
                  </span>
                )}
                {src.saveDc !== null && (
                  <span className="font-mono-num text-violet-200">DC {src.saveDc}</span>
                )}
                {src.attackBonus !== null && (
                  <span className="font-mono-num text-emerald-200">
                    {formatSigned(src.attackBonus)}
                  </span>
                )}
                {src.preparationLimit && src.preparationLimit !== 'N/A' && (
                  <span className="text-zinc-400">
                    {isFa ? 'حد آماده‌سازی:' : 'Prep Limit:'} {src.preparationLimit}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Spell Slots Grid (Levels 1-9 + Pact Slots) */}
        <div className="mt-4 pt-4 border-t border-violet-500/20 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-10 gap-2">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((lvl) => {
            const key = String(lvl);
            const pool = sc.slots[key] ?? { used: 0, max: 0 };
            const remaining = Math.max(0, pool.max - pool.used);
            return (
              <div
                key={lvl}
                className="rounded-lg bg-black/45 border border-violet-500/20 p-2 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-display font-bold text-amber-200">
                    {t('lvlShort', { lvl })}
                  </span>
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
                              [key]: {
                                max: nextMax,
                                used: Math.min(prev.spellcasting.slots[key]?.used ?? 0, nextMax),
                              },
                            },
                          },
                        }),
                        `Set level ${lvl} spell slots to ${nextMax}`,
                      );
                    }}
                    className="w-9 rounded bg-black/70 border border-zinc-700 text-center font-mono-num text-[11px] text-zinc-200"
                    title="Max slots"
                  />
                </div>
                <div className="flex flex-wrap gap-1 min-h-[18px]">
                  {pool.max === 0 ? (
                    <span className="text-[10px] text-zinc-600">—</span>
                  ) : (
                    Array.from({ length: pool.max }).map((_, idx) => {
                      const isAvailable = idx < remaining;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            onUpdateSheet(
                              (prev) => {
                                const cur = prev.spellcasting.slots[key] ?? { used: 0, max: 0 };
                                const nextUsed = isAvailable
                                  ? Math.min(cur.max, cur.used + 1)
                                  : Math.max(0, cur.used - 1);
                                return {
                                  ...prev,
                                  spellcasting: {
                                    ...prev.spellcasting,
                                    slots: {
                                      ...prev.spellcasting.slots,
                                      [key]: { ...cur, used: nextUsed },
                                    },
                                  },
                                };
                              },
                              `Toggled level ${lvl} spell slot`,
                              true,
                            )
                          }
                          className={`w-3.5 h-3.5 rounded-sm border transition ${
                            isAvailable
                              ? 'bg-violet-400 border-violet-200 shadow-[0_0_8px_rgba(167,139,250,0.4)]'
                              : 'bg-black/60 border-zinc-700'
                          }`}
                          title={isAvailable ? 'Click to expend slot' : 'Click to restore slot'}
                        />
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}

          {/* Pact Magic Slots */}
          <div className="rounded-lg bg-violet-950/35 border border-violet-400/35 p-2 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-display font-bold text-violet-200">{t('pactLabel')}</span>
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
                          used: Math.min(prev.spellcasting.pactSlots.used, nextMax),
                        },
                      },
                    }),
                    'Updated Pact Magic slots',
                  );
                }}
                className="w-9 rounded bg-black/70 border border-violet-500/40 text-center font-mono-num text-[11px] text-violet-100"
                title="Max Pact slots (Short Rest)"
              />
            </div>
            <div className="flex flex-wrap gap-1 min-h-[18px]">
              {sc.pactSlots.max === 0 ? (
                <span className="text-[10px] text-zinc-500">Short</span>
              ) : (
                Array.from({ length: sc.pactSlots.max }).map((_, idx) => {
                  const avail = idx < sc.pactSlots.max - sc.pactSlots.used;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        onUpdateSheet(
                          (prev) => ({
                            ...prev,
                            spellcasting: {
                              ...prev.spellcasting,
                              pactSlots: {
                                ...prev.spellcasting.pactSlots,
                                used: avail
                                  ? Math.min(prev.spellcasting.pactSlots.max, prev.spellcasting.pactSlots.used + 1)
                                  : Math.max(0, prev.spellcasting.pactSlots.used - 1),
                              },
                            },
                          }),
                          'Toggled Pact slot',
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
                })
              )}
            </div>
          </div>
        </div>
      </OrnateCard>

      {/* SPELLBOOK LIST */}
      <OrnateCard className="p-4">
        {castNotice && (
          <div className="mb-3 rounded-lg bg-amber-500/15 border border-amber-400/45 px-3 py-2 text-xs text-amber-100 flex items-center justify-between gap-2">
            <span>{castNotice}</span>
            <button
              type="button"
              onClick={() => setCastNotice(null)}
              className="text-amber-300 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-violet-300" />
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200">
              {t('grimoireTitle', { count: sheet.spells.length })}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="search"
              value={spellQuery}
              onChange={(e) => setSpellQuery(e.target.value)}
              placeholder={t('searchSpellsPlaceholder')}
              className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-200 w-36 sm:w-44"
            />
            {classSources.length > 1 && (
              <select
                value={filterClass}
                onChange={(e) => setFilterClass(e.target.value)}
                className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-200"
              >
                <option value="all">{t('allClasses')}</option>
                {classSources.map((cls) => (
                  <option key={cls} value={cls}>
                    {translateShortField(cls, lang)}
                  </option>
                ))}
              </select>
            )}
            <select
              value={String(filterLevel)}
              onChange={(e) => {
                const v = e.target.value;
                setFilterLevel(v === 'all' || v === 'prepared' ? v : Number(v));
              }}
              className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-200"
            >
              <option value="all">{t('allSpells')}</option>
              <option value="prepared">{t('preparedAndCantrips')}</option>
              <option value="0">{t('cantrips')}</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => (
                <option key={l} value={l}>
                  {t('levelN', { lvl: l })}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowAddSpell((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/45 text-violet-100 text-xs font-semibold transition"
            >
              <Plus className="w-3.5 h-3.5" /> {t('addSpell')}
            </button>
          </div>
        </div>

        {showAddSpell && (
          <form
            onSubmit={handleAddSpell}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 mb-4 p-3.5 rounded-xl bg-black/50 border border-violet-400/25"
          >
            <input
              type="text"
              value={spName}
              onChange={(e) => setSpName(e.target.value)}
              placeholder="Spell name (e.g. Fireball, Hex, Dumat's Gaze)"
              className="sm:col-span-5 rounded-lg bg-black/60 border border-violet-400/25 px-2.5 py-1.5 text-xs text-amber-100"
            />
            <select
              value={spLevel}
              onChange={(e) => setSpLevel(e.target.value)}
              className="sm:col-span-2 rounded-lg bg-black/75 border border-violet-400/25 px-2 py-1.5 text-xs text-zinc-100"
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
              className="sm:col-span-3 rounded-lg bg-black/60 border border-violet-400/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <select
              value={spAttackType}
              onChange={(e) => setSpAttackType(e.target.value as SpellEntry['attackType'])}
              className="sm:col-span-2 rounded-lg bg-black/75 border border-violet-400/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="none">Utility/Buff</option>
              <option value="ranged">Ranged Atk</option>
              <option value="melee">Melee Atk</option>
              <option value="save">Saving Throw</option>
            </select>

            <input
              type="text"
              value={spTime}
              onChange={(e) => setSpTime(e.target.value)}
              placeholder="Casting time"
              className="sm:col-span-3 rounded-lg bg-black/60 border border-violet-400/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="text"
              value={spRange}
              onChange={(e) => setSpRange(e.target.value)}
              placeholder="Range"
              className="sm:col-span-3 rounded-lg bg-black/60 border border-violet-400/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="text"
              value={spDuration}
              onChange={(e) => setSpDuration(e.target.value)}
              placeholder="Duration"
              className="sm:col-span-3 rounded-lg bg-black/60 border border-violet-400/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="text"
              value={spDamage}
              onChange={(e) => setSpDamage(e.target.value)}
              placeholder="Dice (e.g. 8d6 or 1d10)"
              className="sm:col-span-3 rounded-lg bg-black/60 border border-violet-400/25 px-2.5 py-1.5 text-xs font-mono-num text-amber-100"
            />

            <textarea
              rows={2}
              value={spDesc}
              onChange={(e) => setSpDesc(e.target.value)}
              placeholder="Spell description & homebrew notes..."
              className="sm:col-span-12 rounded-lg bg-black/60 border border-violet-400/25 p-2.5 text-xs text-zinc-200"
            />

            <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={spConc}
                    onChange={(e) => setSpConc(e.target.checked)}
                  />
                  Concentration
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={spRitual}
                    onChange={(e) => setSpRitual(e.target.checked)}
                  />
                  Ritual
                </label>
                <label className="flex items-center gap-1.5 text-amber-200">
                  <input
                    type="checkbox"
                    checked={spHomebrew}
                    onChange={(e) => setSpHomebrew(e.target.checked)}
                  />
                  Homebrew Spell
                </label>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddSpell(false)}
                  className="text-xs text-zinc-400 hover:text-zinc-200 px-2"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-violet-500 text-white text-xs font-bold"
                >
                  Inscribe Spell
                </button>
              </div>
            </div>
          </form>
        )}

        {visibleSpells.length === 0 ? (
          <p className="text-center py-6 text-xs text-zinc-500">{t('noSpellsInFilter')}</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {visibleSpells.map((spell) => {
              const trSpell = trEntry(
                sheet.fa,
                `spell:${spell.name.toLowerCase()}`,
                spell.name,
                spell.description,
                spell.name,
              );
              const isExpanded = Boolean(expandedSpells[spell.id]);
              const isLong = trSpell.desc.length > 240;
              const shownDesc =
                isLong && !isExpanded ? `${trSpell.desc.slice(0, 220).trimEnd()}…` : trSpell.desc;
              const eligibleSlotLevels =
                spell.level > 0
                  ? [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(
                      (lvl) => lvl >= spell.level && (sc.slots[String(lvl)]?.max ?? 0) > 0,
                    )
                  : [];
              const selectedCastLvl = upcastLevelMap[spell.id] ?? spell.level;

              return (
                <div
                  key={spell.id}
                  className="rounded-xl bg-black/40 border border-violet-500/20 p-3 flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-sm text-amber-100">{trSpell.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200 text-[10px] font-bold">
                          {spell.level === 0 ? t('cantrip') : t('lvlShort', { lvl: spell.level })}
                        </span>
                        {spell.sourceClass && (
                          <span className="px-1.5 py-0.5 rounded bg-black/50 border border-zinc-700 text-zinc-300 text-[10px]">
                            {translateShortField(spell.sourceClass, lang)}
                          </span>
                        )}
                        {spell.alwaysPrepared && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 text-[10px]">
                            {t('alwaysPrepared')}
                          </span>
                        )}
                        {spell.concentration && (
                          <span
                            className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[10px] font-bold"
                            title={isFa ? 'نیازمند تمرکز' : 'Concentration'}
                          >
                            {isFa ? 'تمرکز' : 'C'}
                          </span>
                        )}
                        {spell.ritual && (
                          <span
                            className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[10px] font-bold"
                            title={isFa ? 'آیینی (Ritual)' : 'Ritual'}
                          >
                            {isFa ? 'آیینی' : 'R'}
                          </span>
                        )}
                        {spell.isHomebrew && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-200 text-[10px]">
                            <Sparkles className="w-2.5 h-2.5 inline me-0.5" />
                            {isFa ? 'سفارشی' : 'Homebrew'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        {translateSchool(spell.school, lang)} •{' '}
                        {translateShortField(spell.castingTime, lang)} •{' '}
                        {translateShortField(spell.range, lang)} •{' '}
                        {translateShortField(spell.duration, lang)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {spell.level > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSheet(
                              (prev) => ({
                                ...prev,
                                spells: prev.spells.map((s) =>
                                  s.id === spell.id ? { ...s, prepared: !s.prepared } : s,
                                ),
                              }),
                              `${spell.prepared ? 'Unprepared' : 'Prepared'} ${spell.name}`,
                              true,
                            )
                          }
                          className={`p-1.5 rounded border text-xs transition ${
                            spell.prepared
                              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                              : 'bg-black/40 border-zinc-700 text-zinc-500'
                          }`}
                          title={
                            spell.prepared
                              ? isFa
                                ? 'آماده'
                                : 'Prepared'
                              : isFa
                                ? 'آماده نیست'
                                : 'Not prepared'
                          }
                        >
                          <Check className="w-3 h-3" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSheet(
                            (prev) => ({
                              ...prev,
                              spells: prev.spells.filter((s) => s.id !== spell.id),
                            }),
                            `Removed spell ${spell.name}`,
                            true,
                          )
                        }
                        className="p-1.5 text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {shownDesc && (
                    <div>
                      <p className="text-xs font-lore text-zinc-300 leading-relaxed">{shownDesc}</p>
                      {isLong && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSpells((prev) => ({
                              ...prev,
                              [spell.id]: !prev[spell.id],
                            }))
                          }
                          className="mt-1 text-[11px] text-amber-300 hover:text-amber-200 underline"
                        >
                          {isExpanded ? t('showLess') : t('showMore')}
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {eligibleSlotLevels.length > 1 && (
                      <select
                        value={selectedCastLvl}
                        onChange={(e) =>
                          setUpcastLevelMap((prev) => ({
                            ...prev,
                            [spell.id]: Number(e.target.value),
                          }))
                        }
                        className="rounded-lg bg-black/70 border border-violet-400/35 px-1.5 py-1 text-[11px] text-violet-100"
                        title={isFa ? 'انتخاب سطح سهمیه (Upcast)' : 'Choose spell slot level'}
                      >
                        {eligibleSlotLevels.map((lvl) => {
                          const pool = sc.slots[String(lvl)] ?? { used: 0, max: 0 };
                          const left = Math.max(0, pool.max - pool.used);
                          return (
                            <option key={lvl} value={lvl}>
                              {t('lvlShort', { lvl })} ({left}/{pool.max})
                            </option>
                          );
                        })}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCastSpell(spell, false, selectedCastLvl)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-600/30 hover:bg-violet-600/50 border border-violet-400/45 text-violet-100 text-xs font-semibold transition"
                    >
                      <Wand2 className="w-3 h-3" />
                      {spell.level === 0
                        ? t('castCantrip')
                        : t('castAtLevel', { lvl: selectedCastLvl })}
                    </button>

                    {spell.level > 0 && sc.pactSlots.max > 0 && (
                      <button
                        type="button"
                        onClick={() => handleCastSpell(spell, true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/40 text-emerald-200 text-xs font-semibold transition"
                      >
                        {t('castPact')}
                      </button>
                    )}

                    {spell.damageOrEffect && /^\d*d\d+/.test(spell.damageOrEffect.trim()) && (
                      <button
                        type="button"
                        onClick={() =>
                          onRollExpression(spell.damageOrEffect.trim(), `${trSpell.name}`)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-100 font-mono-num text-xs font-semibold transition"
                      >
                        <Flame className="w-3 h-3 text-rose-300" />
                        {spell.damageOrEffect}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </OrnateCard>
    </div>
  );
}
