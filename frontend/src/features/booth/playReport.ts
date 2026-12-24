/** Tells the face app when a visit starts and ends, and who the guest said they are. */
import type { ApiClient, PlayReport } from '../../shared/api/client'

const KEY = 'pb.openPlay'
type OpenPlay = Pick<PlayReport, 'play_id' | 'players' | 'guessed'>

/** Not crypto.randomUUID: a TV or phone booth is opened over plain http, which has none. */
function newId(): string {
  return `pb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function send(api: ApiClient, report: PlayReport): void {
  // Fire and forget: the booth never waits for this and never fails because of it.
  void api.reportPlay(report).catch(() => undefined)
}

export function startPlay(api: ApiClient, players: string[], guessed: boolean): void {
  const play: OpenPlay = { play_id: newId(), players, guessed }
  try {
    sessionStorage.setItem(KEY, JSON.stringify(play))
  } catch {
    /* private mode: the end is not reported */
  }
  send(api, { ...play, event: 'start' })
}

/** Back at the start screen, however the visit ended: close the open play, if there is one. */
export function endOpenPlay(api: ApiClient): void {
  let play: OpenPlay
  try {
    const saved = sessionStorage.getItem(KEY)
    if (!saved) return
    sessionStorage.removeItem(KEY)
    play = JSON.parse(saved) as OpenPlay
  } catch {
    return
  }
  send(api, { ...play, event: 'end' })
}
