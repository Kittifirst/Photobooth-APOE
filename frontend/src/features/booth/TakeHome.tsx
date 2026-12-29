import type { DeliveryLink } from '../../shared/api/client'
import { EventButton, EventText } from '../../shared/eventUi/EventUi'
import styles from './DeliveryPage.module.css'

/**
 * The take-home card: the QR code to Google Drive, or to the booth over Wi-Fi. Admin shows this
 * same card as the preview of the Wi-Fi words, so the two can not drift apart.
 */

function until(iso: string): string {
  const moment = new Date(iso)
  // The booth speaks English everywhere, whatever language the machine is set to.
  return moment.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function TakeHome({ link, onRetry }: { link: DeliveryLink; onRetry?: (() => void) | undefined }) {
  const drive = link.expires_at === null
  const qrImage = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(link.qr_svg)}`
  return (
    <section className={!drive && link.note ? `${styles.take} ${styles.withNote}` : styles.take} aria-labelledby="take-home">
      <h2 id="take-home" className={styles.takeTitle}>
        {drive
          ? 'สแกน QR เพื่อรับรูปใน Google Drive'
          : link.note
            ? 'สแกน QR เพื่อดาวน์โหลดรูป'
            : 'Scan to take them home'}
      </h2>
      {!drive && link.note && <p className={styles.note} data-testid="wifi-note">{link.note}</p>}
      <img
        className={styles.qr}
        src={qrImage}
        alt="QR code that opens your photos"
        data-testid="delivery-qr"
      />
      {drive ? (
        <div className={styles.driveActions}>
          <a href={link.url} target="_blank" rel="noreferrer" data-testid="delivery-url">
            เปิด Google Drive
          </a>
          <a href={qrImage} download="photobooth-qr.svg">บันทึก QR</a>
        </div>
      ) : (
        <>
          {!link.note && (
            <EventText>
              Point your phone camera at the code. Your phone must be on the same Wi-Fi as the booth.
            </EventText>
          )}
          <p className={styles.url} data-testid="delivery-url">{link.url}</p>
          <EventText muted>The link works until {until(link.expires_at ?? '')}.</EventText>
          {link.drive_failed && onRetry && (
            <EventButton onClick={onRetry}>ลองส่งขึ้น Drive อีกครั้ง</EventButton>
          )}
        </>
      )}
    </section>
  )
}
