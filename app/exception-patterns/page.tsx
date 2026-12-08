"use client"

/**
 * Exception patterns now live in Risk history & trends (app/historical), Trends tab. This address is
 * kept for bookmarks and old links: it forwards there with its query (period, types, place…).
 */
import { Suspense, useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"

function Forward() {
  const router = useRouter()
  const sp = useSearchParams()
  useEffect(() => {
    const q = new URLSearchParams(sp.toString())
    if (!q.get("tab")) q.set("tab", "trends")
    router.replace(`/historical?${q}`)
  }, [router, sp])
  return null
}

export default function ExceptionPatternsPage() {
  return <Suspense fallback={null}><Forward /></Suspense>
}
