import { useState, type FormEvent } from 'react'

import type { DriveStatus } from '../../../shared/api/adminClient'
import { EventScreen } from '../../../shared/eventUi/EventUi'
import { TakeHome } from '../../booth/TakeHome'
import { useDriveChange, useProfiles } from '../api/hooks'
import { PillButton } from '../components/ui/Controls'
import styles from './SystemPage.module.css'

/** What guests read when Google Drive does not work and only the Wi-Fi QR does, with a preview. */

const NOTE_MAX = 160
const NOTE_LINES = 6

/** A QR code that says PREVIEW: scanning the preview must not look like a guest's own link. */
const SAMPLE_QR =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29" class="qr"><title>QR code</title><path fill="#fff" d="M0 0h29v29h-29z"/><path class="qrline" stroke="#000" d="M4 4.5h7m1 0h1m5 0h7m-21 1h1m5 0h1m4 0h1m2 0h1m5 0h1m-21 1h1m1 0h3m1 0h1m3 0h3m1 0h1m1 0h3m1 0h1m-21 1h1m1 0h3m1 0h1m1 0h1m1 0h3m1 0h1m1 0h3m1 0h1m-21 1h1m1 0h3m1 0h1m2 0h3m2 0h1m1 0h3m1 0h1m-21 1h1m5 0h1m3 0h3m1 0h1m5 0h1m-21 1h7m1 0h1m1 0h1m1 0h1m1 0h7m-11 1h1m1 0h1m-11 1h1m1 0h3m1 0h1m1 0h1m1 0h2m3 0h1m2 0h1m-18 1h3m5 0h5m3 0h1m-19 1h1m1 0h2m1 0h1m2 0h4m2 0h1m1 0h2m1 0h1m-19 1h1m5 0h1m5 0h4m1 0h1m-19 1h1m1 0h1m1 0h7m1 0h1m1 0h1m-8 1h3m3 0h2m1 0h3m-20 1h7m2 0h2m2 0h1m2 0h1m2 0h1m-20 1h1m5 0h1m1 0h5m1 0h2m2 0h1m1 0h1m-21 1h1m1 0h3m1 0h1m1 0h1m2 0h3m2 0h1m1 0h1m1 0h1m-21 1h1m1 0h3m1 0h1m2 0h4m2 0h1m2 0h2m-20 1h1m1 0h3m1 0h1m1 0h2m2 0h2m2 0h1m3 0h1m-21 1h1m5 0h1m2 0h1m2 0h1m1 0h2m1 0h1m1 0h2m-21 1h7m2 0h2m3 0h1m1 0h1m3 0h1"/></svg>'

export function WifiNotePanel({ status }: { status: DriveStatus }) {
  const events = useProfiles()
  const [draft, setDraft] = useState<string | null>(null)
  const save = useDriveChange<string>((api, text) => api.setWifiNote(text))
  const saved = status.wifi_note || status.wifi_note_default
  const text = draft ?? saved
  const tooTall = text.trim().split('\n').length > NOTE_LINES
  const live = events.data?.find((event) => event.is_active)
  const store = (value: string) => save.mutate(value, { onSuccess: () => setDraft(null) })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    // The default stays the default: it may be worded better in a later version.
    store(text.trim() === status.wifi_note_default ? '' : text)
  }
  return (
    <div className={styles.wifiNote}>
      <h3>ข้อความตอนใช้ได้แค่ Wi-Fi · When only Wi-Fi works</h3>
      <p className={styles.note}>
        ถ้าส่งขึ้น Google Drive ไม่ได้ แขกจะได้ QR แบบ Wi-Fi พร้อมข้อความนี้ ใส่ชื่อและรหัส Wi-Fi
        ของร้านได้ · If Google Drive fails, guests get a Wi-Fi QR with these words. You can add your
        Wi-Fi name and password.
      </p>
      <div className={styles.wifiNoteBody}>
        <form className={styles.form} onSubmit={submit}>
          <label>
            ข้อความ · Message
            <textarea
              rows={5}
              maxLength={NOTE_MAX}
              value={text}
              onChange={(e) => {
                setDraft(e.target.value)
                save.reset()
              }}
            />
          </label>
          <div className={styles.actions}>
            <PillButton tone="primary" type="submit" disabled={save.isPending || tooTall || text === saved}>
              บันทึก · Save
            </PillButton>
            <PillButton
              onClick={() => store('')}
              disabled={save.isPending || (!status.wifi_note && draft === null)}
            >
              ใช้ข้อความเดิม · Use the original
            </PillButton>
          </div>
          <p className={styles.note} role="status">
            {tooTall
              ? `ใช้ได้ไม่เกิน ${NOTE_LINES} บรรทัด · At most ${NOTE_LINES} lines`
              : save.isSuccess
                ? 'บันทึกแล้ว · Saved'
                : `${text.length}/${NOTE_MAX}`}
          </p>
          {save.isError && (
            <p role="alert" className={styles.error}>
              บันทึกไม่ได้ ลองอีกครั้ง · Could not save. Try again.
            </p>
          )}
        </form>
        <div className={styles.wifiPreview} role="group" aria-label="Preview">
          <p className={styles.note}>ตัวอย่างบนจอบูธ · On the booth's screen</p>
          <EventScreen tokens={live?.settings.theme.tokens ?? {}} className={styles.wifiPreviewScreen}>
            <TakeHome
              link={{
                url: 'http://192.168.1.20:8133/d/…',
                expires_at: '2030-01-01T12:00:00Z',
                qr_svg: SAMPLE_QR,
                drive_failed: true,
                note: text.trim() || status.wifi_note_default,
              }}
            />
          </EventScreen>
        </div>
      </div>
    </div>
  )
}
