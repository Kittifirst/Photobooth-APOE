import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useApiClient } from '../../shared/api/ApiClientContext'
import type { InstanceName } from '../../shared/config/instance'
import { StudioArtwork, StudioMark } from '../../shared/ui/StudioArtwork'
import { HealthStatus } from './HealthStatus'
import { PairingStatus } from './PairingStatus'
import styles from './SystemHomePage.module.css'

function Version() {
  const api = useApiClient()
  const version = useQuery({ queryKey:['system','version'], queryFn:api.version, retry:false })
  if (!version.data) return null
  const v=version.data
  return <p data-testid="version" className={styles.version}>Version {v.app_version} · API {v.api_version} · {v.instance} · database {v.schema_revision??'unknown'} · code {v.git_commit?v.git_commit.slice(0,12):'unknown'}</p>
}
export function SystemHomePage({ instance }: { instance:InstanceName }) {
  const guestOnly = instance === 'main'
  const studioOrigin = window.location.origin
  return <div className={styles.page}>
    <header className={styles.header}><Link to="/" className={styles.brand}><StudioMark /><span>APOE<span>PHOTOBOOTH STUDIO</span></span></Link><span className={styles.local}>✦ A LITTLE MOMENT, FOREVER YOURS</span></header>
    <main className={styles.main}>
      <section className={styles.hero}>
        <div>
          <h1>เก็บรอยยิ้ม<br />ให้เป็นความทรงจำ<span>.</span></h1>
          <p className={styles.description}>เลือกกรอบ ถ่ายรูป ตกแต่ง แล้วสแกน QR เพื่อรับรูปกลับบ้าน</p>
          <nav className={guestOnly ? styles.guestEntry : styles.destinations} aria-label="เลือกการใช้งาน">
            <Link to="/booth" aria-label="Open the booth" className={`${styles.destination} ${styles.primary}`}>
              <span><strong>เข้าหน้าถ่ายรูป</strong>{!guestOnly && <small>{studioOrigin}/booth</small>}</span>
              <span aria-hidden="true">↗</span>
            </Link>
            {!guestOnly && (
              <Link to="/admin" aria-label="Admin" className={styles.destination}>
                <span><strong>เข้าหน้าจัดการ</strong><small>{studioOrigin}/admin</small></span>
                <span aria-hidden="true">↗</span>
              </Link>
            )}
          </nav>
        </div>
        <StudioArtwork className={styles.art} />
      </section>
      {!guestOnly && (
        <section className={styles.status} aria-label="สถานะเครื่อง"><div><p className={styles.eyebrow}>READY WHEN YOU ARE</p><h2>เช็กความพร้อมก่อนเริ่มงาน</h2><p>เปิดจาก START-WEB-APP.cmd เพื่อเริ่มระบบและเชื่อมต่อเครื่องถ่ายรูป</p><PairingStatus /><Version /></div><HealthStatus expectedInstance={instance} /></section>
      )}
    </main><footer className={styles.footer}><span>APOE Photobooth</span><span>A little click. A lasting memory.</span></footer>
  </div>
}
