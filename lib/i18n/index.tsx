"use client"

/**
 * Minimal i18n for the console (RRAP-01-005): English, French, Spanish.
 *
 * The active language comes from the signed-in user's profile (set by
 * AuthProvider); before sign-in it is the last language chosen on this
 * browser, else the browser language. The three languages hold the same keys (checked by
 * scripts/check-texts.mjs); only the one in use is downloaded.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useLayoutEffect } from "react"
import type { MessageKey } from "./en"

export { signLabel, humanizeSign, subtypeText } from "./extra/traffic-signs"

export type Lang = "en" | "fr" | "es"
export const LANGS: Lang[] = ["en", "fr", "es"]

// One file per language (./dict), and only the one in use is downloaded: the three together weigh more
// than all the code of a page. Each is merged from the core texts and the per-area files of ./extra.
const LOAD: Record<Lang, () => Promise<{ default: Record<string, string> }>> = {
  en: () => import("./dict/en"),
  fr: () => import("./dict/fr"),
  es: () => import("./dict/es"),
}
const DICTS: Partial<Record<Lang, Record<string, string>>> = {}

/** The texts of a language, downloaded the first time (again on the next call when the network failed). */
export async function loadLang(lang: Lang): Promise<void> {
  if (!DICTS[lang]) DICTS[lang] = (await LOAD[lang]()).default
}

const STORAGE_KEY = "rr_lang"

type Vars = Record<string, string | number>

export function translate(lang: Lang, key: MessageKey | string, vars?: Vars): string {
  let text = DICTS[lang]?.[key] ?? DICTS.en?.[key] ?? key
  if (vars) {
    for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, String(v))
  }
  return text
}

interface I18nCtx {
  lang: Lang
  /** Resolves once the texts of that language are shown. */
  setLang: (lang: Lang) => Promise<void>
  t: (key: MessageKey | string, vars?: Vars) => string
  /** Locale for dates/numbers (toLocaleString etc.). */
  locale: string
}

const Ctx = createContext<I18nCtx | null>(null)

// Runs before the browser paints (a plain effect on the server, where there is nothing to paint).
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect

function initialLang(): Lang {
  try {
    const stored = localStorage.getItem(STORAGE_KEY) as Lang | null
    if (stored && LANGS.includes(stored)) return stored
  } catch { /* storage unavailable */ }
  const nav = typeof navigator !== "undefined" ? navigator.language.slice(0, 2) : "en"
  return (LANGS as string[]).includes(nav) ? (nav as Lang) : "en"
}

// The texts start downloading as soon as this file runs, beside the rest of the page's code.
if (typeof window !== "undefined") void loadLang(initialLang()).catch(() => {})

export function I18nProvider({ children }: { children: React.ReactNode }) {
  // null until the texts of the user's language are there: nothing is drawn before them, so the page
  // never shows another language (or text keys) for an instant.
  const [lang, setLangState] = useState<Lang | null>(null)
  const wanted = useRef<Lang | null>(null)

  const show = useCallback(async (next: Lang) => {
    wanted.current = next
    for (let attempt = 0; !DICTS[next] && attempt < 4; attempt++) {
      if (attempt) await new Promise((done) => setTimeout(done, 800 * attempt))
      await loadLang(next).catch(() => {})
    }
    if (wanted.current !== next) return                     // another language was asked for meanwhile
    document.documentElement.lang = next
    setLangState(next)
  }, [])

  useBeforePaint(() => {
    const first = initialLang()
    if (DICTS[first]) { document.documentElement.lang = first; wanted.current = first; setLangState(first) }     // already there: before the first paint
    else void show(first)
  }, [show])

  const setLang = useCallback((next: Lang) => {
    try { localStorage.setItem(STORAGE_KEY, next) } catch { /* ignore */ }
    return show(next)
  }, [show])

  const shown: Lang = lang ?? "en"
  const value = useMemo<I18nCtx>(() => ({
    lang: shown,
    setLang,
    t: (key, vars) => translate(shown, key, vars),
    locale: shown === "fr" ? "fr-FR" : shown === "es" ? "es-ES" : "en-GB",
  }), [shown, setLang])

  return <Ctx.Provider value={value}>{lang ? children : null}</Ctx.Provider>
}

export function useI18n(): I18nCtx {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>")
  return ctx
}

/** Shorthand: const t = useT(); t("nav.dashboard") */
export function useT() {
  return useI18n().t
}
