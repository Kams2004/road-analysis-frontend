"use client"

import { useEffect, useRef } from "react"

/**
 * Calls `load` every `ms` while the page is looked at: nothing is asked while the tab is hidden, and at
 * once on coming back to it when a turn was missed. `ms = null` stops it. The first load stays the caller's.
 */
export function usePolling(load: () => void, ms: number | null) {
  const run = useRef(load)
  run.current = load
  useEffect(() => {
    if (ms == null) return
    let last = Date.now()
    const turn = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < ms - 200) return
      last = Date.now()
      run.current()
    }
    const timer = window.setInterval(turn, ms)
    document.addEventListener("visibilitychange", turn)
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", turn) }
  }, [ms])
}
