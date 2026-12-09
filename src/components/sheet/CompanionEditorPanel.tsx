import React, { useState } from 'react';
import { Plus, Save, Trash2, X } from 'lucide-react';
import {
  ABILITY_DEFINITIONS,
  abilityModifier,
  createDefaultCompanionControlRules,
} from '../../engine/rulesEngine';
import type {
  AbilityKey,
  CompanionActionEntry,
  CompanionCreature,
  CompanionKind,
} from '../../types/codex';
import { useI18n } from '../../i18n/I18nContext';

interface CompanionEditorPanelProps {
  companion: CompanionCreature;
  onSave: (updated: CompanionCreature) => void;
  onCancel: () => void;
}

function splitCsv(val: string): string[] {
  return val
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseOptionalInt(val: string): number | null {
  const t = val.trim();
  if (!t) return null;
  const n = Math.trunc(Number(t));
  return Number.isFinite(n) ? n : null;
}

export function CompanionEditorPanel({
  companion,
  onSave,
  onCancel,
}: CompanionEditorPanelProps) {
  const { isFa, t } = useI18n();
  const [draft, setDraft] = useState<CompanionCreature>(() =>
    JSON.parse(JSON.stringify(companion)),
  );
  const [vulnText, setVulnText] = useState(() => (companion.damageVulnerabilities ?? []).join(', '));
  const [resText, setResText] = useState(() => (companion.damageResistances ?? []).join(', '));
  const [immText, setImmText] = useState(() => (companion.damageImmunities ?? []).join(', '));
  const [condImmText, setCondImmText] = useState(() =>
    (companion.conditionImmunities ?? []).join(', '),
  );
  const [langText, setLangText] = useState(() => (companion.languages ?? []).join(', '));
  const [skillsText, setSkillsText] = useState(() =>
    Object.entries(companion.skills ?? {})
      .map(([k, v]) => `${k}: ${v}`)
      .join(', '),
  );

  const ctrl = draft.controlRules ?? createDefaultCompanionControlRules();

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

  function updateAbility(key: AbilityKey, scoreVal: string) {
    const score = Math.max(1, Math.min(30, Math.trunc(Number(scoreVal) || 10)));
    const currentAbilities = draft.abilities ?? {
      str: { score: 10, modifier: 0 },
      dex: { score: 10, modifier: 0 },
      con: { score: 10, modifier: 0 },
      int: { score: 10, modifier: 0 },
      wis: { score: 10, modifier: 0 },
      cha: { score: 10, modifier: 0 },
    };
    setDraft({
      ...draft,
      abilities: {
        ...currentAbilities,
        [key]: { score, modifier: abilityModifier(score) },
      },
    });
  }

  function addTrait() {
    const next = { id: crypto.randomUUID(), name: 'New Trait', text: '' };
    setDraft({ ...draft, traits: [...(draft.traits ?? []), next] });
  }

  function addAction(field: 'actions' | 'bonusActions' | 'reactions') {
    const next: CompanionActionEntry = {
      id: crypto.randomUUID(),
      name:
        field === 'actions'
          ? 'New Action'
          : field === 'bonusActions'
            ? 'New Bonus Action'
            : 'New Reaction',
      text: '',
      attackBonus: null,
      damageFormula: null,
      damageType: null,
      recharge: null,
      rechargeAvailable: true,
    };
    setDraft({ ...draft, [field]: [...(draft[field] ?? []), next] });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const hpMax = Math.max(1, Math.trunc(draft.hpMax || 1));
    onSave({
      ...draft,
      hpMax,
      hpCurrent: Math.max(0, Math.min(hpMax, draft.hpCurrent)),
      speed: `${draft.speeds?.walk ?? 30} ft`,
      damageVulnerabilities: splitCsv(vulnText),
      damageResistances: splitCsv(resText),
      damageImmunities: splitCsv(immText),
      conditionImmunities: splitCsv(condImmText),
      languages: splitCsv(langText),
      skills: parseSkills(skillsText),
      controlRules: ctrl,
    });
  }

  const actionGroups: Array<{ field: 'actions' | 'bonusActions' | 'reactions'; label: string }> = [
    { field: 'actions', label: t('actionsTitle') },
    { field: 'bonusActions', label: t('bonusActionsTitle') },
    { field: 'reactions', label: t('reactionsTitle') },
  ];

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl bg-[#0b0d14] border border-emerald-400/45 p-4 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-400/20 pb-2.5">
        <h4 className="font-display text-sm font-bold uppercase tracking-wider text-emerald-200">
          {isFa ? `ویرایش همراه (DM): ${companion.name}` : `DM Edit Companion: ${companion.name}`}
        </h4>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black/50 border border-zinc-700 text-xs text-zinc-300"
          >
            <X className="w-3.5 h-3.5" /> {isFa ? 'انصراف' : 'Cancel'}
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold"
          >
            <Save className="w-3.5 h-3.5" /> {isFa ? 'ذخیره همراه' : 'Save Companion'}
          </button>
        </div>
      </div>

      {/* Identity & Core Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <label className="flex flex-col gap-1 text-zinc-400">
          Name
          <input
            type="text"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-amber-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Kind
          <select
            value={draft.kind}
            onChange={(e) => setDraft({ ...draft, kind: e.target.value as CompanionKind })}
            className="rounded-lg bg-black/80 border border-emerald-500/25 px-2 py-1.5 text-zinc-100"
          >
            <option value="companion">Companion</option>
            <option value="familiar">Familiar</option>
            <option value="mount">Mount</option>
            <option value="summon">Summon</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Size
          <input
            type="text"
            value={draft.size ?? ''}
            placeholder="Unspecified"
            onChange={(e) => setDraft({ ...draft, size: e.target.value.trim() || undefined })}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Creature Type
          <input
            type="text"
            value={draft.creatureType}
            onChange={(e) => setDraft({ ...draft, creatureType: e.target.value })}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>

        <label className="flex flex-col gap-1 text-zinc-400">
          Armor Class
          <input
            type="number"
            value={draft.ac}
            onChange={(e) => setDraft({ ...draft, ac: Math.max(1, Math.trunc(Number(e.target.value) || 10)) })}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 font-mono-num text-amber-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Max HP
          <input
            type="number"
            min={1}
            value={draft.hpMax}
            onChange={(e) => setDraft({ ...draft, hpMax: Math.max(1, Math.trunc(Number(e.target.value) || 1)) })}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 font-mono-num text-emerald-200"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Hit Dice
          <input
            type="text"
            value={draft.hitDice ?? ''}
            onChange={(e) => setDraft({ ...draft, hitDice: e.target.value })}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 font-mono-num text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Walk Speed (ft)
          <input
            type="number"
            value={draft.speeds?.walk ?? 30}
            onChange={(e) =>
              setDraft({
                ...draft,
                speeds: {
                  walk: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                  fly: draft.speeds?.fly ?? 0,
                  climb: draft.speeds?.climb ?? 0,
                  swim: draft.speeds?.swim ?? 0,
                  hover: draft.speeds?.hover ?? false,
                },
              })
            }
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 font-mono-num text-zinc-100"
          />
        </label>

        <label className="flex flex-col gap-1 text-zinc-400">
          Challenge Rating
          <input
            type="text"
            value={draft.challengeRating ?? ''}
            onChange={(e) => setDraft({ ...draft, challengeRating: e.target.value.trim() || null })}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Proficiency Bonus
          <input
            type="number"
            value={draft.proficiencyBonus ?? ''}
            placeholder="Unspecified"
            onChange={(e) => setDraft({ ...draft, proficiencyBonus: parseOptionalInt(e.target.value) })}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 font-mono-num text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Initiative Bonus
          <input
            type="number"
            value={draft.initiative ?? ''}
            placeholder="Auto"
            onChange={(e) => setDraft({ ...draft, initiative: parseOptionalInt(e.target.value) })}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 font-mono-num text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Stat Card / Artwork Path
          <input
            type="text"
            value={draft.assets?.statBlockPath ?? ''}
            onChange={(e) =>
              setDraft({
                ...draft,
                assets: { ...draft.assets, statBlockPath: e.target.value.trim() || undefined },
              })
            }
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
      </div>

      {/* Ability Scores */}
      {draft.abilities && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs">
          {ABILITY_DEFINITIONS.map((ab) => (
            <div
              key={ab.key}
              className="rounded-lg bg-black/45 border border-emerald-500/20 p-2 flex flex-col gap-1"
            >
              <span className="font-display font-bold text-amber-200">{ab.short}</span>
              <input
                type="number"
                value={draft.abilities![ab.key].score}
                onChange={(e) => updateAbility(ab.key, e.target.value)}
                className="rounded bg-black/60 border border-zinc-700 px-1.5 py-0.5 font-mono-num text-amber-100"
              />
              <div className="flex items-center gap-1 text-[10px] text-zinc-400">
                <span>Save</span>
                <input
                  type="number"
                  value={draft.savingThrows?.[ab.key] ?? ''}
                  placeholder="-"
                  onChange={(e) => {
                    const val = parseOptionalInt(e.target.value);
                    const nextSaves = { ...(draft.savingThrows ?? {}) };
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
      )}

      {/* Skills, Defenses, Languages */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <label className="flex flex-col gap-1 text-zinc-400">
          Skills (e.g. perception: 9, stealth: 7)
          <input
            type="text"
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Languages (comma-separated)
          <input
            type="text"
            value={langText}
            onChange={(e) => setLangText(e.target.value)}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Damage Vulnerabilities
          <input
            type="text"
            value={vulnText}
            onChange={(e) => setVulnText(e.target.value)}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Damage Resistances
          <input
            type="text"
            value={resText}
            onChange={(e) => setResText(e.target.value)}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Damage Immunities
          <input
            type="text"
            value={immText}
            onChange={(e) => setImmText(e.target.value)}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Condition Immunities
          <input
            type="text"
            value={condImmText}
            onChange={(e) => setCondImmText(e.target.value)}
            className="rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-zinc-100"
          />
        </label>
      </div>

      {/* DM-Configurable Companion Rules */}
      <div className="rounded-xl bg-black/45 border border-violet-400/25 p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
        <div className="col-span-2 sm:col-span-3 font-display font-bold uppercase text-[11px] text-violet-200">
          DM-Configurable Companion Mechanics (Independent from Melly)
        </div>
        <label className="flex flex-col gap-1 text-zinc-400">
          Command Action
          <input
            type="text"
            value={ctrl.commandAction ?? ''}
            placeholder="Unspecified"
            onChange={(e) =>
              setDraft({
                ...draft,
                controlRules: { ...ctrl, commandAction: e.target.value.trim() || null },
              })
            }
            className="rounded bg-black/60 border border-zinc-700 px-2 py-1 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Initiative Rule
          <input
            type="text"
            value={ctrl.initiativeRule ?? ''}
            placeholder="Unspecified"
            onChange={(e) =>
              setDraft({
                ...draft,
                controlRules: { ...ctrl, initiativeRule: e.target.value.trim() || null },
              })
            }
            className="rounded bg-black/60 border border-zinc-700 px-2 py-1 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Recovery / Rest Rule
          <input
            type="text"
            value={ctrl.recoveryRule ?? ''}
            placeholder="Unspecified"
            onChange={(e) =>
              setDraft({
                ...draft,
                controlRules: { ...ctrl, recoveryRule: e.target.value.trim() || null },
              })
            }
            className="rounded bg-black/60 border border-zinc-700 px-2 py-1 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Summon / Call Action
          <input
            type="text"
            value={ctrl.summonAction ?? ''}
            placeholder="Unspecified"
            onChange={(e) =>
              setDraft({
                ...draft,
                controlRules: { ...ctrl, summonAction: e.target.value.trim() || null },
              })
            }
            className="rounded bg-black/60 border border-zinc-700 px-2 py-1 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Duration
          <input
            type="text"
            value={ctrl.duration ?? ''}
            placeholder="Unspecified"
            onChange={(e) =>
              setDraft({
                ...draft,
                controlRules: { ...ctrl, duration: e.target.value.trim() || null },
              })
            }
            className="rounded bg-black/60 border border-zinc-700 px-2 py-1 text-zinc-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-zinc-400">
          Scaling Rule
          <input
            type="text"
            value={ctrl.scaling ?? ''}
            placeholder="Unspecified"
            onChange={(e) =>
              setDraft({
                ...draft,
                controlRules: { ...ctrl, scaling: e.target.value.trim() || null },
              })
            }
            className="rounded bg-black/60 border border-zinc-700 px-2 py-1 text-zinc-100"
          />
        </label>
      </div>

      {/* Traits */}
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
        {(draft.traits ?? []).map((tr, idx) => (
          <div key={tr.id} className="rounded-lg bg-black/45 border border-zinc-800 p-2.5 flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={tr.name}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    traits: (draft.traits ?? []).map((t, i) =>
                      i === idx ? { ...t, name: e.target.value } : t,
                    ),
                  })
                }
                className="flex-1 rounded bg-black/60 border border-zinc-700 px-2 py-1 text-xs text-amber-100"
              />
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    traits: (draft.traits ?? []).filter((_, i) => i !== idx),
                  })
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
                  traits: (draft.traits ?? []).map((t, i) =>
                    i === idx ? { ...t, text: e.target.value } : t,
                  ),
                })
              }
              className="rounded bg-black/60 border border-zinc-700 px-2 py-1 text-xs text-zinc-200"
            />
          </div>
        ))}
      </div>

      {/* Actions / Bonus Actions / Reactions */}
      {actionGroups.map(({ field, label }) => (
        <div key={field} className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-display font-bold uppercase text-emerald-200">{label}</span>
            <button
              type="button"
              onClick={() => addAction(field)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px]"
            >
              <Plus className="w-3 h-3" /> Add {label.slice(0, -1)}
            </button>
          </div>
          {(draft[field] ?? []).map((act, idx) => (
            <div key={act.id} className="rounded-lg bg-black/45 border border-zinc-800 p-2.5 flex flex-col gap-1.5">
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5">
                <input
                  type="text"
                  value={act.name}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      [field]: (draft[field] ?? []).map((a, i) =>
                        i === idx ? { ...a, name: e.target.value } : a,
                      ),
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
                      [field]: (draft[field] ?? []).map((a, i) =>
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
                      [field]: (draft[field] ?? []).map((a, i) =>
                        i === idx ? { ...a, damageFormula: e.target.value.trim() || null } : a,
                      ),
                    })
                  }
                  placeholder="Dice (2d12+6)"
                  className="col-span-1 sm:col-span-3 rounded bg-black/60 border border-zinc-700 px-2 py-1 text-xs font-mono-num text-rose-200"
                />
                <input
                  type="text"
                  value={act.damageType ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      [field]: (draft[field] ?? []).map((a, i) =>
                        i === idx ? { ...a, damageType: e.target.value.trim() || null } : a,
                      ),
                    })
                  }
                  placeholder="Type"
                  className="col-span-1 sm:col-span-2 rounded bg-black/60 border border-zinc-700 px-2 py-1 text-xs text-zinc-200"
                />
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      [field]: (draft[field] ?? []).filter((_, i) => i !== idx),
                    })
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
                    [field]: (draft[field] ?? []).map((a, i) =>
                      i === idx ? { ...a, text: e.target.value } : a,
                    ),
                  })
                }
                className="rounded bg-black/60 border border-zinc-700 px-2 py-1 text-xs text-zinc-200"
              />
            </div>
          ))}
        </div>
      ))}
    </form>
  );
}
