import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'

import { ApiError, type BoothSessionState, type ShotState } from '../../shared/api/client'
import { useApiClient } from '../../shared/api/ApiClientContext'
import {
  CameraError,
  PC_PHOTO_BUDGET_MS,
  cameraMessage,
  chooseCamera,
  rememberedCamera,
  type CameraProblem,
  type CameraSource,
  type CameraView,
} from '../../shared/camera/camera'
import {
  EventButton,
  EventHeading,
  EventMessage,
  EventScreen,
  EventText,
} from '../../shared/eventUi/EventUi'
import { BoothShell } from './BoothShell'
import { useBoothMenu } from './boothMenu'
import { useBoothServices } from './boothServices'
import { LEAVE_DEADLINE_MS, settleWithin } from './kiosk'
import { CapturedPhotos } from './CapturedPhotos'
import { PhotoDialog } from './PhotoDialog'
import styles from './CapturePage.module.css'
import {
  MAX_ZOOM,
  MIN_ZOOM,
  ZOOM_STEP,
  clampZoom,
  previewStill,
  rememberZoom,
  rememberedZoom,
  faceMarks,
  frontFaces,
  steadyZoom,
  ZOOM_DEADBAND,
  suggestZoom,
  zoomPhoto,
  type FoundFace,
} from './photoZoom'
import { newKey } from '../../shared/random/newKey'

/**
 * The photo session: one countdown and one photo per shot of the chosen frame.
 *
 * The server owns the truth (which photo is next, which attempt counts, when the set is
 * complete); this screen shows it and sends photos. The preview is mirrored when the event asks
 * for it, while the photo is stored exactly as the camera took it, so the mirror stays a setting
 * of the finished print rather than something baked into the original.
 */

type Phase = 'starting' | 'ready' | 'counting' | 'taking' | 'sending' | 'between' | 'complete'

// Longer than the PC camera's own tries (PC_PHOTO_BUDGET_MS), so it gives up first and says why.
const SHOT_DEADLINE_MS = PC_PHOTO_BUDGET_MS + 4000
/** The longest the screen waits for a saved photo to load before changing anyway. */
const PRELOAD_MS = 1500
const SAVE_DEADLINE_MS = 12000

/** Load a picture ahead of showing it. Never fails, and never holds the booth up for long. */
async function preload(url: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = url
  if (typeof image.decode !== 'function') return image // no browser decoding (tests)
  let timer: number | undefined
  await Promise.race([
    image.decode().catch(() => undefined),
    new Promise<void>((resolve) => {
      timer = window.setTimeout(resolve, PRELOAD_MS)
    }),
  ])
  window.clearTimeout(timer)
  return image
}

async function beforeDeadline<T>(
  work: (signal: AbortSignal) => Promise<T>,
  ms: number,
  timedOut: () => Error = () => new Error('The photo operation timed out.'),
): Promise<T> {
  const controller = new AbortController()
  let timer: number | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => {
      reject(timedOut())
      controller.abort()
    }, ms)
  })
  try {
    return await Promise.race([work(controller.signal), deadline])
  } finally {
    window.clearTimeout(timer)
  }
}
const BETWEEN_SHOTS_MS = 900
/** How often the booth checks whether anybody is still there. */
const IDLE_CHECK_MS = 1000

interface PendingPhoto {
  shot: number
  attempt: number
  key: string
  photo: Blob
}

interface CapturePageProps {
  /** The booth camera. The real booth picks its own; tests hand in a stand-in. */
  camera?: CameraSource
  /** Before the first photo the guest picks how close the photos are (tests may skip it). */
  chooseZoom?: boolean
}

