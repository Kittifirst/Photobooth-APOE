// The booth's own zoom of its screen: pinch or Ctrl + wheel to look closer, one button to go back.
import { useCallback, useEffect, useState, type CSSProperties } from 'react'

import { ZOOM_KEYS } from './kiosk'

export const MAX_SCREEN_ZOOM = 3
/** A zoomed screen nobody touches goes back to normal for the next guest. */
export const IDLE_RESET_MS = 60_000
const MODAL = '[role="dialog"][aria-modal="true"]'

/** `x`, `y`: how far the enlarged screen is moved, in the screen's own pixels. */
export interface ScreenView {
  scale: number
  x: number
  y: number
}

const NORMAL: ScreenView = { scale: 1, x: 0, y: 0 }

/**
 * The view that shows the content point under `from` (before the gesture) under `to` (now), at
 * `scale`, without ever showing anything beyond the screen's own edges.
 */
export function zoomAt(
  view: ScreenView,
  scale: number,
  from: { x: number; y: number },
  to: { x: number; y: number },
  size: { width: number; height: number },
): ScreenView {
  const next = Math.min(MAX_SCREEN_ZOOM, Math.max(1, scale))
  // Almost normal snaps back, unless it is growing: a touchpad zooms in very small steps.
  if (next <= 1 || (next <= 1.01 && next <= view.scale)) return NORMAL
  const within = (at: number, length: number) => Math.min(0, Math.max(length * (1 - next), at))
  return {
    scale: next,
    x: within(to.x - ((from.x - view.x) / view.scale) * next, size.width),
    y: within(to.y - ((from.y - view.y) / view.scale) * next, size.height),
  }
}

/**
 * Two-finger pinch (and drag), Ctrl + wheel and Ctrl +/-/0 on the booth screen `screen`. One
 * finger keeps working as usual, and places with their own two-finger gestures
 * (`data-own-gestures`) keep them. With `enabled` false the screen always stays at normal size.
 */
export function useScreenZoom(screen: HTMLElement | null, enabled: boolean) {
  const [view, setView] = useState<ScreenView>(NORMAL)
  const reset = useCallback(() => setView(NORMAL), [])

  useEffect(() => {
    if (!screen || !enabled) return undefined
    let now = NORMAL
    let idle: number | undefined
    const sync = (next: ScreenView) => {
      // A dialog must be seen whole, so the screen stays at normal size while one is open.
      now = screen.querySelector(MODAL) ? NORMAL : next
      setView(now)
      wait()
    }
    const wait = () => {
      window.clearTimeout(idle)
      if (now.scale > 1) idle = window.setTimeout(normal, IDLE_RESET_MS)
    }
    const normal = () => sync(NORMAL)
    // Another part of the page (the button) may have put the size back.
    const current = () => {
      if (!screen.style.transform) now = NORMAL
      return now
    }
    const size = () => ({ width: screen.offsetWidth, height: screen.offsetHeight })
    /** A point on the display, in the screen's own pixels as if it were not zoomed. */
    const local = (clientX: number, clientY: number, at: ScreenView) => {
      const box = screen.getBoundingClientRect()
      const unit = box.width / (screen.offsetWidth * at.scale) || 1
      return { x: (clientX - box.left) / unit + at.x, y: (clientY - box.top) / unit + at.y }
    }

    let pinch: { view: ScreenView; middle: { x: number; y: number }; apart: number } | null = null
    const two = (event: TouchEvent) => {
      const [a, b] = [event.touches[0] as Touch, event.touches[1] as Touch]
      return {
        middle: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 },
        apart: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      }
    }
    const own = (event: TouchEvent) =>
      Array.from(event.touches).some(
        (touch) => touch.target instanceof Element && touch.target.closest('[data-own-gestures]'),
      )
    let pinched = false
    const start = (event: TouchEvent) => {
      if (event.touches.length === 1) pinched = false
      if (event.touches.length !== 2 || own(event)) return
      event.preventDefault()
      const at = current()
      const { middle, apart } = two(event)
      pinch = { view: at, middle: local(middle.x, middle.y, at), apart }
      pinched = true
    }
    const move = (event: TouchEvent) => {
      if (!pinch || event.touches.length !== 2) return
      event.preventDefault()
      const { middle, apart } = two(event)
      sync(
        zoomAt(
          pinch.view,
          pinch.view.scale * (apart / (pinch.apart || 1)),
          pinch.middle,
          local(middle.x, middle.y, current()),
          size(),
        ),
      )
    }
    const end = (event: TouchEvent) => {
      if (event.touches.length < 2) pinch = null
      if (event.touches.length === 0 && current().scale <= 1.01) normal()
      // Lifting the fingers after a pinch must not press whatever is under one of them.
      if (pinched && event.cancelable) event.preventDefault()
    }

    const step = (factor: number, point?: { x: number; y: number }) => {
      const at = current()
      const middle = point ?? { x: size().width / 2, y: size().height / 2 }
      sync(zoomAt(at, at.scale * factor, middle, middle, size()))
    }
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return
      step(Math.exp(-event.deltaY * 0.002), local(event.clientX, event.clientY, current()))
    }
    const key = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !ZOOM_KEYS.has(event.key)) return
      if (event.key === '0') sync(NORMAL)
      else step(event.key === '-' || event.key === '_' ? 0.8 : 1.25)
    }

    screen.addEventListener('touchstart', start, { passive: false })
    screen.addEventListener('touchmove', move, { passive: false })
    screen.addEventListener('touchend', end, { passive: false })
    screen.addEventListener('touchcancel', end)
    document.addEventListener('wheel', wheel, { capture: true, passive: true })
    document.addEventListener('keydown', key, { capture: true })
    screen.addEventListener('pointerdown', wait)
    window.addEventListener('resize', normal)
    const dialogs = new MutationObserver(() => {
      if (screen.querySelector(MODAL)) normal()
    })
    dialogs.observe(screen, { childList: true, subtree: true })
    return () => {
      window.clearTimeout(idle)
      dialogs.disconnect()
      screen.removeEventListener('pointerdown', wait)
      window.removeEventListener('resize', normal)
      screen.removeEventListener('touchstart', start)
      screen.removeEventListener('touchmove', move)
      screen.removeEventListener('touchend', end)
      screen.removeEventListener('touchcancel', end)
      document.removeEventListener('wheel', wheel, { capture: true })
      document.removeEventListener('keydown', key, { capture: true })
      setView(NORMAL)
    }
  }, [screen, enabled])

  const zoomed = view.scale > 1
  const box = screen ? { width: screen.offsetWidth, height: screen.offsetHeight } : null
  // Enlarged by a transform (nothing is laid out again) and clipped to the place it had.
  const style: CSSProperties | undefined =
    zoomed && box
      ? {
          transformOrigin: '0 0',
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          clipPath: `inset(${-view.y / view.scale}px ${box.width - (box.width - view.x) / view.scale}px ${
            box.height - (box.height - view.y) / view.scale
          }px ${-view.x / view.scale}px)`,
        }
      : undefined
  return { zoomed, style, reset }
}
