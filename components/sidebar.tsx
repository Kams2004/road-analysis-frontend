"use client"

import { useEffect, useState } from "react"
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
  Users,
  KeyRound,
  Plug,
  ScrollText,
  Settings,
  BrainCircuit,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  Menu,
  Shapes,
  Database,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { BrandLockup } from "@/components/brand"
import { WaveLine } from "@/components/wave-line"
import { useAuth } from "@/components/auth-provider"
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

interface SidebarStats {
  active_jobs: number
  pending_validations: number
}

export function Sidebar() {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [stats, setStats] = useState<SidebarStats | null>(null)
  const { user, can } = useAuth()
  const t = useT()
  const visibleNav = navigation.filter((item) => canSee(item, can))
  const visibleAdmin = adminNavigation.filter((item) => canSee(item, can))
  const adminActive = visibleAdmin.some((item) => isActiveHref(pathname, item.href))
  const [adminOpen, setAdminOpen] = useState(adminActive)
  const canSeeStats = can("dashboard")

  useEffect(() => {
    if (adminActive) setAdminOpen(true)
  }, [adminActive])

  // Same /stats endpoint the dashboard uses — just the two counts this rail
  // needs. A failed fetch simply leaves the badges off, nothing more.
  useEffect(() => {
    if (!canSeeStats) return
    let cancelled = false
    const load = async () => {
      try {
        const res = await fetch("/api/proxy/stats/", { cache: "no-store" })
        if (!res.ok) return
        const data = await res.json()
        if (!cancelled) {
          setStats({
            active_jobs: data.active_jobs ?? 0,
            pending_validations: data.pending_validations ?? 0,
          })
        }
      } catch {
        // sidebar badges are a nice-to-have, not load-bearing
      }
    }
    load()
    const iv = setInterval(load, 20_000)
    return () => {
      cancelled = true
      clearInterval(iv)
    }
  }, [canSeeStats])

  function renderItem(item: NavItem) {
    const isActive = isActiveHref(pathname, item.href)
    const badgeValue = item.badgeKey ? stats?.[item.badgeKey] : undefined
    // Red = needs review/action (pending validations); blue = purely
    // informational (jobs currently running) — never decorative.
    const isDanger = item.badgeKey === "pending_validations"
    return (
      <Link
        key={item.href}
        href={item.href}
        title={t(item.labelKey)}
        onClick={() => setMobileOpen(false)}
        className={cn(
          "flex items-center gap-3 rounded-lg text-sm font-medium transition-colors",
          item.sub ? "ml-5 px-3 py-1.5 text-[13px]" : "px-3 py-2",
          isActive
            ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-sm"
            : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground"
        )}
      >
        <item.icon className={cn("shrink-0", item.sub ? "h-4 w-4" : "h-[18px] w-[18px]")} strokeWidth={1.75} />
        <span className="flex-1 truncate">{t(item.labelKey)}</span>
        {!!badgeValue && (
          <span
            className={cn(
              "min-w-[1.25rem] rounded-full px-1.5 py-0.5 text-center text-[11px] font-bold leading-none",
              isDanger
                ? "bg-sidebar-danger text-white"
                : isActive
                  ? "bg-white/25 text-white"
                  : "bg-sidebar-primary text-sidebar-primary-foreground"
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
      <div className="fixed top-3.5 left-4 z-50 lg:hidden">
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

      {/* Sidebar — always the brand indigo (see --sidebar* in globals.css),
          independent of the light/dark toggle, which only affects the
          content area to the right of it. */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 w-64 bg-sidebar border-r border-sidebar-border transform transition-transform duration-200 ease-in-out lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-full flex-col">
          {/* Logo */}
          <div className="relative flex min-h-[4.75rem] shrink-0 items-center px-5 pb-4 pt-3">
            <BrandLockup tagline={t("auth.subtitle")} inverted />
            {/* The charter's double wave line closes the logo block instead of a straight rule. */}
            <WaveLine onDark className="absolute inset-x-0 bottom-0 h-3" />
          </div>

          {/* Navigation */}
          <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3 [scrollbar-color:var(--sidebar-accent)_transparent] [scrollbar-width:thin]" aria-busy={!user}>
            {/* Which entries show depends on the user's rights, so nothing can be listed before the profile is
                known. It is remembered from the last visit and applied before the first paint; these rows
                only appear (after half a second) when it really has to be fetched. */}
            {!user && Array.from({ length: 9 }, (_, i) => (
              <div key={i} className="late-placeholder flex items-center gap-3 px-3 py-2">
                <span className="h-[18px] w-[18px] shrink-0 animate-pulse rounded bg-sidebar-foreground/15" />
                <span className="h-3 animate-pulse rounded bg-sidebar-foreground/15" style={{ width: `${55 + ((i * 37) % 35)}%` }} />
              </div>
            ))}
            {NAV_GROUPS.map((g) => {
              const items = visibleNav.filter((item) => item.group === g.key)
              if (!items.length) return null
              return (
                <div key={g.key} className={cn("space-y-0.5", g.labelKey && "pt-2.5")} role="group" aria-label={g.labelKey ? t(g.labelKey) : undefined}>
                  {g.labelKey && (
                    <p className="px-3 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/45">{t(g.labelKey)}</p>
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
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    adminActive && !adminOpen
                      ? "text-sidebar-foreground"
                      : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                  )}
                >
                  <ShieldCheck className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} />
                  <span className="flex-1 text-left">{t("dash.nav.administration")}</span>
                  {adminOpen ? <ChevronDown className="h-4 w-4 opacity-60" /> : <ChevronRight className="h-4 w-4 opacity-60" />}
                </button>
                {adminOpen && (
                  <div className="mt-0.5 space-y-0.5">
                    {visibleAdmin.map((item) => renderItem({ ...item, sub: true }))}
                  </div>
                )}
              </div>
            )}
          </nav>

          {/* Footer — signed-in user (language & sign-out live in the top bar) */}
          {user && (
            <div className="border-t border-sidebar-border p-3">
              <Link
                href="/profile"
                onClick={() => setMobileOpen(false)}
                title={t("nav.profile")}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-2.5 py-2 transition-colors hover:bg-sidebar-accent/60",
                  pathname === "/profile" && "bg-sidebar-accent"
                )}
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sidebar-primary text-xs font-bold text-sidebar-primary-foreground">
                  {initials(user.full_name)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-sidebar-foreground">{user.full_name}</p>
                  <p className="truncate text-xs text-sidebar-foreground/60">
                    {user.roles.map((r) => r.name).join(", ") || user.email}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-sidebar-foreground/40" />
              </Link>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?"
}
