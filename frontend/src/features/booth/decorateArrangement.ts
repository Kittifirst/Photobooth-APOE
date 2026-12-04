/**
 * Where the decorating tools go: beside the photos ("side") or under them ("stack").
 *
 * Whichever gives the photos more room on this screen wins, so the layout follows both the
 * frame's shape and the device: a tall strip sits on the left with the tools on its right (also
 * on a portrait TV), a squat or wide frame sits on top with the tools below it, and a landscape
 * computer screen usually keeps the tools beside the photo.
 */
export type Arrangement = 'side' | 'stack'

type Size = { width: number; height: number }

/** Share of the width the tools take when beside the photos (never narrower than this). */
export const SIDE_TOOLS_SHARE = 0.36
export const SIDE_TOOLS_MIN_PX = 260
/** Share of the height the tools take when under the photos. */
export const STACK_TOOLS_SHARE = 0.3

/** The photos shown together (side by side), as one picture. */
export function together(outputs: readonly Size[]): Size {
  return {
    width: outputs.reduce((sum, output) => sum + output.width, 0),
    height: outputs.reduce((most, output) => Math.max(most, output.height), 0),
  }
}

function scale(photo: Size, room: Size): number {
  return Math.min(room.width / photo.width, room.height / photo.height)
}

export function arrangement(outputs: readonly Size[], room: Size): Arrangement {
  const photo = together(outputs)
  if (photo.width <= 0 || photo.height <= 0 || room.width <= 0 || room.height <= 0) {
    return room.width >= room.height ? 'side' : 'stack'
  }
  const tools = Math.max(SIDE_TOOLS_MIN_PX, room.width * SIDE_TOOLS_SHARE)
  const side = scale(photo, { width: room.width - tools, height: room.height })
  const stack = scale(photo, {
    width: room.width,
    height: room.height * (1 - STACK_TOOLS_SHARE),
  })
  return side >= stack ? 'side' : 'stack'
}
