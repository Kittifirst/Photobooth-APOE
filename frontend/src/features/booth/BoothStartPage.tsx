
import { useCallback, useState } from 'react'
import { StartScreen } from '../../shared/eventUi/StartScreen'
import { BoothLoadState } from './BoothLoadState'
import { BoothShell } from './BoothShell'
import { FaceGateOverlay, type FaceGateStatus } from './FaceGateOverlay'
import { useBoothMenu } from './boothMenu'
import { useBoothServices } from './boothServices'
import styles from './BoothStartPage.module.css'

/**
 * The real participant start screen (/booth): the same StartScreen component the admin preview
 * draws, fed by the participant API. Start goes to the frame choice; when Face Gate is enabled in
 * Admin, a brief 1-second verification overlay runs first.
 */
export function BoothStartPage() {
  const menu = useBoothMenu()
  const booth = useBoothServices()
  const [gateOpen, setGateOpen] = useState(false)

  const handleStart = useCallback(async () => {
    try {
      const res = await fetch('/api/booth/face-gate/status')
      if (res.ok) {
        const status = (await res.json()) as FaceGateStatus
        if (status.enabled) {
          setGateOpen(true)
          return
        }
      }
    } catch {
      /* If status probe fails, keep existing booth start flow working */
    }
    booth.go('frames')
  }, [booth])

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
        // START SCREEN ONLY: remove this prop to hide the activity name.
        activityName="Photobooth"
        onStart={() => void handleStart()}
      />
      <FaceGateOverlay
        open={gateOpen}
        onAllowed={() => {
          setGateOpen(false)
          booth.go('frames')
        }}
        onCancel={() => setGateOpen(false)}
      />
    </BoothShell>
  )
}
