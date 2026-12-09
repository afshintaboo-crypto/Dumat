import { ArrowDown, ArrowUp, Check, Eye, EyeOff, LayoutDashboard, RotateCcw, X } from 'lucide-react';
import { DEFAULT_DASHBOARD_PREFERENCES } from '../../engine/rulesEngine';
import type { CharacterSheet, DashboardPreferences } from '../../types/codex';
import { useI18n } from '../../i18n/I18nContext';

interface DashboardCustomizeModalProps {
  sheet: CharacterSheet;
  onUpdateSheet: (
    updater: (prev: CharacterSheet) => CharacterSheet,
    summary: string,
    immediate?: boolean,
  ) => void;
  onClose: () => void;
}

const SECTION_LABELS: Record<string, { en: string; fa: string }> = {
  abilities: { en: 'Ability Scores', fa: 'امتیازهای توانایی' },
  features: { en: 'Class Features & Resources', fa: 'توانایی‌های کلاس و منابع' },
  saves_skills: { en: 'Saving Throws & Skills', fa: 'پرتاب‌های نجات و مهارت‌ها' },
  conditions_modifiers: { en: 'Conditions & Modifiers', fa: 'وضعیت‌ها و اصلاح‌گرها' },
};

export function DashboardCustomizeModal({
  sheet,
  onUpdateSheet,
  onClose,
}: DashboardCustomizeModalProps) {
  const { isFa } = useI18n();
  const prefs: DashboardPreferences = {
    ...DEFAULT_DASHBOARD_PREFERENCES,
    ...(sheet.dashboard ?? {}),
    sectionOrder:
      sheet.dashboard?.sectionOrder && sheet.dashboard.sectionOrder.length > 0
        ? sheet.dashboard.sectionOrder
        : DEFAULT_DASHBOARD_PREFERENCES.sectionOrder,
  };

  function updatePrefs(next: DashboardPreferences, summary: string) {
    onUpdateSheet(
      (prev) => ({ ...prev, dashboard: next }),
      summary,
      true,
    );
  }

  function moveSection(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= prefs.sectionOrder.length) return;
    const nextOrder = [...prefs.sectionOrder];
    const [item] = nextOrder.splice(idx, 1);
    nextOrder.splice(target, 0, item);
    updatePrefs({ ...prefs, sectionOrder: nextOrder }, 'Reordered dashboard sections');
  }

  function toggleHidden(sectionId: string) {
    const exists = prefs.hiddenSections.includes(sectionId);
    const nextHidden = exists
      ? prefs.hiddenSections.filter((s) => s !== sectionId)
      : [...prefs.hiddenSections, sectionId];
    updatePrefs({ ...prefs, hiddenSections: nextHidden }, 'Updated visible dashboard sections');
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#0e1017] border border-amber-400/40 p-4 sm:p-5 shadow-2xl flex flex-col gap-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-amber-500/20 pb-3">
          <h3 className="font-display text-base font-bold text-amber-100 flex items-center gap-2">
            <LayoutDashboard className="w-4 h-4 text-amber-300" />
            {isFa ? 'شخصی‌سازی داشبورد نبرد' : 'Customize Core & Skills Dashboard'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-black/60 text-zinc-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Order & Visibility */}
        <div className="flex flex-col gap-2">
          <span className="text-xs font-display font-bold uppercase tracking-wider text-amber-200">
            {isFa ? 'ترتیب و نمایش بخش‌ها' : 'Section Order & Visibility'}
          </span>
          <p className="text-[11px] text-zinc-400">
            {isFa
              ? 'پنهان کردن یک بخش فقط نمایش آن را در داشبورد مخفی می‌کند و اطلاعات حذف نمی‌شود.'
              : 'Hiding a section only hides it from your personal dashboard—your data is never deleted.'}
          </p>
          <div className="flex flex-col gap-1.5">
            {prefs.sectionOrder.map((secId, idx) => {
              const label = SECTION_LABELS[secId]?.[isFa ? 'fa' : 'en'] ?? secId;
              const isHidden = prefs.hiddenSections.includes(secId);
              return (
                <div
                  key={secId}
                  className="flex items-center justify-between gap-2 rounded-xl bg-black/45 border border-amber-500/15 px-3 py-2 text-xs"
                >
                  <span className={isHidden ? 'text-zinc-500 line-through' : 'text-amber-100 font-medium'}>
                    {label}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, -1)}
                      className="p-1.5 rounded bg-black/50 text-zinc-300 hover:text-amber-200 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === prefs.sectionOrder.length - 1}
                      onClick={() => moveSection(idx, 1)}
                      className="p-1.5 rounded bg-black/50 text-zinc-300 hover:text-amber-200 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleHidden(secId)}
                      className={`p-1.5 rounded border ${
                        isHidden
                          ? 'bg-black/60 border-zinc-700 text-zinc-500'
                          : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                      }`}
                    >
                      {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pinned Favorite Spells */}
        {sheet.spells.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-display font-bold uppercase tracking-wider text-violet-200">
              {isFa ? 'جادوهای محبوب سنجاق‌شده' : 'Pinned Quick-Cast Spells'}
            </span>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
              {sheet.spells.slice(0, 40).map((sp) => {
                const pinned = sp.favorite || prefs.pinnedSpellIds.includes(sp.id);
                return (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => {
                      const nextPinned = prefs.pinnedSpellIds.includes(sp.id)
                        ? prefs.pinnedSpellIds.filter((id) => id !== sp.id)
                        : [...prefs.pinnedSpellIds, sp.id];
                      onUpdateSheet(
                        (prev) => ({
                          ...prev,
                          spells: prev.spells.map((s) =>
                            s.id === sp.id ? { ...s, favorite: !pinned } : s,
                          ),
                          dashboard: { ...prefs, pinnedSpellIds: nextPinned },
                        }),
                        `Toggled pinned spell ${sp.name}`,
                        true,
                      );
                    }}
                    className={`px-2 py-1 rounded-lg border text-[11px] transition ${
                      pinned
                        ? 'bg-violet-500/25 border-violet-400 text-violet-100 font-semibold'
                        : 'bg-black/45 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    {sp.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() =>
              updatePrefs(DEFAULT_DASHBOARD_PREFERENCES, 'Restored default dashboard layout')
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/50 border border-zinc-700 text-xs text-zinc-300 hover:text-amber-200"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {isFa ? 'بازنشانی پیش‌فرض' : 'Restore Default Layout'}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs"
          >
            <Check className="w-3.5 h-3.5" />
            {isFa ? 'ذخیره و بستن' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
