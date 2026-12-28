import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'

import type { ThemeTokens } from '../eventTheme/theme'
import { EventButton, EventScreen } from './EventUi'
import type { NoticeLayout } from './startNotice'
import styles from './StartScreen.module.css'
import clientLogo from '../../assets/a-place-on-earth-logo.png'

// Guest activity label needs consistent contrast over arbitrary event photography.
const activityTitleStyle = {
  '--booth-title-fill': '#111111',
  '--booth-title-outline': '#ffffff',
  '--booth-title-glow': '#ffffffb3',
} as CSSProperties

type MoveNotice = (position: Pick<NoticeLayout, 'x' | 'y'>) => void

function Notice({
  notice,
  onMove,
  inTestBooth,
}: {
  notice: NoticeLayout
  onMove?: MoveNotice | undefined
  inTestBooth?: boolean | undefined
}) {
  const dragRef = useRef<{ x: number; y: number } | null>(null)

  function startDrag(event: PointerEvent<HTMLParagraphElement>) {
    if (!onMove || event.button !== 0 || !event.isPrimary) return
    const box = event.currentTarget.getBoundingClientRect()
    dragRef.current = { x: event.clientX - box.left, y: event.clientY - box.top }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent<HTMLParagraphElement>) {
    const element = event.currentTarget
    const drag = dragRef.current
    if (!drag || !element.hasPointerCapture(event.pointerId) || !element.parentElement) return
    const bounds = element.parentElement.getBoundingClientRect()
    const box = element.getBoundingClientRect()
    const percentage = (offset: number, travel: number) =>
      Math.round(100 * Math.max(0, Math.min(1, offset / Math.max(1, travel))))
    onMove?.({
      x: percentage(event.clientX - bounds.left - drag.x, bounds.width - box.width),
      y: percentage(event.clientY - bounds.top - drag.y, bounds.height - box.height),
    })
  }

  if (!notice.text.trim()) return null
  const color = notice.color
  const rgb = [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16) / 255)
  const [red = 0, green = 0, blue = 0] = rgb.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  )
  const light = red * 0.2126 + green * 0.7152 + blue * 0.0722 > 0.179
  return (
    <div className={styles.noticeArea} data-test-booth={inTestBooth ? '' : undefined}>
      <p
        className={styles.notice}
        data-testid="start-notice"
        data-editing={onMove ? '' : undefined}
        style={{
          '--notice-x': notice.x + '%',
          '--notice-y': notice.y + '%',
          color,
          backgroundColor: light ? '#000000' : '#ffffff',
          fontSize: notice.size,
        } as CSSProperties}
        onPointerDown={onMove ? startDrag : undefined}
        onPointerMove={onMove ? move : undefined}
        onLostPointerCapture={
          onMove
            ? () => {
                dragRef.current = null
              }
            : undefined
        }
      >
        {notice.text}
      </p>
    </div>
  )
}

interface StartScreenProps {
  tokens: ThemeTokens
  backgroundImageUrl?: string | null
  logoUrl?: string | null
  /** The profile's Start button text; "Start" when empty. */
  startText: string
  title?: string | undefined
  subtitle?: string | undefined
  notice?: NoticeLayout | undefined
  onMoveNotice?: MoveNotice | undefined
  inTestBooth?: boolean | undefined
  activityName?: string
  onStart?: () => void
  label?: string
  /** Previews: the button is shown but not in the Tab order. */
  inert?: boolean
}

/** The client's own logo ("a Place on earth ."), used when the event has no logo (or it can not be loaded). */
function DefaultMark() {
  return <img src={clientLogo} alt="a Place on earth ." className={styles.logo} />
}

/**
 * The participant start screen: the event background, an optional activity name, a centred logo and a large Start
 * button, with the event's optional notice.
 */
export function StartScreen({
  tokens,
  backgroundImageUrl,
  logoUrl,
  startText,
  title,
  subtitle,
  notice,
  onMoveNotice,
  inTestBooth = false,
  activityName,
  onStart,
  label = 'Start screen',
  inert = false,
}: StartScreenProps) {
  const [failedLogo, setFailedLogo] = useState<string | null>(null)
  const showLogo = Boolean(logoUrl) && failedLogo !== logoUrl
  const heading = title?.trim() ?? ''
  const body = subtitle?.trim() ?? ''
  return (
    <EventScreen
      tokens={tokens}
      backgroundImageUrl={backgroundImageUrl ?? null}
      className={styles.start}
      label={label}
    >
      {notice && <Notice notice={notice} onMove={onMoveNotice} inTestBooth={inTestBooth} />}
      <div className={styles.center} data-testid="start-screen">
        {activityName && <h1 className={styles.activityName} style={activityTitleStyle}>{activityName}</h1>}
        {showLogo && logoUrl ? (
          <img
            src={logoUrl}
            alt="Event logo"
            className={styles.logo}
            onError={() => setFailedLogo(logoUrl)}
          />
        ) : (
          <DefaultMark />
        )}
        {(heading || body) && (
          <div className={styles.copy}>
            {heading && <h2 className={styles.title}>{heading}</h2>}
            {body && <p className={styles.subtitle}>{body}</p>}
          </div>
        )}
        <EventButton
          variant="primary"
          className={styles.startButton}
          onClick={onStart}
          {...(inert ? { tabIndex: -1 } : {})}
        >
          {startText.trim() || 'Start'}
        </EventButton>
      </div>
    </EventScreen>
  )
}
