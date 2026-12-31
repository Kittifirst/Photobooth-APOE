import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type CSSProperties, type ReactNode } from 'react'

import type { Frame, ProfileSettings, RetakeMode, TemplateSummary } from '../../../shared/api/adminClient'
import { useAdminApi } from '../../../shared/api/AdminApiContext'
import { EventMessage, EventScreen } from '../../../shared/eventUi/EventUi'
import { FrameCarousel } from '../../../shared/eventUi/FrameCarousel'
import { StartScreen } from '../../../shared/eventUi/StartScreen'
import { headerTextFor, noticeForDisplay, type NoticeLayout, type StartNotice } from '../../../shared/eventUi/startNotice'
import { boothZoom } from '../../booth/boothZoom'
import { galleryFrames, groupedLayoutNames, offeredLayouts } from '../frameCatalog'
import { IconButton, PillGroup } from './ui/Controls'
import styles from './EventPreview.module.css'

type Mode = 'start' | 'frames'

interface EventPreviewProps {
  settings: ProfileSettings
  templates: TemplateSummary[]
  frames: Frame[] | undefined
  onNoticeChange?: ((update: (notice?: StartNotice) => StartNotice) => void) | undefined
}

interface ScreenSize {
  width: number
  height: number
}

/** Logical screen sizes the preview accepts (a phone up to a 4K display). */
const PREVIEW_LIMITS = { min: 320, max: 3840 } as const
const DEFAULT_PREVIEW_SIZE: ScreenSize = { width: 1080, height: 1920 }

const SIZE_PRESETS: (ScreenSize & { name: string })[] = [
  { name: 'Kiosk portrait', width: 1080, height: 1920 },
  { name: 'Kiosk landscape', width: 1920, height: 1080 },
  { name: 'TV portrait 4K', width: 2160, height: 3840 },
  { name: 'Tablet', width: 1280, height: 800 },
  { name: 'Phone', width: 390, height: 844 },
]

const RETAKE_LABELS: Record<RetakeMode, string> = {
  none: 'No retakes',
  per_photo: 'Retake any single photo',
  all: 'Retake all photos',
}

// The last preview size, kept in this browser only so the organizer need not type it again.
const PREVIEW_SIZE_SETTING = 'pb.admin.previewSize'

function rememberedSize(): ScreenSize {
  try {
    const saved = JSON.parse(window.localStorage.getItem(PREVIEW_SIZE_SETTING) ?? 'null') as unknown
    if (saved && typeof saved === 'object') {
      const { width, height } = saved as Record<string, unknown>
      const w = parseSide(String(width))
      const h = parseSide(String(height))
      if (w !== null && h !== null) return { width: w, height: h }
    }
  } catch {
    // Unreadable or unavailable storage: the default size.
  }
  return DEFAULT_PREVIEW_SIZE
}

function rememberSize(size: ScreenSize): void {
  try {
    window.localStorage.setItem(PREVIEW_SIZE_SETTING, JSON.stringify(size))
  } catch {
    // Storage may be unavailable; the size simply is not kept.
  }
}

function parseSide(text: string): number | null {
  if (!/^\d+$/.test(text.trim())) return null
  const value = Number(text)
  return value >= PREVIEW_LIMITS.min && value <= PREVIEW_LIMITS.max ? value : null
}

/**
 * Draws its children at a logical screen size and scales them down (never up) to fit the space
 * it is given, so the whole screen is always visible and nothing needs a scrollbar.
 */
function ScaledScreen({ size, children }: { size: ScreenSize; children: ReactNode }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState<ScreenSize | null>(null)

  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect
      if (box) setRoom({ width: box.width, height: box.height })
    })
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  const zoom = boothZoom(size.width, size.height)
  const scale = room ? Math.min(1, room.width / size.width, room.height / size.height) : 1
  const stageStyle = { '--preview-ratio': `${size.width} / ${size.height}` } as CSSProperties
  return (
    <div ref={stageRef} className={styles.stage} style={stageStyle}>
      <div
        className={styles.scaled}
        style={{ width: size.width * scale, height: size.height * scale }}
        data-testid="preview-screen"
        data-scale={scale.toFixed(4)}
      >
        <div
          className={styles.logical}
          style={{ width: size.width, height: size.height, transform: `scale(${scale})` }}
          data-testid="preview-viewport"
          data-width={size.width}
          data-height={size.height}
          data-booth-zoom={zoom}
        >
          <div
            className={styles.boothViewport}
            style={
              zoom === 1
                ? undefined
                : {
                    width: size.width / zoom,
                    height: size.height / zoom,
                    transform: `scale(${zoom})`,
                  }
            }
            data-testid="preview-booth-viewport"
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}

