"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  LayoutDashboard,
  Map,
  UploadCloud,
  Radio,
  Cloud,
  ListChecks,
  ScanSearch,
  BadgeCheck,
  MessagesSquare,
  Car,
  Route,
  History,
  FileBarChart,
  FileCheck2,
  Users,
  KeyRound,
  Plug,
  ScrollText,
  Settings,
  BrainCircuit,
  ShieldCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Menu,
  Shapes,
  Database,
  Gauge,
  Wallet,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { BRAND_NAME } from "@/components/brand"
import { WaveLine } from "@/components/wave-line"
import { useAuth } from "@/components/auth-provider"
import { useLiveStats } from "@/hooks/use-live-stats"
import { useT } from "@/lib/i18n"

type BadgeKey = "active_jobs" | "pending_validations"

export type NavItem = {
  key: string            // stable id (also the legacy nav.* key)
  labelKey: string       // i18n key of the label (lib/i18n/extra/dashboard.ts)
  href: string
  icon: typeof LayoutDashboard
  module: string         // permission module required to see the entry
  anyOf?: string[]       // … or the view right on one of these (a page joining several modules)
  badgeKey?: BadgeKey
  sub?: boolean          // rendered as an indented sub-entry of the item above
  group: NavGroup        // section of the rail the entry sits in
}

// Sections of the rail, in the order the work flows: videos in → hazards found and checked →
// risk analysed and reported. The overview has no heading.
type NavGroup = "overview" | "intake" | "hazards" | "analysis"
const NAV_GROUPS: { key: NavGroup; labelKey?: string }[] = [
  { key: "overview" },
  { key: "intake", labelKey: "dash.nav.group.intake" },
  { key: "hazards", labelKey: "dash.nav.group.hazards" },
  { key: "analysis", labelKey: "dash.nav.group.analysis" },
]

// Each entry is shown only when the user can view its module (RRAP-01-007).
export const navigation: NavItem[] = [
  { key: "dashboard", labelKey: "dash.nav.dashboard", href: "/", icon: LayoutDashboard, module: "dashboard", group: "overview" },
  { key: "map", labelKey: "dash.nav.map", href: "/map", icon: Map, module: "map", group: "overview" },
  { key: "upload", labelKey: "dash.nav.upload", href: "/upload", icon: UploadCloud, module: "jobs", group: "intake" },
  { key: "streams", labelKey: "dash.nav.streams", href: "/streams", icon: Radio, module: "streams", sub: true, group: "intake" },
  { key: "cloudSources", labelKey: "dash.nav.cloudSources", href: "/cloud-sources", icon: Cloud, module: "jobs", sub: true, group: "intake" },
  { key: "jobs", labelKey: "dash.nav.jobs", href: "/jobs", icon: ListChecks, module: "jobs", badgeKey: "active_jobs", group: "intake" },
  // Same name as the page it opens (was "AI Hazard Detection").
  { key: "detections", labelKey: "m6.hz.title", href: "/detections", icon: ScanSearch, module: "detections", group: "hazards" },
  // Global Cluster Configuration (Module 6) — part of the platform settings.
  { key: "clustering", labelKey: "cl.nav", href: "/clustering", icon: Shapes, module: "settings", sub: true, group: "hazards" },
  { key: "validations", labelKey: "dash.nav.validations", href: "/validations", icon: BadgeCheck, module: "validations", badgeKey: "pending_validations", group: "hazards" },
  // Limits registered by hand on road sections, next to our own signs.
  { key: "speedLimits", labelKey: "sl.nav", href: "/speed-limits", icon: Gauge, module: "detections", sub: true, group: "hazards" },
  { key: "trainingData", labelKey: "td.nav", href: "/training-data", icon: Database, module: "datasets", sub: true, group: "hazards" },
  { key: "signalements", labelKey: "dash.nav.signalements", href: "/signalements", icon: MessagesSquare, module: "signalements", group: "hazards" },
  { key: "roadRisk", labelKey: "dash.nav.roadRisk", href: "/road-risk", icon: Route, module: "road_risk", group: "analysis" },
  // Historical risk and Exception patterns share one screen (same event store): each part of it follows
  // its own right — `historical`, `driver_behaviour` (key kept from "Driver behaviour").
  { key: "historical", labelKey: "rh.title", href: "/historical", icon: History, module: "historical", anyOf: ["driver_behaviour"], group: "analysis" },
  { key: "collisions", labelKey: "dash.nav.collisions", href: "/collisions", icon: Car, module: "collisions", group: "analysis" },
  { key: "reports", labelKey: "dash.nav.reports", href: "/reports", icon: FileBarChart, module: "reports", group: "analysis" },
]

