import { describe, expect, it } from 'vitest'

import {
  clampZoom,
  faceMarks,
  frontFaces,
  MAX_ZOOM,
  steadyZoom,
  suggestZoom,
  zoomedArea,
} from './photoZoom'

// A 16:9 camera, a 3:2 photo slot: the slot shows the camera's full height.
const CAMERA = 16 / 9
const SLOT = 3 / 2

describe('suggestZoom', () => {
  it('zooms in on one person far away until the face is a third of the photo', () => {
    const face = { x: 0.47, y: 0.4, w: 0.04, h: 0.1 }
    // A face 10% of the picture's height needs 3.33×; the scale bar stops at 3×.
    expect(suggestZoom([face], CAMERA, SLOT)).toBe(MAX_ZOOM)
    const nearer = { x: 0.45, y: 0.35, w: 0.08, h: 0.2 }
    // 20% of the height: 1/(3 × 0.2) = 1.67, rounded down to the scale bar's step.
    expect(suggestZoom([nearer], CAMERA, SLOT)).toBe(1.6)
  })

  it('goes by the nearest face only', () => {
    const near = { x: 0.45, y: 0.35, w: 0.08, h: 0.2 }
    const further = { x: 0.2, y: 0.3, w: 0.06, h: 0.15 }
    const behind = { x: 0.9, y: 0.1, w: 0.02, h: 0.04 }
    expect(frontFaces([further, near, behind])).toEqual([near])
    expect(suggestZoom([further, near, behind], CAMERA, SLOT)).toBe(
      suggestZoom([near], CAMERA, SLOT),
    )
  })

  it('never zooms the nearest face out of the photo', () => {
    const offCentre = { x: 0.2, y: 0.35, w: 0.05, h: 0.1 }
    const zoom = suggestZoom([offCentre], CAMERA, SLOT) ?? 1
    const half = SLOT / CAMERA / 2 / zoom
    expect(0.5 - half).toBeLessThanOrEqual(0.2)
  })

  it('suggests nothing without a face, and never less than no zoom', () => {
    expect(suggestZoom([], CAMERA, SLOT)).toBeNull()
    const close = { x: 0.3, y: 0.1, w: 0.4, h: 0.7 }
    expect(suggestZoom([close], CAMERA, SLOT)).toBe(1)
  })
})

describe('zoom helpers', () => {
  it('keeps the scale bar between 1× and 3× in steps of 0.1', () => {
    expect(clampZoom(0.4)).toBe(1)
    expect(clampZoom(1.26)).toBe(1.3)
    expect(clampZoom(9)).toBe(3)
  })

  it('keeps the middle of the picture at a zoom', () => {
    expect(zoomedArea(3840, 2160, 2)).toEqual({ x: 960, y: 540, width: 1920, height: 1080 })
    expect(zoomedArea(1280, 960, 1)).toEqual({ x: 0, y: 0, width: 1280, height: 960 })
  })
})

describe('steadyZoom', () => {
  it('ignores one odd reading', () => {
    expect(steadyZoom([1.8, 1.0, 1.9])).toBe(1.8)
    expect(steadyZoom([])).toBeNull()
  })
})

describe('faceMarks', () => {
  // A 4:3 camera in a 4:3 slot: the preview shows the whole picture.
  it('puts a face where the preview shows it, zoomed from the centre and mirrored', () => {
    const face = { x: 0.6, y: 0.4, w: 0.1, h: 0.2 }
    expect(faceMarks([face], 4 / 3, 4 / 3, 1, false)[0]).toEqual({
      left: 60,
      top: 40,
      width: 10,
      height: 20,
    })
    const zoomed = faceMarks([face], 4 / 3, 4 / 3, 2, false)[0]
    expect(zoomed?.left).toBeCloseTo(70)
    expect(zoomed?.top).toBeCloseTo(30)
    expect(zoomed?.width).toBeCloseTo(20)
    expect(faceMarks([face], 4 / 3, 4 / 3, 1, true)[0]?.left).toBeCloseTo(30)
  })
})