/** The participant screens exactly as the booth draws them, from the draft settings. */
function PreviewScreen({
  settings, templates, frames, mode, notice, onMoveNotice,
}: EventPreviewProps & {
  mode: Mode
  notice: NoticeLayout
  onMoveNotice?: ((position: Pick<NoticeLayout, 'x' | 'y'>) => void) | undefined
}) {
  const api = useAdminApi()
  const backgroundUrl = settings.background_asset_id
    ? api.assetContentUrl(settings.background_asset_id)
    : null
  const logoUrl = settings.logo_asset_id ? api.assetContentUrl(settings.logo_asset_id) : null
  const noticeImageUrl = settings.start_notice?.image_asset_id
    ? api.assetContentUrl(settings.start_notice.image_asset_id)
    : null

  const tokens = { ...settings.theme.tokens }
  if (settings.theme.text_outline) tokens.text_outline = settings.theme.text_outline
  if (mode === 'start') {
    return (
      <StartScreen
        tokens={tokens}
        backgroundImageUrl={backgroundUrl}
        logoUrl={logoUrl}
        startText={settings.start_button_text}
        title={settings.title}
        subtitle={settings.subtitle}
        notice={notice}
        noticeImageUrl={noticeImageUrl}
        activityName={headerTextFor(settings.start_notice)}
        onMoveNotice={onMoveNotice}
        label="Start screen preview"
        inert
      />
    )
  }

  const offered = galleryFrames(settings.enabled_layouts, frames ?? [], templates, (frame) =>
    api.framePreviewUrl(frame.id, 1, frame.sha256),
  )
  return (
    <EventScreen
      tokens={tokens}
      backgroundImageUrl={backgroundUrl}
      className={styles.galleryScreen}
      label="Frame selection preview"
    >
      {offered.length === 0 ? (
        <div className={styles.emptyGallery}>
          <EventMessage kind="info">No frames are available to participants yet.</EventMessage>
        </div>
      ) : (
        <FrameCarousel
          compact
          frames={offered}
          allowSurprise={settings.allow_surprise_me}
          // The same pop-up as the booth; in the preview, starting simply closes it.
          onStart={() => undefined}
        />
      )}
    </EventScreen>
  )
}

