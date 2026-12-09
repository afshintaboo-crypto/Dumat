import React, { useMemo, useState } from 'react';
import { CheckCircle2, FolderUp, ShieldAlert, Upload } from 'lucide-react';
import { mapCodexCharacterToSheet, type ImportCodexPackage } from '../engine/codexImporter';
import { useI18n } from '../i18n/I18nContext';
import { callCodex } from '../lib/supabase';

type ImportMode = 'merge_preserve_progress' | 'create_missing' | 'overwrite_all';

interface DmCodexImportCardProps {
  onImportComplete: () => Promise<void>;
  onClose: () => void;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error(`Could not read ${file.name}`));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error(`Failed reading ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export function DmCodexImportCard({ onImportComplete, onClose }: DmCodexImportCardProps) {
  const { isFa, t } = useI18n();
  const [pkg, setPkg] = useState<ImportCodexPackage | null>(null);
  const [fileMap, setFileMap] = useState<Map<string, File>>(new Map());
  const [mode, setMode] = useState<ImportMode>('merge_preserve_progress');
  const [importing, setImporting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<
    Array<{ codexId: string; name: string; status: string; id: string }> | null
  >(null);

  const mapped = useMemo(() => {
    if (!pkg || !Array.isArray(pkg.characters)) return [];
    return pkg.characters.map((c) => mapCodexCharacterToSheet(c));
  }, [pkg]);

  const allRequiredAssets = useMemo(() => {
    const paths = new Set<string>();
    for (const item of mapped) {
      for (const p of item.assetPaths) paths.add(p);
    }
    return Array.from(paths);
  }, [mapped]);

  const matchedAssets = useMemo(() => {
    const matched: Array<{ assetPath: string; file: File }> = [];
    for (const assetPath of allRequiredAssets) {
      const normalized = assetPath.replace(/^\/+/, '').toLowerCase();
      for (const [relPath, file] of fileMap.entries()) {
        if (relPath.toLowerCase().endsWith(normalized)) {
          matched.push({ assetPath, file });
          break;
        }
      }
    }
    return matched;
  }, [allRequiredAssets, fileMap]);

  async function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    setError(null);
    setResults(null);
    const nextMap = new Map<string, File>();
    let jsonFile: File | null = null;

    for (const f of files) {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      nextMap.set(rel.replace(/\\/g, '/'), f);
      if (f.name.toLowerCase() === 'dumat_character_index.json') {
        jsonFile = f;
      }
    }

    if (!jsonFile) {
      setError('Could not find dumat_character_index.json in the selected folder.');
      return;
    }

    try {
      const text = await jsonFile.text();
      const parsed = JSON.parse(text) as ImportCodexPackage;
      if (!parsed || !Array.isArray(parsed.characters)) {
        setError('dumat_character_index.json is missing the characters array.');
        return;
      }
      setPkg(parsed);
      setFileMap(nextMap);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON file.');
    }
  }

  async function handleRunImport() {
    if (mapped.length === 0) return;
    if (
      mode === 'overwrite_all' &&
      !window.confirm(
        'Overwrite All will replace existing HP, expended spell slots, and session notes on matching characters. Are you sure?',
      )
    ) {
      return;
    }

    setImporting(true);
    setError(null);
    setResults(null);

    try {
      for (let i = 0; i < matchedAssets.length; i++) {
        const { assetPath, file } = matchedAssets[i];
        setProgressText(`Uploading protected artwork (${i + 1}/${matchedAssets.length}): ${file.name}`);
        const base64Data = await fileToBase64(file);
        await callCodex(
          'dm.uploadAsset',
          {
            path: assetPath,
            contentType: file.type || 'image/webp',
            base64Data,
          },
          { useDmToken: true, useDeviceToken: false },
        );
      }

      setProgressText(`Importing ${mapped.length} characters into protected Codex database...`);
      const res = await callCodex<{
        results: Array<{ codexId: string; name: string; status: string; id: string }>;
      }>(
        'dm.importCodex',
        {
          mode,
          characters: mapped.map((m) => ({
            codexId: m.codexId,
            name: m.name,
            ruleset: m.ruleset,
            sheet: m.sheet,
            dmNotes: m.dmNotes,
          })),
        },
        { useDmToken: true, useDeviceToken: false },
      );

      setResults(res.results);
      setProgressText('');
      await onImportComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
      setProgressText('');
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="mt-3 rounded-xl bg-black/55 border border-violet-400/40 p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="font-display text-sm font-bold uppercase tracking-wider text-violet-200 flex items-center gap-2">
            <FolderUp className="w-4 h-4 text-amber-300" />
            {isFa
              ? 'ورود بسته کدکس DM (خصوصی و ایمن)'
              : 'DM Codex Package Importer (Private & Idempotent)'}
          </h4>
          <p className="text-[11px] text-zinc-400">
            {isFa
              ? 'پوشه استخراج‌شده Dumat_Codex_Complete_Import را انتخاب کنید تا شخصیت‌ها و تصاویر محرمانه مستقیماً در فضای محافظت‌شده Supabase ذخیره شوند.'
              : 'Select your extracted Dumat_Codex_Complete_Import folder to import all 7 characters and upload private WebP artwork directly into protected Supabase storage.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-zinc-400 hover:text-zinc-200"
        >
          {t('closeBtn')}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-violet-600/30 hover:bg-violet-600/45 border border-violet-400/50 text-violet-100 text-xs font-semibold cursor-pointer transition">
          <Upload className="w-3.5 h-3.5" />
          {isFa ? 'انتخاب پوشه بسته' : 'Choose Import Folder'}
          <input
            type="file"
            multiple
            webkitdirectory=""
            onChange={handleFilesSelected}
            className="hidden"
          />
        </label>

        {mapped.length > 0 && (
          <div className="text-xs text-emerald-200 flex flex-wrap items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {isFa ? 'آماده:' : 'Ready:'} <strong>{mapped.length}</strong>{' '}
              {isFa ? 'شخصیت' : 'characters'} •{' '}
              <strong>
                {mapped.reduce((sum, m) => sum + (m.sheet.summons?.length ?? 0), 0)}
              </strong>{' '}
              {isFa ? 'احضارشده' : 'summons'} •{' '}
              <strong>
                {matchedAssets.length}/{allRequiredAssets.length}
              </strong>{' '}
              {isFa ? 'تصویر تطبیق‌یافته' : 'artwork files matched'}
            </span>
          </div>
        )}
      </div>

      {mapped.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/10">
          <label className="flex flex-col gap-1 text-xs text-zinc-300">
            {isFa ? 'نحوه برخورد با شخصیت‌های موجود' : 'Existing Character Handling'}
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as ImportMode)}
              className="rounded-lg bg-black/75 border border-amber-500/30 px-2.5 py-1.5 text-xs text-amber-100"
            >
              <option value="merge_preserve_progress">
                {isFa
                  ? 'افزودن موارد جدید و حفظ پیشرفت زنده بازی (توصیه‌شده)'
                  : 'Add missing & update stats while preserving live HP/slots/notes (Recommended)'}
              </option>
              <option value="create_missing">
                {isFa
                  ? 'فقط ساخت شخصیت‌های جدید (رد کردن موجودها)'
                  : 'Create missing characters only (skip existing)'}
              </option>
              <option value="overwrite_all">
                {isFa
                  ? 'بازنویسی کامل شخصیت‌های موجود'
                  : 'Overwrite existing characters completely'}
              </option>
            </select>
          </label>

          <button
            type="button"
            disabled={importing}
            onClick={handleRunImport}
            className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs transition disabled:opacity-50"
          >
            {importing
              ? isFa
                ? 'در حال ورود...'
                : 'Importing...'
              : isFa
                ? 'اجرای ورود محافظت‌شده'
                : 'Run Protected Import'}
          </button>
        </div>
      )}

      {progressText && (
        <div className="text-xs text-amber-200 font-mono-num animate-pulse">{progressText}</div>
      )}

      {error && (
        <div className="rounded-lg bg-rose-950/50 border border-rose-500/45 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {results && (
        <div className="rounded-lg bg-emerald-950/35 border border-emerald-400/40 p-3 text-xs text-emerald-100 flex flex-wrap gap-2">
          {results.map((r) => (
            <span
              key={r.id}
              className="px-2 py-1 rounded bg-black/45 border border-emerald-400/30"
            >
              {r.name}: <strong className="uppercase">{r.status}</strong>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