export function CapturePage({ camera: given, chooseZoom = true }: CapturePageProps = {}) {
  const api = useApiClient()
  const menu = useBoothMenu()
  const booth = useBoothServices()

  const [session, setSession] = useState<BoothSessionState | null>(null)
  const [phase, setPhase] = useState<Phase>('starting')
  const [count, setCount] = useState(0)
  const [busy, setBusy] = useState(false)
  // Set at once, before any re-render: two taps in the same frame can not both act (Phase 12).
  const acting = useRef(false)
  const leaving = useRef(false)
  const [problem, setProblem] = useState<{ text: string; kind: CameraProblem | 'session' } | null>(
    null,
  )
  const videoRef = useRef<HTMLVideoElement>(null)
  const viewRef = useRef<CameraView | null>(null)
  const [live, setLive] = useState<CameraView | null>(null)
  // The camera is chosen once, on the Admin test page; the booth simply uses it.
  const [deviceId] = useState<string | null>(() => rememberedCamera())
  // The photo the review is showing large, and the one open in the dialog.
  const [picked, setPicked] = useState<number | null>(null)
  const [looking, setLooking] = useState<number | null>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const timers = useRef<number[]>([])
  // The photo waiting for its answer. A retry sends these very bytes again under the same key,
  // so a lost answer never turns into a second (different) photo (P67-002).
  const pending = useRef<PendingPhoto | null>(null)
  // The photo slot's width / height, for the zoom suggestion (known once the menu is).
  const frameShape = useRef<number | null>(null)
  const camera = useMemo(() => given ?? chooseCamera(undefined, api.cameraFrame), [api, given])
  // How close the photos are: chosen before the first photo, kept for the whole visit.
  // The event says who sets it: nobody (off), the organizer (one value), or each guest.
  const [ownZoom, setZoom] = useState(MIN_ZOOM)
  const zoomMode = menu.data?.camera_zoom_mode ?? 'off'
  const zoom =
    zoomMode === 'guest'
      ? ownZoom
      : zoomMode === 'fixed'
        ? clampZoom(menu.data?.camera_zoom ?? MIN_ZOOM)
        : MIN_ZOOM
  const [zoomChosen, setZoomChosen] = useState(false)
  const [suggested, setSuggested] = useState<number | null>(null)
  const [finding, setFinding] = useState(false)
  // The faces last found in the preview (shares of the camera picture), and its width / height.
  const [faces, setFaces] = useState<{ found: FoundFace[]; cameraAspect: number } | null>(null)
  const searching = useRef(false)
  // The last few suggestions: the zoom follows their middle value, not every single reading.
  const recent = useRef<number[]>([])
  // Once the guest moves the scale bar, a suggestion arriving later never overrides it.
  const touchedZoom = useRef(false)

  const clearTimers = useCallback(() => {
    for (const timer of timers.current) window.clearTimeout(timer)
    timers.current = []
  }, [])
  const later = useCallback((run: () => void, ms: number) => {
    timers.current.push(window.setTimeout(run, ms))
  }, [])
  const stopCamera = useCallback(() => {
    viewRef.current?.stop()
    viewRef.current = null
    setLive(null)
  }, [])
  // When somebody was last seen at the booth: a photo taken, or a touch, key or wheel.
  const activity = useRef(0)
  // The last saved photo, held so the browser shows it without fetching it a second time.
  const loaded = useRef<HTMLImageElement | null>(null)
  const seenSomebody = useCallback(() => {
    activity.current = Date.now()
  }, [])

  const next = useMemo(() => session?.shots.find((shot) => !shot.done) ?? null, [session])
  /** Where one shot's own photo lives; null while that shot has none (never another's). */
  const photoUrl = useCallback(
    (shot: ShotState) =>
      session && shot.capture_id
        ? api.captureImageUrl(session.id, shot.capture_id, shot.version ?? undefined)
        : null,
    [api, session],
  )
  const taken = session?.taken ?? 0
  const total = session?.expected_captures ?? 0
  const capturing = session?.state === 'capturing'

  // ---- the session ------------------------------------------------------------------------
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const current = await api.currentSession()
        if (!alive) return
        if (!current || current.state === 'eligibility_ok') {
          booth.go('frames', { replace: true }) // no frame chosen yet
          return
        }
        if (current.state === 'reviewing') {
          booth.go('decorate', { replace: true }) // the photos are taken: decorating comes next
          return
        }
        if (current.state === 'delivered') {
          booth.go('done', { replace: true }) // the finished photos are made
          return
        }
        const kept = rememberedZoom(current.id)
        if (kept !== null) {
          setZoom(kept)
          setZoomChosen(true)
        }
        setSession(current)
        setPhase(current.state === 'capturing' ? 'ready' : 'complete')
      } catch {
        if (alive) booth.go('frames', { replace: true })
      }
    })()
    return () => {
      alive = false
    }
  }, [api, booth])

  // ---- the camera -------------------------------------------------------------------------
  // Bumped by "Try again" and by picking another camera: the effect opens it once per value.
  const [openings, setOpenings] = useState(0)
  const openCamera = useCallback(() => setOpenings((round) => round + 1), [])

  // The picture is attached when both the camera and the video element are there, whichever
  // arrives last (the screen shows "Loading…" until the visit is known).
  useEffect(() => {
    const video = videoRef.current
    if (!video || !live) return
    video.srcObject = live.stream
    try {
      void video.play()?.catch(() => undefined)
    } catch {
      // Some browsers (and jsdom) refuse to play; the stream still shows.
    }
  }, [live, session, problem, phase])

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const view = await camera.open(deviceId ?? undefined)
        if (!alive) {
          view.stop()
          return
        }
        viewRef.current?.stop() // never leave the previous camera running
        viewRef.current = view
        setLive(view)
        setProblem(null)
      } catch (error) {
        if (!alive) return
        const trouble = error instanceof CameraError ? error.problem : 'failed'
        setProblem({ text: cameraMessage(trouble), kind: trouble })
        // Ready to try again as soon as a camera answers (P67-003).
        setPhase((current) => (current === 'complete' ? current : 'ready'))
      }
    })()
    return () => {
      alive = false
    }
  }, [camera, deviceId, openings])

  useEffect(
    () => () => {
      viewRef.current?.stop()
      viewRef.current = null
    },
    [],
  )

  useEffect(() => () => clearTimers(), [clearTimers])

  // ---- taking one photo --------------------------------------------------------------------
  const sendPhoto = useCallback(async () => {
    const view = viewRef.current
    const shot = next
    if (!session || !shot) return
    let waiting = pending.current
    if (waiting && (waiting.shot !== shot.shot_index || waiting.attempt !== shot.attempt_no)) {
      waiting = null // it belonged to a photo the session has moved past
      pending.current = null
    }
    if (!waiting) {
      if (!view) {
        setProblem({ text: cameraMessage('lost'), kind: 'lost' })
        setPhase('ready')
        return
      }
      setPhase('taking')
      try {
        waiting = {
          shot: shot.shot_index,
          attempt: shot.attempt_no,
          key: newKey(),
          photo: await zoomPhoto(
            await beforeDeadline(
              () => view.photo(),
              SHOT_DEADLINE_MS,
              () => new CameraError('slow', cameraMessage('slow')),
            ),
            zoom,
          ),
        }
      } catch (error) {
        const trouble = error instanceof CameraError ? error.problem : 'failed'
        setProblem({ text: cameraMessage(trouble), kind: trouble })
        setPhase('ready')
        return
      }
      pending.current = waiting
    }
    setPhase('sending')
    try {
      const photo = waiting
      const result = await beforeDeadline(
        (signal) => api.sendCapture(session.id, photo.photo, {
          index: photo.shot,
          attempt: photo.attempt,
          idempotencyKey: photo.key,
        }, signal),
        SAVE_DEADLINE_MS,
      )
      pending.current = null
      seenSomebody() // a photo was taken: somebody is still at the booth
      // Have the saved photo loaded before the screen changes, so its place is never blank.
      const saved = result.session.shots.find((shot) => shot.shot_index === photo.shot)
      if (saved?.capture_id) {
        loaded.current = await preload(
          api.captureImageUrl(session.id, saved.capture_id, saved.version ?? undefined),
        )
      }
      setSession(result.session)
      if (result.session.taken >= result.session.expected_captures) {
        setPhase('complete')
      } else {
        setPhase('between')
        later(() => setPhase('ready'), BETWEEN_SHOTS_MS)
      }
    } catch (error) {
      if (error instanceof ApiError && (error.status === 409 || error.status === 422)) {
        // The visit moved on (a retake, a timeout, another photo): the participant did nothing
        // wrong, so the booth follows the server and simply carries on with the next photo.
        pending.current = null
        try {
          const fresh = await api.readSession(session.id)
          setSession(fresh)
          setPhase(fresh.state === 'capturing' ? 'ready' : 'complete')
          return
        } catch {
          booth.go('frames', { replace: true })
          return
        }
      }
      setProblem({ text: 'That photo did not reach the booth. Try again.', kind: 'session' })
      setPhase('ready')
    }
  }, [api, later, booth, next, seenSomebody, session, zoom])

  // ---- the zoom, before the first photo -----------------------------------------------------
  const choosing =
    chooseZoom && zoomMode === 'guest' && !zoomChosen && session?.state === 'capturing' && (session?.taken ?? 0) === 0

  /**
   * Find the faces in the preview and suggest the zoom that makes them a third of the photo.
   * Until the guest moves the scale bar the zoom follows the suggestion, so stepping closer or
   * further away changes it; pressing "Suggested" goes back to following it.
   */
  const suggest = useCallback(
    async (apply: boolean) => {
      const video = videoRef.current
      const shape = frameShape.current
      if (!video || !shape || searching.current) return
      searching.current = true
      if (apply) {
        touchedZoom.current = false
        recent.current = []
        setFinding(true)
      }
      try {
        const still = await previewStill(video)
        if (!still) return
        const found = await api.findFaces(still)
        const cameraAspect = video.videoWidth / video.videoHeight
        setFaces({ found: found.faces, cameraAspect })
        const zoomFor = suggestZoom(found.faces, cameraAspect, shape)
        if (zoomFor === null) return // nobody in the picture: the zoom stays where it is
        recent.current = [...recent.current, zoomFor].slice(-3)
        const steady = steadyZoom(recent.current) ?? zoomFor
        setSuggested(steady)
        if (!touchedZoom.current) {
          // Small changes (somebody shifting in their seat) do not move the picture.
          setZoom((was) =>
            apply || Math.abs(steady - was) >= ZOOM_DEADBAND ? steady : was,
          )
        }
      } catch {
        // No suggestion this time; the guest can still zoom by hand.
      } finally {
        searching.current = false
        setFinding(false)
      }
    },
    [api],
  )

  // While the guest is choosing, the booth keeps looking for faces a few times a second.
  useEffect(() => {
    if (!choosing || !live || problem) return undefined
    const first = window.setTimeout(() => void suggest(false), 200)
    const again = window.setInterval(() => void suggest(false), 350)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(again)
    }
  }, [choosing, live, problem, suggest])

  const confirmZoom = () => {
    if (!session) return
    rememberZoom(session.id, zoom)
    setZoomChosen(true)
  }

  // ---- the countdown -----------------------------------------------------------------------
  const startCountdown = useCallback(() => {
    // Never count down towards a photo the camera can not take.
    if (!session || !next || problem || !live?.live() || choosing) return
    clearTimers()
    const seconds = session.countdown_seconds
    setCount(seconds)
    setPhase('counting')
    for (let left = seconds - 1; left >= 0; left--) {
      later(() => setCount(left), (seconds - left) * 1000)
    }
    later(() => {
      void sendPhoto()
    }, seconds * 1000)
  }, [choosing, clearTimers, later, live, next, problem, sendPhoto, session])

  // The next photo starts by itself once the booth is ready for it, unless the guest has to
  // press Start first: before each photo ('tap'), or once ('first'), after which the other
  // photos follow by themselves. Taking a photo again asks for Start again in 'first', so the
  // guest is ready for it.
  const [pressedStart, setPressedStart] = useState(false)
  const byTap =
    session?.shot_advance === 'tap' || (session?.shot_advance === 'first' && !pressedStart)
  useEffect(() => {
    if (byTap || choosing || phase !== 'ready' || problem || !next || !live) return
    const start = window.setTimeout(() => startCountdown(), 400)
    return () => window.clearTimeout(start)
  }, [byTap, choosing, live, next, phase, problem, startCountdown])

  // A camera that stops while the booth waits (unplugged, or refused) stops the countdown too;
  // the number itself is only on screen while a countdown is running.
  useEffect(() => {
    if (problem) clearTimers()
  }, [clearTimers, problem])

  // The preview watches for a lost camera between shots. While taking or saving a photo,
  // that operation owns its error state and the preview cannot interrupt it.
  useEffect(() => {
    if (!live || problem || !['ready', 'counting', 'between'].includes(phase)) return undefined
    const watch = window.setInterval(() => {
      if (!live.live()) {
        setProblem({ text: cameraMessage('lost'), kind: 'lost' })
        setPhase('ready')
      }
    }, 700)
    return () => window.clearInterval(watch)
  }, [live, phase, problem])

  // ---- what the participant can do ---------------------------------------------------------
  const leave = useCallback(
    async (reason: 'gave-up' | 'timed-out') => {
      if (leaving.current) return // a double tap, or the idle watch firing again, leaves once
      leaving.current = true
      clearTimers()
      stopCamera()
      pending.current = null
      const current = session
      // Leaving always works for the participant, even when the server does not answer in time:
      // the visit also ends by itself (P12-R1).
      if (current && current.state === 'capturing') {
        await settleWithin(api.giveUpSession(current.id), LEAVE_DEADLINE_MS)
      }
      booth.go('start', { replace: reason === 'timed-out' })
    },
    [api, booth, clearTimers, session, stopCamera],
  )

  // Nobody at the booth for the event's inactivity time: the visit ends and the booth goes back
  // to its start screen, camera off, ready for the next guest (P67-004).
  useEffect(() => {
    const timeout = session?.inactivity_timeout_s
    if (!timeout || !session) return undefined
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart', 'wheel']
    for (const name of events) window.addEventListener(name, seenSomebody, { passive: true })
    const watch = window.setInterval(() => {
      if (!activity.current) seenSomebody() // the clock starts when this screen does
      else if (Date.now() - activity.current >= timeout * 1000) void leave('timed-out')
    }, IDLE_CHECK_MS)
    return () => {
      window.clearInterval(watch)
      for (const name of events) window.removeEventListener(name, seenSomebody)
    }
  }, [leave, seenSomebody, session])

  const retake = async (shotIndex?: number) => {
    if (!session || busy || acting.current) return
    acting.current = true
    clearTimers()
    setBusy(true)
    pending.current = null
    try {
      // The version says which state of the visit this answers, so a second tap that arrives
      // after a new photo can not throw that photo away (P67-006).
      const updated = await api.retakeCapture(session.id, shotIndex, session.state_version)
      setPressedStart(false)
      setSession(updated)
      setPhase('ready')
    } catch {
      setProblem({ text: 'That photo could not be taken again.', kind: 'session' })
    } finally {
      acting.current = false
      setBusy(false)
    }
  }

  const finish = async () => {
    if (!session || busy || acting.current) return
    acting.current = true
    setBusy(true)
    try {
      await api.finishCaptures(session.id)
      clearTimers()
      stopCamera() // the camera light goes out as soon as the photos are done
      booth.go('decorate') // decorating, then the finished photos and the take-home link
    } catch {
      setProblem({ text: 'The booth could not finish the session.', kind: 'session' })
    } finally {
      acting.current = false
      setBusy(false)
    }
  }

  if (menu.isPending || !session) {
    return (
      <BoothShell>
        <p className={styles.plain}>Loading…</p>
      </BoothShell>
    )
  }

  const tokens = menu.isSuccess ? menu.data.theme : {}
  const complete = session.taken >= session.expected_captures
  const frame = menu.isSuccess
    ? (menu.data.frames.find((one) => one.id === session.frame_id) ?? null)
    : null
  const frameName = frame?.name ?? null
  // The camera is shown in the shape of one photo of this frame, so what the participant sees is
  // what the print keeps. The shape comes from the template itself, never from a guess here.
  // Slots of one frame may differ in shape (wide, tall): follow the shot being taken, or the one
  // being looked at once they are all there.
  const shapeShot =
    complete || !next
      ? (picked ?? session.shots.find((shot) => photoUrl(shot) !== null)?.shot_index ?? 1)
      : next.shot_index
  const slot = frame ? (frame.plan.shot_slots?.[shapeShot - 1] ?? frame.plan.photo_slot) : null
  frameShape.current = slot ? slot.width / slot.height : null
  const shape = slot
    ? ({ '--pb-slot-w': String(slot.width), '--pb-slot-h': String(slot.height) } as CSSProperties)
    : undefined
  const canRetakeOne = capturing && session.retake_mode === 'per_photo'
  const canRetakeAll = capturing && session.retake_mode === 'all'
  // The event counts retakes per photo, or for the whole visit (shared by its photos; retaking
  // every photo together counts once).
  const retakenTimes = session.shots.map((shot) => shot.attempt_no - 1)
  const visitRetakesLeft = Math.max(
    0,
    session.retakes_per_photo -
      (session.retake_mode === 'all'
        ? Math.max(0, ...retakenTimes)
        : retakenTimes.reduce((sum, times) => sum + times, 0)),
  )
  /** How many more times this photo may be taken again (the event sets the number). */
  const retakesLeft = (shot: ShotState) =>
    session.retake_limit === 'total'
      ? visitRetakesLeft
      : Math.max(0, session.retakes_per_photo - (shot.attempt_no - 1))
  const allRetakesLeft = Math.min(...session.shots.map(retakesLeft))
  // The light stays on from the first photo's countdown until the last photo is taken: it going
  // out tells the guest the photos are done.
  const lit = !complete && !problem && (taken > 0 || phase !== 'ready')
  const waitingForStart =
    byTap && !choosing && phase === 'ready' && !problem && !complete && !!live

  // The review shows one photo big; until somebody picks another it is the first one taken.
  const withPhoto = session.shots.filter((shot) => photoUrl(shot) !== null)
  const shown = withPhoto.find((shot) => shot.shot_index === picked) ?? withPhoto[0] ?? null
  const shownUrl = shown ? photoUrl(shown) : null
  const open = session.shots.find((shot) => shot.shot_index === looking) ?? null
  const openUrl = open ? photoUrl(open) : null

  const pick = (shot: ShotState, opener: HTMLButtonElement) => {
    if (complete) {
      setPicked(shot.shot_index) // the big picture follows the place that was pressed
      return
    }
    openerRef.current = opener
    setLooking(shot.shot_index)
  }

  return (
    <BoothShell tokens={tokens}>
      <EventScreen tokens={tokens} className={styles.screen} label="Photo session">
        <div className={styles.header}>
          <EventHeading level={1}>
            {complete ? 'All photos taken' : choosing ? 'How close?' : 'Look at the camera'}
          </EventHeading>
          <p className={styles.progress} data-testid="capture-progress" role="status">
            {complete
              ? `${session.taken} of ${total} photos`
              : `Photo ${next?.shot_index ?? total} of ${total}`}
          </p>
        </div>

        <div className={styles.stage}>
          {/* One photo's shape, as large as this screen allows: the camera while the photos are
              being taken, and the chosen photo itself once they are all there. */}
          <div
            className={styles.frame}
            style={shape}
            data-testid="photo-frame"
            data-lit={lit ? '' : undefined}
          >
            {complete && shownUrl && shown ? (
              <button
                type="button"
                className={styles.bigButton}
                aria-label={`Photo ${shown.shot_index}, see it bigger`}
                onClick={(event) => {
                  openerRef.current = event.currentTarget
                  setLooking(shown.shot_index)
                }}
              >
                <img
                  src={shownUrl}
                  alt={`Photo ${shown.shot_index}`}
                  className={styles.big}
                  data-mirrored={session.mirror ? '' : undefined}
                  data-testid="review-photo"
                />
              </button>
            ) : (
              <video
                ref={videoRef}
                className={styles.preview}
                style={{ '--pb-zoom': String(zoom) } as CSSProperties}
                data-zoom={zoom}
                data-mirrored={session.mirror ? '' : undefined}
                playsInline
                muted
                autoPlay
                aria-label="Camera preview"
              />
            )}
            {choosing && faces && slot && (
              // The faces the booth found, where they are in the preview (zoom and mirror too).
              <div className={styles.faceMarks} aria-hidden="true" data-testid="face-marks">
                {faceMarks(
                  frontFaces(faces.found),
                  faces.cameraAspect,
                  slot.width / slot.height,
                  zoom,
                  session.mirror,
                ).map((mark, index) => (
                  <span
                    key={index}
                    className={styles.faceMark}
                    style={{
                      left: `${mark.left}%`,
                      top: `${mark.top}%`,
                      width: `${mark.width}%`,
                      height: `${mark.height}%`,
                    }}
                  />
                ))}
              </div>
            )}
            {phase === 'counting' && (
              <p className={styles.countdown} data-testid="countdown" aria-live="assertive">
                {count > 0 ? count : 'Smile!'}
              </p>
            )}
            {waitingForStart && (
              <EventButton
                variant="primary"
                className={styles.startShot}
                onClick={() => {
                  setPressedStart(true)
                  startCountdown()
                }}
              >
                {taken === 0 ? 'Start' : `Start photo ${next?.shot_index ?? Math.min(taken + 1, total)}`}
              </EventButton>
            )}
            {(phase === 'taking' || phase === 'sending') && (
              <p className={styles.working} role="status">
                {phase === 'taking' ? 'Taking the photo…' : 'Saving the photo…'}
              </p>
            )}
            {problem && (
              <div className={styles.problem} role="alert">
                <EventMessage kind="error">{problem.text}</EventMessage>
                <div className={styles.problemActions}>
                  <EventButton
                    variant="primary"
                    onClick={() => {
                      if (problem.kind === 'session') {
                        setProblem(null)
                        setPhase('ready')
                      } else {
                        openCamera() // opens it again, and clears this message when it works
                      }
                    }}
                  >
                    Try again
                  </EventButton>
                  <EventButton variant="secondary" onClick={() => void leave('gave-up')}>
                    Start over
                  </EventButton>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Every shot has its place here, in order: a photo only ever appears under its own
            number. Pressing one opens it large, or chooses it on the review screen. */}
        <CapturedPhotos
          shots={session.shots}
          photoUrl={photoUrl}
          onPick={pick}
          mirror={session.mirror}
          select={complete}
          shapeOf={(index) => {
            const own = frame?.plan.shot_slots?.[index - 1] ?? frame?.plan.photo_slot
            return own ? own.width / own.height : undefined
          }}
          {...(shown ? { selected: shown.shot_index } : {})}
        />

        {choosing && (
          <div className={styles.zoom} role="group" aria-label="Zoom">
            <div className={styles.zoomBar}>
              <EventButton
                variant="secondary"
                className={styles.zoomStep}
                aria-label="Zoom out"
                disabled={zoom <= MIN_ZOOM}
                onClick={() => {
                  touchedZoom.current = true
                  setZoom((was) => clampZoom(was - ZOOM_STEP * 2))
                }}
              >
                −
              </EventButton>
              <input
                type="range"
                className={styles.zoomRange}
                min={MIN_ZOOM}
                max={MAX_ZOOM}
                step={ZOOM_STEP}
                value={zoom}
                aria-label="Zoom"
                aria-valuetext={`${zoom.toFixed(1)} times`}
                onChange={(event) => {
                  touchedZoom.current = true
                  setZoom(clampZoom(Number(event.currentTarget.value)))
                }}
              />
              <EventButton
                variant="secondary"
                className={styles.zoomStep}
                aria-label="Zoom in"
                disabled={zoom >= MAX_ZOOM}
                onClick={() => {
                  touchedZoom.current = true
                  setZoom((was) => clampZoom(was + ZOOM_STEP * 2))
                }}
              >
                +
              </EventButton>
              <span className={styles.zoomValue} data-testid="zoom-value">
                {zoom.toFixed(1)}×
              </span>
            </div>
            <p className={styles.zoomNote} role="status" data-testid="face-status">
              {faces === null
                ? 'Looking for faces…'
                : frontFaces(faces.found).length === 0
                  ? 'No face found yet: step into the picture'
                  : 'Zooming to the person nearest the camera'}
            </p>
            <div className={styles.zoomActions}>
              <EventButton
                variant="secondary"
                disabled={finding}
                onClick={() => void suggest(true)}
                data-testid="zoom-suggest"
              >
                {suggested !== null
                  ? `Suggested: faces fill 1/3 (${suggested.toFixed(1)}×)`
                  : 'Suggest a zoom'}
              </EventButton>
              <EventButton variant="primary" onClick={confirmZoom}>
                Continue
              </EventButton>
            </div>
          </div>
        )}

        <div className={styles.actions}>
          {complete ? (
            <>
              <EventText>
                {frameName && session.layout_label
                  ? `${frameName} · ${session.layout_label} · ${session.taken} photos`
                  : `${session.taken} photos`}
              </EventText>
              <EventText>
                {capturing ? 'Happy with these?' : 'The photos are ready for the next step.'}
              </EventText>
              {canRetakeAll && (
                <EventButton
                  variant="secondary"
                  disabled={busy || allRetakesLeft === 0}
                  onClick={() => void retake()}
                >
                  {allRetakesLeft === 0
                    ? 'No retakes left'
                    : `Take all the photos again (${allRetakesLeft} left)`}
                </EventButton>
              )}
              {canRetakeOne && shown && (
                <>
                  <EventText>Tap a photo below to choose which one to retake.</EventText>
                  <EventButton
                    variant="secondary"
                    disabled={busy || retakesLeft(shown) === 0}
                    onClick={() => void retake(shown.shot_index)}
                    data-testid="retake-shown"
                  >
                    {retakesLeft(shown) === 0
                      ? `Photo ${shown.shot_index}: no retakes left`
                      : `Retake photo ${shown.shot_index} (${retakesLeft(shown)} left)`}
                  </EventButton>
                </>
              )}
              {capturing ? (
                <EventButton variant="primary" disabled={busy} onClick={() => void finish()}>
                  These are good
                </EventButton>
              ) : (
                <EventButton variant="primary" onClick={() => void leave('gave-up')}>
                  Back to the start
                </EventButton>
              )}
            </>
          ) : null}
        </div>

        {!complete && (
          // Small, under the photos, above the event's logo band (never over it).
          <div className={styles.stopRow}>
            <EventButton
              variant="secondary"
              className={styles.stopButton}
              onClick={() => void leave('gave-up')}
            >
              Stop and start over
            </EventButton>
          </div>
        )}

        {open && openUrl && (
          <PhotoDialog
            shotIndex={open.shot_index}
            url={openUrl}
            mirror={session.mirror}
            busy={busy}
            onClose={() => {
              setLooking(null)
              openerRef.current?.focus()
            }}
            {...(canRetakeOne
              ? {
                  onRetake: () => {
                    const shot = open.shot_index
                    setLooking(null)
                    openerRef.current?.focus()
                    void retake(shot)
                  },
                }
              : {})}
          />
        )}
      </EventScreen>
    </BoothShell>
  )
}
