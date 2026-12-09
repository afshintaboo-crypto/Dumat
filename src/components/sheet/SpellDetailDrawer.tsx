import { useState } from 'react';
import {
  BookOpen,
  Brain,
  Check,
  Dices,
  Edit3,
  Flame,
  Sparkles,
  Star,
  Wand2,
  X,
} from 'lucide-react';
import { formatSigned } from '../../engine/rulesEngine';
import {
  getCastingSourceForSpell,
  inferSpellDamageType,
  inferSpellSaveAbility,
  inferSpellTags,
} from '../../engine/spellUtils';
import type {
  CharacterSheet,
  ComputedCharacter,
  SpellEntry,
} from '../../types/codex';
import { useI18n } from '../../i18n/I18nContext';
import { translateSchool, translateShortField } from '../../i18n/dndTerms';

interface SpellDetailDrawerProps {
  spell: SpellEntry;
  sheet: CharacterSheet;
  computed: ComputedCharacter;
  canEdit: boolean;
  canEditSpells: boolean;
  isOnSheet: boolean;
  onCast: (
    spell: SpellEntry,
    options: { usePact?: boolean; castLevel?: number; customPoolId?: string; sourceClass?: string },
  ) => void;
  onTogglePrepared: (spellId: string) => void;
  onToggleSpellbook: (spellId: string) => void;
  onToggleFavorite: (spellId: string) => void;
  onAddToSheet?: (spell: SpellEntry, asPrepared: boolean, asSpellbook: boolean) => void;
  onUpdateSpellNotes?: (spellId: string, notes: string) => void;
  onEditSpell?: (spell: SpellEntry) => void;
  onRollD20: (label: string, modifier: number) => Promise<void>;
  onRollExpression: (expression: string, label: string) => Promise<void>;
  onClose: () => void;
}

