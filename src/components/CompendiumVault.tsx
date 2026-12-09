import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Crown,
  Flame,
  Hammer,
  Plus,
  Search,
  Send,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  UserPlus,
  Wand2,
  X,
} from 'lucide-react';
import { applyCompendiumEntryToSheet } from '../engine/compendiumEngine';
import { loadStaticCompendium } from '../engine/compendiumLoader';
import { ABILITY_DEFINITIONS, formatSigned } from '../engine/rulesEngine';
import type { AbilityKey, CharacterRecord, CharacterSheet, ModifierTarget } from '../types/codex';
import type {
  CompendiumEntry,
  CompendiumKind,
  CompendiumModifier,
  HomebrewEntryRow,
} from '../types/compendium';
import { OrnateCard } from './FantasyArt';
import {
  ABILITY_FA,
  translateDamageType,
  translateSchool,
  translateShortField,
} from '../i18n/dndTerms';
import { useI18n } from '../i18n/I18nContext';

interface CompendiumVaultProps {
  isDm: boolean;
  characters: CharacterRecord[];
  selectedCharacter: CharacterRecord | null;
  homebrewRows: HomebrewEntryRow[];
  onClose?: () => void;
  onApplyToCharacter: (
    characterId: string,
    nextSheet: CharacterSheet,
    summary: string,
    grantTitle: string,
    grantMessage: string,
  ) => Promise<void>;
  onSaveHomebrew: (payload: {
    id?: string;
    kind: CompendiumKind;
    name: string;
    source: string;
    summary: string;
    isPublicToPlayers: boolean;
    data: CompendiumEntry;
  }) => Promise<void>;
  onDeleteHomebrew: (id: string) => Promise<void>;
}

const KIND_FILTERS: Array<{ id: 'all' | CompendiumKind; label: string; faLabel: string }> = [
  { id: 'all', label: 'All', faLabel: 'همه' },
  { id: 'class', label: 'Classes', faLabel: 'کلاس‌ها' },
  { id: 'race', label: 'Races', faLabel: 'نژادها' },
  { id: 'spell', label: 'Spells', faLabel: 'جادوها' },
  { id: 'weapon', label: 'Weapons', faLabel: 'سلاح‌ها' },
  { id: 'armor', label: 'Armor', faLabel: 'زره‌ها' },
  { id: 'item', label: 'Items', faLabel: 'آیتم‌ها' },
  { id: 'feat', label: 'Feats', faLabel: 'استعدادها' },
  { id: 'blessing', label: 'Blessings', faLabel: 'برکت‌ها' },
  { id: 'curse', label: 'Curses', faLabel: 'نفرین‌ها' },
];

const ORIGIN_FILTERS = [
  { id: 'all', label: 'All Sources', faLabel: 'همه منابع' },
  { id: 'official-srd', label: 'Official 5e SRD', faLabel: 'مرجع رسمی 5e SRD' },
  { id: 'open-ogl', label: 'Open 5e / OGL', faLabel: 'محتوای باز OGL' },
  { id: 'unofficial-homebrew', label: 'Unofficial / Wiki Balanced', faLabel: 'هوم‌برو متعادل‌شده' },
  { id: 'limited-firearms', label: 'Limited Firearms', faLabel: 'سلاح‌های گرم محدود' },
  { id: 'campaign-forge', label: 'My Campaign Forge', faLabel: 'کارگاه کمپین من' },
] as const;

const MOD_TARGETS: Array<{ value: ModifierTarget; label: string }> = [
  { value: 'ac', label: 'Armor Class' },
  { value: 'speed', label: 'Speed' },
  { value: 'initiative', label: 'Initiative' },
  { value: 'hp_max', label: 'Max HP' },
  { value: 'spell_dc', label: 'Spell Save DC' },
  { value: 'spell_attack', label: 'Spell Attack' },
  ...ABILITY_DEFINITIONS.map((a) => ({
    value: `ability:${a.key}` as ModifierTarget,
    label: `Ability: ${a.label}`,
  })),
  ...ABILITY_DEFINITIONS.map((a) => ({
    value: `save:${a.key}` as ModifierTarget,
    label: `Save: ${a.label}`,
  })),
];

function KindIcon({ kind }: { kind: CompendiumKind }) {
  switch (kind) {
    case 'class':
    case 'subclass':
      return <Crown className="w-4 h-4 text-amber-300" />;
    case 'race':
      return <UserPlus className="w-4 h-4 text-emerald-300" />;
    case 'spell':
      return <Wand2 className="w-4 h-4 text-violet-300" />;
    case 'weapon':
      return <Swords className="w-4 h-4 text-rose-300" />;
    case 'armor':
      return <Shield className="w-4 h-4 text-amber-200" />;
    case 'blessing':
      return <Sparkles className="w-4 h-4 text-yellow-300" />;
    case 'curse':
      return <Flame className="w-4 h-4 text-rose-400" />;
    default:
      return <Award className="w-4 h-4 text-amber-200" />;
  }
}

