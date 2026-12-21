"use client"

/**
 * The legal texts of the mobile app, open to anyone (the link to give to an application store).
 * On the left the three texts with their sections; a section is one click away, also from another
 * text. On a phone the same list opens from the button of the header.
 */
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ChevronDown, FileX2, List, Loader2 } from "lucide-react"
import { BrandLockup } from "@/components/brand"
import { LanguageSelect } from "@/components/language-select"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useI18n } from "@/lib/i18n"
import { getLegalDocument, LEGAL_KINDS, type LegalDocument, type LegalKind, type LegalLang } from "@/lib/legal-api"
import { cn } from "@/lib/utils"

type Docs = Partial<Record<LegalKind, LegalDocument>>
interface Section { id: string; no: string | null; label: string }

/** "ARTICLE 3 – ACCEPTATION DES CONDITIONS" → article-3, "3", "Acceptation des conditions". */
function section(heading: string, i: number): Section {
  const m = heading.match(/^article\s+(\d+)\s*[–-]\s*(.+)$/i)
  const name = m ? m[2] : heading
  const low = name === name.toUpperCase() ? name.charAt(0) + name.slice(1).toLowerCase() : name
  return {
    id: m ? `article-${m[1]}` : `section-${i}`, no: m ? m[1] : null,
    label: low.replace(/\b(cgu|camtrack)\b/gi, (x) => x.toUpperCase()).replace(/wakafine/gi, "WakaFine"),
  }
}
const sectionsOf = (doc: LegalDocument | undefined, lang: LegalLang) =>
  (doc?.texts[lang].blocks ?? []).filter(([k]) => k === "h").map(([, text], i) => section(text, i))

/** The blocks as they are drawn: consecutive list items share one list, headings know their anchor. */
function layout(blocks: LegalDocument["texts"]["fr"]["blocks"]) {
  const out: { kind: "h" | "p" | "ul"; items: string[]; id?: string }[] = []
  let h = 0
  for (const [k, text] of blocks) {
    const last = out[out.length - 1]
    if (k === "li" && last?.kind === "ul") last.items.push(text)
    else out.push({ kind: k === "li" ? "ul" : k, items: [text], id: k === "h" ? section(text, h++).id : undefined })
  }
  return out
}

/** The section being read: the last heading that has passed the top of the page. */
function useCurrentSection(list: Section[]): string | null {
  const [id, setId] = useState<string | null>(null)
  useEffect(() => {
    let frame = 0
    const look = () => {
      frame = 0
      let now: string | null = null
      for (const x of list) {
        const el = document.getElementById(x.id)
        if (el && el.getBoundingClientRect().top <= 140) now = x.id
      }
      // at the foot of the page the last sections cannot reach the top
      const page = document.documentElement
      if (list.length && page.scrollHeight > window.innerHeight + 4 && window.scrollY + window.innerHeight >= page.scrollHeight - 4) now = list[list.length - 1].id
      setId(now)
    }
    const onScroll = () => { frame ||= requestAnimationFrame(look) }
    look()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
    }
  }, [list])
  return id
}

