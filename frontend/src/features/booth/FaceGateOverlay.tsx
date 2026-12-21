import { useCallback, useEffect, useState } from 'react'

export interface FaceGateStatus {
  enabled: boolean
  mode: 'auto' | 'hub' | 'direct'
  enroll_url: string
  has_staff_bypass_code: boolean
}

export interface FaceGateCheck {
  allowed: boolean
  outcome: 'disabled' | 'matched' | 'denied' | 'bypass' | 'offline'
  alias: string
  person_id: string
  enroll_url: string
  total_faces: number
  matched_faces: number
  unregistered_faces: number
  error?: string
}

interface Props {
  open: boolean
  onAllowed: (alias: string) => void
  onCancel: () => void
}

/**
 * Zero-friction Face Gate overlay shown only when Admin enables Face Gate and a guest taps Start.
 * Automatically checks the camera for 1 registered/consented representative; if not found, offers
 * a quick QR registration link, retry button, and subtle Staff Bypass option.
 */
export function FaceGateOverlay({ open, onAllowed, onCancel }: Props) {
  const [phase, setPhase] = useState<'checking' | 'denied' | 'offline'>('checking')
  const [enrollUrl, setEnrollUrl] = useState('')
  const [showBypass, setShowBypass] = useState(false)
  const [bypassCode, setBypassCode] = useState('')
  const [bypassError, setBypassError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const runCheck = useCallback(async () => {
    setPhase('checking')
    setBypassError('')
    try {
      const res = await fetch('/api/booth/face-gate/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ camera: '' }),
      })
      const data = (await res.json()) as FaceGateCheck
      if (data.enroll_url) setEnrollUrl(data.enroll_url)
      if (data.allowed) {
        onAllowed(data.alias || '')
        return
      }
      setPhase(data.outcome === 'offline' ? 'offline' : 'denied')
    } catch {
      setPhase('offline')
    }
  }, [onAllowed])

  useEffect(() => {
    if (!open) return
    let active = true
    void (async () => {
      try {
        const res = await fetch('/api/booth/face-gate/check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ camera: '' }),
        })
        const data = (await res.json()) as FaceGateCheck
        if (!active) return
        if (data.enroll_url) setEnrollUrl(data.enroll_url)
        if (data.allowed) {
          onAllowed(data.alias || '')
          return
        }
        setShowBypass(false)
        setBypassCode('')
        setPhase(data.outcome === 'offline' ? 'offline' : 'denied')
      } catch {
        if (active) setPhase('offline')
      }
    })()
    return () => {
      active = false
    }
  }, [open, onAllowed])

  if (!open) return null

  const submitBypass = async () => {
    if (!bypassCode.trim()) return
    setSubmitting(true)
    setBypassError('')
    try {
      const res = await fetch('/api/booth/face-gate/bypass', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: bypassCode.trim() }),
      })
      const data = (await res.json()) as FaceGateCheck
      if (data.allowed) {
        onAllowed(data.alias || 'STAFF_BYPASS')
      } else {
        setBypassError('รหัสพนักงานไม่ถูกต้อง / Invalid staff code')
      }
    } catch {
      setBypassError('เชื่อมต่อระบบไม่ได้ / Connection error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Face Gate Verification"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        background: 'rgba(15, 23, 42, 0.84)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div
        style={{
          maxWidth: 460,
          width: '100%',
          background: '#1e293b',
          color: '#f8fafc',
          borderRadius: 16,
          padding: 24,
          border: '1px solid rgba(255,255,255,0.14)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          textAlign: 'center',
        }}
      >
        {phase === 'checking' && (
          <>
            <h2 style={{ margin: 0, fontSize: 22 }}>กรุณายืนหน้ากล้อง 1 วินาที</h2>
            <p style={{ margin: 0, opacity: 0.85, fontSize: 15 }}>
              ระบบกำลังยืนยันสิทธิ์ใบหน้า (หากมาเป็นกลุ่ม ยืนแค่ตัวแทน 1 คนที่ลงทะเบียนก็พอ)
            </p>
            <div
              style={{
                width: 140,
                height: 140,
                margin: '8px auto',
                borderRadius: '50%',
                border: '3px dashed #818cf8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 14,
              }}
            >
              กำลังตรวจ...
            </div>
          </>
        )}

        {(phase === 'denied' || phase === 'offline') && (
          <>
            <h2 style={{ margin: 0, fontSize: 21 }}>
              {phase === 'offline' ? 'ยังเชื่อมต่อระบบใบหน้าไม่ได้' : 'ยังไม่พบรายชื่อที่ลงทะเบียน'}
            </h2>
            <p style={{ margin: 0, opacity: 0.85, fontSize: 14 }}>
              {phase === 'offline'
                ? 'กรุณาตรวจสอบว่าเปิด MICE Hub / Face Watcher แล้ว หรือใช้รหัสพนักงาน'
                : 'สแกนลงทะเบียนเซลฟี่ 10 วินาที (มากลุ่มสแกนแค่ 1 คน) แล้วกดตรวจอีกครั้ง'}
            </p>
            {enrollUrl && (
              <div
                style={{
                  background: '#0f172a',
                  padding: 12,
                  borderRadius: 10,
                  wordBreak: 'break-all',
                  fontSize: 13,
                }}
              >
                <div style={{ opacity: 0.7, marginBottom: 4 }}>ลิงก์ลงทะเบียน (QR):</div>
                <a href={enrollUrl} target="_blank" rel="noreferrer" style={{ color: '#a5b4fc' }}>
                  {enrollUrl}
                </a>
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => void runCheck()}
                style={{
                  padding: '10px 18px',
                  borderRadius: 10,
                  border: 'none',
                  background: '#6366f1',
                  color: '#fff',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                ตรวจใหม่อีกครั้ง
              </button>
              <button
                type="button"
                onClick={onCancel}
                style={{
                  padding: '10px 16px',
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.2)',
                  background: 'transparent',
                  color: '#f8fafc',
                  cursor: 'pointer',
                }}
              >
                ยกเลิก
              </button>
            </div>

            {!showBypass ? (
              <button
                type="button"
                onClick={() => setShowBypass(true)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  fontSize: 12,
                  cursor: 'pointer',
                  marginTop: 4,
                }}
              >
                รหัสพนักงาน (Staff Bypass)
              </button>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="password"
                    aria-label="Staff bypass code"
                    placeholder="กรอกรหัสพนักงาน"
                    value={bypassCode}
                    onChange={(e) => setBypassCode(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid rgba(255,255,255,0.2)',
                      background: '#0f172a',
                      color: '#f8fafc',
                    }}
                  />
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void submitBypass()}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 8,
                      border: 'none',
                      background: '#22c55e',
                      color: '#052e16',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    ปลดล็อก
                  </button>
                </div>
                {bypassError && <span style={{ color: '#f87171', fontSize: 12 }}>{bypassError}</span>}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