export function CompendiumVault({
  isDm,
  characters,
  selectedCharacter,
  homebrewRows,
  onClose,
  onApplyToCharacter,
  onSaveHomebrew,
  onDeleteHomebrew,
}: CompendiumVaultProps) {
  const { lang, isFa, t, trCompendium, compendiumFaLoaded } = useI18n();
  const [staticCatalog, setStaticCatalog] = useState<CompendiumEntry[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | CompendiumKind>('all');
  const [originFilter, setOriginFilter] = useState<(typeof ORIGIN_FILTERS)[number]['id']>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [targetCharId, setTargetCharId] = useState<string>(
    selectedCharacter?.id ?? characters[0]?.id ?? '',
  );
  const [classLevel, setClassLevel] = useState('1');
  const [subclassName, setSubclassName] = useState('');
  const [subraceName, setSubraceName] = useState('');
  const [applying, setApplying] = useState(false);
  const [grantFeedback, setGrantFeedback] = useState<string | null>(null);

  // DM Homebrew Forge Modal state
  const [showForge, setShowForge] = useState(false);
  const [hbKind, setHbKind] = useState<CompendiumKind>('weapon');
  const [hbName, setHbName] = useState('');
  const [hbSource, setHbSource] = useState('Dumat Homebrew');
  const [hbSummary, setHbSummary] = useState('');
  const [hbPublic, setHbPublic] = useState(true);
  // Kind-specific Forge fields
  const [hbHitDie, setHbHitDie] = useState<'d6' | 'd8' | 'd10' | 'd12'>('d8');
  const [hbSpellAb, setHbSpellAb] = useState<AbilityKey | 'none'>('none');
  const [hbCasterProg, setHbCasterProg] = useState<'none' | 'full' | 'half' | 'pact'>('none');
  const [hbSpeed, setHbSpeed] = useState('30');
  const [hbSpellLvl, setHbSpellLvl] = useState('1');
  const [hbSpellSchool, setHbSpellSchool] = useState('Evocation');
  const [hbSpellDice, setHbSpellDice] = useState('3d6');
  const [hbWeaponDice, setHbWeaponDice] = useState('1d8');
  const [hbWeaponType, setHbWeaponType] = useState('Slashing');
  const [hbWeaponAbility, setHbWeaponAbility] = useState<AbilityKey>('str');
  const [hbWeaponRange, setHbWeaponRange] = useState('5 ft');
  const [hbIsFirearm, setHbIsFirearm] = useState(false);
  const [hbArmorAc, setHbArmorAc] = useState('14');
  const [hbArmorPlusDex, setHbArmorPlusDex] = useState(true);
  const [hbRarity, setHbRarity] = useState('Rare');
  const [hbAttune, setHbAttune] = useState(false);
  const [hbMods, setHbMods] = useState<CompendiumModifier[]>([]);
  const [modTarget, setModTarget] = useState<ModifierTarget>('ac');
  const [modVal, setModVal] = useState('1');
  const [savingForge, setSavingForge] = useState(false);

  useEffect(() => {
    let active = true;
    void loadStaticCompendium().then((list) => {
      if (active) {
        setStaticCatalog(list);
        setLoadingCatalog(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (selectedCharacter?.id) {
      setTargetCharId(selectedCharacter.id);
    }
  }, [selectedCharacter?.id]);

  const mergedCatalog = useMemo<CompendiumEntry[]>(() => {
    const forgeEntries: CompendiumEntry[] = homebrewRows.map((row) => ({
      ...(row.data ?? {}),
      id: `forge-${row.id}`,
      kind: row.kind,
      name: row.name,
      source: row.source || 'Campaign Forge',
      origin: 'campaign-forge',
      tags: [...(row.data?.tags ?? []), 'campaign-forge'],
      summary: row.summary || row.data?.summary || '',
    }));
    return [...forgeEntries, ...staticCatalog];
  }, [homebrewRows, staticCatalog]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mergedCatalog.filter((entry) => {
      if (kindFilter !== 'all' && entry.kind !== kindFilter) return false;
      if (originFilter === 'limited-firearms') {
        if (!entry.weaponData?.isFirearm) return false;
      } else if (originFilter !== 'all' && entry.origin !== originFilter) {
        return false;
      }
      if (!q) return true;
      if (
        entry.name.toLowerCase().includes(q) ||
        entry.source.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.tags.some((tg) => tg.toLowerCase().includes(q))
      ) {
        return true;
      }
      if (isFa) {
        const tr = trCompendium(entry);
        return (
          tr.name.toLowerCase().includes(q) || tr.summary.toLowerCase().includes(q)
        );
      }
      return false;
    });
  }, [mergedCatalog, kindFilter, originFilter, search, isFa, trCompendium, compendiumFaLoaded]);

  const activeEntry =
    mergedCatalog.find((e) => e.id === selectedId) ?? filtered[0] ?? null;

  useEffect(() => {
    setSubclassName('');
    setSubraceName('');
  }, [activeEntry?.id]);

  async function handleApplyEntry() {
    if (!activeEntry) return;
    const targetChar = characters.find((c) => c.id === targetCharId) ?? selectedCharacter;
    if (!targetChar) return;

    setApplying(true);
    setGrantFeedback(null);
    try {
      const result = applyCompendiumEntryToSheet(targetChar.sheet, activeEntry, {
        classLevel: Math.max(1, Math.min(20, Math.trunc(Number(classLevel) || 1))),
        subclassName: subclassName || undefined,
        subraceName: subraceName || undefined,
      });

      await onApplyToCharacter(
        targetChar.id,
        result.sheet,
        result.summary,
        `DM Bestowed: ${activeEntry.name}`,
        `${result.summary} on ${targetChar.name} (${activeEntry.source}).`,
      );
      setGrantFeedback(`Applied "${activeEntry.name}" to ${targetChar.name}!`);
    } finally {
      setApplying(false);
    }
  }

  async function handleSaveForge(e: React.FormEvent) {
    e.preventDefault();
    if (!hbName.trim()) return;
    setSavingForge(true);
    try {
      const entry: CompendiumEntry = {
        id: `forge-temp-${Date.now()}`,
        kind: hbKind,
        name: hbName.trim(),
        source: hbSource.trim() || 'Dumat Homebrew',
        origin: 'campaign-forge',
        tags: ['campaign-forge', hbKind, ...(hbIsFirearm ? ['limited-firearm'] : [])],
        summary: hbSummary.trim(),
        modifiers: hbMods,
      };

      if (hbKind === 'class') {
        entry.classData = {
          hitDie: hbHitDie,
          savingThrows: ['con', 'str'],
          spellcastingAbility: hbSpellAb === 'none' ? null : hbSpellAb,
          casterProgression: hbCasterProg,
          subclasses: [],
        };
      } else if (hbKind === 'race') {
        entry.raceData = {
          size: 'Medium',
          speed: Math.max(5, Math.trunc(Number(hbSpeed) || 30)),
          vision: 'Darkvision 60 ft',
          asi: [],
          traits: [{ name: hbName.trim(), description: hbSummary.trim() }],
        };
      } else if (hbKind === 'spell') {
        entry.spellData = {
          level: Math.max(0, Math.min(9, Math.trunc(Number(hbSpellLvl) || 0))),
          school: hbSpellSchool.trim() || 'Evocation',
          castingTime: '1 Action',
          range: '60 ft',
          duration: 'Instantaneous',
          concentration: false,
          ritual: false,
          classes: ['Homebrew'],
          attackType: 'save',
          damageOrEffect: hbSpellDice.trim(),
        };
      } else if (hbKind === 'weapon') {
        entry.weaponData = {
          category: hbIsFirearm ? 'Limited Firearm' : 'Homebrew Weapon',
          damageDice: hbWeaponDice.trim() || '1d8',
          damageType: hbWeaponType.trim() || 'Slashing',
          properties: hbIsFirearm ? ['Loading', 'Misfire 1', 'Limited Firearm'] : ['Custom'],
          attackAbility: hbWeaponAbility,
          range: hbWeaponRange.trim() || '5 ft',
          weight: 3,
          cost: 'Custom',
          isFirearm: hbIsFirearm,
        };
      } else if (hbKind === 'armor') {
        entry.armorData = {
          category: 'Homebrew Armor',
          baseAc: Math.max(1, Math.trunc(Number(hbArmorAc) || 14)),
          plusDex: hbArmorPlusDex,
          plusMax: hbArmorPlusDex ? 2 : 0,
          strReq: null,
          stealthDisadvantage: false,
          weight: 20,
          cost: 'Custom',
        };
      } else if (hbKind === 'item') {
        entry.itemData = {
          itemCategory: 'magic',
          rarity: hbRarity,
          requiresAttunement: hbAttune,
          weight: 1,
          modifiers: hbMods,
        };
      }

      await onSaveHomebrew({
        kind: hbKind,
        name: hbName.trim(),
        source: hbSource.trim() || 'Dumat Homebrew',
        summary: hbSummary.trim(),
        isPublicToPlayers: hbPublic,
        data: entry,
      });

      setHbName('');
      setHbSummary('');
      setHbMods([]);
      setShowForge(false);
    } finally {
      setSavingForge(false);
    }
  }

  return (
    <OrnateCard className="p-4 sm:p-5 flex flex-col gap-4" glow="gold">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-amber-100">
              {t('compendiumTitle')}
            </h2>
            <p className="text-xs text-zinc-400">
              {loadingCatalog
                ? t('loadingCatalog')
                : isFa
                  ? `${mergedCatalog.length.toLocaleString()} مورد تعاملی (کلاس، نژاد، جادو، سلاح، زره، آیتم و برکت)`
                  : `${mergedCatalog.length.toLocaleString()} interactive classes, races, spells, weapons, armor, items & blessings`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isDm && (
            <button
              type="button"
              onClick={() => setShowForge((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-violet-600/30 hover:bg-violet-600/45 border border-violet-400/50 text-violet-100 text-xs font-semibold transition"
            >
              <Hammer className="w-3.5 h-3.5 text-amber-300" />
              {showForge ? t('closeBtn') : t('forgeCustom')}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-black/50 border border-zinc-700 text-zinc-300 hover:text-white"
              title={t('closeBtn')}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* DM HOMEBREW FORGE BUILDER */}
      {isDm && showForge && (
        <form
          onSubmit={handleSaveForge}
          className="rounded-xl bg-violet-950/25 border border-violet-400/40 p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-violet-200 flex items-center gap-2">
              <Hammer className="w-4 h-4 text-amber-300" />
              DM Homebrew Forge (Saved Online to Dumat)
            </h3>
            <label className="flex items-center gap-1.5 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={hbPublic}
                onChange={(e) => setHbPublic(e.target.checked)}
              />
              Visible in Player Compendium
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <select
              value={hbKind}
              onChange={(e) => setHbKind(e.target.value as CompendiumKind)}
              className="sm:col-span-3 rounded-lg bg-black/75 border border-violet-400/30 px-2.5 py-2 text-xs text-amber-100"
            >
              <option value="weapon">Weapon / Firearm</option>
              <option value="armor">Armor / Shield</option>
              <option value="spell">Spell</option>
              <option value="class">Class</option>
              <option value="race">Race / Species</option>
              <option value="item">Magic Item / Gear</option>
              <option value="feat">Feat</option>
              <option value="blessing">Divine Blessing</option>
              <option value="curse">Curse</option>
            </select>

            <input
              type="text"
              required
              value={hbName}
              onChange={(e) => setHbName(e.target.value)}
              placeholder="Name (e.g. Sunfire Revolver, Star-Elf, Chronos Blade)"
              className="sm:col-span-5 rounded-lg bg-black/60 border border-violet-400/30 px-3 py-2 text-xs text-amber-100"
            />
            <input
              type="text"
              value={hbSource}
              onChange={(e) => setHbSource(e.target.value)}
              placeholder="Source / Lore Origin"
              className="sm:col-span-4 rounded-lg bg-black/60 border border-violet-400/30 px-3 py-2 text-xs text-zinc-200"
            />

            {/* Dynamic mechanics per kind */}
            {hbKind === 'weapon' && (
              <>
                <input
                  type="text"
                  value={hbWeaponDice}
                  onChange={(e) => setHbWeaponDice(e.target.value)}
                  placeholder="Dice (1d8)"
                  className="sm:col-span-2 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs font-mono-num text-amber-100"
                />
                <input
                  type="text"
                  value={hbWeaponType}
                  onChange={(e) => setHbWeaponType(e.target.value)}
                  placeholder="Damage Type"
                  className="sm:col-span-3 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
                />
                <select
                  value={hbWeaponAbility}
                  onChange={(e) => setHbWeaponAbility(e.target.value as AbilityKey)}
                  className="sm:col-span-2 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
                >
                  {ABILITY_DEFINITIONS.map((a) => (
                    <option key={a.key} value={a.key}>
                      Uses {a.short}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={hbWeaponRange}
                  onChange={(e) => setHbWeaponRange(e.target.value)}
                  placeholder="Range (5 ft)"
                  className="sm:col-span-2 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
                />
                <label className="sm:col-span-3 flex items-center gap-1.5 text-xs text-amber-200 px-2">
                  <input
                    type="checkbox"
                    checked={hbIsFirearm}
                    onChange={(e) => setHbIsFirearm(e.target.checked)}
                  />
                  Limited Firearm (Misfire)
                </label>
              </>
            )}

            {hbKind === 'armor' && (
              <>
                <input
                  type="number"
                  value={hbArmorAc}
                  onChange={(e) => setHbArmorAc(e.target.value)}
                  placeholder="Base AC"
                  className="sm:col-span-3 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs font-mono-num text-amber-100"
                />
                <label className="sm:col-span-4 flex items-center gap-1.5 text-xs text-zinc-200 px-2">
                  <input
                    type="checkbox"
                    checked={hbArmorPlusDex}
                    onChange={(e) => setHbArmorPlusDex(e.target.checked)}
                  />
                  Add DEX Modifier (max +2)
                </label>
              </>
            )}

            {hbKind === 'spell' && (
              <>
                <input
                  type="number"
                  min={0}
                  max={9}
                  value={hbSpellLvl}
                  onChange={(e) => setHbSpellLvl(e.target.value)}
                  placeholder="Level (0-9)"
                  className="sm:col-span-2 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs font-mono-num text-amber-100"
                />
                <input
                  type="text"
                  value={hbSpellSchool}
                  onChange={(e) => setHbSpellSchool(e.target.value)}
                  placeholder="School"
                  className="sm:col-span-4 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
                />
                <input
                  type="text"
                  value={hbSpellDice}
                  onChange={(e) => setHbSpellDice(e.target.value)}
                  placeholder="Dice (e.g. 3d8)"
                  className="sm:col-span-3 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs font-mono-num text-amber-100"
                />
              </>
            )}

            {hbKind === 'class' && (
              <>
                <select
                  value={hbHitDie}
                  onChange={(e) => setHbHitDie(e.target.value as 'd6' | 'd8' | 'd10' | 'd12')}
                  className="sm:col-span-2 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
                >
                  <option value="d6">Hit Die d6</option>
                  <option value="d8">Hit Die d8</option>
                  <option value="d10">Hit Die d10</option>
                  <option value="d12">Hit Die d12</option>
                </select>
                <select
                  value={hbSpellAb}
                  onChange={(e) => setHbSpellAb(e.target.value as AbilityKey | 'none')}
                  className="sm:col-span-3 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
                >
                  <option value="none">No Spellcasting</option>
                  {ABILITY_DEFINITIONS.map((a) => (
                    <option key={a.key} value={a.key}>
                      Spell Ability: {a.short}
                    </option>
                  ))}
                </select>
                <select
                  value={hbCasterProg}
                  onChange={(e) =>
                    setHbCasterProg(e.target.value as 'none' | 'full' | 'half' | 'pact')
                  }
                  className="sm:col-span-3 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
                >
                  <option value="none">No Slots</option>
                  <option value="full">Full Caster</option>
                  <option value="half">Half Caster</option>
                  <option value="pact">Pact Magic</option>
                </select>
              </>
            )}

            {hbKind === 'race' && (
              <input
                type="number"
                value={hbSpeed}
                onChange={(e) => setHbSpeed(e.target.value)}
                placeholder="Speed (ft)"
                className="sm:col-span-3 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs font-mono-num text-amber-100"
              />
            )}

            {hbKind === 'item' && (
              <>
                <input
                  type="text"
                  value={hbRarity}
                  onChange={(e) => setHbRarity(e.target.value)}
                  placeholder="Rarity (Rare, Artifact...)"
                  className="sm:col-span-4 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
                />
                <label className="sm:col-span-4 flex items-center gap-1.5 text-xs text-violet-200 px-2">
                  <input
                    type="checkbox"
                    checked={hbAttune}
                    onChange={(e) => setHbAttune(e.target.checked)}
                  />
                  Requires Attunement
                </label>
              </>
            )}

            <textarea
              rows={2}
              value={hbSummary}
              onChange={(e) => setHbSummary(e.target.value)}
              placeholder="Rules, lore, and mechanical effects..."
              className="sm:col-span-12 rounded-lg bg-black/60 border border-violet-400/25 p-2.5 text-xs text-zinc-200"
            />
          </div>

          {/* Interactive Stat Modifier Builder inside Forge */}
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-violet-400/20">
            <span className="text-[11px] text-violet-200 font-semibold">
              Attach Auto-Stat Bonus:
            </span>
            <select
              value={modTarget}
              onChange={(e) => setModTarget(e.target.value as ModifierTarget)}
              className="rounded-lg bg-black/75 border border-violet-400/30 px-2 py-1 text-xs text-zinc-100"
            >
              {MOD_TARGETS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            <input
              type="number"
              value={modVal}
              onChange={(e) => setModVal(e.target.value)}
              className="w-16 rounded-lg bg-black/60 border border-violet-400/30 px-2 py-1 text-xs font-mono-num text-amber-100"
            />
            <button
              type="button"
              onClick={() => {
                if (!hbName.trim()) return;
                setHbMods((prev) => [
                  ...prev,
                  {
                    source: hbName.trim(),
                    target: modTarget,
                    mode: 'add',
                    value: Math.trunc(Number(modVal) || 0),
                  },
                ]);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-600/30 border border-violet-400/45 text-xs text-violet-100"
            >
              <Plus className="w-3 h-3" /> Attach Bonus
            </button>

            {hbMods.map((m, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[11px] text-emerald-200 font-mono-num"
              >
                {m.target} {formatSigned(m.value)}
                <button
                  type="button"
                  onClick={() => setHbMods((prev) => prev.filter((_, i) => i !== idx))}
                >
                  ×
                </button>
              </span>
            ))}

            <button
              type="submit"
              disabled={savingForge || !hbName.trim()}
              className="ml-auto px-4 py-1.5 rounded-lg bg-gradient-to-r from-amber-600 to-amber-500 text-black text-xs font-bold disabled:opacity-50"
            >
              {savingForge ? 'Forging...' : 'Save to Campaign Forge'}
            </button>
          </div>
        </form>
      )}

      {/* SEARCH & FILTERS */}
      <div className="flex flex-col gap-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-7 relative">
            <Search className="w-4 h-4 text-amber-300/70 absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('searchCompendium')}
              className="w-full rounded-lg bg-black/55 border border-amber-500/25 ps-9 pe-3 py-2 text-xs text-amber-100 focus:outline-none focus:border-amber-400"
            />
          </div>
          <select
            value={originFilter}
            onChange={(e) =>
              setOriginFilter(e.target.value as (typeof ORIGIN_FILTERS)[number]['id'])
            }
            className="sm:col-span-5 rounded-lg bg-black/75 border border-amber-500/25 px-3 py-2 text-xs text-zinc-100"
          >
            {ORIGIN_FILTERS.map((o) => (
              <option key={o.id} value={o.id}>
                {isFa ? o.faLabel : o.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {KIND_FILTERS.map((kf) => (
            <button
              key={kf.id}
              type="button"
              onClick={() => setKindFilter(kf.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                kindFilter === kf.id
                  ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                  : 'bg-black/40 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {isFa ? kf.faLabel : kf.label}
            </button>
          ))}
        </div>
      </div>

      {/* RESULTS LIST + INTERACTIVE INSPECTOR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Scrollable Results (capped at 80 visible for instant typing) */}
        <div className="lg:col-span-5 flex flex-col gap-1.5 max-h-[460px] overflow-y-auto pe-1">
          <div className="text-[11px] text-zinc-400 px-1">
            {isFa
              ? `نمایش ${Math.min(filtered.length, 80)} از ${filtered.length.toLocaleString()} مورد`
              : `Showing ${Math.min(filtered.length, 80)} of ${filtered.length.toLocaleString()} matches`}
          </div>
          {filtered.length === 0 && (
            <div className="text-xs text-zinc-500 p-4 text-center">{t('noMatches')}</div>
          )}
          {filtered.slice(0, 80).map((entry) => {
            const isSel = activeEntry?.id === entry.id;
            const tr = trCompendium(entry);
            const kfMatch = KIND_FILTERS.find((k) => k.id === entry.kind);
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setSelectedId(entry.id)}
                className={`text-start rounded-xl p-2.5 border transition flex items-start justify-between gap-2 ${
                  isSel
                    ? 'bg-amber-500/15 border-amber-400/70'
                    : 'bg-black/40 border-amber-500/10 hover:border-amber-400/35'
                }`}
              >
                <div className="min-w-0 flex items-start gap-2.5">
                  <span className="p-1.5 rounded-lg bg-black/60 border border-white/10 shrink-0 mt-0.5">
                    <KindIcon kind={entry.kind} />
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-xs text-amber-100 truncate">
                      {tr.name}
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate">
                      {isFa ? kfMatch?.faLabel ?? entry.kind : entry.kind.toUpperCase()} •{' '}
                      {entry.source}
                    </div>
                  </div>
                </div>
                {entry.weaponData?.isFirearm && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[9px] font-bold shrink-0">
                    {isFa ? 'سلاح گرم' : 'Firearm'}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Right: Active Entry Details & Cross-System Application */}
        <div className="lg:col-span-7">
          {activeEntry ? (
            (() => {
              const trActive = trCompendium(activeEntry);
              return (
                <div className="rounded-xl bg-black/50 border border-amber-500/25 p-4 flex flex-col gap-3 h-full justify-between">
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <KindIcon kind={activeEntry.kind} />
                          <h3 className="font-display text-xl font-bold text-amber-100">
                            {trActive.name}
                          </h3>
                          {isFa &&
                            trActive.name !== activeEntry.name &&
                            !trActive.name.toLowerCase().includes(activeEntry.name.toLowerCase()) && (
                              <span className="text-xs text-zinc-400">({activeEntry.name})</span>
                            )}
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-violet-500/20 text-violet-200 border border-violet-400/35">
                            {activeEntry.origin === 'official-srd'
                              ? isFa
                                ? 'مرجع 5e SRD'
                                : 'Official 5e SRD'
                              : activeEntry.origin === 'open-ogl'
                                ? isFa
                                  ? 'محتوای باز OGL'
                                  : 'Open 5e OGL'
                                : activeEntry.origin === 'campaign-forge'
                                  ? isFa
                                    ? 'کارگاه کمپین'
                                    : 'Campaign Forge'
                                  : isFa
                                    ? 'هوم‌برو متعادل'
                                    : 'Unofficial / Balanced'}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 mt-0.5">{activeEntry.source}</p>
                      </div>

                      {isDm && activeEntry.origin === 'campaign-forge' && (
                        <button
                          type="button"
                          onClick={() =>
                            void onDeleteHomebrew(activeEntry.id.replace(/^forge-/, ''))
                          }
                          className="p-1.5 rounded bg-rose-950/50 border border-rose-500/30 text-rose-300 hover:bg-rose-900/60"
                          title={isFa ? 'حذف مورد سفارشی' : 'Delete custom homebrew entry'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <p className="font-lore text-sm text-zinc-200 leading-relaxed whitespace-pre-line">
                      {trActive.summary}
                    </p>

                    {/* Mechanical Preview */}
                    {activeEntry.classData && (
                      <div className="rounded-lg bg-black/45 border border-amber-500/15 p-3 flex flex-col gap-2 text-xs">
                        <div className="flex flex-wrap gap-3 text-amber-200">
                          <span>
                            {isFa ? 'تاس جان:' : 'Hit Die:'}{' '}
                            <strong className="font-mono-num">{activeEntry.classData.hitDie}</strong>
                          </span>
                          <span>
                            {isFa ? 'نجات‌ها:' : 'Saves:'}{' '}
                            <strong>
                              {activeEntry.classData.savingThrows
                                .map((s) => (isFa ? ABILITY_FA[s]?.short ?? s : s.toUpperCase()))
                                .join(', ') || (isFa ? 'هیچ' : 'None')}
                            </strong>
                          </span>
                          <span>
                            {isFa ? 'جادوگری:' : 'Casting:'}{' '}
                            <strong>
                              {activeEntry.classData.spellcastingAbility
                                ? isFa
                                  ? ABILITY_FA[activeEntry.classData.spellcastingAbility]?.label
                                  : activeEntry.classData.spellcastingAbility.toUpperCase()
                                : isFa
                                  ? 'رزمی'
                                  : 'Martial'}
                            </strong>
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          <label className="flex flex-col gap-1 text-[11px] text-zinc-400">
                            {isFa ? 'سطح کلاس برای اعمال' : 'Class Level to Apply'}
                            <input
                              type="number"
                              min={1}
                              max={20}
                              value={classLevel}
                              onChange={(e) => setClassLevel(e.target.value)}
                              className="rounded bg-black/60 border border-amber-500/25 px-2.5 py-1 font-mono-num text-xs text-amber-100"
                            />
                          </label>
                          {activeEntry.classData.subclasses.length > 0 && (
                            <label className="flex flex-col gap-1 text-[11px] text-zinc-400">
                              {isFa ? 'زیرکلاس / گرایش' : 'Subclass / Archetype'}
                              <select
                                value={subclassName}
                                onChange={(e) => setSubclassName(e.target.value)}
                                className="rounded bg-black/75 border border-amber-500/25 px-2 py-1 text-xs text-zinc-100"
                              >
                                <option value="">
                                  {isFa ? '(بعداً انتخاب شود)' : '(None / Choose Later)'}
                                </option>
                                {activeEntry.classData.subclasses.map((sc) => (
                                  <option key={sc.name} value={sc.name}>
                                    {translateShortField(sc.name, lang)}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                        </div>
                      </div>
                    )}

                    {activeEntry.raceData && (
                      <div className="rounded-lg bg-black/45 border border-emerald-500/20 p-3 flex flex-col gap-2 text-xs">
                        <div className="flex flex-wrap gap-3 text-emerald-200">
                          <span>
                            {t('speed')}:{' '}
                            <strong className="font-mono-num">
                              {activeEntry.raceData.speed} {isFa ? 'فوت' : 'ft'}
                            </strong>
                          </span>
                          <span>
                            {isFa ? 'اندازه:' : 'Size:'}{' '}
                            <strong>{translateShortField(activeEntry.raceData.size, lang)}</strong>
                          </span>
                          <span>
                            {isFa ? 'بینایی:' : 'Vision:'}{' '}
                            <strong>{translateShortField(activeEntry.raceData.vision, lang)}</strong>
                          </span>
                        </div>
                        {activeEntry.raceData.asi.length > 0 && (
                          <div className="text-amber-200">
                            {isFa ? 'پاداش توانایی‌ها:' : 'Auto ASIs:'}{' '}
                            {activeEntry.raceData.asi
                              .map(
                                (a) =>
                                  `${isFa ? ABILITY_FA[a.ability]?.short ?? a.ability : a.ability.toUpperCase()} ${formatSigned(a.value)}`,
                              )
                              .join(', ')}
                          </div>
                        )}
                        {(activeEntry.raceData.subraces?.length ?? 0) > 0 && (
                          <label className="flex flex-col gap-1 text-[11px] text-zinc-400">
                            {isFa ? 'زیرنژاد (اختیاری)' : 'Subrace (optional)'}
                            <select
                              value={subraceName}
                              onChange={(e) => setSubraceName(e.target.value)}
                              className="rounded bg-black/75 border border-emerald-500/25 px-2 py-1 text-xs text-zinc-100"
                            >
                              <option value="">{trActive.name}</option>
                              {activeEntry.raceData.subraces!.map((sr) => (
                                <option key={sr.name} value={sr.name}>
                                  {translateShortField(sr.name, lang)}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </div>
                    )}

                    {activeEntry.weaponData && (
                      <div className="rounded-lg bg-black/45 border border-rose-500/20 p-3 text-xs text-zinc-200 flex flex-wrap gap-3">
                        <span>
                          {t('dmgBtn')}:{' '}
                          <strong className="text-rose-200">
                            <span className="font-mono-num">{activeEntry.weaponData.damageDice}</span>{' '}
                            {translateDamageType(activeEntry.weaponData.damageType, lang)}
                          </strong>
                        </span>
                        <span>
                          {isFa ? 'برد:' : 'Range:'}{' '}
                          <strong>{translateShortField(activeEntry.weaponData.range, lang)}</strong>
                        </span>
                        <span>
                          {isFa ? 'توانایی:' : 'Ability:'}{' '}
                          <strong>
                            {isFa
                              ? ABILITY_FA[activeEntry.weaponData.attackAbility]?.label ??
                                activeEntry.weaponData.attackAbility
                              : activeEntry.weaponData.attackAbility.toUpperCase()}
                          </strong>
                        </span>
                        {activeEntry.weaponData.properties.length > 0 && (
                          <div className="w-full text-[11px] text-amber-200/80">
                            {isFa ? 'ویژگی‌ها:' : 'Properties:'}{' '}
                            {activeEntry.weaponData.properties
                              .map((p) => translateShortField(p, lang))
                              .join(', ')}
                          </div>
                        )}
                      </div>
                    )}

                    {activeEntry.armorData && (
                      <div className="rounded-lg bg-black/45 border border-amber-500/20 p-3 text-xs text-amber-100 flex flex-wrap gap-3">
                        <span>
                          {isFa ? 'دسته:' : 'Category:'}{' '}
                          <strong>{translateShortField(activeEntry.armorData.category, lang)}</strong>
                        </span>
                        <span>
                          AC: <strong className="font-mono-num">{activeEntry.armorData.baseAc}</strong>
                          {activeEntry.armorData.plusDex ? (isFa ? ' + چابکی' : ' + DEX') : ''}
                        </span>
                        {activeEntry.armorData.stealthDisadvantage && (
                          <span className="text-rose-300">
                            {isFa ? 'نامساعدی در مخفی‌کاری' : 'Stealth Disadvantage'}
                          </span>
                        )}
                      </div>
                    )}

                    {activeEntry.spellData && (
                      <div className="rounded-lg bg-black/45 border border-violet-400/25 p-3 text-xs text-violet-100 flex flex-wrap gap-3">
                        <span>
                          {isFa ? 'سطح:' : 'Level:'}{' '}
                          <strong>
                            {activeEntry.spellData.level === 0
                              ? t('cantrip')
                              : t('levelN', { lvl: activeEntry.spellData.level })}
                          </strong>
                        </span>
                        <span>
                          {isFa ? 'مکتب:' : 'School:'}{' '}
                          <strong>{translateSchool(activeEntry.spellData.school, lang)}</strong>
                        </span>
                        <span>
                          {isFa ? 'زمان اجرا:' : 'Time:'}{' '}
                          <strong>
                            {translateShortField(activeEntry.spellData.castingTime, lang)}
                          </strong>
                        </span>
                        <span>
                          {isFa ? 'برد:' : 'Range:'}{' '}
                          <strong>{translateShortField(activeEntry.spellData.range, lang)}</strong>
                        </span>
                        <span>
                          {isFa ? 'مدت:' : 'Duration:'}{' '}
                          <strong>
                            {translateShortField(activeEntry.spellData.duration, lang)}
                          </strong>
                        </span>
                      </div>
                    )}
                  </div>

                  {/* APPLY / GRANT TO CHARACTER FOOTER */}
                  <div className="pt-3 border-t border-amber-500/20 flex flex-col gap-2">
                    {grantFeedback && (
                      <div className="text-xs text-emerald-300 font-semibold">{grantFeedback}</div>
                    )}

                    {characters.length === 0 ? (
                      <p className="text-xs text-zinc-400">
                        {isFa
                          ? 'ابتدا یک شخصیت بسازید یا به بازیکن اختصاص دهید تا موارد دانشنامه را اعمال کنید.'
                          : 'Create or assign a character first to apply entries from the Compendium.'}
                      </p>
                    ) : (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <select
                          value={targetCharId}
                          onChange={(e) => setTargetCharId(e.target.value)}
                          className="flex-1 rounded-lg bg-black/75 border border-amber-500/30 px-3 py-2 text-xs text-amber-100"
                        >
                          {characters.map((c) => (
                            <option key={c.id} value={c.id}>
                              {isFa ? 'هدف:' : 'Target:'} {c.name} (
                              {t('lvlShort', { lvl: c.sheet.identity.level })})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={applying}
                          onClick={handleApplyEntry}
                          className="px-4 py-2 rounded-lg bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-black font-bold text-xs flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {applying
                            ? isFa
                              ? 'در حال اعمال...'
                              : 'Applying...'
                            : isDm
                              ? isFa
                                ? 'اعطا و اطلاع به بازیکن'
                                : 'Bestow & Notify Player'
                              : isFa
                                ? 'افزودن به برگه من'
                                : 'Apply to My Sheet'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (
            <div className="rounded-xl bg-black/40 border border-zinc-800 p-8 text-center text-xs text-zinc-500">
              {isFa
                ? 'یک مورد را از فهرست انتخاب کنید تا جزئیات آن را ببینید و به برگه شخصیت اضافه کنید.'
                : 'Select any item from the list to inspect its mechanics and apply it interactively.'}
            </div>
          )}
        </div>
      </div>
    </OrnateCard>
  );
}