function Contents({ kind, docs, lang, current, onPick }: {
  kind: LegalKind; docs: Docs; lang: LegalLang; current: string | null; onPick?: () => void
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState<Partial<Record<LegalKind, boolean>>>({})
  return (
    <ul className="space-y-1">
      {LEGAL_KINDS.map((k) => {
        const here = k === kind
        const list = sectionsOf(docs[k], lang)
        const shown = list.length > 0 && (open[k] ?? here)
        return (
          <li key={k}>
            <div className={cn("flex items-center rounded-lg", here ? "bg-primary/10" : "hover:bg-muted")}>
              <Link href={`/legal/${k}`} onClick={onPick} aria-current={here ? "page" : undefined}
                className={cn("min-w-0 flex-1 px-3 py-2.5 text-sm font-semibold", here ? "text-primary" : "text-foreground")}>
                {t(`lg.name.${k}`)}
              </Link>
              {list.length > 0 && (
                <button type="button" onClick={() => setOpen((o) => ({ ...o, [k]: !shown }))} aria-expanded={shown}
                  aria-label={t("lg.sectionsOf", { name: t(`lg.name.${k}`) })}
                  className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground">
                  <ChevronDown className={cn("size-4 transition-transform", shown && "rotate-180")} />
                </button>
              )}
            </div>
            {shown && (
              <ul className="mb-2 ml-3 mt-1 border-l border-border">
                {list.map((x) => {
                  const on = here && x.id === current
                  return (
                    <li key={x.id}>
                      <Link href={`/legal/${k}#${x.id}`} onClick={onPick} data-on={on || undefined} aria-current={on ? "location" : undefined}
                        className={cn("-ml-px flex gap-2 border-l-2 py-1.5 pl-3 pr-2 text-[13px] leading-snug transition-colors",
                          on ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground")}>
                        {x.no && <span className="w-4 shrink-0 text-right tabular-nums">{x.no}</span>}
                        <span>{x.label}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function LegalPage({ kind }: { kind: LegalKind }) {
  const { t, lang } = useI18n()
  const [docs, setDocs] = useState<Docs>({})
  const [failed, setFailed] = useState<Partial<Record<LegalKind, boolean>>>({})
  const [menu, setMenu] = useState(false)
  const shown: LegalLang = lang === "fr" ? "fr" : "en"

  useEffect(() => {
    let alive = true
    for (const k of LEGAL_KINDS) {
      getLegalDocument(k).then(
        (d) => { if (alive) setDocs((x) => ({ ...x, [k]: d })) },
        () => { if (alive) setFailed((x) => ({ ...x, [k]: true })) },
      )
    }
    return () => { alive = false }
  }, [])

  const doc = docs[kind]
  const text = doc?.texts[shown]
  const list = useMemo(() => sectionsOf(doc, shown), [doc, shown])
  const current = useCurrentSection(list)

  // The text arrives after the page: a link to a section is followed once it is there.
  const loaded = !!doc
  useEffect(() => {
    if (loaded && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView()
  }, [loaded, kind])

  // The list follows the reading when it is taller than the window.
  useEffect(() => {
    const el = document.querySelector<HTMLElement>("[data-legal-menu] [data-on]")
    const box = el?.closest<HTMLElement>("[data-legal-menu]")
    if (!el || !box) return
    const a = el.getBoundingClientRect(), b = box.getBoundingClientRect()
    if (a.top < b.top + 24) box.scrollTop -= b.top + 24 - a.top
    else if (a.bottom > b.bottom - 24) box.scrollTop += a.bottom - b.bottom + 24
  }, [current])

  return (
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-20 flex h-[72px] items-center gap-3 border-b border-border bg-background px-4">
        <button type="button" onClick={() => setMenu(true)} aria-label={t("lg.contents")}
          className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border text-foreground lg:hidden">
          <List className="size-5" />
        </button>
        <div className="min-w-0 flex-1"><BrandLockup tagline={t("lg.title")} /></div>
        <LanguageSelect compact className="shrink-0" />
      </header>
      <div className="flex">
        <nav data-legal-menu aria-label={t("lg.contents")}
          className="sticky top-[72px] hidden h-[calc(100dvh-72px)] w-80 shrink-0 overflow-y-auto border-r border-border bg-card p-3 lg:block">
          <Contents kind={kind} docs={docs} lang={shown} current={current} />
        </nav>
        <Sheet open={menu} onOpenChange={setMenu}>
          <SheetContent side="left" className="w-[86vw] max-w-sm gap-0 overflow-y-auto p-3">
            <SheetHeader className="px-3 pb-2 pt-1"><SheetTitle>{t("lg.contents")}</SheetTitle></SheetHeader>
            <Contents kind={kind} docs={docs} lang={shown} current={current} onPick={() => setMenu(false)} />
          </SheetContent>
        </Sheet>
        {text ? (
          <main className="min-w-0 flex-1 px-5 py-8 lg:px-12" lang={shown}>
            <div className="mx-auto max-w-3xl">
              <h1 className="text-balance text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">{text.title}</h1>
              {shown === "en" && <p className="mt-2 text-sm text-muted-foreground">{t("lg.translation")}</p>}
              <div className="mt-5 space-y-3 text-[15px] leading-relaxed text-foreground/85">
                {layout(text.blocks).map((b, i) => b.kind === "h" ? (
                  <h2 key={i} id={b.id} className="scroll-mt-[76px] pt-5 text-base font-bold text-foreground">{b.items[0]}</h2>
                ) : b.kind === "ul" ? (
                  <ul key={i} className="list-disc space-y-1.5 pl-6 marker:text-primary">{b.items.map((x, j) => <li key={j}>{x}</li>)}</ul>
                ) : (
                  <p key={i} className="whitespace-pre-line">{b.items[0]}</p>
                ))}
              </div>
            </div>
          </main>
        ) : (
          <main className="flex min-h-[50vh] flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-sm text-muted-foreground">
            {failed[kind] ? <><FileX2 className="size-9" /><p>{t("lg.failed")}</p></> : <Loader2 className="size-7 animate-spin text-primary" />}
          </main>
        )}
      </div>
    </div>
  )
}
