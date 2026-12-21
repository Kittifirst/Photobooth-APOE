import { useEffect, useState } from 'react'
import styles from './SystemPage.module.css'

interface FaceGateConfigState {
  enabled: boolean
  mode: 'auto' | 'hub' | 'direct'
  hub_url: string
  direct_url: string
  enroll_url: string
  has_staff_bypass_code: boolean
  seconds_window: number
}

interface FaceGateStats {
  total_checks: number
  matched: number
  denied: number
  bypass: number
  offline: number
  unique_registered_aliases: number
  total_unregistered_faces: number
}

export function FaceGatePanel() {
  const [cfg, setCfg] = useState<FaceGateConfigState | null>(null)
  const [stats, setStats] = useState<FaceGateStats | null>(null)
  const [bypassInput, setBypassInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const [cRes, sRes] = await Promise.all([
          fetch('/api/admin/face-gate/config'),
          fetch('/api/admin/face-gate/stats'),
        ])
        if (!active) return
        if (cRes.ok) setCfg((await cRes.json()) as FaceGateConfigState)
        if (sRes.ok) setStats((await sRes.json()) as FaceGateStats)
      } catch {
        /* backend offline */
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const save = async () => {
    if (!cfg) return
    setSaving(true)
    setMsg('')
    try {
      const payload: Record<string, unknown> = {
        enabled: cfg.enabled,
        mode: cfg.mode,
        hub_url: cfg.hub_url,
        direct_url: cfg.direct_url,
        enroll_url: cfg.enroll_url,
        seconds_window: cfg.seconds_window,
      }
      if (bypassInput.trim()) payload.staff_bypass_code = bypassInput.trim()
      const res = await fetch('/api/admin/face-gate/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        setCfg((await res.json()) as FaceGateConfigState)
        setBypassInput('')
        setMsg('บันทึกค่า Face Gate แล้ว')
      } else {
        setMsg('บันทึกไม่สำเร็จ')
      }
    } catch {
      setMsg('เชื่อมต่อระบบไม่ได้')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className={styles.panel} aria-label="Face Gate">
      <h2 className={styles.panelTitle}>Face Gate &amp; Multimedia Stats</h2>
      {!cfg ? (
        <p className={styles.note}>กำลังโหลดค่า Face Gate…</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={cfg.enabled}
              onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })}
            />
            <span>เปิดใช้ Face Gate ก่อนเริ่มถ่ายรูป (ค่าเริ่มต้นปิด)</span>
          </label>

          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span>โหมดเชื่อมต่อ:</span>
            <select
              value={cfg.mode}
              onChange={(e) =>
                setCfg({ ...cfg, mode: e.target.value as 'auto' | 'hub' | 'direct' })
              }
            >
              <option value="auto">Auto (Hub :8642 → Direct :8769)</option>
              <option value="hub">MICE Hub (:8642)</option>
              <option value="direct">Direct apps/faces (:8769)</option>
            </select>
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span>ลิงก์ QR ลงทะเบียน (Enroll URL):</span>
            <input
              type="text"
              value={cfg.enroll_url}
              onChange={(e) => setCfg({ ...cfg, enroll_url: e.target.value })}
            />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span>
              รหัสพนักงาน Staff Bypass ({cfg.has_staff_bypass_code ? 'ตั้งค่าไว้แล้ว' : 'ยังไม่ตั้ง'}):
            </span>
            <input
              type="password"
              placeholder="กรอกเพื่อตั้งหรือเปลี่ยนรหัสใหม่"
              value={bypassInput}
              onChange={(e) => setBypassInput(e.target.value)}
            />
          </label>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" disabled={saving} onClick={() => void save()}>
              {saving ? 'กำลังบันทึก…' : 'บันทึก Face Gate'}
            </button>
            <a href="/api/admin/face-gate/stats.csv" download="photobooth_face_gate_stats.csv">
              ดาวน์โหลดสถิติ CSV
            </a>
            {msg && <span className={styles.note}>{msg}</span>}
          </div>

          {stats && (
            <dl className={styles.list}>
              <div className={styles.row}>
                <dt>Total checks</dt>
                <dd>{stats.total_checks}</dd>
              </div>
              <div className={styles.row}>
                <dt>Matched / Denied / Bypass</dt>
                <dd>
                  {stats.matched} / {stats.denied} / {stats.bypass}
                </dd>
              </div>
              <div className={styles.row}>
                <dt>Unique registered aliases</dt>
                <dd>{stats.unique_registered_aliases}</dd>
              </div>
              <div className={styles.row}>
                <dt>Unregistered companions in frames</dt>
                <dd>{stats.total_unregistered_faces}</dd>
              </div>
            </dl>
          )}
        </div>
      )}
    </section>
  )
}
