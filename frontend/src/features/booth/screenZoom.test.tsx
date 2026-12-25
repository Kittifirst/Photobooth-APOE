// The browser's zoom is refused; the booth zooms its own screen and can put it back.
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useKioskMode } from './kiosk'
import { MAX_SCREEN_ZOOM, zoomAt } from './screenZoom'

const ctrlWheel = () => new WheelEvent('wheel', { ctrlKey: true, cancelable: true, bubbles: true })
const ctrlPlus = () =>
  new KeyboardEvent('keydown', { key: '+', ctrlKey: true, cancelable: true, bubbles: true })
/** True when the event's own action was refused. */
const refused = (event: Event) => !document.body.dispatchEvent(event)
const size = { width: 1000, height: 2000 }
const normal = { scale: 1, x: 0, y: 0 }

describe('booth zoom', () => {
  it('refuses the browser zoom and puts everything back on leaving', () => {
    const { unmount } = renderHook(() => useKioskMode(false))
    expect(document.documentElement.style.touchAction).toBe('pan-x pan-y')
    expect(refused(ctrlWheel())).toBe(true)
    expect(refused(ctrlPlus())).toBe(true)
    expect(refused(new WheelEvent('wheel', { cancelable: true, bubbles: true }))).toBe(false)
    unmount()
    expect(document.documentElement.style.touchAction).toBe('')
    expect(refused(ctrlWheel())).toBe(false)
  })

  it('keeps the point under the fingers in place', () => {
    const at = { x: 500, y: 1000 }
    expect(zoomAt(normal, 2, at, at, size)).toEqual({ scale: 2, x: -500, y: -1000 })
  })

  it('never shows past the edges, passes the limit or shrinks below normal', () => {
    const corner = { x: 0, y: 0 }
    expect(zoomAt(normal, 9, corner, { x: 300, y: 300 }, size)).toEqual({
      scale: MAX_SCREEN_ZOOM, x: 0, y: 0,
    })
    expect(zoomAt({ scale: 2, x: -500, y: -500 }, 0.4, corner, corner, size)).toEqual(normal)
  })
})