export const adminNavigation: NavItem[] = [
  { key: "users", labelKey: "dash.nav.users", href: "/admin/users", icon: Users, module: "users", group: "overview" },
  // Who validated the terms, the privacy policy and the data consent in the mobile app.
  { key: "legal", labelKey: "lg.nav", href: "/admin/legal", icon: FileCheck2, module: "users", group: "overview" },
  // Paid access to the mobile app: figures and Mobile Money payments.
  { key: "payments", labelKey: "bl.nav", href: "/admin/payments", icon: Wallet, module: "billing", group: "overview" },
  { key: "roles", labelKey: "dash.nav.roles", href: "/admin/roles", icon: KeyRound, module: "roles", group: "overview" },
  { key: "apiClients", labelKey: "dash.nav.apiClients", href: "/admin/api-clients", icon: Plug, module: "api_clients", group: "overview" },
  { key: "audit", labelKey: "dash.nav.audit", href: "/admin/audit", icon: ScrollText, module: "audit", group: "overview" },
  { key: "aiModels", labelKey: "dash.nav.aiModels", href: "/admin/models", icon: BrainCircuit, module: "settings", group: "overview" },
  { key: "settings", labelKey: "dash.nav.settings", href: "/settings", icon: Settings, module: "settings", group: "overview" },
]

/** Whether a menu entry is shown to someone with these rights. */
export const canSee = (item: NavItem, can: (module: string) => boolean) =>
  can(item.module) || !!item.anyOf?.some((m) => can(m))

const isActiveHref = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)

/** The notch cut in the rail's left edge for the entry in front: a bell 34 px deep, 92 px tall. */
const NOTCH = "M0 0C0 18 33 22 33 46C33 70 0 74 0 92Z"
const RAIL_KEY = "wf.rail"

/**
 * The side menu: a navy rail set 20 px off the left edge. The entry in front is written in yellow and its
 * icon sits in a yellow disc inside a notch cut in the rail's left edge. A round button on the rail's right
 * edge folds it to its icons on a wide screen (kept from one visit to the next; the first paint already
 * follows it, see app/layout.tsx and the `rail-collapsed` variant).
 */
