import { useEffect, useRef, useState } from 'react'

/**
 * Kiosk behaviour for the booth's own display.
 *
 * A touchscreen kiosk gets every kind of accidental input: double taps, a palm resting on the
 * screen, a long press that opens a menu, a pinch that zooms the page, a stray Escape that leaves
 * fullscreen. And its server may stop answering for a moment. These helpers keep the booth usable
 * through all of them.
 */

/**
 * Settles when `work` settles or when `ms` have passed, whichever comes first, and never
 * rejects; whatever `work` does later is ignored. For actions that must not hang the booth on a
 * server that accepts a request but never answers it (P12-R1).
 */
export function settleWithin(work: Promise<unknown>, ms: number): Promise<'done' | 'late'> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve('late'), ms)
    const done = () => {
      window.clearTimeout(timer)
      resolve('done')
    }
    work.then(done, done)
  })
}

/** How long leaving a visit waits for the server before going to the start anyway. */
export const LEAVE_DEADLINE_MS = 4000

const NO_ZOOM = 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no'

function enterFullscreen(): void {
  const page = document.documentElement
  if (document.fullscreenElement || typeof page.requestFullscreen !== 'function') return
  try {
    void page.requestFullscreen().catch(() => undefined)
  } catch {
    // Refused (no gesture, or a browser without it): the booth still fills the window.
  }
}

/**
 * Whether this pointer event lets the page ask for fullscreen. Browsers grant it only on an
 * activation-triggering event: pressing a mouse button, but lifting a finger or a pen (HTML
 * "activation triggering input event"); asking on a finger's touch-down is refused (P12-R3).
 */
export function grantsActivation(event: Event): boolean {
  const pointer = (event as PointerEvent).pointerType ?? ''
  if (event.type === 'pointerdown') return pointer === 'mouse'
  if (event.type === 'pointerup') return pointer !== 'mouse'
  return false
}

/** The keys that, with Ctrl (or Cmd), change a browser's page zoom. */
export const ZOOM_KEYS = new Set(['+', '=', '-', '_', '0'])

/**
 * Stops the browser's own page zoom, and returns the undo: a web page can not put that zoom back,
 * so the booth zooms its screen itself (screenZoom.ts). A desktop browser ignores the viewport's
 * no-zoom request, so pinches (touch-action, which leaves panning and sliders alone), Ctrl + wheel
 * (also a touchpad pinch) and the Ctrl +/- keys are each refused too.
 */
function lockPageZoom(): () => void {
  const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
  const before = viewport?.getAttribute('content') ?? null
  viewport?.setAttribute('content', NO_ZOOM)
  const page = document.documentElement
  const touchBefore = page.style.touchAction
  page.style.touchAction = 'pan-x pan-y'

  const wheel = (event: WheelEvent) => {
    if (event.ctrlKey) event.preventDefault()
  }
  const key = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && ZOOM_KEYS.has(event.key)) event.preventDefault()
  }
  document.addEventListener('wheel', wheel, { passive: false, capture: true })
  document.addEventListener('keydown', key, { capture: true })
  return () => {
    if (viewport && before !== null) viewport.setAttribute('content', before)
    page.style.touchAction = touchBefore
    document.removeEventListener('wheel', wheel, { capture: true })
    document.removeEventListener('keydown', key, { capture: true })
  }
}

/**
 * While the booth is on screen: no browser zoom, no long-press menu, no dragging pictures out,
 * and, for the real booth (`fullscreen`), the next touch after fullscreen was left asks for it
 * again. Everything is put back when the booth is left (Admin keeps its normal behaviour).
 */
export function useKioskMode(fullscreen: boolean): void {
  useEffect(() => lockPageZoom(), [])
  useEffect(() => {
    const refuse = (event: Event) => event.preventDefault()
    const touched = (event: Event) => {
      if (fullscreen && grantsActivation(event)) enterFullscreen()
    }
    document.addEventListener('contextmenu', refuse)
    document.addEventListener('dragstart', refuse)
    document.addEventListener('pointerdown', touched, { capture: true })
    document.addEventListener('pointerup', touched, { capture: true })
    return () => {
      document.removeEventListener('contextmenu', refuse)
      document.removeEventListener('dragstart', refuse)
      document.removeEventListener('pointerdown', touched, { capture: true })
      document.removeEventListener('pointerup', touched, { capture: true })
    }
  }, [fullscreen])
}

/** How often the booth checks it can still reach its server, and after how many misses. */
const CHECK_EVERY_MS = 5000
const MISSES_BEFORE_OFFLINE = 2
/** A check not answered within this time is a miss (a server that accepts but never answers). */
export const CHECK_DEADLINE_MS = 4000

/**
 * Whether the booth can reach its server. Two missed checks in a row make it "offline"; the
 * first healthy answer after that makes it "online" again. A check not answered within its
 * deadline is a miss, and a new check never starts while one is still out, so a late answer can
 * not override a newer one (P12-R2). `check` should be cheap (the health route).
 */
export function useServerReachable(
  check: (signal: AbortSignal) => Promise<unknown>,
  lastContact?: () => number,
): boolean {
  const [online, setOnline] = useState(true)
  const misses = useRef(0)
  const latest = useRef({ check, lastContact })
  useEffect(() => {
    latest.current = { check, lastContact }
  })
  useEffect(() => {
    let alive = true
    let active: AbortController | undefined
    const probe = async () => {
      if (active) return
      const controller = new AbortController()
      active = controller
      // Neither promise can fail: an error answer is simply not a healthy one.
      const answer = latest.current.check(controller.signal).then(
        () => true,
        () => false,
      )
      const settled = await settleWithin(answer, CHECK_DEADLINE_MS)
      if (settled === 'late') controller.abort()
      active = undefined
      if (!alive) return
      const healthy = settled === 'done' && (await answer)
      const contacted = (latest.current.lastContact?.() ?? Number.NEGATIVE_INFINITY)
        >= Date.now() - CHECK_EVERY_MS
      if (healthy || contacted) {
        misses.current = 0
        setOnline(true)
      } else {
        misses.current += 1
        if (misses.current >= MISSES_BEFORE_OFFLINE) setOnline(false)
      }
    }
    const timer = window.setInterval(() => void probe(), CHECK_EVERY_MS)
    const lost = () => void probe()
    window.addEventListener('offline', lost)
    window.addEventListener('online', lost)
    return () => {
      alive = false
      active?.abort()
      window.clearInterval(timer)
      window.removeEventListener('offline', lost)
      window.removeEventListener('online', lost)
    }
  }, [])
  return online
}
