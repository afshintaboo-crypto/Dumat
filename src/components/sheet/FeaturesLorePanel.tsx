import React, { useState } from 'react';
import {
  Award,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Plus,
  ScrollText,
  Skull,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AbilityKey,
  ActionActivation,
  CharacterSheet,
  FeatureAutomationKind,
  FeatureEntry,
  FeatureKind,
  FeatureMechanicalModifier,
  ModifierTarget,
  ResourceRecovery,
} from '../../types/codex';
import { ABILITY_DEFINITIONS, SKILL_DEFINITIONS } from '../../engine/rulesEngine';
import { OrnateCard } from '../FantasyArt';
import { FEATURE_KIND_FA, translateShortField } from '../../i18n/dndTerms';
import { useI18n } from '../../i18n/I18nContext';

const FEATURE_KINDS: Array<{
  kind: FeatureKind;
  label: string;
  badgeStyle: string;
}> = [
  { kind: 'class', label: 'Class Feature', badgeStyle: 'bg-amber-500/20 text-amber-200 border-amber-400/35' },
  { kind: 'subclass', label: 'Subclass Feature', badgeStyle: 'bg-amber-600/20 text-amber-100 border-amber-400/35' },
  { kind: 'race', label: 'Racial Trait', badgeStyle: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35' },
  { kind: 'background', label: 'Background Feature', badgeStyle: 'bg-teal-500/20 text-teal-200 border-teal-400/35' },
  { kind: 'feat', label: 'Feat', badgeStyle: 'bg-amber-500/20 text-amber-100 border-amber-300/40' },
  { kind: 'passive', label: 'Passive Ability', badgeStyle: 'bg-zinc-700/50 text-zinc-200 border-zinc-500/40' },
  { kind: 'custom', label: 'Custom Ability', badgeStyle: 'bg-sky-500/20 text-sky-200 border-sky-400/40' },
  { kind: 'blessing', label: 'Divine Blessing', badgeStyle: 'bg-yellow-500/25 text-yellow-200 border-yellow-300/50' },
  { kind: 'patron', label: 'Patron Power', badgeStyle: 'bg-violet-500/25 text-violet-200 border-violet-400/45' },
  { kind: 'primordial', label: 'Primordial Power', badgeStyle: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40' },
  { kind: 'curse', label: 'Curse / Injury', badgeStyle: 'bg-rose-600/25 text-rose-200 border-rose-500/45' },
  { kind: 'injury', label: 'Permanent Injury', badgeStyle: 'bg-orange-600/25 text-orange-200 border-orange-400/45' },
  { kind: 'transformation', label: 'Transformation', badgeStyle: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/40' },
  { kind: 'hidden', label: 'Hidden Ability', badgeStyle: 'bg-zinc-800 text-violet-200 border-violet-400/45' },
];

const MOD_TARGET_OPTIONS: Array<{ value: ModifierTarget; label: string }> = [
  { value: 'ac', label: 'Armor Class (AC)' },
  { value: 'initiative', label: 'Initiative' },
  { value: 'speed', label: 'Walk Speed' },
  { value: 'hp_max', label: 'Max HP' },
  { value: 'proficiency', label: 'Proficiency Bonus' },
  { value: 'spell_dc', label: 'Spell Save DC' },
  { value: 'spell_attack', label: 'Spell Attack' },
  { value: 'passive_perception', label: 'Passive Perception' },
  ...ABILITY_DEFINITIONS.map((a) => ({ value: `ability:${a.key}` as ModifierTarget, label: `Ability: ${a.label}` })),
  ...ABILITY_DEFINITIONS.map((a) => ({ value: `save:${a.key}` as ModifierTarget, label: `Save: ${a.label}` })),
  ...SKILL_DEFINITIONS.map((s) => ({ value: `skill:${s.id}` as ModifierTarget, label: `Skill: ${s.name}` })),
];

interface FeaturesLorePanelProps {
  sheet: CharacterSheet;
  isDm: boolean;
  canEditCustomFeatures?: boolean;
  dmNotes: string;
  onUpdateDmNotes: (next: string) => void;
  onUpdateSheet: (
    updater: (prev: CharacterSheet) => CharacterSheet,
    summary: string,
    immediate?: boolean,
  ) => void;
}

export function FeaturesLorePanel({
  sheet,
  isDm,
  canEditCustomFeatures = true,
  dmNotes,
  onUpdateDmNotes,
  onUpdateSheet,
}: FeaturesLorePanelProps) {
  const { lang, isFa, t, trEntry } = useI18n();
  const [filterKind, setFilterKind] = useState<'all' | FeatureKind>('all');
  const [expandedFeats, setExpandedFeats] = useState<Record<string, boolean>>({});
  const [showAdd, setShowAdd] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fName, setFName] = useState('');
  const [fKind, setFKind] = useState<FeatureKind>('class');
  const [fSource, setFSource] = useState('');
  const [fClassName, setFClassName] = useState('');
  const [fSubclassName, setFSubclassName] = useState('');
  const [fReqLevel, setFReqLevel] = useState('');
  const [fActionType, setFActionType] = useState<ActionActivation | 'passive' | 'none'>('passive');
  const [fMaxUses, setFMaxUses] = useState('');
  const [fRecoverOn, setFRecoverOn] = useState<ResourceRecovery>('long');
  const [fDice, setFDice] = useState('');
  const [fSaveAb, setFSaveAb] = useState<AbilityKey | ''>('');
  const [fSaveDc, setFSaveDc] = useState('');
  const [fDuration, setFDuration] = useState('');
  const [fPrereq, setFPrereq] = useState('');
  const [fAutoKind, setFAutoKind] = useState<FeatureAutomationKind>('none');
  const [fMechTarget, setFMechTarget] = useState<ModifierTarget | ''>('');
  const [fMechValue, setFMechValue] = useState('0');
  const [fDesc, setFDesc] = useState('');
  const [fHidden, setFHidden] = useState(false);

  function resetForm() {
    setEditingId(null);
    setFName('');
    setFKind('class');
    setFSource('');
    setFClassName('');
    setFSubclassName('');
    setFReqLevel('');
    setFActionType('passive');
    setFMaxUses('');
    setFRecoverOn('long');
    setFDice('');
    setFSaveAb('');
    setFSaveDc('');
    setFDuration('');
    setFPrereq('');
    setFAutoKind('none');
    setFMechTarget('');
    setFMechValue('0');
    setFDesc('');
    setFHidden(false);
  }

  function startEditingFeature(feat: FeatureEntry) {
    setEditingId(feat.id);
    setFName(feat.name);
    setFKind(feat.kind);
    setFSource(feat.source);
    setFClassName(feat.className ?? '');
    setFSubclassName(feat.subclassName ?? '');
    setFReqLevel(feat.requiredLevel ? String(feat.requiredLevel) : '');
    setFActionType(feat.actionType ?? 'passive');
    setFMaxUses(feat.maxUses !== null && feat.maxUses !== undefined ? String(feat.maxUses) : '');
    setFRecoverOn(feat.recoverOn ?? 'long');
    setFDice(feat.diceFormula ?? '');
    setFSaveAb(feat.saveAbility ?? '');
    setFSaveDc(feat.saveDc ? String(feat.saveDc) : '');
    setFDuration(feat.duration ?? '');
    setFPrereq(feat.prerequisites ?? '');
    setFAutoKind(feat.automation?.kind ?? 'none');
    setFMechTarget(feat.mechanicalModifiers?.[0]?.target ?? '');
    setFMechValue(String(feat.mechanicalModifiers?.[0]?.value ?? 0));
    setFDesc(feat.description);
    setFHidden(feat.hiddenFromPlayer);
    setShowAdd(true);
  }

  function handleAddFeature(e: React.FormEvent) {
    e.preventDefault();
    if (!fName.trim() || !canEditCustomFeatures) return;
    const maxUsesNum = fMaxUses.trim() !== '' ? Math.max(1, Math.trunc(Number(fMaxUses) || 1)) : null;
    const mechMods: FeatureMechanicalModifier[] =
      fMechTarget && Number(fMechValue) !== 0
        ? [{ target: fMechTarget, mode: 'add', value: Math.trunc(Number(fMechValue) || 0) }]
        : [];

    const existingFeat = editingId ? sheet.features.find((f) => f.id === editingId) : undefined;
    const entry: FeatureEntry = {
      ...(existingFeat ?? {}),
      id: editingId ?? crypto.randomUUID(),
      name: fName.trim(),
      kind: fKind,
      source: fSource.trim() || 'Campaign',
      description: fDesc.trim(),
      hiddenFromPlayer: isDm && (fHidden || fKind === 'hidden'),
      className: fClassName.trim() || undefined,
      subclassName: fSubclassName.trim() || undefined,
      requiredLevel: fReqLevel.trim() ? Math.max(1, Math.trunc(Number(fReqLevel) || 1)) : undefined,
      actionType: fActionType,
      maxUses: maxUsesNum,
      currentUses:
        maxUsesNum !== null
          ? Math.min(maxUsesNum, existingFeat?.currentUses ?? maxUsesNum)
          : null,
      recoverOn: fRecoverOn,
      diceFormula: fDice.trim() || undefined,
      saveAbility: fSaveAb || null,
      saveDc: fSaveDc.trim() ? Math.trunc(Number(fSaveDc)) : null,
      duration: fDuration.trim() || undefined,
      prerequisites: fPrereq.trim() || undefined,
      mechanicalModifiers: mechMods.length > 0 ? mechMods : existingFeat?.mechanicalModifiers,
      automation:
        fAutoKind !== 'none'
          ? { ...(existingFeat?.automation ?? {}), kind: fAutoKind }
          : existingFeat?.automation,
    };

    onUpdateSheet(
      (prev) => ({
        ...prev,
        features: editingId
          ? prev.features.map((f) => (f.id === editingId ? entry : f))
          : [...prev.features, entry],
      }),
      editingId ? `Updated feature: ${entry.name}` : `Added ${fKind}: ${entry.name}`,
      true,
    );
    resetForm();
    setShowAdd(false);
  }

  const visibleFeatures = sheet.features.filter(
    (f) => filterKind === 'all' || f.kind === filterKind,
  );

  const codexId = sheet.identity.codexId || '';
  const faProfText = isFa && codexId ? sheet.fa?.[`${codexId}:prof`]?.d : undefined;
  const faVisionText = isFa && codexId ? sheet.fa?.[`${codexId}:vision`]?.n : undefined;
  const faResText = isFa && codexId ? sheet.fa?.[`${codexId}:res`]?.n : undefined;

  return (
    <div className="flex flex-col gap-4">
      {/* FEATURES, BLESSINGS, CURSES & HIDDEN ABILITIES */}
      <OrnateCard className="p-4" glow="gold">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-300" />
              {t('featuresTitle', { count: sheet.features.length })}
            </h3>
            <p className="text-[11px] text-zinc-400">{t('featuresDesc')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={filterKind}
              onChange={(e) => setFilterKind(e.target.value as 'all' | FeatureKind)}
              className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-200"
            >
              <option value="all">{t('allTypes')}</option>
              {FEATURE_KINDS.map((k) => (
                <option key={k.kind} value={k.kind}>
                  {isFa ? FEATURE_KIND_FA[k.kind] : k.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-semibold transition"
            >
              <Plus className="w-3.5 h-3.5" /> {t('addFeature')}
            </button>
          </div>
        </div>

        {showAdd && canEditCustomFeatures && (
          <form
            onSubmit={handleAddFeature}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 mb-4 p-3.5 rounded-xl bg-black/50 border border-amber-500/25"
          >
            <input
              type="text"
              value={fName}
              onChange={(e) => setFName(e.target.value)}
              placeholder="Feature / Ability name..."
              className="sm:col-span-4 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-amber-100"
            />
            <select
              value={fKind}
              onChange={(e) => setFKind(e.target.value as FeatureKind)}
              className="sm:col-span-4 rounded-lg bg-black/75 border border-amber-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              {FEATURE_KINDS.filter((k) => isDm || k.kind !== 'hidden').map((k) => (
                <option key={k.kind} value={k.kind}>
                  {k.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={fSource}
              onChange={(e) => setFSource(e.target.value)}
              placeholder="Source (e.g. Dumat, PHB)"
              className="sm:col-span-4 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="text"
              value={fClassName}
              onChange={(e) => setFClassName(e.target.value)}
              placeholder="Class (optional)"
              className="sm:col-span-3 rounded-lg bg-black/60 border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="text"
              value={fSubclassName}
              onChange={(e) => setFSubclassName(e.target.value)}
              placeholder="Subclass (optional)"
              className="sm:col-span-3 rounded-lg bg-black/60 border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <select
              value={fActionType}
              onChange={(e) => setFActionType(e.target.value as ActionActivation | 'passive' | 'none')}
              className="sm:col-span-2 rounded-lg bg-black/75 border border-zinc-700 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="passive">Passive</option>
              <option value="action">Action</option>
              <option value="bonus">Bonus Action</option>
              <option value="reaction">Reaction</option>
              <option value="special">Special</option>
            </select>
            <input
              type="number"
              min={1}
              value={fMaxUses}
              onChange={(e) => setFMaxUses(e.target.value)}
              placeholder="Max Uses"
              className="sm:col-span-2 rounded-lg bg-black/60 border border-zinc-700 px-2 py-1.5 text-xs font-mono-num text-amber-100"
            />
            <select
              value={fRecoverOn}
              onChange={(e) => setFRecoverOn(e.target.value as ResourceRecovery)}
              className="sm:col-span-2 rounded-lg bg-black/75 border border-zinc-700 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="short">Short Rest</option>
              <option value="long">Long Rest</option>
              <option value="dawn">Dawn</option>
              <option value="manual">Manual</option>
            </select>
            <input
              type="text"
              value={fDice}
              onChange={(e) => setFDice(e.target.value)}
              placeholder="Dice (e.g. 2d8)"
              className="sm:col-span-2 rounded-lg bg-black/60 border border-zinc-700 px-2.5 py-1.5 text-xs font-mono-num text-zinc-100"
            />
            <select
              value={fSaveAb}
              onChange={(e) => setFSaveAb(e.target.value as AbilityKey | '')}
              className="sm:col-span-2 rounded-lg bg-black/75 border border-zinc-700 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="">No Save</option>
              {ABILITY_DEFINITIONS.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.short} Save
                </option>
              ))}
            </select>
            <input
              type="number"
              value={fSaveDc}
              onChange={(e) => setFSaveDc(e.target.value)}
              placeholder="Save DC"
              className="sm:col-span-2 rounded-lg bg-black/60 border border-zinc-700 px-2 py-1.5 text-xs font-mono-num text-zinc-100"
            />
            <select
              value={fMechTarget}
              onChange={(e) => setFMechTarget(e.target.value as ModifierTarget | '')}
              className="sm:col-span-4 rounded-lg bg-black/75 border border-violet-500/30 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="">No Stat Modifier</option>
              {MOD_TARGET_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  +{m.label}
                </option>
              ))}
            </select>
            <input
              type="number"
              value={fMechValue}
              onChange={(e) => setFMechValue(e.target.value)}
              placeholder="+/- Val"
              className="sm:col-span-2 rounded-lg bg-black/60 border border-violet-500/30 px-2 py-1.5 text-xs font-mono-num text-violet-100"
            />
            <textarea
              rows={3}
              value={fDesc}
              onChange={(e) => setFDesc(e.target.value)}
              placeholder="Rules, triggers, narrative flavor, or mechanical effects..."
              className="sm:col-span-12 rounded-lg bg-black/60 border border-amber-500/25 p-2.5 text-xs text-zinc-200"
            />
            <div className="sm:col-span-12 flex items-center justify-between">
              {isDm ? (
                <label className="flex items-center gap-1.5 text-xs text-violet-200">
                  <input
                    type="checkbox"
                    checked={fHidden || fKind === 'hidden'}
                    onChange={(e) => setFHidden(e.target.checked)}
                  />
                  Hide from player until DM reveals
                </label>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setShowAdd(false);
                  }}
                  className="text-xs text-zinc-400 px-2"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-black text-xs font-bold"
                >
                  {editingId ? 'Update Feature' : 'Save Feature'}
                </button>
              </div>
            </div>
          </form>
        )}

        {visibleFeatures.length === 0 ? (
          <p className="text-center py-6 text-xs text-zinc-500">
            No traits or powers listed yet. Add class features, feats, blessings, curses, or
            hidden lore powers above.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {visibleFeatures.map((feat) => {
              const meta = FEATURE_KINDS.find((k) => k.kind === feat.kind) ?? FEATURE_KINDS[0];
              const trFeat = trEntry(sheet.fa, `feat:${feat.id}`, feat.name, feat.description, feat.name);
              const isExpanded = Boolean(expandedFeats[feat.id]);
              const isLong = trFeat.desc.length > 320;
              const shownDesc =
                isLong && !isExpanded ? `${trFeat.desc.slice(0, 290).trimEnd()}…` : trFeat.desc;
              return (
                <div
                  key={feat.id}
                  className={`rounded-xl p-3 border flex flex-col gap-1.5 ${
                    feat.hiddenFromPlayer
                      ? 'bg-violet-950/25 border-violet-400/40'
                      : 'bg-black/40 border-amber-500/15'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-sm text-amber-100">{trFeat.name}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${meta.badgeStyle}`}
                        >
                          {isFa ? FEATURE_KIND_FA[meta.kind] : meta.label}
                        </span>
                        {feat.hiddenFromPlayer && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-violet-500/25 text-violet-200 text-[10px] border border-violet-400/40">
                            <EyeOff className="w-2.5 h-2.5" /> {isFa ? 'مخفی DM' : 'DM Hidden'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        {translateShortField(feat.source, lang)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {canEditCustomFeatures && (
                        <button
                          type="button"
                          onClick={() => startEditingFeature(feat)}
                          className="p-1.5 text-zinc-400 hover:text-amber-200"
                          title={isFa ? 'ویرایش' : 'Edit feature'}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isDm && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSheet(
                              (prev) => ({
                                ...prev,
                                features: prev.features.map((f) =>
                                  f.id === feat.id
                                    ? { ...f, hiddenFromPlayer: !f.hiddenFromPlayer }
                                    : f,
                                ),
                              }),
                              `${feat.hiddenFromPlayer ? 'Revealed' : 'Hid'} feature ${feat.name}`,
                              true,
                            )
                          }
                          className="p-1.5 rounded bg-black/45 border border-violet-400/30 text-violet-200 hover:bg-violet-500/20"
                          title={
                            feat.hiddenFromPlayer
                              ? isFa
                                ? 'نمایش این توانایی به بازیکن'
                                : 'Reveal this ability to the player'
                              : isFa
                                ? 'مخفی کردن این توانایی از بازیکن'
                                : 'Hide this ability from the player'
                          }
                        >
                          {feat.hiddenFromPlayer ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSheet(
                            (prev) => ({
                              ...prev,
                              features: prev.features.filter((f) => f.id !== feat.id),
                            }),
                            `Removed feature ${feat.name}`,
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
                            setExpandedFeats((prev) => ({
                              ...prev,
                              [feat.id]: !prev[feat.id],
                            }))
                          }
                          className="mt-1 text-[11px] text-amber-300 hover:text-amber-200 underline"
                        >
                          {isExpanded ? t('showLess') : t('showMore')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </OrnateCard>

      {/* PROFICIENCIES, SENSES & RESISTANCES */}
      <OrnateCard className="p-4 flex flex-col gap-3">
        <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200 flex items-center gap-2">
          <ScrollText className="w-4 h-4 text-emerald-300" />
          {t('profSensesResTitle')}
        </h3>

        {isFa && (faProfText || faVisionText || faResText) && (
          <div className="rounded-lg bg-emerald-950/25 border border-emerald-500/25 p-3 text-xs text-zinc-200 flex flex-col gap-1.5">
            {faVisionText && (
              <div>
                <span className="text-emerald-300 font-semibold">{t('visionSensesLabel')}: </span>
                <span>{faVisionText}</span>
              </div>
            )}
            {faResText && (
              <div>
                <span className="text-amber-300 font-semibold">{t('resistancesLabel')}: </span>
                <span>{faResText}</span>
              </div>
            )}
            {faProfText && (
              <div className="whitespace-pre-line leading-relaxed text-zinc-200">{faProfText}</div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex flex-col gap-1 text-zinc-400">
            {t('visionSensesLabel')}
            <input
              type="text"
              value={sheet.combat.vision ?? ''}
              onChange={(e) =>
                onUpdateSheet(
                  (prev) => ({
                    ...prev,
                    combat: { ...prev.combat, vision: e.target.value },
                  }),
                  'Updated vision/senses',
                )
              }
              placeholder={isFa ? 'مثلاً دید در تاریکی 60 فوت' : 'e.g. Darkvision 60 ft'}
              className="rounded-lg bg-black/45 border border-amber-500/20 px-3 py-2 text-zinc-100 focus:outline-none focus:border-amber-400"
            />
          </label>
          <label className="flex flex-col gap-1 text-zinc-400">
            {t('resistancesLabel')}
            <input
              type="text"
              value={sheet.combat.resistances ?? ''}
              onChange={(e) =>
                onUpdateSheet(
                  (prev) => ({
                    ...prev,
                    combat: { ...prev.combat, resistances: e.target.value },
                  }),
                  'Updated resistances',
                )
              }
              placeholder={isFa ? 'مثلاً آتش' : 'e.g. Fire'}
              className="rounded-lg bg-black/45 border border-amber-500/20 px-3 py-2 text-zinc-100 focus:outline-none focus:border-amber-400"
            />
          </label>
        </div>
        <label className="flex flex-col gap-1 text-xs text-zinc-400">
          {t('profTextLabel')}
          <textarea
            rows={4}
            value={sheet.proficienciesText ?? ''}
            onChange={(e) =>
              onUpdateSheet(
                (prev) => ({ ...prev, proficienciesText: e.target.value }),
                'Updated proficiencies and languages',
              )
            }
            placeholder={
              isFa
                ? 'تبحر در زره، سلاح، ابزار و زبان‌ها...'
                : 'Armor Proficiencies, Weapon Proficiencies, Tool Proficiencies, Languages...'
            }
            className="w-full rounded-lg bg-black/45 border border-amber-500/15 p-3 text-xs font-lore text-zinc-200 focus:outline-none focus:border-amber-400"
          />
        </label>
      </OrnateCard>

      {/* BACKSTORY, SESSION JOURNAL & SECRET DM NOTES */}
      <div className={`grid grid-cols-1 ${isDm ? 'lg:grid-cols-3' : 'lg:grid-cols-2'} gap-4`}>
        <OrnateCard className="p-4 flex flex-col gap-2">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200 flex items-center gap-2">
            <ScrollText className="w-4 h-4 text-amber-300" />
            {t('backstoryTitle')}
          </h3>
          <textarea
            rows={6}
            value={sheet.notes.backstory}
            onChange={(e) =>
              onUpdateSheet(
                (prev) => ({
                  ...prev,
                  notes: { ...prev.notes, backstory: e.target.value },
                }),
                'Updated backstory',
              )
            }
            placeholder={
              isFa ? 'اصالت، سوگندها، متحدان و افسانه‌ها...' : 'Origins, oaths, allies, and legends...'
            }
            className="w-full rounded-lg bg-black/45 border border-amber-500/15 p-3 text-sm font-lore text-zinc-200 focus:outline-none focus:border-amber-400"
          />
        </OrnateCard>

        <OrnateCard className="p-4 flex flex-col gap-2">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200 flex items-center gap-2">
            <Edit3 className="w-4 h-4 text-emerald-300" />
            {t('sessionNotesTitle')}
          </h3>
          <textarea
            rows={6}
            value={sheet.notes.sessionNotes}
            onChange={(e) =>
              onUpdateSheet(
                (prev) => ({
                  ...prev,
                  notes: { ...prev.notes, sessionNotes: e.target.value },
                }),
                'Updated session notes',
              )
            }
            placeholder={
              isFa
                ? 'پیگیری ماموریت‌ها، شخصیت‌ها، سرنخ‌ها و غنایم...'
                : 'Track quests, NPCs met, debts owed, and loot clues...'
            }
            className="w-full rounded-lg bg-black/45 border border-amber-500/15 p-3 text-sm font-lore text-zinc-200 focus:outline-none focus:border-amber-400"
          />
        </OrnateCard>

        {isDm && (
          <OrnateCard className="p-4 flex flex-col gap-2" glow="violet">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-violet-200 flex items-center gap-2">
                <EyeOff className="w-4 h-4 text-violet-300" />
                {t('secretDmNotesTitle')}
              </h3>
              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-violet-500/20 text-violet-200 border border-violet-400/35">
                <Lock className="w-2.5 h-2.5" /> {t('hiddenFromPlayers')}
              </span>
            </div>
            <textarea
              rows={6}
              value={dmNotes}
              onChange={(e) => onUpdateDmNotes(e.target.value)}
              placeholder={
                isFa
                  ? 'نفرین‌ها، حامیان پنهان، پیچش‌های داستان یا یادداشت‌های استاد بازی...'
                  : 'Curses, secret patrons, plot twists, or hidden DM reminders...'
              }
              className="w-full rounded-lg bg-black/55 border border-violet-400/25 p-3 text-sm font-lore text-violet-100 focus:outline-none focus:border-violet-400"
            />
          </OrnateCard>
        )}
      </div>

      <span className="hidden">
        <Crown />
        <Flame />
        <Skull />
        <Sparkles />
      </span>
    </div>
  );
}
