
import { useCallback, useEffect, useRef, useState } from 'react'
import { StartScreen } from '../../shared/eventUi/StartScreen'
import { noticeForDisplay } from '../../shared/eventUi/startNotice'
import { BoothLoadState } from './BoothLoadState'
import { BoothShell } from './BoothShell'
import { useApiClient } from '../../shared/api/ApiClientContext'
import type { PlayerList } from '../../shared/api/client'
import { FaceGateOverlay } from './FaceGateOverlay'
import { useBoothMenu } from './boothMenu'
import { useBoothServices } from './boothServices'
import { PlayerPickerOverlay } from './PlayerPickerOverlay'
import { endOpenPlay, startPlay } from './playReport'
import styles from './BoothStartPage.module.css'

/** Start never stalls on the face app: after this long the booth goes on without asking. */
const PLAYERS_WAIT_MS = 2500

/**
 * The real participant start screen (/booth): the same StartScreen component the admin preview
 * draws, fed by the participant API. Start goes to the frame choice; when Face Gate is enabled in
 * Admin, a brief 1-second verification overlay runs first. When the face app asks "who is
 * playing?" at this booth's place, the guest then taps their face.
 */
function displayKeys(): [string, string] {
  return [
    `${window.innerWidth}x${window.innerHeight}`,
    `${window.screen.width}x${window.screen.height}`,
  ]
}

export function BoothStartPage() {
  const menu = useBoothMenu()
  const booth = useBoothServices()
  const api = useApiClient()
  const [gateOpen, setGateOpen] = useState(false)
  const [display, setDisplay] = useState(displayKeys)
  useEffect(() => {
    const refresh = () => setDisplay(displayKeys())
    window.addEventListener('resize', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('resize', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])

  const [picker, setPicker] = useState<PlayerList | null>(null)
  const asking = useRef(false)

  // Back at the start screen: the last visit is over, however it ended.
  useEffect(() => {
    if (!booth.isTest) endOpenPlay(api)
  }, [api, booth.isTest])

  /** Past the Face Gate: ask who is playing, when the face app wants that here. */
  const enter = useCallback(async () => {
    if (!booth.isTest && !asking.current) {
      asking.current = true
      let late = 0
      try {
        const list = await Promise.race([
          api.boothPlayers(),
          new Promise<null>((resolve) => {
            late = window.setTimeout(() => resolve(null), PLAYERS_WAIT_MS)
          }),
        ])
        if (list?.picker?.enabled === true) {
          if (list.people.length > 0) {
            setPicker(list)
            return
          }
          startPlay(api, [], false)
        }
      } catch {
        /* No face app: the booth works as before. */
      } finally {
        window.clearTimeout(late)
        asking.current = false
      }
    }
    booth.go('frames')
  }, [api, booth])

  const handleStart = useCallback(async () => {
    try {
      if ((await api.faceGateStatus()).enabled) {
        setGateOpen(true)
        return
      }
    } catch {
      /* If status probe fails, keep existing booth start flow working */
    }
    await enter()
  }, [api, enter])

  // Stable, because the gate looks again whenever this changes.
  const allowed = useCallback(() => {
    setGateOpen(false)
    void enter()
  }, [enter])

  if (menu.isPending) {
    return (
      <BoothShell withMark={false}>
        <p className={styles.loading}>Loading…</p>
      </BoothShell>
    )
  }
  if (menu.isError) {
    return (
      <BoothShell withMark={false}>
        <BoothLoadState error={menu.error} onRetry={() => void menu.refetch()} />
      </BoothShell>
    )
  }

  const screen = menu.data.start_screen
  return (
    <BoothShell tokens={menu.data.theme} startBackground={screen.background_url} withMark={false}>
      <StartScreen
        tokens={menu.data.theme}
        logoUrl={screen.logo_url}
        startText={screen.start_button_text}
        title={screen.title}
        subtitle={screen.subtitle}
        notice={noticeForDisplay(screen.notice, display)}
        noticeImageUrl={screen.notice_image_url}
        inTestBooth={booth.isTest}
        // START SCREEN ONLY: remove this prop to hide the activity name.
        activityName="Photobooth"
        onStart={() => void handleStart()}
      />
      <FaceGateOverlay
        open={gateOpen}
        onAllowed={allowed}
        onCancel={() => setGateOpen(false)}
      />
      {picker && (
        <PlayerPickerOverlay
          people={picker.people}
          timeoutSeconds={picker.picker.timeout_s}
          onDone={(players, guessed) => {
            setPicker(null)
            startPlay(api, players, guessed)
            booth.go('frames')
          }}
        />
      )}
    </BoothShell>
  )
}