export function Sidebar() {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const { user, can } = useAuth()
  const t = useT()
  const visibleNav = navigation.filter((item) => canSee(item, can))
  const visibleAdmin = adminNavigation.filter((item) => canSee(item, can))
  const adminActive = visibleAdmin.some((item) => isActiveHref(pathname, item.href))
  const [adminOpen, setAdminOpen] = useState(adminActive)
  const stats = useLiveStats(can("dashboard"))

  useEffect(() => {
    if (adminActive) setAdminOpen(true)
  }, [adminActive])

  const [collapsed, setCollapsed] = useState(false)
  useLayoutEffect(() => { setCollapsed(document.documentElement.dataset.rail === "collapsed") }, [])
  const toggleRail = () => {
    const next = !collapsed
    setCollapsed(next)
    if (next) document.documentElement.dataset.rail = "collapsed"
    else delete document.documentElement.dataset.rail
    try { localStorage.setItem(RAIL_KEY, next ? "1" : "0") } catch { /* private mode: not remembered */ }
  }

  // Where the entry in front stands in the rail: the notch and its disc are drawn outside the list (a
  // scrolling box would cut the disc) and follow the entry when the list scrolls or changes.
  const railRef = useRef<HTMLElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const activeRef = useRef<HTMLAnchorElement>(null)
  const [notchY, setNotchY] = useState<number | null>(null)
  const active = [...visibleNav, ...visibleAdmin].find((item) => isActiveHref(pathname, item.href))
  const place = useCallback(() => {
    const rail = railRef.current, nav = navRef.current, el = activeRef.current
    if (!rail || !nav || !el) { setNotchY(null); return }
    const r = el.getBoundingClientRect(), n = nav.getBoundingClientRect()
    const mid = r.top + r.height / 2
    // hidden as soon as the entry leaves the list's window
    setNotchY(mid < n.top + 8 || mid > n.bottom - 8 ? null : Math.round(mid - rail.getBoundingClientRect().top))
  }, [])
  useLayoutEffect(() => {
    place()
    const nav = navRef.current
    if (!nav) return
    const ro = new ResizeObserver(place)
    ro.observe(nav)
    nav.addEventListener("scroll", place, { passive: true })
    window.addEventListener("resize", place)
    return () => { ro.disconnect(); nav.removeEventListener("scroll", place); window.removeEventListener("resize", place) }
  }, [place, pathname, adminOpen, collapsed, mobileOpen, visibleNav.length, visibleAdmin.length])

  function renderItem(item: NavItem) {
    const isActive = isActiveHref(pathname, item.href)
    const badgeValue = item.badgeKey ? stats?.[item.badgeKey] : undefined
    // Red = needs review/action (pending validations); yellow = purely
    // informational (jobs currently running) — never decorative.
    const isDanger = item.badgeKey === "pending_validations"
    return (
      <Link
        key={item.href}
        ref={isActive ? activeRef : undefined}
        href={item.href}
        title={t(item.labelKey)}
        aria-current={isActive ? "page" : undefined}
        onClick={() => setMobileOpen(false)}
        className={cn(
          "group/item relative flex h-[39px] items-center gap-[9px] pl-[41px] pr-3 text-[13px] outline-none lg:rail-collapsed:pl-[29px] lg:rail-collapsed:pr-0",
          "before:absolute before:inset-y-[3px] before:left-[30px] before:right-2 before:rounded-md before:transition-colors lg:rail-collapsed:before:left-[18px] lg:rail-collapsed:before:right-[18px]",
          "focus-visible:before:outline-2 focus-visible:before:outline-sidebar-ring",
          isActive
            ? "font-bold text-sidebar-primary"
            : "font-semibold text-sidebar-foreground/90 hover:text-white hover:before:bg-white/[0.07]"
        )}
      >
        {/* the icon of the entry in front is the one in the yellow disc */}
        <item.icon className={cn("relative h-[18px] w-[18px] shrink-0", isActive && "invisible")} strokeWidth={1.75} />
        <span className={cn("relative flex-1 truncate lg:rail-collapsed:hidden", item.sub && "pl-2.5")}>{t(item.labelKey)}</span>
        {!!badgeValue && (
          <span
            className={cn(
              "relative min-w-[1.25rem] rounded-full px-1.5 py-[3px] text-center text-[10.5px] font-bold leading-none",
              "lg:rail-collapsed:absolute lg:rail-collapsed:right-[14px] lg:rail-collapsed:top-[3px] lg:rail-collapsed:min-w-4 lg:rail-collapsed:px-1 lg:rail-collapsed:text-[9px]",
              isDanger ? "bg-sidebar-danger text-white" : "bg-sidebar-primary text-sidebar-primary-foreground"
            )}
          >
            {badgeValue > 99 ? "99+" : badgeValue}
          </span>
        )}
      </Link>
    )
  }

  return (
    <>
      {/* Mobile menu button */}
      {/* open, the button stands beside the drawer instead of over its logo */}
      <div className={cn("fixed top-3.5 z-50 transition-[left] duration-200 motion-reduce:transition-none lg:hidden", mobileOpen ? "left-[min(calc(18.25rem+8px),calc(100vw-44px))]" : "left-4")}>
        <Button
          variant="outline"
          size="icon"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="h-9 w-9 bg-sidebar border-sidebar-border text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
      </div>

      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar — always the brand navy (see --sidebar* in globals.css),
          independent of the light/dark toggle, which only affects the
          content area to the right of it. */}
      <aside
        ref={railRef}
        className={cn(
          "fixed inset-y-0 left-0 z-40 w-[18.25rem] transform transition-[transform,width] duration-200 ease-in-out motion-reduce:transition-none lg:translate-x-0 lg:rail-collapsed:w-24",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {/* the gutter the yellow disc stands in */}
        <div className="absolute inset-y-0 left-0 w-5 bg-background" />

        <div className="absolute inset-y-0 left-5 right-0 flex flex-col bg-sidebar">
          {/* Logo */}
          <div className="relative flex min-h-[4.75rem] shrink-0 items-center gap-2.5 px-5 pb-4 pt-3 lg:rail-collapsed:px-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-mark.png" alt="" className="h-11 w-11 shrink-0 object-contain" />
            <div className="min-w-0 leading-tight lg:rail-collapsed:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo-wordmark.png" alt={BRAND_NAME} width={360} height={57} className="mb-1 h-[17px] w-auto" />
              <p className="text-balance text-[11px] leading-snug text-white/75">{t("auth.subtitle")}</p>
            </div>
            {/* The charter's double wave line closes the logo block instead of a straight rule. */}
            <WaveLine className="absolute inset-x-0 bottom-0 h-3" />
          </div>

          {/* Navigation */}
          <nav ref={navRef} className="flex-1 overflow-y-auto pb-3 pt-5 [scrollbar-color:var(--sidebar-accent)_transparent] [scrollbar-width:thin]" aria-busy={!user}>
            {/* Which entries show depends on the user's rights, so nothing can be listed before the profile is
                known. It is remembered from the last visit and applied before the first paint; these rows
                only appear (after half a second) when it really has to be fetched. */}
            {!user && Array.from({ length: 9 }, (_, i) => (
              <div key={i} className="late-placeholder flex h-[39px] items-center gap-[9px] pl-[41px] pr-4 lg:rail-collapsed:pl-[29px]">
                <span className="h-[18px] w-[18px] shrink-0 animate-pulse rounded bg-sidebar-foreground/15" />
                <span className="h-3 animate-pulse rounded bg-sidebar-foreground/15 lg:rail-collapsed:hidden" style={{ width: `${55 + ((i * 37) % 35)}%` }} />
              </div>
            ))}
            {NAV_GROUPS.map((g) => {
              const items = visibleNav.filter((item) => item.group === g.key)
              if (!items.length) return null
              return (
                <div key={g.key} role="group" aria-label={g.labelKey ? t(g.labelKey) : undefined}>
                  {g.labelKey && (
                    <>
                      <p className="truncate pb-1 pl-[41px] pr-3 pt-3 text-[10.5px] font-bold uppercase tracking-[0.08em] text-sidebar-foreground/45 lg:rail-collapsed:hidden">{t(g.labelKey)}</p>
                      <div className="mx-5 my-2 hidden h-px bg-sidebar-border lg:rail-collapsed:block" />
                    </>
                  )}
                  {items.map(renderItem)}
                </div>
              )
            })}
            {visibleAdmin.length > 0 && (
              <div className="mt-2.5 border-t border-sidebar-border pt-2">
                <button
                  type="button"
                  onClick={() => setAdminOpen((o) => !o)}
                  aria-expanded={adminOpen}
                  title={t("dash.nav.administration")}
                  className={cn(
                    "relative flex h-[39px] w-full items-center gap-[9px] pl-[41px] pr-4 text-[13px] font-semibold outline-none lg:rail-collapsed:pl-[29px] lg:rail-collapsed:pr-0",
                    "before:absolute before:inset-y-[3px] before:left-[30px] before:right-2 before:rounded-md before:transition-colors hover:before:bg-white/[0.07] lg:rail-collapsed:before:left-[18px] lg:rail-collapsed:before:right-[18px]",
                    "focus-visible:before:outline-2 focus-visible:before:outline-sidebar-ring",
                    adminActive && !adminOpen ? "text-sidebar-primary" : "text-sidebar-foreground/90 hover:text-white"
                  )}
                >
                  <ShieldCheck className="relative h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
                  <span className="relative flex-1 truncate text-left lg:rail-collapsed:hidden">{t("dash.nav.administration")}</span>
                  {adminOpen
                    ? <ChevronDown className="relative h-4 w-4 opacity-60 lg:rail-collapsed:hidden" />
                    : <ChevronRight className="relative h-4 w-4 opacity-60 lg:rail-collapsed:hidden" />}
                </button>
                {adminOpen && visibleAdmin.map((item) => renderItem({ ...item, sub: true }))}
              </div>
            )}
          </nav>

          {/* Footer — signed-in user (language & sign-out live in the top bar) */}
          {user && (
            <div className="shrink-0 border-t border-sidebar-border px-3 pb-1 pt-3 lg:rail-collapsed:px-2">
              <Link
                href="/profile"
                onClick={() => setMobileOpen(false)}
                title={t("nav.profile")}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-2.5 py-2 transition-colors hover:bg-white/[0.07] lg:rail-collapsed:justify-center lg:rail-collapsed:px-0",
                  pathname === "/profile" && "bg-white/[0.07]"
                )}
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sidebar-primary text-xs font-bold text-sidebar-primary-foreground">
                  {initials(user.full_name)}
                </div>
                <div className="min-w-0 flex-1 lg:rail-collapsed:hidden">
                  <p className="truncate text-sm font-bold text-sidebar-foreground">{user.full_name}</p>
                  <p className="truncate text-xs text-sidebar-foreground/60">
                    {user.roles.map((r) => r.name).join(", ") || user.email}
                  </p>
                </div>
              </Link>
            </div>
          )}
          {/* "Powered by" stays in English in every language; folded, the logo alone. */}
          <p className="flex shrink-0 items-center justify-center gap-2 px-2 pb-3 pt-1 text-[11px] font-medium text-white/70">
            <span className="lg:rail-collapsed:hidden">Powered by</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/camtrack-logo.png" alt="Camtrack" width={480} height={238} className="h-8 w-auto lg:rail-collapsed:h-7" />
          </p>
        </div>

        {/* The entry in front: the notch in the rail's edge and the yellow disc with its icon. */}
        {active && notchY !== null && (
          <div aria-hidden className="pointer-events-none absolute left-5 z-10 -translate-y-1/2 motion-safe:animate-[rail-notch_0.22s_ease-out]" style={{ top: notchY }}>
            <svg width="34" height="92" viewBox="0 0 34 92" className="block text-background"><path d={NOTCH} fill="currentColor" /></svg>
            <span className="absolute -left-4 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-sidebar-primary text-sidebar-primary-foreground shadow-[0_3px_8px_rgba(2,16,65,0.22)]">
              <active.icon className="h-[18px] w-[18px]" strokeWidth={2} />
            </span>
          </div>
        )}

        {/* Fold / unfold, on the rail's right edge (wide screens) */}
        <button
          type="button"
          onClick={toggleRail}
          aria-label={t(collapsed ? "dash.nav.expand" : "dash.nav.collapse")}
          title={t(collapsed ? "dash.nav.expand" : "dash.nav.collapse")}
          aria-pressed={collapsed}
          className="absolute -right-3 top-[26px] z-20 hidden h-6 w-6 items-center justify-center rounded-full border-2 border-background bg-sidebar text-white outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring lg:flex"
        >
          <ChevronLeft className="h-3.5 w-3.5 lg:rail-collapsed:rotate-180" strokeWidth={2.5} />
        </button>
      </aside>
    </>
  )
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?"
}
