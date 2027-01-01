import type { Frame, TemplateSummary } from '../../shared/api/adminClient'
import type { GalleryFrame, GalleryPlan } from '../../shared/eventUi/framePlan'

/** Theme frames (e.g. Christmas) each have their own photo layout, named after the design. */
export function isThemeLayout(key: string): boolean {
  return key.startsWith('xmas_')
}

/** Theme frames without a category of their own are grouped under this one. */
export const THEME_GROUP_LABEL = 'Christmas'

/** The group a frame belongs to: the admin's category, else the theme's; null for none. */
export function frameGroup(frame: Pick<Frame, 'template_key' | 'category'>): string | null {
  return frame.category || (isThemeLayout(frame.template_key) ? THEME_GROUP_LABEL : null)
}

/** The group of a whole photo size: only when all of its frames share one. */
export function layoutGroup(key: string, frames: Frame[] | undefined): string | null {
  const groups = new Set((frames ?? []).filter((f) => f.template_key === key).map(frameGroup))
  if (groups.size === 0) return isThemeLayout(key) ? THEME_GROUP_LABEL : null
  const [first = null] = groups
  return groups.size === 1 ? first : null
}

/** "2×6" style label from the template's size in inches; theme layouts add their name. */
export function layoutLabel(
  template: Pick<TemplateSummary, 'key' | 'width_in' | 'height_in'> & Partial<Pick<TemplateSummary, 'name'>>,
): string {
  const size = `${template.width_in}×${template.height_in}`
  if (isThemeLayout(template.key) && template.name) return `${template.name} · ${size}`
  return template.key === 'strip_2x6_single' ? `${size} · 3 shots` : size
}

/** What choosing a frame of this layout means, as the participant screen shows it. */
export function planFromTemplate(template: TemplateSummary): GalleryPlan {
  const outputs = template.outputs_per_session
  const noun = template.key.startsWith('strip') ? 'strips' : 'prints'
  return {
    template_key: template.key,
    layout_label: layoutLabel(template),
    captures: template.captures_per_session,
    output_label: outputs > 1 ? `${outputs} ${noun}` : null,
  }
}

function byLibraryOrder(a: Frame, b: Frame): number {
  // The server's order: built-in frames first, then names (code-point order, like SQLite).
  if (a.builtin !== b.builtin) return a.builtin ? -1 : 1
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0
}

/**
 * The valid frames of these photo sizes, as the booth offers them: sizes in the given order,
 * then built-in frames first and names A-Z. Frames of unknown layouts are left out.
 */
export function framesForSizes(layouts: string[], frames: Frame[], templates: TemplateSummary[]): Frame[] {
  return layouts.flatMap((key) =>
    templates.some((t) => t.key === key)
      ? frames.filter((f) => f.template_key === key && f.status === 'valid').sort(byLibraryOrder)
      : [],
  )
}

/** What participants see for these sizes, in the participant gallery's shape. */
export function galleryFrames(
  layouts: string[],
  frames: Frame[],
  templates: TemplateSummary[],
  previewUrl: (frame: Frame) => string,
): GalleryFrame[] {
  return framesForSizes(layouts, frames, templates).map((frame) => {
    const template = templates.find((t) => t.key === frame.template_key) as TemplateSummary
    return { id: frame.id, name: frame.name, previewUrl: previewUrl(frame), plan: planFromTemplate(template), category: frame.category }
  })
}

/** Chosen sizes that actually have at least one valid frame (what the booth can offer). */
export function offeredLayouts(layouts: string[], frames: Frame[], templates: TemplateSummary[]): string[] {
  return layouts.filter((key) => framesForSizes([key], frames, templates).length > 0)
}

/** Names for a list of layouts, with the layouts of one group shown once, by its name. */
export function groupedLayoutNames(
  keys: string[],
  name: (key: string) => string,
  frames?: Frame[],
): string[] {
  const names: string[] = []
  for (const key of keys) {
    const label = layoutGroup(key, frames) ?? name(key)
    if (!names.includes(label)) names.push(label)
  }
  return names
}
