/** Start-screen notice defaults and display-size lookup shared by Admin preview and Booth. */
import type { components } from '../api/schema'

export type NoticeLayout = Required<components['schemas']['NoticeLayout']>
export type StartNotice = components['schemas']['StartNotice']

export const DEFAULT_NOTICE: NoticeLayout = {
  text: 'Research Data Notice\nWe collect data for research when you use this photo booth.',
  color: '#a81728',
  size: 16,
  x: 100,
  y: 0,
  bg_mode: 'auto',
  bg_color: '#ffffff',
  border_color: null,
  text_outline: null,
  width_pct: 0,
  min_height_px: 0,
  scroll: false,
}

export function headerTextFor(notice?: StartNotice | null): string {
  return (notice?.header_text ?? 'Photobooth').trim()
}

export function noticeForDisplay(
  notice?: StartNotice | null,
  display?: string | readonly string[],
): NoticeLayout {
  const keys = Array.isArray(display) ? display : display ? [display] : []
  const override = keys
    .map((key) => notice?.displays?.[key])
    .find((entry): entry is NonNullable<typeof entry> => entry !== undefined)
  return { ...DEFAULT_NOTICE, ...notice?.default, ...override }
}
