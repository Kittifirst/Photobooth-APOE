import { useEffect, useState } from 'react'

import { useAdminApi } from '../../../shared/api/AdminApiContext'
import {
  AdminApiError,
  type FaceGateConfig,
  type FaceGateStats,
  type FaceGateUpdate,
} from '../../../shared/api/adminClient'
import { PillButton } from '../components/ui/Controls'
import styles from './SystemPage.module.css'

const problem = (error: unknown): string =>
  error instanceof AdminApiError ? error.message : 'Something went wrong. Try again.'

export function FaceGatePanel() {
  const api = useAdminApi()
  const [cfg, setCfg] = useState<FaceGateConfig | null>(null)
  const [stats, setStats] = useState<FaceGateStats | null>(null)
  const [code, setCode] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [loadError, setLoadError] = useState('')
  const [places, setPlaces] = useState<{ zones: string[]; why: string } | null>(null)

  useEffect(() => {
    let active = true
    api.faceGate().then(
      (c) => active && setCfg(c),
      (e: unknown) => active && setLoadError(problem(e)),
    )
    api.faceGatePlaces().then(
      (p) => active && setPlaces(p),
      (e: unknown) => active && setPlaces({ zones: [], why: problem(e) }),
    )
    api.faceGateStats().then(
      (s) => active && setStats(s),
      () => undefined,
    )
    return () => {
      active = false
    }
  }, [api])

  const save = async () => {
    if (!cfg) return
    setSaving(true)
    setMsg('')
    const update: FaceGateUpdate = {
      enabled: cfg.enabled,
      mode: cfg.mode,
      hub_url: cfg.hub_url,
      direct_url: cfg.direct_url,
      enroll_url: cfg.enroll_url,
      seconds_window: cfg.seconds_window,
      zone: cfg.zone,
    }
    if (code.trim()) update.staff_bypass_code = code.trim()
    try {
      setCfg(await api.saveFaceGate(update))
      setCode('')
      void api.faceGatePlaces().then(setPlaces, () => undefined)
      setMsg('บันทึกแล้ว · Saved')
    } catch (error) {
      setMsg(`บันทึกไม่สำเร็จ · Not saved: ${problem(error)}`)
    } finally {
      setSaving(false)
    }
  }

  const set = (patch: Partial<FaceGateConfig>) => setCfg((c) => (c ? { ...c, ...patch } : c))
  const text = (label: string, key: 'hub_url' | 'direct_url' | 'enroll_url') => (
    <label className={styles.field}>
      <span>{label}</span>
      <input type="url" value={cfg?.[key] ?? ''} onChange={(e) => set({ [key]: e.target.value })} />
    </label>
  )

  return (
    <section className={styles.panel} aria-label="Face Gate">
      <h2 className={styles.panelTitle}>Face Gate</h2>
      {!cfg ? (
        <p className={styles.note} role="status">
          {loadError || 'กำลังโหลด… · Loading…'}
        </p>
      ) : (
        <>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={cfg.enabled}
              onChange={(e) => set({ enabled: e.target.checked })}
            />
            <span>ตรวจใบหน้าก่อนเริ่มถ่าย · Check a face before the photo session</span>
          </label>
          <label className={styles.field}>
            <span>การเชื่อมต่อ · Connection</span>
            <select
              value={cfg.mode}
              onChange={(e) => set({ mode: e.target.value as FaceGateConfig['mode'] })}
            >
              <option value="auto">อัตโนมัติ · Auto (Hub, then Direct)</option>
              <option value="hub">MICE Hub</option>
              <option value="direct">Faces app (Direct)</option>
            </select>
          </label>
          {cfg.mode !== 'direct' && text('ที่อยู่ Hub · Hub address', 'hub_url')}
          {cfg.mode !== 'hub' && text('ที่อยู่แอพใบหน้า · Faces app address', 'direct_url')}
          <label className={styles.field}>
            <span>จุดของบูธนี้ · Place of this booth</span>
            <select value={cfg.zone} onChange={(e) => set({ zone: e.target.value })}>
              <option value="">ทุกกล้อง · Every camera</option>
              {[...new Set([cfg.zone, ...(places?.zones ?? [])])].filter(Boolean).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {places?.why && (
            <p className={styles.note}>โหลดรายชื่อจุดไม่ได้ · Places not loaded: {places.why}</p>
          )}
          {text('หน้าลงทะเบียน · Registration page', 'enroll_url')}
          {cfg.enroll_qr_svg && (
            <img
              className={styles.qr}
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(cfg.enroll_qr_svg)}`}
              alt={`QR ${cfg.guest_enroll_url}`}
            />
          )}
          {cfg.guest_enroll_url && <p className={styles.address}>{cfg.guest_enroll_url}</p>}
          <label className={styles.field}>
            <span>มองย้อนหลัง (วินาที) · Look back (seconds)</span>
            <input
              type="number"
              min={1}
              max={120}
              value={cfg.seconds_window}
              onChange={(e) => set({ seconds_window: Number(e.target.value) })}
            />
          </label>
          <label className={styles.field}>
            <span>
              รหัสพนักงาน · Staff code (
              {cfg.has_staff_bypass_code ? 'ตั้งแล้ว · set' : 'ยังไม่ตั้ง · not set'})
            </span>
            <input type="password" value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <div className={styles.actions}>
            <PillButton tone="primary" disabled={saving} onClick={() => void save()}>
              {saving ? 'กำลังบันทึก… · Saving…' : 'บันทึก · Save Face Gate'}
            </PillButton>
            <a href="/api/admin/face-gate/stats.csv" download="photobooth_face_gate_stats.csv">
              ดาวน์โหลดสถิติ · Download CSV
            </a>
          </div>
          {msg && (
            <p className={styles.note} role="status">
              {msg}
            </p>
          )}
          {stats && (
            <dl className={styles.list}>
              {(
                [
                  ['ตรวจทั้งหมด · Checks', stats.total_checks],
                  ['พบคนลงทะเบียน · Matched', stats.matched],
                  ['ไม่พบ · Denied', stats.denied],
                  ['ใช้รหัสพนักงาน · Staff code', stats.bypass],
                  ['ระบบออฟไลน์ · Offline', stats.offline],
                  ['ชื่อไม่ซ้ำ · Unique names', stats.unique_registered_aliases],
                  ['ใบหน้าไม่ลงทะเบียน · Unregistered faces', stats.total_unregistered_faces],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className={styles.row}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </>
      )}
    </section>
  )
}
