'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  getStoredLanguage,
  normalizeLanguage,
  setCurrentLanguage,
  translate,
  type Language,
} from './core';

interface I18nValue {
  lang: Language;
  isAmharic: boolean;
  setLang: (language: Language) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nValue>({
  lang: 'en',
  isAmharic: false,
  setLang: () => undefined,
  t: (key, vars) => translate('en', key, vars),
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>('en');

  useEffect(() => {
    const stored = getStoredLanguage();
    setCurrentLanguage(stored);
    setLangState(stored);
  }, []);

  const setLang = useCallback((next: Language) => {
    const normalized = normalizeLanguage(next);
    setCurrentLanguage(normalized);
    setLangState(normalized);
  }, []);

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      isAmharic: lang === 'am',
      setLang,
      t: (key, vars) => translate(lang, key, vars),
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}

export * from './core';
