import React, { useState } from 'react';
import { Plus, Save, Trash2, X } from 'lucide-react';
import { ABILITY_DEFINITIONS, abilityModifier } from '../../engine/rulesEngine';
import type {
  AbilityKey,
  SummonActionEntry,
  SummonCreature,
  SummonTraitEntry,
} from '../../types/codex';
import { useI18n } from '../../i18n/I18nContext';

interface SummonEditorPanelProps {
  summon: SummonCreature;
  onSave: (updated: SummonCreature) => void;
  onCancel: () => void;
}

function splitCsv(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseOptionalInt(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const num = Math.trunc(Number(trimmed));
  return Number.isFinite(num) ? num : null;
}

export function SummonEditorPanel({ summon, onSave, onCancel }: SummonEditorPanelProps) {
  const { isFa, t } = useI18n();
  const [draft, setDraft] = useState<SummonCreature>(() => JSON.parse(JSON.stringify(summon)));
  const [vulnText, setVulnText] = useState(() => summon.damageVulnerabilities.join(', '));
  const [resText, setResText] = useState(() => summon.damageResistances.join(', '));
  const [immText, setImmText] = useState(() => summon.damageImmunities.join(', '));
  const [condImmText, setCondImmText] = useState(() => summon.conditionImmunities.join(', '));
  const [langText, setLangText] = useState(() => summon.languages.join(', '));
  const [skillsText, setSkillsText] = useState(() =>
    Object.entries(summon.skills)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', '),
  );

  function parseSkills(raw: string): Record<string, number> {
    const out: Record<string, number> = {};
    for (const part of raw.split(',')) {
      const [k, v] = part.split(':').map((s) => s.trim());
      if (k && v !== undefined && Number.isFinite(Number(v))) {
        out[k] = Math.trunc(Number(v));
      }
    }
    return out;
  }

  function updateAbilityScore(key: AbilityKey, scoreVal: string) {
    const score = Math.max(1, Math.min(30, Math.trunc(Number(scoreVal) || 10)));
    setDraft((prev) => ({
      ...prev,
      abilities: {
        ...prev.abilities,
        [key]: { score, modifier: abilityModifier(score) },
      },
    }));
  }

  function updateAbilityMod(key: AbilityKey, modVal: string) {
    const modifier = Math.trunc(Number(modVal) || 0);
    setDraft((prev) => ({
      ...prev,
      abilities: {
        ...prev.abilities,
        [key]: { ...prev.abilities[key], modifier },
      },
    }));
  }

  function addTrait() {
    const next: SummonTraitEntry = {
      id: crypto.randomUUID(),
      name: 'New Trait',
      text: '',
      recharge: null,
      rechargeAvailable: true,
    };
    setDraft((prev) => ({ ...prev, traits: [...prev.traits, next] }));
  }

  function addActionGroup(field: 'actions' | 'bonusActions' | 'reactions') {
    const next: SummonActionEntry = {
      id: crypto.randomUUID(),
      name: field === 'actions' ? 'New Action' : field === 'bonusActions' ? 'New Bonus Action' : 'New Reaction',
      text: '',
      attackBonus: null,
      damageFormula: null,
      damageType: null,
      range: null,
      recharge: null,
      rechargeAvailable: true,
    };
    setDraft((prev) => ({ ...prev, [field]: [...prev[field], next] }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const hpMax = Math.max(1, Math.trunc(draft.hpMax || 1));
    onSave({
      ...draft,
      hpMax,
      hpCurrent: Math.max(0, Math.min(hpMax, draft.hpCurrent)),
      damageVulnerabilities: splitCsv(vulnText),
      damageResistances: splitCsv(resText),
      damageImmunities: splitCsv(immText),
      conditionImmunities: splitCsv(condImmText),
      languages: splitCsv(langText),
      skills: parseSkills(skillsText),
    });
  }

  const actionGroups: Array<{
    field: 'actions' | 'bonusActions' | 'reactions';
    title: string;
  }> = [
    { field: 'actions', title: t('actionsTitle') },
    { field: 'bonusActions', title: t('bonusActionsTitle') },
    { field: 'reactions', title: t('reactionsTitle') },
  ];

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl bg-[#0b0d14] border border-violet-400/45 p-4 flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-2 border-b border-violet-400/20 pb-2.5">
        <h4 className="font-display text-sm font-bold uppercase tracking-wider text-violet-200">
          {isFa ? `ویرایش احضارشده (DM): ${summon.name}` : `DM Edit Summon: ${summon.name}`}
        </h4>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/50 border border-zinc-700 text-xs text-zinc-300"
          >
            <X className="w-3.5 h-3.5" /> {isFa ? 'انصراف' : 'Cancel'}
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold"
          >
            <Save className="w-3.5 h-3.5" /> {isFa ? 'ذخیره احضارشده' : 'Save Summon'}
          </button>
        </div>
      </div>

      {/* Core Identity & Defenses */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <label className="flex flex-col gap-1 text-zinc-400">
          Name
          <input
            type="text"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-amber-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Size
          <input
            type="text"
            value={draft.size}
            onChange={(e) => setDraft({ ...draft, size: e.target.value })}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Creature Type
          <input
            type="text"
            value={draft.creatureType}
            onChange={(e) => setDraft({ ...draft, creatureType: e.target.value })}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Alignment
          <input
            type="text"
            value={draft.alignment}
            onChange={(e) => setDraft({ ...draft, alignment: e.target.value })}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>

        <label className="flex flex-col gap-1 text-zinc-400">
          Armor Class
          <input
            type="number"
            value={draft.ac}
            onChange={(e) => setDraft({ ...draft, ac: Math.trunc(Number(e.target.value) || 10) })}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 font-mono-num text-amber-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          AC Label
          <input
            type="text"
            value={draft.acLabel}
            onChange={(e) => setDraft({ ...draft, acLabel: e.target.value })}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Max HP
          <input
            type="number"
            min={1}
            value={draft.hpMax}
            onChange={(e) => setDraft({ ...draft, hpMax: Math.max(1, Math.trunc(Number(e.target.value) || 1)) })}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 font-mono-num text-emerald-200"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Hit Dice
          <input
            type="text"
            value={draft.hitDice}
            onChange={(e) => setDraft({ ...draft, hitDice: e.target.value })}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 font-mono-num text-zinc-100"
          />
        </label>

        <label className="flex flex-col gap-1 text-zinc-400">
          Walk Speed (ft)
          <input
            type="number"
            value={draft.speeds.walk}
            onChange={(e) =>
              setDraft({ ...draft, speeds: { ...draft.speeds, walk: Math.max(0, Math.trunc(Number(e.target.value) || 0)) } })
            }
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 font-mono-num text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Fly Speed (ft)
          <input
            type="number"
            value={draft.speeds.fly}
            onChange={(e) =>
              setDraft({ ...draft, speeds: { ...draft.speeds, fly: Math.max(0, Math.trunc(Number(e.target.value) || 0)) } })
            }
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 font-mono-num text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Challenge Rating
          <input
            type="text"
            value={draft.challengeRating ?? ''}
            placeholder="None"
            onChange={(e) => setDraft({ ...draft, challengeRating: e.target.value.trim() || null })}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Proficiency Bonus
          <input
            type="number"
            value={draft.proficiencyBonus ?? ''}
            placeholder="None"
            onChange={(e) => setDraft({ ...draft, proficiencyBonus: parseOptionalInt(e.target.value) })}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 font-mono-num text-zinc-100"
          />
        </label>
      </div>

      {/* Ability Scores & Saves */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs">
        {ABILITY_DEFINITIONS.map((ab) => (
          <div key={ab.key} className="rounded-lg bg-black/45 border border-amber-500/20 p-2 flex flex-col gap-1">
            <span className="font-display font-bold text-amber-200">{ab.short}</span>
            <input
              type="number"
              value={draft.abilities[ab.key].score}
              onChange={(e) => updateAbilityScore(ab.key, e.target.value)}
              className="rounded bg-black/60 border border-zinc-700 px-1.5 py-0.5 font-mono-num text-amber-100"
              title="Score"
            />
            <div className="flex items-center gap-1 text-[10px] text-zinc-400">
              <span>Mod</span>
              <input
                type="number"
                value={draft.abilities[ab.key].modifier}
                onChange={(e) => updateAbilityMod(ab.key, e.target.value)}
                className="w-12 rounded bg-black/60 border border-zinc-700 px-1 py-0.5 font-mono-num text-zinc-200"
              />
            </div>
            <div className="flex items-center gap-1 text-[10px] text-zinc-400">
              <span>Save</span>
              <input
                type="number"
                value={draft.savingThrows[ab.key] ?? ''}
                placeholder="-"
                onChange={(e) => {
                  const val = parseOptionalInt(e.target.value);
                  const nextSaves = { ...draft.savingThrows };
                  if (val === null) delete nextSaves[ab.key];
                  else nextSaves[ab.key] = val;
                  setDraft({ ...draft, savingThrows: nextSaves });
                }}
                className="w-12 rounded bg-black/60 border border-zinc-700 px-1 py-0.5 font-mono-num text-emerald-200"
              />
            </div>
          </div>
        ))}
      </div>

      {/* Skills, Defenses, Senses, Languages, Summon Overrides */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <label className="flex flex-col gap-1 text-zinc-400">
          Skills (e.g. stealth: 8, perception: 4)
          <input
            type="text"
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Languages (comma-separated)
          <input
            type="text"
            value={langText}
            onChange={(e) => setLangText(e.target.value)}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Damage Vulnerabilities (comma-separated)
          <input
            type="text"
            value={vulnText}
            onChange={(e) => setVulnText(e.target.value)}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Damage Resistances (comma-separated)
          <input
            type="text"
            value={resText}
            onChange={(e) => setResText(e.target.value)}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Damage Immunities (comma-separated)
          <input
            type="text"
            value={immText}
            onChange={(e) => setImmText(e.target.value)}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Condition Immunities (comma-separated)
          <input
            type="text"
            value={condImmText}
            onChange={(e) => setCondImmText(e.target.value)}
            className="rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
      </div>

      {/* Per-Summon Summoning Rules */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <label className="flex flex-col gap-1 text-zinc-400">
          Summon Action
          <input
            type="text"
            value={draft.summoning.summonAction}
            onChange={(e) =>
              setDraft({ ...draft, summoning: { ...draft.summoning, summonAction: e.target.value } })
            }
            className="rounded-lg bg-black/60 border border-violet-400/30 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Command Action
          <input
            type="text"
            value={draft.summoning.commandAction}
            onChange={(e) =>
              setDraft({ ...draft, summoning: { ...draft.summoning, commandAction: e.target.value } })
            }
            className="rounded-lg bg-black/60 border border-violet-400/30 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Duration Override
          <input
            type="text"
            value={draft.summoning.duration ?? ''}
            placeholder="Use campaign rule"
            onChange={(e) =>
              setDraft({ ...draft, summoning: { ...draft.summoning, duration: e.target.value.trim() || null } })
            }
            className="rounded-lg bg-black/60 border border-violet-400/30 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Cost Override
          <input
            type="text"
            value={draft.summoning.cost ?? ''}
            placeholder="Use campaign rule"
            onChange={(e) =>
              setDraft({ ...draft, summoning: { ...draft.summoning, cost: e.target.value.trim() || null } })
            }
            className="rounded-lg bg-black/60 border border-violet-400/30 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
      </div>

      {/* Traits Editor */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-display font-bold uppercase text-amber-200">Traits</span>
          <button
            type="button"
            onClick={addTrait}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px]"
          >
            <Plus className="w-3 h-3" /> Add Trait
          </button>
        </div>
        {draft.traits.map((tr, idx) => (
          <div key={tr.id} className="rounded-lg bg-black/45 border border-zinc-800 p-2.5 flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={tr.name}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    traits: draft.traits.map((t, i) => (i === idx ? { ...t, name: e.target.value } : t)),
                  })
                }
                placeholder="Trait Name"
                className="flex-1 rounded bg-black/60 border border-zinc-700 px-2 py-1 text-xs text-amber-100"
              />
              <input
                type="text"
                value={tr.recharge ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    traits: draft.traits.map((t, i) =>
                      i === idx ? { ...t, recharge: e.target.value.trim() || null } : t,
                    ),
                  })
                }
                placeholder="Recharge (e.g. 5-6)"
                className="w-32 rounded bg-black/60 border border-zinc-700 px-2 py-1 text-xs text-zinc-200"
              />
              <button
                type="button"
                onClick={() =>
                  setDraft({ ...draft, traits: draft.traits.filter((_, i) => i !== idx) })
                }
                className="p-1 text-zinc-500 hover:text-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <textarea
              rows={2}
              value={tr.text}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  traits: draft.traits.map((t, i) => (i === idx ? { ...t, text: e.target.value } : t)),
                })
              }
              className="rounded bg-black/60 border border-zinc-700 px-2 py-1 text-xs text-zinc-200"
            />
          </div>
        ))}
      </div>

      {/* Actions, Bonus Actions, Reactions Editors */}
      {actionGroups.map(({ field, title }) => (
        <div key={field} className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-display font-bold uppercase text-emerald-200">{title}</span>
            <button
              type="button"
              onClick={() => addActionGroup(field)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px]"
            >
              <Plus className="w-3 h-3" /> Add {title.slice(0, -1)}
            </button>
          </div>
          {draft[field].map((act, idx) => (
            <div
              key={act.id}
              className="rounded-lg bg-black/45 border border-zinc-800 p-2.5 flex flex-col gap-1.5"
            >
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5">
                <input
                  type="text"
                  value={act.name}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      [field]: draft[field].map((a, i) => (i === idx ? { ...a, name: e.target.value } : a)),
                    })
                  }
                  placeholder="Name"
                  className="col-span-2 sm:col-span-4 rounded bg-black/60 border border-zinc-700 px-2 py-1 text-xs text-amber-100"
                />
                <input
                  type="number"
                  value={act.attackBonus ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      [field]: draft[field].map((a, i) =>
                        i === idx ? { ...a, attackBonus: parseOptionalInt(e.target.value) } : a,
                      ),
                    })
                  }
                  placeholder="Hit +X"
                  className="col-span-1 sm:col-span-2 rounded bg-black/60 border border-zinc-700 px-2 py-1 text-xs font-mono-num text-emerald-200"
                />
                <input
                  type="text"
                  value={act.damageFormula ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      [field]: draft[field].map((a, i) =>
                        i === idx ? { ...a, damageFormula: e.target.value.trim() || null } : a,
                      ),
                    })
                  }
                  placeholder="Dice (1d8+3)"
                  className="col-span-1 sm:col-span-2 rounded bg-black/60 border border-zinc-700 px-2 py-1 text-xs font-mono-num text-rose-200"
                />
                <input
                  type="text"
                  value={act.damageType ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      [field]: draft[field].map((a, i) =>
                        i === idx ? { ...a, damageType: e.target.value.trim() || null } : a,
                      ),
                    })
                  }
                  placeholder="Dmg Type"
                  className="col-span-1 sm:col-span-2 rounded bg-black/60 border border-zinc-700 px-2 py-1 text-xs text-zinc-200"
                />
                <input
                  type="text"
                  value={act.recharge ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      [field]: draft[field].map((a, i) =>
                        i === idx ? { ...a, recharge: e.target.value.trim() || null } : a,
                      ),
                    })
                  }
                  placeholder="Rech 5-6"
                  className="col-span-1 sm:col-span-1 rounded bg-black/60 border border-zinc-700 px-1.5 py-1 text-xs text-zinc-200"
                />
                <button
                  type="button"
                  onClick={() =>
                    setDraft({ ...draft, [field]: draft[field].filter((_, i) => i !== idx) })
                  }
                  className="col-span-1 flex items-center justify-center text-zinc-500 hover:text-rose-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <textarea
                rows={2}
                value={act.text}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    [field]: draft[field].map((a, i) => (i === idx ? { ...a, text: e.target.value } : a)),
                  })
                }
                placeholder="Description..."
                className="rounded bg-black/60 border border-zinc-700 px-2 py-1 text-xs text-zinc-200"
              />
            </div>
          ))}
        </div>
      ))}
    </form>
  );
}
