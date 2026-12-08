import React, { useState } from 'react';
import {
  Dog,
  Flame,
  HeartPulse,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AlternativeForm,
  CharacterSheet,
  ClassAllocation,
  CompanionCreature,
  CompanionKind,
  ComputedCharacter,
  FormKind,
} from '../../types/codex';
import { OrnateCard } from '../FantasyArt';

interface CompanionsFormsPanelProps {
  sheet: CharacterSheet;
  computed: ComputedCharacter;
  onUpdateSheet: (
    updater: (prev: CharacterSheet) => CharacterSheet,
    summary: string,
    immediate?: boolean,
  ) => void;
}

export function CompanionsFormsPanel({
  sheet,
  computed,
  onUpdateSheet,
}: CompanionsFormsPanelProps) {
  // Multiclass form
  const [clsName, setClsName] = useState('');
  const [clsSub, setClsSub] = useState('');
  const [clsLevel, setClsLevel] = useState('1');
  const [clsHitDie, setClsHitDie] = useState('d8');

  // Companion form
  const [showAddComp, setShowAddComp] = useState(false);
  const [compName, setCompName] = useState('');
  const [compKind, setCompKind] = useState<CompanionKind>('familiar');
  const [compType, setCompType] = useState('Owl / Spirit');
  const [compAc, setCompAc] = useState('11');
  const [compHp, setCompHp] = useState('7');
  const [compSpeed, setCompSpeed] = useState('fly 60 ft');
  const [compAtk, setCompAtk] = useState('');

  // Form / Transformation
  const [showAddForm, setShowAddForm] = useState(false);
  const [formName, setFormName] = useState('');
  const [formKind, setFormKind] = useState<FormKind>('wildshape');
  const [formAc, setFormAc] = useState('14');
  const [formHp, setFormHp] = useState('37');
  const [formSpeed, setFormSpeed] = useState('50 ft');
  const [formStr, setFormStr] = useState('17');
  const [formDex, setFormDex] = useState('15');
  const [formCon, setFormCon] = useState('15');
  const [formNotes, setFormNotes] = useState('');

  function handleAddClass(e: React.FormEvent) {
    e.preventDefault();
    if (!clsName.trim()) return;
    const entry: ClassAllocation = {
      id: crypto.randomUUID(),
      name: clsName.trim(),
      subclass: clsSub.trim(),
      level: Math.max(1, Math.min(20, Math.trunc(Number(clsLevel) || 1))),
      hitDie: clsHitDie,
    };
    onUpdateSheet((prev) => {
      const nextClasses = [...prev.identity.classes, entry];
      const totalLvl = nextClasses.reduce((s, c) => s + c.level, 0);
      return {
        ...prev,
        identity: {
          ...prev.identity,
          classes: nextClasses,
          level: Math.max(1, Math.min(20, totalLvl)),
          classSummary: nextClasses.map((c) => `${c.name} ${c.level}`).join(' / '),
        },
      };
    }, `Added class ${entry.name} ${entry.level}`, true);
    setClsName('');
    setClsSub('');
  }

  function handleAddCompanion(e: React.FormEvent) {
    e.preventDefault();
    if (!compName.trim()) return;
    const hp = Math.max(1, Math.trunc(Number(compHp) || 10));
    const entry: CompanionCreature = {
      id: crypto.randomUUID(),
      name: compName.trim(),
      kind: compKind,
      creatureType: compType.trim() || 'Companion',
      ac: Math.max(1, Math.trunc(Number(compAc) || 10)),
      hpCurrent: hp,
      hpMax: hp,
      speed: compSpeed.trim() || '30 ft',
      attackSummary: compAtk.trim(),
      notes: '',
      active: true,
    };
    onUpdateSheet(
      (prev) => ({ ...prev, companions: [...prev.companions, entry] }),
      `Summoned/added companion: ${entry.name}`,
      true,
    );
    setCompName('');
    setCompAtk('');
    setShowAddComp(false);
  }

  function handleAddForm(e: React.FormEvent) {
    e.preventDefault();
    if (!formName.trim()) return;
    const hp = Math.max(1, Math.trunc(Number(formHp) || 20));
    const parseOpt = (v: string) => (v.trim() === '' ? null : Math.trunc(Number(v)));
    const entry: AlternativeForm = {
      id: crypto.randomUUID(),
      name: formName.trim(),
      kind: formKind,
      ac: parseOpt(formAc),
      hpCurrent: hp,
      hpMax: hp,
      speed: formSpeed.trim() || '30 ft',
      strOverride: parseOpt(formStr),
      dexOverride: parseOpt(formDex),
      conOverride: parseOpt(formCon),
      notes: formNotes.trim(),
    };
    onUpdateSheet(
      (prev) => ({ ...prev, forms: [...prev.forms, entry] }),
      `Added alternative form: ${entry.name}`,
      true,
    );
    setFormName('');
    setFormNotes('');
    setShowAddForm(false);
  }

  return (
    <div className="flex flex-col gap-4">
      {/* ALTERNATIVE FORMS & TRANSFORMATIONS */}
      <OrnateCard className="p-4" glow="violet">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-violet-200 flex items-center gap-2">
              <Flame className="w-4 h-4 text-violet-300" />
              Transformations &amp; Alternative Forms ({sheet.forms.length})
            </h3>
            <p className="text-[11px] text-zinc-400">
              Wild Shape, Lycanthropy, Primordial Aspect, or Polymorph—activating a form applies its
              AC and physical stats live!
            </p>
          </div>
          <div className="flex items-center gap-2">
            {sheet.activeFormId && (
              <button
                type="button"
                onClick={() =>
                  onUpdateSheet(
                    (prev) => ({ ...prev, activeFormId: null }),
                    'Reverted to true form',
                    true,
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/25 border border-emerald-400/50 text-emerald-200 text-xs font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Revert Form
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600/25 hover:bg-violet-600/40 border border-violet-400/45 text-violet-100 text-xs font-semibold transition"
            >
              <Plus className="w-3.5 h-3.5" /> Add Form
            </button>
          </div>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleAddForm}
            className="grid grid-cols-2 sm:grid-cols-12 gap-2 mb-4 p-3.5 rounded-xl bg-black/50 border border-violet-400/25"
          >
            <input
              type="text"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="Form name (e.g. Dire Wolf, Primordial Avatar)"
              className="col-span-2 sm:col-span-5 rounded-lg bg-black/60 border border-violet-400/25 px-2.5 py-1.5 text-xs text-amber-100"
            />
            <select
              value={formKind}
              onChange={(e) => setFormKind(e.target.value as FormKind)}
              className="col-span-1 sm:col-span-3 rounded-lg bg-black/75 border border-violet-400/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="wildshape">Wild Shape</option>
              <option value="transformation">Transformation</option>
              <option value="lycanthropy">Lycanthropy</option>
              <option value="primordial">Primordial Form</option>
              <option value="disguise">Disguise</option>
            </select>
            <input
              type="number"
              value={formAc}
              onChange={(e) => setFormAc(e.target.value)}
              placeholder="AC"
              className="col-span-1 sm:col-span-2 rounded-lg bg-black/60 border border-violet-400/25 px-2 py-1.5 text-xs font-mono-num text-amber-100"
            />
            <input
              type="number"
              value={formHp}
              onChange={(e) => setFormHp(e.target.value)}
              placeholder="Form HP"
              className="col-span-1 sm:col-span-2 rounded-lg bg-black/60 border border-violet-400/25 px-2 py-1.5 text-xs font-mono-num text-emerald-200"
            />
            <input
              type="text"
              value={formSpeed}
              onChange={(e) => setFormSpeed(e.target.value)}
              placeholder="Speed"
              className="col-span-1 sm:col-span-3 rounded-lg bg-black/60 border border-violet-400/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="number"
              value={formStr}
              onChange={(e) => setFormStr(e.target.value)}
              placeholder="STR"
              className="col-span-1 sm:col-span-2 rounded-lg bg-black/60 border border-violet-400/25 px-2 py-1.5 text-xs font-mono-num text-zinc-100"
            />
            <input
              type="number"
              value={formDex}
              onChange={(e) => setFormDex(e.target.value)}
              placeholder="DEX"
              className="col-span-1 sm:col-span-2 rounded-lg bg-black/60 border border-violet-400/25 px-2 py-1.5 text-xs font-mono-num text-zinc-100"
            />
            <input
              type="number"
              value={formCon}
              onChange={(e) => setFormCon(e.target.value)}
              placeholder="CON"
              className="col-span-1 sm:col-span-2 rounded-lg bg-black/60 border border-violet-400/25 px-2 py-1.5 text-xs font-mono-num text-zinc-100"
            />
            <input
              type="text"
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              placeholder="Traits, senses, bite/claw attacks..."
              className="col-span-2 sm:col-span-10 rounded-lg bg-black/60 border border-violet-400/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <button
              type="submit"
              className="col-span-2 sm:col-span-2 rounded-lg bg-violet-500 text-white text-xs font-bold py-1.5"
            >
              Save Form
            </button>
          </form>
        )}

        {sheet.forms.length === 0 ? (
          <p className="text-xs text-zinc-500 py-2">
            No transformations or alternative forms saved yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {sheet.forms.map((form) => {
              const isActive = sheet.activeFormId === form.id;
              return (
                <div
                  key={form.id}
                  className={`rounded-xl p-3.5 border transition flex flex-col gap-2 ${
                    isActive
                      ? 'bg-violet-950/40 border-violet-400 shadow-[0_0_18px_rgba(139,92,246,0.25)]'
                      : 'bg-black/40 border-amber-500/15'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-amber-100">{form.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200 text-[10px] uppercase">
                          {form.kind}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5 font-mono-num">
                        AC {form.ac ?? 'Base'} • Speed {form.speed} • STR {form.strOverride ?? '-'} /
                        DEX {form.dexOverride ?? '-'} / CON {form.conOverride ?? '-'}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSheet(
                            (prev) => ({
                              ...prev,
                              activeFormId: isActive ? null : form.id,
                            }),
                            isActive ? `Reverted from ${form.name}` : `Transformed into ${form.name}`,
                            true,
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                          isActive
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                            : 'bg-violet-600/25 hover:bg-violet-600/45 border-violet-400/45 text-violet-100'
                        }`}
                      >
                        {isActive ? 'Active (Revert)' : 'Transform'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSheet(
                            (prev) => ({
                              ...prev,
                              activeFormId: prev.activeFormId === form.id ? null : prev.activeFormId,
                              forms: prev.forms.filter((f) => f.id !== form.id),
                            }),
                            `Deleted form ${form.name}`,
                            true,
                          )
                        }
                        className="p-1 text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Form HP controls */}
                  <div className="flex items-center justify-between bg-black/45 rounded-lg px-2.5 py-1.5 text-xs">
                    <span className="text-emerald-300 flex items-center gap-1">
                      <HeartPulse className="w-3.5 h-3.5" /> Form HP
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSheet(
                            (prev) => ({
                              ...prev,
                              forms: prev.forms.map((f) =>
                                f.id === form.id
                                  ? { ...f, hpCurrent: Math.max(0, f.hpCurrent - 1) }
                                  : f,
                              ),
                            }),
                            `Damaged ${form.name}`,
                          )
                        }
                        className="p-1 rounded bg-zinc-900 border border-zinc-700 text-zinc-300"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-mono-num font-bold text-amber-100">
                        {form.hpCurrent} / {form.hpMax}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSheet(
                            (prev) => ({
                              ...prev,
                              forms: prev.forms.map((f) =>
                                f.id === form.id
                                  ? { ...f, hpCurrent: Math.min(f.hpMax, f.hpCurrent + 1) }
                                  : f,
                              ),
                            }),
                            `Healed ${form.name}`,
                          )
                        }
                        className="p-1 rounded bg-zinc-900 border border-zinc-700 text-zinc-300"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {form.notes && <p className="text-xs text-zinc-400">{form.notes}</p>}
                </div>
              );
            })}
          </div>
        )}
      </OrnateCard>

      {/* FAMILIARS, COMPANIONS, SUMMONS & UNDEAD */}
      <OrnateCard className="p-4" glow="emerald">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-2">
              <Dog className="w-4 h-4" />
              Familiars, Companions, Summons &amp; Undead ({sheet.companions.length})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowAddComp((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/45 text-emerald-200 text-xs font-semibold transition"
          >
            <Plus className="w-3.5 h-3.5" /> Add Creature
          </button>
        </div>

        {showAddComp && (
          <form
            onSubmit={handleAddCompanion}
            className="grid grid-cols-2 sm:grid-cols-12 gap-2 mb-4 p-3.5 rounded-xl bg-black/50 border border-emerald-500/25"
          >
            <input
              type="text"
              value={compName}
              onChange={(e) => setCompName(e.target.value)}
              placeholder="Creature name (e.g. Pip, Risen Guard)"
              className="col-span-2 sm:col-span-4 rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-xs text-amber-100"
            />
            <select
              value={compKind}
              onChange={(e) => setCompKind(e.target.value as CompanionKind)}
              className="col-span-1 sm:col-span-3 rounded-lg bg-black/75 border border-emerald-500/25 px-2 py-1.5 text-xs text-zinc-100"
            >
              <option value="familiar">Familiar</option>
              <option value="companion">Companion</option>
              <option value="summon">Summon</option>
              <option value="undead">Undead Thrall</option>
              <option value="mount">Mount</option>
            </select>
            <input
              type="text"
              value={compType}
              onChange={(e) => setCompType(e.target.value)}
              placeholder="Type (e.g. Fey Owl)"
              className="col-span-1 sm:col-span-3 rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="number"
              value={compAc}
              onChange={(e) => setCompAc(e.target.value)}
              placeholder="AC"
              className="col-span-1 sm:col-span-1 rounded-lg bg-black/60 border border-emerald-500/25 px-2 py-1.5 text-xs font-mono-num text-amber-100"
            />
            <input
              type="number"
              value={compHp}
              onChange={(e) => setCompHp(e.target.value)}
              placeholder="HP"
              className="col-span-1 sm:col-span-1 rounded-lg bg-black/60 border border-emerald-500/25 px-2 py-1.5 text-xs font-mono-num text-emerald-200"
            />
            <input
              type="text"
              value={compSpeed}
              onChange={(e) => setCompSpeed(e.target.value)}
              placeholder="Speed"
              className="col-span-1 sm:col-span-3 rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <input
              type="text"
              value={compAtk}
              onChange={(e) => setCompAtk(e.target.value)}
              placeholder="Attacks / Traits (e.g. Flyby, +4 Slam 1d6+2)"
              className="col-span-2 sm:col-span-7 rounded-lg bg-black/60 border border-emerald-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
            />
            <button
              type="submit"
              className="col-span-2 sm:col-span-2 rounded-lg bg-emerald-500 text-black text-xs font-bold py-1.5"
            >
              Add Creature
            </button>
          </form>
        )}

        {sheet.companions.length === 0 ? (
          <p className="text-xs text-zinc-500 py-2">
            No familiars, pets, summons, or undead companions attached yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {sheet.companions.map((comp) => (
              <div
                key={comp.id}
                className="rounded-xl bg-black/45 border border-emerald-500/20 p-3 flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-amber-100">{comp.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[10px] uppercase">
                        {comp.kind}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {comp.creatureType} • <Shield className="w-3 h-3 inline text-amber-300" /> AC{' '}
                      {comp.ac} • {comp.speed}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSheet(
                        (prev) => ({
                          ...prev,
                          companions: prev.companions.filter((c) => c.id !== comp.id),
                        }),
                        `Dismissed ${comp.name}`,
                        true,
                      )
                    }
                    className="p-1 text-zinc-500 hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {comp.attackSummary && (
                  <p className="text-xs text-zinc-300">{comp.attackSummary}</p>
                )}

                <div className="flex items-center justify-between bg-black/45 rounded-lg px-2.5 py-1.5 text-xs">
                  <span className="text-emerald-300">HP</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSheet(
                          (prev) => ({
                            ...prev,
                            companions: prev.companions.map((c) =>
                              c.id === comp.id
                                ? { ...c, hpCurrent: Math.max(0, c.hpCurrent - 1) }
                                : c,
                            ),
                          }),
                          `Adjusted ${comp.name} HP`,
                        )
                      }
                      className="p-1 rounded bg-zinc-900 border border-zinc-700 text-zinc-300"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono-num font-bold text-amber-100">
                      {comp.hpCurrent} / {comp.hpMax}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSheet(
                          (prev) => ({
                            ...prev,
                            companions: prev.companions.map((c) =>
                              c.id === comp.id
                                ? { ...c, hpCurrent: Math.min(c.hpMax, c.hpCurrent + 1) }
                                : c,
                            ),
                          }),
                          `Healed ${comp.name}`,
                        )
                      }
                      className="p-1 rounded bg-zinc-900 border border-zinc-700 text-zinc-300"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </OrnateCard>

      {/* MULTICLASSING & PROGRESSION */}
      <OrnateCard className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-200 flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-300" />
              Multiclassing &amp; Progression (Total Level {computed.effectiveLevel})
            </h3>
            <p className="text-[11px] text-zinc-400">
              Add multiple classes to auto-calculate total character level &amp; proficiency bonus.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 text-zinc-300">
              <input
                type="checkbox"
                checked={sheet.identity.milestoneMode}
                onChange={(e) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      identity: { ...prev.identity, milestoneMode: e.target.checked },
                    }),
                    'Toggled Milestone/XP progression',
                    true,
                  )
                }
              />
              Milestone Mode
            </label>
            {!sheet.identity.milestoneMode && (
              <input
                type="number"
                min={0}
                value={sheet.identity.experience}
                onChange={(e) =>
                  onUpdateSheet(
                    (prev) => ({
                      ...prev,
                      identity: {
                        ...prev.identity,
                        experience: Math.max(0, Math.trunc(Number(e.target.value) || 0)),
                      },
                    }),
                    'Updated experience points',
                  )
                }
                placeholder="XP"
                className="w-24 rounded bg-black/50 border border-amber-500/25 px-2 py-1 font-mono-num text-amber-100"
              />
            )}
          </div>
        </div>

        <form onSubmit={handleAddClass} className="grid grid-cols-1 sm:grid-cols-12 gap-2 mb-3">
          <input
            type="text"
            value={clsName}
            onChange={(e) => setClsName(e.target.value)}
            placeholder="Class (e.g. Warlock, Paladin)"
            className="sm:col-span-4 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-amber-100"
          />
          <input
            type="text"
            value={clsSub}
            onChange={(e) => setClsSub(e.target.value)}
            placeholder="Subclass (optional)"
            className="sm:col-span-4 rounded-lg bg-black/60 border border-amber-500/25 px-2.5 py-1.5 text-xs text-zinc-100"
          />
          <input
            type="number"
            min={1}
            max={20}
            value={clsLevel}
            onChange={(e) => setClsLevel(e.target.value)}
            className="sm:col-span-1 rounded-lg bg-black/60 border border-amber-500/25 px-2 py-1.5 text-xs font-mono-num text-amber-100"
          />
          <select
            value={clsHitDie}
            onChange={(e) => setClsHitDie(e.target.value)}
            className="sm:col-span-1 rounded-lg bg-black/75 border border-amber-500/25 px-1.5 py-1.5 text-xs text-zinc-100"
          >
            <option value="d6">d6</option>
            <option value="d8">d8</option>
            <option value="d10">d10</option>
            <option value="d12">d12</option>
          </select>
          <button
            type="submit"
            className="sm:col-span-2 rounded-lg bg-amber-500 text-black text-xs font-bold py-1.5"
          >
            Add Class
          </button>
        </form>

        {sheet.identity.classes.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {sheet.identity.classes.map((cls) => (
              <div
                key={cls.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/45 border border-amber-500/25 text-xs"
              >
                <span className="font-semibold text-amber-100">
                  {cls.name} {cls.level}
                </span>
                {cls.subclass && <span className="text-zinc-400">({cls.subclass})</span>}
                <span className="text-[10px] font-mono-num text-emerald-300">{cls.hitDie}</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSheet((prev) => {
                      const nextClasses = prev.identity.classes.filter((c) => c.id !== cls.id);
                      const sum = nextClasses.reduce((s, c) => s + c.level, 0);
                      return {
                        ...prev,
                        identity: {
                          ...prev.identity,
                          classes: nextClasses,
                          level: sum > 0 ? sum : prev.identity.level,
                          classSummary:
                            nextClasses.length > 0
                              ? nextClasses.map((c) => `${c.name} ${c.level}`).join(' / ')
                              : prev.identity.classSummary,
                        },
                      };
                    }, `Removed class ${cls.name}`, true)
                  }
                  className="text-zinc-500 hover:text-rose-400"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </OrnateCard>

      <span className="hidden">
        <Sparkles />
      </span>
    </div>
  );
}
