import { useCallback, useEffect, useRef, useState } from 'react'

import {
  DEFAULT_WAIT_LOOK,
  waitAddress,
  waitChanges,
  type WaitLook,
  type WaitStyle,
} from '../../shared/waitScreen'
import styles from './PhotoWait.module.css'

/**
 * The waiting screen shown while the booth makes and uploads the finished photos (in place of a
 * spinner). The event chooses the look: Santa, a New Year snowman, a gift box or a Valentine carousel. Each is a page of
 * its own (public/*-animation.html, see shared/waitScreen.ts) in a same-origin frame:
 *
 * - it starts by itself and says `print:ready` once it runs;
 * - while the photos go up to Google Drive the booth sends how far they are (`print:progress`),
 *   and Santa flies slower or faster (or circles once more) to arrive when they are done (the other
 *   looks repeat their quiet part until the photos are ready);
 * - when the photos are ready the booth sends `print:finish` (with the photo to show), the scene
 *   plays its ending and says `print:done`, and only then does `onDone` run;
 * - the event's own words (`headline`, set in Admin) are shown at the top of the screen.
 *
 * One run lasts about 17 seconds, so guests see the whole delivery. When the animation did not
 * load (or never answers), the booth goes on as soon as the photos are ready, or later at most
 * by ENDING_LIMIT_MS.
 */

/**
 * How long one run of the animation lasts: Santa's whole delivery takes about this long even when
 * the photos are ready sooner (a slower upload to Google Drive makes it longer, never shorter).
 */
const EXPECTED_MS = 17000
/** The longest the booth waits for the ending once the photos are ready (the run plus margin). */
const ENDING_LIMIT_MS = EXPECTED_MS + 8000

interface PhotoWaitProps {
  /** The event's words above the animation (empty: none). */
  headline?: string
  /** How far the upload is (0 to 1), or null while it is not known. */
  progress?: number | null | undefined
  /** The photos are ready: the animation plays its ending, then `onDone` runs (once). */
  ready: boolean
  /** A finished photo (same-origin URL) the animation delivers at its ending. */
  photo?: string | null | undefined
  onDone?: () => void
  /** For screen readers (and what the guest would read without the animation). */
  label: string
  /** The look the event chose. */
  look?: WaitStyle | undefined
  /** Letters of the words and every word the look shows. */
  details?: WaitLook | undefined
  /** The event's own picture or GIF behind the animation (same origin), or null for none. */
  background?: string | null | undefined
  /** A picture or GIF behind the scene, in front of the background (null: none). */
  middle?: string | null | undefined
  /** A picture or GIF on top of the whole scene (null: none). */
  front?: string | null | undefined
}

/** A look that becomes known (or changes) later starts its own page afresh. */
export function PhotoWait(props: PhotoWaitProps) {
  return <WaitFrame key={props.look ?? 'santa'} {...props} />
}

function WaitFrame({
  headline = '',
  progress = null,
  ready,
  photo,
  onDone,
  label,
  look = 'santa',
  details = DEFAULT_WAIT_LOOK,
  background = null,
  middle = null,
  front = null,
}: PhotoWaitProps) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [running, setRunning] = useState(false)
  const finished = useRef(false)
  const doneRef = useRef(onDone)
  useEffect(() => {
    doneRef.current = onDone
  }, [onDone])

  // The address is fixed once: a change of words is sent to the running page, never reloads it.
  const [{ src, changes }] = useState(() => {
    const start = { style: look, words: headline, background, middle, front, look: details }
    return {
      src: waitAddress(start, { picker: '0', auto: '0', duration: String(EXPECTED_MS) }),
      changes: waitChanges(start),
    }
  })

  const send = useCallback((message: Record<string, unknown>) => {
    // Same origin only: the photo address never leaves the booth.
    frame.current?.contentWindow?.postMessage(message, window.location.origin)
  }, [])

  const finish = useCallback(() => {
    if (finished.current) return
    finished.current = true
    doneRef.current?.()
  }, [])

  // What the animation says.
  useEffect(() => {
    const hear = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== window.location.origin) {
        return
      }
      const type = (event.data as { type?: unknown } | null)?.type
      if (type === 'print:ready') setRunning(true)
      else if (type === 'print:done') finish()
    }
    window.addEventListener('message', hear)
    return () => window.removeEventListener('message', hear)
  }, [finish])

  // The event's words, picture and look, also when they arrive after the animation started.
  useEffect(() => {
    if (!running) return
    changes({ style: look, words: headline, background, middle, front, look: details }).forEach(send)
  }, [running, look, headline, background, middle, front, details, changes, send])

  // How far the upload is: Santa paces himself by it.
  useEffect(() => {
    if (running && progress !== null && !ready) send({ type: 'print:progress', value: progress })
  }, [progress, ready, running, send])

  // The photos are ready: let the scene end (or go on at once when there is no scene).
  useEffect(() => {
    if (!ready) return undefined
    if (!running) {
      finish()
      return undefined
    }
    send({ type: 'print:finish', photo: photo ?? undefined })
    const limit = window.setTimeout(finish, ENDING_LIMIT_MS)
    return () => window.clearTimeout(limit)
  }, [ready, running, photo, send, finish])

  return (
    <div className={styles.wait} role="status" data-testid="photo-wait" data-look={look}>
      <p className={styles.label}>{label}</p>
      <iframe
        ref={frame}
        className={styles.frame}
        src={src}
        title="Waiting animation"
        aria-hidden="true"
        tabIndex={-1}
      />
    </div>
  )
}
