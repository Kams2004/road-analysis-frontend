"use client"

/**
 * Loads the signed-in user (GET /auth/me) once per page load and exposes it,
 * plus `can(module, action)`, to the whole console. It also applies the
 * user's language, records screen views for the audit trail and sends the
 * visitor to /login when the session is gone.
 *
 * The last profile is kept in localStorage so the console frame (menu, user
 * chip, page) shows at once on a reload while /auth/me confirms it in the
 * background — display only: the API checks every permission itself.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { ApiError, getMe, logActivity, logout as apiLogout, type Action, type Me } from "@/lib/auth-api"
import { useI18n, type Lang } from "@/lib/i18n"
import { invalidateMapTiles } from "@/hooks/use-map-tiles"

// Runs before the browser paints (a plain effect on the server, where there is nothing to paint).
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect

const PUBLIC_PAGES = ["/login", "/forgot-password", "/reset-password", "/parcours", "/legal"]
const CACHE_KEY = "viasafe.me"

function readCachedUser(): Me | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    const me = raw ? (JSON.parse(raw) as Me) : null
    // an incomplete one (written by another version) would stop every page: it is asked again instead
    return me?.id && me.full_name && Array.isArray(me.roles) && me.permissions ? me : null
  } catch { return null }
}

function writeCachedUser(u: Me | null) {
  try {
    if (u) localStorage.setItem(CACHE_KEY, JSON.stringify(u))
    else localStorage.removeItem(CACHE_KEY)
  } catch { /* storage unavailable: no instant frame, nothing else */ }
}

interface AuthCtx {
  user: Me | null
  loading: boolean
  can: (module: string, action?: Action) => boolean
  refresh: () => Promise<void>
  setUser: (user: Me) => void
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { setLang } = useI18n()
  const [user, setUserState] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)
  const isPublic = PUBLIC_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`))

  const mapOf = useRef<string | null>(null)
  const setUser = useCallback((u: Me) => {
    // another account, or another map given to this one: the maps do not keep the previous one
    const now = `${u.id}:${u.map_provider}`
    if (mapOf.current !== null && mapOf.current !== now) invalidateMapTiles()
    mapOf.current = now
    setUserState(u)
    writeCachedUser(u)
    setLang(u.language as Lang)
  }, [setLang])

  const refresh = useCallback(async () => {
    try {
      setUser(await getMe())
    } catch (e) {
      setUserState(null)
      writeCachedUser(null)
      if (e instanceof ApiError && e.status === 401) {
        const next = window.location.pathname + window.location.search
        router.replace(next && next !== "/" ? `/login?next=${encodeURIComponent(next)}` : "/login")
      }
    } finally {
      setLoading(false)
    }
  }, [router, setUser])

  // The last known profile is applied before the first paint: the menu and the page show at once on a
  // reload, without their placeholders in between. /auth/me then confirms or replaces it.
  useBeforePaint(() => {
    if (isPublic || user) return
    const cached = readCachedUser()
    if (cached) { setUserState(cached); setLoading(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPublic])

  useEffect(() => {
    if (isPublic) { setLoading(false); return }
    if (!user) refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPublic])

  // Screen-view trail (RRAP-13-006).
  useEffect(() => {
    if (user && !isPublic) logActivity(pathname)
  }, [pathname, user?.id, isPublic]) // eslint-disable-line react-hooks/exhaustive-deps

  const signOut = useCallback(async () => {
    try { await apiLogout() } finally {
      writeCachedUser(null)
      setUserState(null)
      window.location.href = "/login"
    }
  }, [])

  const value = useMemo<AuthCtx>(() => ({
    user,
    loading,
    can: (module, action = "view") => !!user?.permissions?.[module]?.includes(action),
    refresh,
    setUser,
    signOut,
  }), [user, loading, refresh, setUser, signOut])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth(): AuthCtx {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>")
  return ctx
}
