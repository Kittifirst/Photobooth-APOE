import { useCallback, useEffect, useState } from 'react'

import { useApiClient } from '../../shared/api/ApiClientContext'
import type { FaceGateCheck } from '../../shared/api/client'
import styles from './FaceGateOverlay.module.css'

interface Props {
  open: boolean
  onAllowed: (alias: string) => void
  onCancel: () => void
}

/**
 * Face Gate overlay, shown only when Admin enables it and a guest taps Start. It looks for one
 * registered face; if there is none it offers the registration QR, a retry and a staff code.
 */
export function FaceGateOverlay({ open, onAllowed, onCancel }: Props) {
  // Mounted only while open, so every visit starts from a clean state.
  return open ? <Gate onAllowed={onAllowed} onCancel={onCancel} /> : null
}

function Gate({ onAllowed, onCancel }: Omit<Props, 'open'>) {
  const api = useApiClient()
  const [phase, setPhase] = useState<'checking' | 'denied' | 'offline'>('checking')
  const [last, setLast] = useState<FaceGateCheck | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [showBypass, setShowBypass] = useState(false)
  const [bypassCode, setBypassCode] = useState('')
  const [bypassError, setBypassError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const data = await api.faceGateCheck()
        if (!active) return
        if (data.allowed) {
          onAllowed(data.alias || '')
          return
        }
        setLast(data)
        setPhase(data.outcome === 'offline' ? 'offline' : 'denied')
      } catch {
        if (active) setPhase('offline')
      }
    })()
    return () => {
      active = false
    }
  }, [api, onAllowed, attempt])

  const retry = useCallback(() => {
    setBypassError('')
    setPhase('checking')
    setAttempt((n) => n + 1)
  }, [])

  const submitBypass = async () => {
    if (!bypassCode.trim()) return
    setSubmitting(true)
    setBypassError('')
    try {
      const data = await api.faceGateBypass(bypassCode.trim())
      if (data.allowed) onAllowed(data.alias || 'STAFF_BYPASS')
      else setBypassError('รหัสพนักงานไม่ถูกต้อง · Invalid staff code')
    } catch {
      setBypassError('เชื่อมต่อระบบไม่ได้ · Connection error')
    } finally {
      setSubmitting(false)
    }
  }

  const enrollUrl = last?.enroll_url ?? ''
  const qr = last?.enroll_qr_svg
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(last.enroll_qr_svg)}`
    : ''

  return (
    <div role="dialog" aria-modal="true" aria-label="Face Gate" className={styles.backdrop}>
      <div className={styles.card}>
        {phase === 'checking' ? (
          <>
            <h2 className={styles.title}>กรุณายืนหน้ากล้อง · Please face the camera</h2>
            <p className={styles.text}>
              มาเป็นกลุ่ม ให้คนที่ลงทะเบียนแล้ว 1 คนยืนหน้ากล้อง · One registered person is enough
              for a group
            </p>
            <p className={styles.text} role="status">
              กำลังตรวจ… · Checking…
            </p>
            <button type="button" className={styles.secondary} onClick={onCancel}>
              ยกเลิก · Cancel
            </button>
          </>
        ) : (
          <>
            <h2 className={styles.title}>
              {phase === 'offline'
                ? 'ยังเชื่อมต่อระบบใบหน้าไม่ได้ · Face system is offline'
                : 'ยังไม่พบคนที่ลงทะเบียน · No registered face found'}
            </h2>
            <p className={styles.text}>
              {phase === 'offline'
                ? 'กรุณาแจ้งพนักงาน · Please ask a staff member'
                : 'สแกนเพื่อลงทะเบียน แล้วกดตรวจอีกครั้ง · Scan to register, then check again'}
            </p>
            {qr && <img className={styles.qr} src={qr} alt="QR ลงทะเบียน · Registration QR" />}
            {enrollUrl && (
              <a className={styles.link} href={enrollUrl} target="_blank" rel="noreferrer">
                {enrollUrl}
              </a>
            )}
            <div className={styles.actions}>
              <button type="button" className={styles.primary} onClick={retry}>
                ตรวจอีกครั้ง · Check again
              </button>
              <button type="button" className={styles.secondary} onClick={onCancel}>
                ยกเลิก · Cancel
              </button>
            </div>
            {!showBypass ? (
              <button type="button" className={styles.quiet} onClick={() => setShowBypass(true)}>
                รหัสพนักงาน · Staff code
              </button>
            ) : (
              <form
                className={styles.actions}
                onSubmit={(e) => {
                  e.preventDefault()
                  void submitBypass()
                }}
              >
                <input
                  className={styles.input}
                  type="password"
                  aria-label="Staff bypass code"
                  value={bypassCode}
                  onChange={(e) => setBypassCode(e.target.value)}
                />
                <button type="submit" className={styles.primary} disabled={submitting}>
                  ปลดล็อก · Unlock
                </button>
              </form>
            )}
            {bypassError && (
              <p className={styles.error} role="alert">
                {bypassError}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
