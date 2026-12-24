/**
 * The waiting screens as pages of their own (public/*-animation.html): which page shows a look,
 * the address it starts with, and the messages that change it while it runs.
 */
import type { components } from './api/schema'

export type WaitStyle = NonNullable<components['schemas']['FrameMenuResponse']['wait_style']>
export type WaitLook = components['schemas']['WaitLookResponse']

/** The standard look; the same values as the backend's (WaitLook in event_profiles/domain.py). */
export const DEFAULT_WAIT_LOOK: WaitLook = {
  font: 'mitr',
  text_color: '#FFF2D9',
  frame: 'none',
  frame_color: '#F5B83D',
  year_from: '2026',
  year_to: '2027',
  greeting: 'Happy New Year',
  wishes: ['Happiness', 'Success', 'Love', 'Good Health'],
  show_photo: true,
  almost: 'Almost Ready',
  love_greeting: "Happy Valentine's Day",
  sign: 'Made with Love',
  santa_greeting: 'Merry Christmas',
  santa_call: 'Ho Ho Ho!',
  countdown: ['3', '2', '1'],
}

export interface WaitContent {
  style: WaitStyle
  /** The event's words (empty: none). */
  words: string
  /** The event's own picture behind the scene (same origin), or null for the scene's sky. */
  background: string | null
  /** A picture behind the scene's characters, in front of the background (null: none). */
  middle?: string | null
  /** A picture on top of the whole scene (null: none). */
  front?: string | null
  /** The letters of the words and every word the look shows. */
  look: WaitLook
}

const PAGES: Record<WaitStyle, string> = {
  santa: 'print-animation.html',
  snowman: 'snowman-animation.html',
  gift: 'gift-animation.html',
  valentine: 'valentine-animation.html',
}

/** The snowman's countdown, always three steps (a look saved before it had none). */
function countdownOf(look: WaitLook): string[] {
  const steps = look.countdown ?? DEFAULT_WAIT_LOOK.countdown ?? []
  return [0, 1, 2].map((i) => steps[i] ?? '')
}

/** The address of the page, with its content, and `extra` for how it is used. */
export function waitAddress(content: WaitContent, extra: Record<string, string>): string {
  const { style, words, background, middle, front, look } = content
  const query = new URLSearchParams(extra)
  if (words.trim()) query.set('headline', words.trim())
  if (background) query.set('background', background)
  if (middle) query.set('middle', middle)
  if (front) query.set('front', front)
  query.set('headfont', look.font)
  query.set('headcolor', look.text_color)
  query.set('frame', look.frame)
  query.set('framecolor', look.frame_color)
  if (style === 'santa') {
    query.set('greeting', look.santa_greeting)
    query.set('call', look.santa_call)
  } else if (style === 'valentine') {
    query.set('greeting', look.love_greeting)
    query.set('almost', look.almost)
    query.set('sign', look.sign)
    query.set('ending', look.show_photo ? 'photo' : 'scene')
  } else {
    query.set('from', look.year_from)
    query.set('to', look.year_to)
    query.set('greeting', look.greeting)
  }
  if (style === 'snowman') {
    query.set('count', countdownOf(look).map((step) => step.replaceAll('|', '/')).join('|'))
    query.set('ending', look.show_photo ? 'photo' : 'year')
  }
  if (style === 'gift') {
    query.set('wishes', look.wishes.map((wish) => wish.replaceAll('|', '/')).join('|'))
    query.set('ending', look.show_photo ? 'photo' : 'cards')
  }
  return `${import.meta.env.BASE_URL}${PAGES[style]}?${query.toString()}`
}

/** What a running page is told, one message per thing that can change. */
export function waitMessages(content: WaitContent): ({ type: string } & Record<string, unknown>)[] {
  const { style, words, background, middle, front, look } = content
  const messages: ({ type: string } & Record<string, unknown>)[] = [
    {
      type: 'print:headline',
      text: words,
      font: look.font,
      color: look.text_color,
      frame: look.frame,
      frameColor: look.frame_color,
    },
    { type: 'print:background', url: background ?? '' },
    { type: 'print:middle', url: middle ?? '' },
    { type: 'print:front', url: front ?? '' },
  ]
  if (style === 'santa') {
    messages.push(
      { type: 'print:greeting', text: look.santa_greeting },
      { type: 'print:call', text: look.santa_call },
    )
    return messages
  }
  if (style === 'valentine') {
    messages.push(
      { type: 'print:greeting', text: look.love_greeting },
      { type: 'print:almost', text: look.almost },
      { type: 'print:sign', text: look.sign },
      { type: 'print:ending', value: look.show_photo ? 'photo' : 'scene' },
    )
    return messages
  }
  messages.push(
    { type: 'print:years', from: look.year_from, to: look.year_to },
    { type: 'print:greeting', text: look.greeting },
  )
  if (style === 'snowman') {
    messages.push(
      { type: 'print:count', items: countdownOf(look) },
      { type: 'print:ending', value: look.show_photo ? 'photo' : 'year' },
    )
  }
  if (style === 'gift') {
    messages.push(
      { type: 'print:wishes', items: look.wishes },
      { type: 'print:ending', value: look.show_photo ? 'photo' : 'cards' },
    )
  }
  return messages
}

/**
 * Keeps a running page up to date: gives only the messages that changed since the page last
 * heard them (it started with the content in its address).
 */
export function waitChanges(
  start: WaitContent,
): (content: WaitContent) => ReturnType<typeof waitMessages> {
  const heard = new Map(waitMessages(start).map((m) => [m.type, JSON.stringify(m)]))
  return (content) =>
    waitMessages(content).filter((message) => {
      const now = JSON.stringify(message)
      if (heard.get(message.type) === now) return false
      heard.set(message.type, now)
      return true
    })
}