export function EventPreview({ settings, templates, frames, onNoticeChange }: EventPreviewProps) {
  const api = useAdminApi()
  const [mode, setMode] = useState<Mode>('start')
  const [expanded, setExpanded] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [imageError, setImageError] = useState<string | null>(null)
  const [size, setSizeState] = useState<ScreenSize>(rememberedSize)
  useEffect(() => {
    if (!expanded) return undefined
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExpanded(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [expanded])
  const [draft, setDraft] = useState(() => ({
    width: String(size.width),
    height: String(size.height),
  }))
  const setSize = (next: ScreenSize | ((current: ScreenSize) => ScreenSize)) =>
    setSizeState((current) => {
      const value = typeof next === 'function' ? next(current) : next
      rememberSize(value)
      return value
    })
  const key = size.width + 'x' + size.height
  const override = Boolean(settings.start_notice?.displays?.[key])
  const notice = noticeForDisplay(settings.start_notice, key)
  const updateNotice = (changes: Partial<NoticeLayout>) => onNoticeChange?.((current) => {
    const layout = { ...noticeForDisplay(current, key), ...changes }
    const header_text = current?.header_text ?? 'Photobooth'
    return current?.displays?.[key]
      ? { ...current, header_text, displays: { ...current.displays, [key]: layout } }
      : { ...current, header_text, default: layout }
  })
  const toggleOverride = (enabled: boolean) => onNoticeChange?.((current) => {
    const displays = enabled
      ? { ...current?.displays, [key]: noticeForDisplay(current) }
      : Object.fromEntries(Object.entries(current?.displays ?? {}).filter(([entry]) => entry !== key))
    return { ...current, header_text: current?.header_text ?? 'Photobooth', displays }
  })
  async function handleNoticeImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !onNoticeChange) return
    setImageError(null)
    setUploadingImage(true)
    try {
      const asset = await api.uploadAsset('logo', file)
      onNoticeChange((current) => ({
        ...current,
        header_text: current?.header_text ?? 'Photobooth',
        image_asset_id: asset.id,
      }))
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Could not upload image.')
    } finally {
      setUploadingImage(false)
    }
  }
  const clearNoticeImage = () =>
    onNoticeChange?.((current) => ({
      ...current,
      header_text: current?.header_text ?? 'Photobooth',
      image_asset_id: null,
    }))
  const overrideLimit = Object.keys(settings.start_notice?.displays ?? {}).length >= 32
  const widthOk = parseSide(draft.width) !== null
  const heightOk = parseSide(draft.height) !== null
  const orientation = size.height >= size.width ? 'portrait' : 'landscape'

  const apply = (next: ScreenSize) => {
    setSize(next)
    setDraft({ width: String(next.width), height: String(next.height) })
  }
  const edit = (side: 'width' | 'height', text: string) => {
    const nextDraft = { ...draft, [side]: text }
    setDraft(nextDraft)
    const value = parseSide(text)
    // An invalid value is only shown with its message; the preview keeps the last good size.
    if (value !== null) setSize((current) => ({ ...current, [side]: value }))
  }
  const swap = () => apply({ width: size.height, height: size.width })

  const retakeText = RETAKE_LABELS[settings.retake_mode]
  const layoutNames = groupedLayoutNames(
    offeredLayouts(settings.enabled_layouts, frames ?? [], templates),
    (key) => templates.find((t) => t.key === key)?.name ?? key,
    frames ?? [],
  )
  const sizeError = `Enter a whole number from ${PREVIEW_LIMITS.min} to ${PREVIEW_LIMITS.max} px.`

  return (
    <section aria-label="Event preview" data-testid="preparation-preview" className={styles.previewSection}>
      <div className={styles.previewTop}>
        <h2 className={styles.previewHeading}>Preview</h2>
        <PillGroup
          label="Preview screen"
          options={[
            { value: 'start', label: 'Start screen' },
            { value: 'frames', label: 'Frame selection' },
          ]}
          value={mode}
          onChange={(value) => setMode(value as Mode)}
        />
        <select
          className={styles.presetSelect}
          aria-label="Common screen sizes"
          value={SIZE_PRESETS.find((p) => p.width === size.width && p.height === size.height)?.name ?? ''}
          onChange={(e) => {
            const preset = SIZE_PRESETS.find((p) => p.name === e.target.value)
            if (preset) apply(preset)
          }}
        >
          <option value="" disabled>
            Custom size
          </option>
          {SIZE_PRESETS.map((preset) => (
            <option key={preset.name} value={preset.name}>
              {preset.name} ({preset.width} × {preset.height})
            </option>
          ))}
        </select>
        <button
          type="button"
          className={styles.expandButton}
          onClick={() => setExpanded(true)}
        >
          Expand
        </button>
      </div>

      <div className={styles.sizeControls} role="group" aria-label="Preview screen size">
        <label className={styles.sizeField}>
          <span>Width</span>
          <input
            type="number"
            inputMode="numeric"
            min={PREVIEW_LIMITS.min}
            max={PREVIEW_LIMITS.max}
            value={draft.width}
            aria-label="Preview width in pixels"
            aria-invalid={!widthOk}
            aria-describedby={!widthOk ? 'preview-size-error' : undefined}
            onChange={(e) => edit('width', e.target.value)}
            onBlur={() => !widthOk && setDraft((d) => ({ ...d, width: String(size.width) }))}
          />
        </label>
        <IconButton icon="swap" label="Swap width and height" onClick={swap} />
        <label className={styles.sizeField}>
          <span>Height</span>
          <input
            type="number"
            inputMode="numeric"
            min={PREVIEW_LIMITS.min}
            max={PREVIEW_LIMITS.max}
            value={draft.height}
            aria-label="Preview height in pixels"
            aria-invalid={!heightOk}
            aria-describedby={!heightOk ? 'preview-size-error' : undefined}
            onChange={(e) => edit('height', e.target.value)}
            onBlur={() => !heightOk && setDraft((d) => ({ ...d, height: String(size.height) }))}
          />
        </label>
        <PillGroup
          label="Orientation"
          options={[
            { value: 'portrait', label: 'Portrait' },
            { value: 'landscape', label: 'Landscape' },
          ]}
          value={orientation}
          onChange={(value) => {
            if (value !== orientation) swap()
          }}
        />
        <span className={styles.sizeText} data-testid="preview-size" aria-live="polite">
          {size.width} × {size.height} px
        </span>
      </div>      {(!widthOk || !heightOk) && (
        <p id="preview-size-error" role="alert" className={styles.sizeError}>
          {sizeError} The preview keeps {size.width} × {size.height} px.
        </p>
      )}

      <div data-testid="event-preview" className={styles.screenBox}>
        <ScaledScreen size={size}>
          <PreviewScreen
            settings={settings}
            templates={templates}
            frames={frames}
            mode={mode}
            notice={notice}
            onMoveNotice={onNoticeChange ? updateNotice : undefined}
          />
        </ScaledScreen>
      </div>
      {mode === 'start' && onNoticeChange && (
        <fieldset className={styles.noticeControls}>
          <legend>Start screen notice</legend>
          <label className={styles.noticeOverride}>
            <input
              type="checkbox"
              checked={override}
              disabled={!override && overrideLimit}
              onChange={(event) => toggleOverride(event.target.checked)}
            />
            Customize for {size.width} × {size.height}
          </label>
          <p className={styles.caption}>
            {override ? 'Editing this screen size.' : 'Editing the default for this event.'}
            {' '}Drag the notice in the preview to move it.
            {!override && overrideLimit && ' Remove a custom size to add another.'}
          </p>
          <label>
            Notice text ({notice.text.length}/2000)
            <textarea
              aria-label="Notice text"
              value={notice.text}
              maxLength={2000}
              rows={3}
              placeholder="Leave blank to hide text"
              onChange={(event) => updateNotice({ text: event.target.value })}
            />
          </label>
          <div className={styles.noticeImageRow}>
            <label className={styles.noticeImageUpload}>
              <span>{uploadingImage ? 'Uploading image…' : 'Notice image (optional)'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg"
                disabled={uploadingImage}
                onChange={(event) => void handleNoticeImage(event)}
              />
            </label>
            {settings.start_notice?.image_asset_id && (
              <button type="button" className={styles.noticeSmallBtn} onClick={clearNoticeImage}>
                Remove image
              </button>
            )}
          </div>
          {imageError && (
            <p role="alert" className={styles.sizeError}>
              {imageError}
            </p>
          )}
          <div className={styles.noticeSliders}>
            <label>
              Text color
              <input type="color" value={notice.color} onChange={(event) => updateNotice({ color: event.target.value })} />
            </label>
            <label>
              Background
              <select
                aria-label="Notice background"
                value={notice.bg_mode}
                onChange={(event) =>
                  updateNotice({ bg_mode: event.target.value as NoticeLayout['bg_mode'] })
                }
              >
                <option value="auto">Auto contrast</option>
                <option value="color">Custom color</option>
                <option value="transparent">Transparent</option>
              </select>
            </label>
            {notice.bg_mode === 'color' && (
              <label>
                Background color
                <input
                  type="color"
                  value={notice.bg_color}
                  onChange={(event) => updateNotice({ bg_color: event.target.value })}
                />
              </label>
            )}
            <label className={styles.noticeOverride}>
              <input
                type="checkbox"
                checked={notice.scroll}
                onChange={(event) => updateNotice({ scroll: event.target.checked })}
              />
              Scroll text
            </label>
            <label className={styles.noticeOverride}>
              <input
                type="checkbox"
                checked={Boolean(notice.border_color)}
                onChange={(event) =>
                  updateNotice({ border_color: event.target.checked ? notice.color : null })
                }
              />
              Border
            </label>
            {notice.border_color && (
              <label>
                Border color
                <input
                  type="color"
                  value={notice.border_color}
                  onChange={(event) => updateNotice({ border_color: event.target.value })}
                />
              </label>
            )}
            <label className={styles.noticeOverride}>
              <input
                type="checkbox"
                checked={Boolean(notice.text_outline)}
                onChange={(event) =>
                  updateNotice({ text_outline: event.target.checked ? '#ffffff' : null })
                }
              />
              Text outline
            </label>
            {notice.text_outline && (
              <label>
                Outline color
                <input
                  type="color"
                  value={notice.text_outline}
                  onChange={(event) => updateNotice({ text_outline: event.target.value })}
                />
              </label>
            )}
          </div>
          <div className={styles.noticeSliders}>
            <label>
              Text size ({notice.size} px)
              <input
                type="range" aria-label="Notice text size" min={6} max={64} value={notice.size}
                onChange={(event) => updateNotice({ size: event.target.valueAsNumber })}
              />
            </label>
            <label>
              Box width ({notice.width_pct === 0 ? 'Auto' : `${notice.width_pct}%`})
              <input
                type="range"
                aria-label="Notice box width"
                min={0}
                max={100}
                step={5}
                value={notice.width_pct}
                onChange={(event) => {
                  const v = event.target.valueAsNumber
                  updateNotice({ width_pct: v < 10 ? 0 : v })
                }}
              />
            </label>
            <label>
              Min height ({notice.min_height_px === 0 ? 'Auto' : `${notice.min_height_px} px`})
              <input
                type="range"
                aria-label="Notice minimum height"
                min={0}
                max={600}
                step={10}
                value={notice.min_height_px}
                onChange={(event) => {
                  const v = event.target.valueAsNumber
                  updateNotice({ min_height_px: v < 20 ? 0 : v })
                }}
              />
            </label>
            <label>
              Horizontal position
              <input
                type="range" min={0} max={100} value={notice.x}
                onChange={(event) => updateNotice({ x: event.target.valueAsNumber })}
              />
            </label>
            <label>
              Vertical position
              <input
                type="range" min={0} max={100} value={notice.y}
                onChange={(event) => updateNotice({ y: event.target.valueAsNumber })}
              />
            </label>
          </div>
        </fieldset>
      )}
      {expanded && (
        <div
          className={styles.expandBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Expanded preview"
          onClick={(event) => {
            if (event.target === event.currentTarget) setExpanded(false)
          }}
        >
          <div className={styles.expandDialog}>
            <div className={styles.expandBar}>
              <span>
                Preview ({size.width} × {size.height} px)
                {mode === 'start' && onNoticeChange ? ' — Drag the notice to move it' : ''}
              </span>
              <button
                type="button"
                className={styles.expandButton}
                onClick={() => setExpanded(false)}
              >
                Close
              </button>
            </div>
            <div className={styles.expandStage}>
              <ScaledScreen size={size}>
                <PreviewScreen
                  settings={settings}
                  templates={templates}
                  frames={frames}
                  mode={mode}
                  notice={notice}
                  onMoveNotice={onNoticeChange ? updateNotice : undefined}
                />
              </ScaledScreen>
            </div>
          </div>
        </div>
      )}
      <p className={styles.caption}>
        <span>{settings.mirror ? 'Mirror: on' : 'Mirror: off'}</span>,{' '}
        <span>Timeout: {settings.inactivity_timeout_s} s</span>, <span>{retakeText}</span>
        {layoutNames.length > 0 && <span>. Layouts offered: {layoutNames.join(', ')}</span>}
        <span>. Countdown: {Number.isInteger(settings.countdown_seconds) ? settings.countdown_seconds : '?'} s</span>
      </p>
    </section>
  )
}
