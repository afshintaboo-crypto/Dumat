import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { translateShortField, type Language } from './dndTerms';
import { UI_TEXT, interpolate, type UiKey } from './ui';
import type { CompendiumEntry } from '../types/compendium';

const LANG_STORAGE_KEY = 'dumat_codex_lang';

type FaMap = Record<string, { n: string; d?: string }>;

interface I18nContextValue {
  lang: Language;
  isFa: boolean;
  setLang: (next: Language) => void;
  t: (key: UiKey, vars?: Record<string, string | number>) => string;
  compendiumFaLoaded: boolean;
  trCompendium: (entry: CompendiumEntry) => { name: string; summary: string };
  trCompendiumNameByText: (name: string) => { n: string; d?: string } | null;
  trEntry: (
    sheetFa: FaMap | undefined,
    key: string,
    fallbackName: string,
    fallbackDesc?: string,
    fallbackNameLookup?: string,
  ) => { name: string; desc: string };
}

const I18nContext = createContext<I18nContextValue | null>(null);

let cachedCompendiumFa: FaMap | null = null;
let cachedByLowerName: Map<string, { n: string; d?: string }> | null = null;

async function loadFaCompendium(): Promise<{
  byId: FaMap;
  byName: Map<string, { n: string; d?: string }>;
}> {
  if (cachedCompendiumFa && cachedByLowerName) {
    return { byId: cachedCompendiumFa, byName: cachedByLowerName };
  }
  try {
    const mod = await import('./faCompendium.json');
    const raw = (mod.default ?? {}) as FaMap;
    cachedCompendiumFa = raw;
    const nameMap = new Map<string, { n: string; d?: string }>();
    // Also index by English slug-derived names and common lookup keys
    for (const [id, val] of Object.entries(raw)) {
      if (!val?.n) continue;
      // Extract readable English name from slug when possible (e.g. srd-spell-fireball -> fireball)
      const slug = id
        .replace(/^srd-(spell|item|weapon|armor|feat|race|class)-/, '')
        .replace(/^hb-(class|race|spell|weapon|armor|item|blessing|curse)-/, '')
        .replace(/-/g, ' ')
        .trim()
        .toLowerCase();
      if (slug && !nameMap.has(slug)) {
        nameMap.set(slug, val);
      }
    }
    cachedByLowerName = nameMap;
    return { byId: raw, byName: nameMap };
  } catch {
    return { byId: {}, byName: new Map() };
  }
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'fa' ? 'fa' : 'en';
    } catch {
      return 'en';
    }
  });

  const [compendiumFa, setCompendiumFa] = useState<FaMap>(() => cachedCompendiumFa ?? {});
  const [byLowerName, setByLowerName] = useState<Map<string, { n: string; d?: string }>>(
    () => cachedByLowerName ?? new Map(),
  );
  const [compendiumFaLoaded, setCompendiumFaLoaded] = useState(() => Boolean(cachedCompendiumFa));

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    if (lang !== 'fa' || compendiumFaLoaded) return;
    let active = true;
    void loadFaCompendium().then(({ byId, byName }) => {
      if (active) {
        setCompendiumFa(byId);
        setByLowerName(byName);
        setCompendiumFaLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, [lang, compendiumFaLoaded]);

  const t = useCallback(
    (key: UiKey, vars?: Record<string, string | number>) => {
      const dict = UI_TEXT[lang];
      const raw = dict[key] ?? UI_TEXT.en[key] ?? key;
      return interpolate(raw, vars);
    },
    [lang],
  );

  const trCompendiumNameByText = useCallback(
    (name: string) => {
      if (lang === 'en') return null;
      const clean = name
        .toLowerCase()
        .replace(/['’]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
      return byLowerName.get(clean) ?? null;
    },
    [lang, byLowerName],
  );

  const trCompendium = useCallback(
    (entry: CompendiumEntry): { name: string; summary: string } => {
      if (lang === 'en') return { name: entry.name, summary: entry.summary };
      const hit = compendiumFa[entry.id] ?? trCompendiumNameByText(entry.name);
      if (hit) {
        return {
          name: hit.n || entry.name,
          summary: hit.d || translateShortField(entry.summary, 'fa'),
        };
      }
      return {
        name: translateShortField(entry.name, 'fa'),
        summary: translateShortField(entry.summary, 'fa'),
      };
    },
    [lang, compendiumFa, trCompendiumNameByText],
  );

  const trEntry = useCallback(
    (
      sheetFa: FaMap | undefined,
      key: string,
      fallbackName: string,
      fallbackDesc = '',
      fallbackNameLookup?: string,
    ): { name: string; desc: string } => {
      if (lang === 'en') return { name: fallbackName, desc: fallbackDesc };
      const exact = sheetFa?.[key];
      if (exact) {
        return {
          name: exact.n || fallbackName,
          desc: exact.d !== undefined && exact.d !== '' ? exact.d : fallbackDesc,
        };
      }
      const byName = trCompendiumNameByText(fallbackNameLookup ?? fallbackName);
      if (byName) {
        return {
          name: byName.n || fallbackName,
          desc: fallbackDesc ? byName.d || translateShortField(fallbackDesc, 'fa') : '',
        };
      }
      return {
        name: translateShortField(fallbackName, 'fa'),
        desc: fallbackDesc ? translateShortField(fallbackDesc, 'fa') : '',
      };
    },
    [lang, trCompendiumNameByText],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      isFa: lang === 'fa',
      setLang,
      t,
      compendiumFaLoaded,
      trCompendium,
      trCompendiumNameByText,
      trEntry,
    }),
    [lang, setLang, t, compendiumFaLoaded, trCompendium, trCompendiumNameByText, trEntry],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
