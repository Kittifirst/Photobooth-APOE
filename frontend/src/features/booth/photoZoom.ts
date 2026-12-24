/**
 * Zooming in before the photos: the guest picks how close the photos are, the camera preview
 * shows exactly that, and each photo is cut to it before it is sent.
 *
 * A zoom of 2 keeps the middle half of the camera's picture (half as wide, half as high). The
 * preview scales the picture up from its centre by the same amount, so the photo slot shows what
 * the print keeps. The booth suggests a zoom from the faces it finds: the people in front fill
 * about a third of the photo's height.
 */

export const MIN_ZOOM = 1
export const MAX_ZOOM = 3
export const ZOOM_STEP = 0.1
/** The suggestion: a face is this share of the photo's height. */
export const FACE_SHARE = 1 / 3

/** A face, as shares of the camera's picture (0 to 1), as the server reports it. */
export interface FoundFace {
  x: number
  y: number
  w: number
  h: number
}

export function clampZoom(zoom: number): number {
  const stepped = Math.round(zoom / ZOOM_STEP) * ZOOM_STEP
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(stepped * 100) / 100))
}

/**
 * Only the person nearest the camera counts: the biggest face. Anybody further back (walking
 * past, waiting their turn) never moves the zoom.
 */
export function frontFaces(faces: FoundFace[]): FoundFace[] {
  const nearest = faces.reduce<FoundFace | null>(
    (best, face) => (best === null || face.h > best.h ? face : best),
    null,
  )
  return nearest ? [nearest] : []
}

/**
 * A steady zoom from the last few suggestions: their middle value, so one odd reading (a turned
 * head, a hand in front) never makes the picture jump.
 */
export function steadyZoom(recent: number[]): number | null {
  if (recent.length === 0) return null
  const sorted = [...recent].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? null
}

/** The zoom only moves when the suggestion has changed by at least this much. */
export const ZOOM_DEADBAND = 0.2

/**
 * The zoom that makes the nearest face about a third of the photo's height, without cutting it
 * out of the photo. Null when there is no face to go by.
 *
 * `cameraAspect` is the camera picture's width / height; `slotAspect` the photo slot's.
 */
export function suggestZoom(
  faces: FoundFace[],
  cameraAspect: number,
  slotAspect: number,
): number | null {
  const front = frontFaces(faces)
  if (front.length === 0 || cameraAspect <= 0 || slotAspect <= 0) return null
  // The part of the camera picture the slot shows before any zoom (it covers the slot).
  const slotWidth = cameraAspect > slotAspect ? slotAspect / cameraAspect : 1
  const slotHeight = cameraAspect > slotAspect ? 1 : cameraAspect / slotAspect
  const faceHeight = Math.max(...front.map((face) => face.h))
  let zoom = (slotHeight * FACE_SHARE) / faceHeight
  // The face stays in, with room for hair above and a chin below.
  const reachX = Math.max(
    ...front.flatMap((face) => [
      Math.abs(face.x - face.w * 0.25 - 0.5),
      Math.abs(face.x + face.w * 1.25 - 0.5),
    ]),
  )
  const reachY = Math.max(
    ...front.flatMap((face) => [
      Math.abs(face.y - face.h * 0.35 - 0.5),
      Math.abs(face.y + face.h * 1.15 - 0.5),
    ]),
  )
  if (reachX > 0) zoom = Math.min(zoom, slotWidth / 2 / reachX)
  if (reachY > 0) zoom = Math.min(zoom, slotHeight / 2 / reachY)
  return clampZoom(Math.floor(zoom / ZOOM_STEP) * ZOOM_STEP)
}

/** The middle 1/zoom of a picture: the part a photo keeps at this zoom. */
export function zoomedArea(
  width: number,
  height: number,
  zoom: number,
): { x: number; y: number; width: number; height: number } {
  const keptWidth = Math.round(width / zoom)
  const keptHeight = Math.round(height / zoom)
  return {
    x: Math.round((width - keptWidth) / 2),
    y: Math.round((height - keptHeight) / 2),
    width: keptWidth,
    height: keptHeight,
  }
}

/**
 * The photo cut to the chosen zoom (never enlarged: the print scales it once, as always). At no
 * zoom, or where this browser can not cut pictures, the photo is sent as the camera took it.
 */
export async function zoomPhoto(photo: Blob, zoom: number): Promise<Blob> {
  if (zoom <= MIN_ZOOM + 0.001) return photo
  try {
    const picture = await createImageBitmap(photo)
    const area = zoomedArea(picture.width, picture.height, zoom)
    const canvas = document.createElement('canvas')
    canvas.width = area.width
    canvas.height = area.height
    const context = canvas.getContext('2d')
    if (!context) {
      picture.close()
      return photo
    }
    context.drawImage(
      picture,
      area.x,
      area.y,
      area.width,
      area.height,
      0,
      0,
      area.width,
      area.height,
    )
    picture.close()
    const cut = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.95),
    )
    return cut ?? photo
  } catch {
    return photo
  }
}

/** A small still of what the preview shows now, for finding faces; null if it can not be made. */
export async function previewStill(video: HTMLVideoElement): Promise<Blob | null> {
  const width = video.videoWidth
  const height = video.videoHeight
  if (!width || !height) return null
  const scale = Math.min(1, 480 / width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  try {
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8))
  } catch {
    return null
  }
}

const ZOOM_KEY = 'pb.booth.zoom.'

/** The zoom chosen for this visit, so a reload keeps it; null if none was chosen yet. */
export function rememberedZoom(sessionId: string): number | null {
  try {
    const value = sessionStorage.getItem(ZOOM_KEY + sessionId)
    const zoom = Number(value)
    return value === null || !Number.isFinite(zoom) ? null : clampZoom(zoom)
  } catch {
    return null
  }
}

export function rememberZoom(sessionId: string, zoom: number): void {
  try {
    sessionStorage.setItem(ZOOM_KEY + sessionId, String(zoom))
  } catch {
    // Storage may be unavailable; the zoom then lasts as long as this screen.
  }
}

/** Where a face sits in the photo slot's preview, in percent of the slot (left, top, size). */
export interface FaceMark {
  left: number
  top: number
  width: number
  height: number
}

/**
 * The faces placed over the preview exactly as the preview shows the camera: it covers the slot,
 * is enlarged from the centre by the zoom, and may be mirrored.
 */
export function faceMarks(
  faces: FoundFace[],
  cameraAspect: number,
  slotAspect: number,
  zoom: number,
  mirror: boolean,
): FaceMark[] {
  if (cameraAspect <= 0 || slotAspect <= 0) return []
  const shownWidth = cameraAspect > slotAspect ? slotAspect / cameraAspect : 1
  const shownHeight = cameraAspect > slotAspect ? 1 : cameraAspect / slotAspect
  return faces.map((face) => {
    const left = 50 + (((face.x - 0.5) / shownWidth) * 100) * zoom
    const top = 50 + (((face.y - 0.5) / shownHeight) * 100) * zoom
    const width = ((face.w / shownWidth) * 100) * zoom
    const height = ((face.h / shownHeight) * 100) * zoom
    return { left: mirror ? 100 - left - width : left, top, width, height }
  })
}
