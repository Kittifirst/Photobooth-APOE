// อัดฉากสโนว์แมนเป็นวิดีโอ (ทำครั้งเดียวตอนแก้ฉาก ไม่ได้รันในตู้): เปิด scene.html ด้วย Page ของ Playwright แล้วเรียก export นี้
//   OUT=<โฟลเดอร์พักไฟล์> ; จากนั้นรัน encode.sh <โฟลเดอร์เดียวกัน>
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'

export default async function render(page) {
  const out = process.env.OUT || '.', FPS = 30, LEN = 17
  await page.waitForFunction(() => document.title === 'ok', null, { timeout: 170000 })
  const parts = JSON.parse(await page.evaluate(() => document.documentElement.dataset.parts))
  for (const [k, [url, ...box]] of Object.entries(parts)) { fs.writeFileSync(`${out}/${k}.png`, Buffer.from(url.split(',')[1], 'base64')); console.log(k, box) }
  const shot = (t) => page.evaluate((t) => { document.documentElement.dataset.t = t; window.dispatchEvent(new Event('frame')); return ['c', 'stack'].map((id) => document.getElementById(id).toDataURL('image/jpeg', 0.97).split(',')[1]) }, String(t))
  if (process.env.T) { for (const t of process.env.T.split(',')) (await shot(t)).forEach((b, i) => fs.writeFileSync(`${out}/${'ab'[i]}-${t}.jpg`, Buffer.from(b, 'base64'))); return 'stills' }
  const files = ['night', 'clear'].map((n) => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'copy', `${out}/${n}.mkv`], { stdio: ['pipe', 'inherit', 'inherit'] }))
  for (let i = 0; i < FPS * LEN; i++) { const s = await shot(i / FPS); for (const k of [0, 1]) if (!files[k].stdin.write(Buffer.from(s[k], 'base64'))) await once(files[k].stdin, 'drain') }
  for (const f of files) { f.stdin.end(); await once(f, 'close') }
  return 'video'
}