export function SpellDetailDrawer({
  spell,
  sheet,
  computed,
  canEdit,
  canEditSpells,
  isOnSheet,
  onCast,
  onTogglePrepared,
  onToggleSpellbook,
  onToggleFavorite,
  onAddToSheet,
  onUpdateSpellNotes,
  onEditSpell,
  onRollD20,
  onRollExpression,
  onClose,
}: SpellDetailDrawerProps) {
  const { lang, isFa, t, trEntry } = useI18n();
  const [selectedSourceClass, setSelectedSourceClass] = useState<string>(
    spell.sourceClass || computed.spellSources[0]?.className || '',
  );
  const [castLevel, setCastLevel] = useState<number>(Math.max(1, spell.level));
  const [personalNotes, setPersonalNotes] = useState<string>(spell.personalNotes ?? '');

  const trSpell = trEntry(
    sheet.fa,
    `spell:${spell.name.toLowerCase()}`,
    spell.name,
    spell.description,
    spell.name,
  );

  const activeSource = getCastingSourceForSpell(spell, computed, selectedSourceClass);
  const effectiveAtk = activeSource?.attackBonus.total ?? computed.spellAttack.total;
  const effectiveDc = activeSource?.saveDc.total ?? computed.spellSaveDc.total;
  const saveAb = spell.saveAbility ?? inferSpellSaveAbility(spell.description);
  const dmgType = spell.damageType || inferSpellDamageType(spell.description);
  const tags =
    spell.tags && spell.tags.length > 0
      ? spell.tags
      : inferSpellTags(spell.name, spell.school, spell.description, spell.damageOrEffect);

  const sc = sheet.spellcasting;
  const eligibleLevels = Array.from({ length: Math.max(0, 10 - Math.max(1, spell.level)) }, (_, i) =>
    Math.max(1, spell.level) + i,
  ).filter((lvl) => (sc.slots[String(lvl)]?.max ?? 0) > 0);
  const canUsePact =
    spell.level > 0 && sc.pactSlots.max > 0 && sc.pactSlots.level >= spell.level;
  const hasWizard = sheet.identity.classes.some(
    (c) => c.name.trim().toLowerCase() === 'wizard',
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#0e1017] border border-violet-400/45 p-4 sm:p-6 shadow-2xl flex flex-col gap-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-violet-500/20 pb-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-lg sm:text-xl font-bold text-amber-100">
                {trSpell.name}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-violet-500/20 border border-violet-400/40 text-violet-200">
                {spell.level === 0
                  ? t('cantrip')
                  : `${isFa ? 'سطح' : 'Level'} ${spell.level}`}{' '}
                • {translateSchool(spell.school, lang)}
              </span>
              {spell.concentration && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-emerald-500/20 border border-emerald-400/40 text-emerald-200">
                  <Brain className="w-3 h-3" /> {isFa ? 'تمرکز' : 'Concentration'}
                </span>
              )}
              {spell.ritual && (
                <span className="px-2 py-0.5 rounded-full text-[11px] bg-amber-500/20 border border-amber-400/40 text-amber-200">
                  {isFa ? 'آیین (Ritual)' : 'Ritual'}
                </span>
              )}
              {spell.isHomebrew && (
                <span className="px-2 py-0.5 rounded-full text-[11px] bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-200">
                  Homebrew
                </span>
              )}
            </div>
            <div className="text-xs text-zinc-400 mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {spell.sourceClass && <span>Class: {spell.sourceClass}</span>}
              {spell.subclass && <span>Subclass: {spell.subclass}</span>}
              {spell.source && <span>Source: {spell.source}</span>}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isOnSheet && (
              <button
                type="button"
                onClick={() => onToggleFavorite(spell.id)}
                className={`p-2 rounded-lg border transition ${
                  spell.favorite
                    ? 'bg-amber-400/25 border-amber-300 text-amber-200'
                    : 'bg-black/50 border-zinc-700 text-zinc-400 hover:text-amber-200'
                }`}
                title={isFa ? 'نشان‌کردن به عنوان محبوب' : 'Favorite'}
              >
                <Star className={`w-4 h-4 ${spell.favorite ? 'fill-amber-300' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-black/60 text-zinc-300 hover:text-white"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mechanical Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div className="rounded-lg bg-black/45 border border-white/10 p-2.5">
            <div className="text-[10px] uppercase text-zinc-400">
              {isFa ? 'زمان اجرا' : 'Casting Time'}
            </div>
            <div className="font-semibold text-zinc-100 mt-0.5">
              {translateShortField(spell.castingTime, lang)}
            </div>
          </div>
          <div className="rounded-lg bg-black/45 border border-white/10 p-2.5">
            <div className="text-[10px] uppercase text-zinc-400">
              {isFa ? 'برد' : 'Range'}
            </div>
            <div className="font-semibold text-zinc-100 mt-0.5">
              {translateShortField(spell.range, lang)}
            </div>
          </div>
          <div className="rounded-lg bg-black/45 border border-white/10 p-2.5">
            <div className="text-[10px] uppercase text-zinc-400">{t('durationLabel')}</div>
            <div className="font-semibold text-zinc-100 mt-0.5">
              {translateShortField(spell.duration, lang)}
            </div>
          </div>
          <div className="rounded-lg bg-black/45 border border-white/10 p-2.5">
            <div className="text-[10px] uppercase text-zinc-400">
              {isFa ? 'اجزا' : 'Components'}
            </div>
            <div className="font-semibold text-zinc-100 mt-0.5">
              {spell.components || 'V, S'}
            </div>
          </div>
        </div>

        {/* Tags + Damage / Save Summary */}
        <div className="flex flex-wrap items-center gap-1.5">
          {tags.map((tag) => (
            <span
              key={tag}
              className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/10 text-[11px] text-zinc-300"
            >
              {tag}
            </span>
          ))}
          {dmgType && (
            <span className="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/40 text-[11px] text-rose-200 font-semibold">
              {dmgType}
            </span>
          )}
          {(spell.attackType === 'save' || saveAb) && (
            <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-[11px] text-amber-200 font-mono-num font-semibold">
              {saveAb ? `${saveAb.toUpperCase()} Save` : 'Save'} DC {effectiveDc}
            </span>
          )}
          {(spell.attackType === 'melee' || spell.attackType === 'ranged') && (
            <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-[11px] text-emerald-200 font-mono-num font-semibold">
              {formatSigned(effectiveAtk)} to Hit
            </span>
          )}
        </div>

        {/* Description */}
        <div className="rounded-xl bg-black/40 border border-amber-500/15 p-3.5 text-sm text-zinc-200 leading-relaxed whitespace-pre-wrap max-h-60 overflow-y-auto">
          {trSpell.desc || (isFa ? 'توضیحی ثبت نشده است.' : 'No spell description provided.')}
          {spell.higherLevels && (
            <div className="mt-3 pt-2.5 border-t border-white/10 text-xs text-amber-200">
              <strong>{isFa ? 'در سطوح بالاتر:' : 'At Higher Levels:'}</strong>{' '}
              {spell.higherLevels}
            </div>
          )}
        </div>

        {/* Casting Controls (if on sheet) */}
        {isOnSheet && (
          <div className="rounded-xl bg-violet-950/30 border border-violet-400/35 p-3 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-display font-bold uppercase tracking-wider text-violet-200 flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5" />
                {isFa ? 'اجرای جادو' : 'Cast Spell'}
              </span>
              {computed.spellSources.length > 1 && (
                <select
                  value={selectedSourceClass}
                  onChange={(e) => setSelectedSourceClass(e.target.value)}
                  className="rounded-lg bg-black/60 border border-violet-400/35 px-2.5 py-1 text-xs text-violet-100"
                >
                  {computed.spellSources.map((src) => (
                    <option key={src.className} value={src.className}>
                      {src.className} ({src.ability.toUpperCase()} • DC {src.saveDc.total} •{' '}
                      {formatSigned(src.attackBonus.total)})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {spell.level === 0 ? (
                <button
                  type="button"
                  onClick={() => onCast(spell, { sourceClass: selectedSourceClass })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {t('castCantrip')}
                </button>
              ) : (
                <>
                  {eligibleLevels.length > 0 && (
                    <select
                      value={castLevel}
                      onChange={(e) => setCastLevel(Number(e.target.value))}
                      className="rounded-lg bg-black/65 border border-violet-400/40 px-2.5 py-2 text-xs text-amber-100 font-mono-num"
                    >
                      {eligibleLevels.map((lvl) => {
                        const p = sc.slots[String(lvl)];
                        return (
                          <option key={lvl} value={lvl}>
                            Slot L{lvl} ({p.max - p.used}/{p.max})
                          </option>
                        );
                      })}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onCast(spell, { castLevel, sourceClass: selectedSourceClass })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold text-xs transition"
                  >
                    <Flame className="w-3.5 h-3.5" />
                    {isFa ? `اجرا با سهمیه سطح ${castLevel}` : `Cast (Slot L${castLevel})`}
                  </button>
                  {canUsePact && (
                    <button
                      type="button"
                      onClick={() =>
                        onCast(spell, { usePact: true, sourceClass: selectedSourceClass })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600/35 hover:bg-emerald-600/55 border border-emerald-400/50 text-emerald-100 font-bold text-xs transition"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {isFa
                        ? `اجرا با پیمان (L${sc.pactSlots.level})`
                        : `Cast Pact (L${sc.pactSlots.level})`}
                    </button>
                  )}
                </>
              )}

              {(spell.attackType === 'melee' || spell.attackType === 'ranged') && (
                <button
                  type="button"
                  onClick={() =>
                    void onRollD20(`${trSpell.name} (${t('spellAtkShort')})`, effectiveAtk)
                  }
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-100 text-xs font-semibold"
                >
                  <Dices className="w-3.5 h-3.5" /> {formatSigned(effectiveAtk)}
                </button>
              )}

              {/^\d*d\d+/.test(spell.damageOrEffect.trim()) && (
                <button
                  type="button"
                  onClick={() =>
                    void onRollExpression(spell.damageOrEffect.trim(), trSpell.name)
                  }
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-600/25 hover:bg-rose-600/45 border border-rose-400/45 text-rose-100 text-xs font-mono-num font-semibold"
                >
                  <Dices className="w-3.5 h-3.5" /> {spell.damageOrEffect}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Personal Spell Notes */}
        {isOnSheet && onUpdateSpellNotes && (
          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-zinc-400">
              {isFa ? 'یادداشت شخصی برای این جادو' : 'Personal Spell Notes'}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={personalNotes}
                onChange={(e) => setPersonalNotes(e.target.value)}
                placeholder={isFa ? 'یادداشت یا نکته تاکتیکی...' : 'Tactical notes or reminders...'}
                className="flex-1 rounded-lg bg-black/50 border border-zinc-700 px-3 py-1.5 text-xs text-zinc-100"
              />
              <button
                type="button"
                onClick={() => onUpdateSpellNotes(spell.id, personalNotes)}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-amber-200 font-semibold"
              >
                {isFa ? 'ذخیره' : 'Save'}
              </button>
            </div>
          </div>
        )}

        {/* Footer Management Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            {isOnSheet && canEditSpells && spell.level > 0 && !spell.alwaysPrepared && (
              <button
                type="button"
                onClick={() => onTogglePrepared(spell.id)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                  spell.prepared
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                    : 'bg-black/50 border-zinc-700 text-zinc-300 hover:border-emerald-400/50'
                }`}
              >
                {spell.prepared
                  ? isFa
                    ? 'لغو آماده‌سازی'
                    : 'Unprepare'
                  : isFa
                    ? 'آماده‌سازی جادو'
                    : 'Prepare'}
              </button>
            )}

            {isOnSheet && canEditSpells && hasWizard && (
              <button
                type="button"
                onClick={() => onToggleSpellbook(spell.id)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                  spell.inSpellbook
                    ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                    : 'bg-black/50 border-zinc-700 text-zinc-300'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                {spell.inSpellbook
                  ? isFa
                    ? 'در کتاب جادو'
                    : 'In Spellbook'
                  : isFa
                    ? 'افزودن به کتاب جادو'
                    : 'Add to Spellbook'}
              </button>
            )}

            {!isOnSheet && onAddToSheet && canEditSpells && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onAddToSheet(spell, true, false);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
                >
                  {isFa ? 'افزودن و آماده‌سازی' : 'Learn & Prepare'}
                </button>
                {hasWizard && (
                  <button
                    type="button"
                    onClick={() => {
                      onAddToSheet(spell, false, true);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-sky-600/35 hover:bg-sky-600/50 border border-sky-400/50 text-sky-100 text-xs font-semibold"
                  >
                    {isFa ? 'افزودن به کتاب جادو' : 'Add to Spellbook'}
                  </button>
                )}
              </>
            )}

            {isOnSheet && canEdit && onEditSpell && (
              <button
                type="button"
                onClick={() => onEditSpell(spell)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black/50 border border-zinc-700 text-zinc-300 hover:text-amber-200 text-xs"
              >
                <Edit3 className="w-3.5 h-3.5" />
                {isFa ? 'ویرایش' : 'Edit'}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-100 font-semibold"
          >
            <Check className="w-3.5 h-3.5" />
            {isFa ? 'بستن' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
