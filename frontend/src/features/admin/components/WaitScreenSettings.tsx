import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import type { ProfileSettings } from '../../../shared/api/adminClient'
import {
  DEFAULT_WAIT_LOOK,
  waitAddress,
  waitChanges,
  type WaitContent,
  type WaitLook,
  type WaitStyle,
} from '../../../shared/waitScreen'
import page from '../pages/ProfileEditorPage.module.css'
import { Switch } from './ui/Controls'
import styles from './WaitScreenSettings.module.css'

type WaitFields = Pick<ProfileSettings, 'wait_style' | 'wait_text' | 'wait_look'>

/** The waiting screens the booth has. More are added here as the booth gets them. */
const STYLES: { key: WaitStyle; name: string; icon: string }[] = [
  { key: 'santa', name: 'Santa delivery', icon: '🎅' },
  { key: 'snowman', name: 'New Year snowman', icon: '⛄' },
  { key: 'gift', name: 'New Year gift box', icon: '🎁' },
  { key: 'valentine', name: 'Valentine carousel', icon: '💝' },
]

/** The three picture layers every look has, from the top of the screen to the back. */
export type WaitLayer = 'front' | 'middle' | 'background'
const WAIT_LAYERS: { key: WaitLayer; label: string; help: string }[] = [
  {
    key: 'front',
    label: 'Front layer',
    help: 'On top of the whole scene and its words, e.g. a frame, a logo or falling snow. Use a PNG or GIF with a see-through part.',
  },
  {
    key: 'middle',
    label: 'Middle layer',
    help: "Behind the scene's characters, in front of the background. It takes the place of the scene's own sky.",
  },
  {
    key: 'background',
    label: 'Background',
    help: "At the very back. It takes the place of the scene's own sky.",
  },
]

const FONTS: { key: WaitLook['font']; name: string }[] = [
  { key: 'mitr', name: 'Mitr (rounded)' },
  { key: 'mali', name: 'Mali (handwriting)' },
  { key: 'k2d', name: 'K2D (plain)' },
  { key: 'pacifico', name: 'Pacifico (script, English)' },
]
const FRAMES: { key: WaitLook['frame']; name: string }[] = [
  { key: 'none', name: 'No frame' },
  { key: 'line', name: 'Outline' },
  { key: 'fill', name: 'Solid sign' },
]
/** The gift box's cards, by the picture on them. */
const WISH_CARDS = ['Smile card', 'Trophy card', 'Heart card', 'Apple card']
const COUNTDOWN_STEPS = ['First count', 'Second count', 'Last count']

export const WAIT_TEXT_MAX = 80
/** How long the preview rests on the last picture before it plays again. */
const REPLAY_MS = 2500

/**
 * What guests see while their photos are made and uploaded: the look (chosen from cards), its
 * letters and every word it shows (in one box), and a picture or GIF in any of its three layers,
 * with a live preview of exactly that screen.
 */
export function WaitScreenSettings({
  settings,
  onChange,
  disabled,
  textError,
  textFieldProps,
  pictures = {},
  picturePicker,
}: {
  settings: WaitFields
  onChange: (change: Partial<WaitFields>) => void
  disabled: boolean
  textError?: ReactNode
  textFieldProps?: Record<string, unknown>
  /** The uploaded picture of each layer (same origin); a missing one shows nothing extra. */
  pictures?: Partial<Record<WaitLayer, string | null>>
  /** Where the organizer uploads or removes the picture of a layer. */
  picturePicker?: (layer: (typeof WAIT_LAYERS)[number]) => ReactNode
}) {
  const chosen = settings.wait_style ?? 'santa'
  const words = settings.wait_text ?? ''
  const look: WaitLook = { ...DEFAULT_WAIT_LOOK, ...settings.wait_look }
  const changeLook = (change: Partial<WaitLook>) => onChange({ wait_look: { ...look, ...change } })
  return (
    <div className={styles.layout}>
      <div className={styles.controls}>
        <fieldset className={page.fieldset} disabled={disabled} aria-describedby="help-wait-style">
          <legend className={page.legend}>Waiting screen while the photos are made</legend>
          <div className={styles.cards}>
            {STYLES.map((style) => (
              <label
                key={style.key}
                className={styles.card}
                data-chosen={chosen === style.key ? '' : undefined}
              >
                <input
                  type="radio"
                  name="wait_style"
                  value={style.key}
                  checked={chosen === style.key}
                  onChange={() => onChange({ wait_style: style.key })}
                  className={page.radio}
                />
                <span className={styles.icon} aria-hidden="true">
                  {style.icon}
                </span>
                <strong className={styles.cardName}>{style.name}</strong>
              </label>
            ))}
          </div>
          <p id="help-wait-style" className={page.helperText}>
            The preview shows the chosen look as guests see it.
          </p>
        </fieldset>

        <WordsBox
          look={look}
          style={chosen}
          words={words}
          onWords={(wait_text) => onChange({ wait_text })}
          onChange={changeLook}
          disabled={disabled}
          textError={textError}
          textFieldProps={textFieldProps}
        />

        {picturePicker && (
          <fieldset className={page.fieldset} disabled={disabled}>
            <legend className={page.legend}>Pictures (a picture or a moving GIF)</legend>
            <div className={styles.layers}>
              {WAIT_LAYERS.map((layer) => (
                <div key={layer.key}>{picturePicker(layer)}</div>
              ))}
            </div>
          </fieldset>
        )}
      </div>

      <WaitPreview
        key={chosen}
        content={{
          style: chosen,
          words,
          background: pictures.background ?? null,
          middle: pictures.middle ?? null,
          front: pictures.front ?? null,
          look,
        }}
      />
    </div>
  )
}

/**
 * Everything written on the screen, in one box: the letters and frame with their colours at the
 * top (colours at the right), then a box to type each word the chosen look shows.
 */
function WordsBox({
  look,
  style,
  words,
  onWords,
  onChange,
  disabled,
  textError,
  textFieldProps,
}: {
  look: WaitLook
  style: WaitStyle
  words: string
  onWords: (words: string) => void
  onChange: (change: Partial<WaitLook>) => void
  disabled: boolean
  textError?: ReactNode
  textFieldProps?: Record<string, unknown> | undefined
}) {
  const text = (
    id: string,
    label: string,
    value: string,
    maxLength: number,
    change: (value: string) => void,
    placeholder: string,
  ) => (
    <div className={page.field}>
      <label htmlFor={id} className={styles.smallLabel}>
        {label}
      </label>
      <input
        id={id}
        type="text"
        maxLength={maxLength}
        value={value}
        placeholder={placeholder}
        onChange={(e) => change(e.target.value)}
        className={page.input}
        disabled={disabled}
      />
    </div>
  )
  const colour = (
    id: string,
    label: string,
    value: string,
    change: (value: string) => void,
    off = false,
  ) => (
    <div className={styles.swatch}>
      <label htmlFor={id} className={styles.smallLabel}>
        {label}
      </label>
      <input
        id={id}
        type="color"
        value={value.toLowerCase()}
        onChange={(e) => change(e.target.value.toUpperCase())}
        className={styles.colour}
        disabled={disabled || off}
      />
    </div>
  )
  const select = <K extends string>(
    id: string,
    label: string,
    value: K,
    options: { key: K; name: string }[],
    change: (value: K) => void,
  ) => (
    <div className={page.field}>
      <label htmlFor={id} className={styles.smallLabel}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => change(e.target.value as K)}
        className={page.select}
      >
        {options.map((option) => (
          <option key={option.key} value={option.key}>
            {option.name}
          </option>
        ))}
      </select>
    </div>
  )
  const photoSwitch = (
    <Switch
      checked={look.show_photo}
      disabled={disabled}
      onChange={(show_photo) => onChange({ show_photo })}
    >
      Show the guest&apos;s photo at the end
    </Switch>
  )
  const greeting = (
    value: string,
    standard: string,
    change: (value: string) => void,
  ) => text('field-wait-greeting', 'Greeting at the end', value, 40, change, standard)
  const years = (
    <div className={styles.pairs}>
      {text(
        'field-wait-from',
        'Old year',
        look.year_from,
        14,
        (year_from) => onChange({ year_from }),
        DEFAULT_WAIT_LOOK.year_from,
      )}
      {text(
        'field-wait-to',
        'New year',
        look.year_to,
        14,
        (year_to) => onChange({ year_to }),
        DEFAULT_WAIT_LOOK.year_to,
      )}
    </div>
  )
  const countdown = look.countdown ?? DEFAULT_WAIT_LOOK.countdown ?? ['3', '2', '1']
  const standardCountdown = DEFAULT_WAIT_LOOK.countdown ?? ['3', '2', '1']

  return (
    <fieldset className={page.fieldset} disabled={disabled}>
      <legend className={page.legend}>Words on the screen</legend>
      <div className={styles.wordsHead}>
        <div className={styles.selects}>
          {select('field-wait-font', 'Letters', look.font, FONTS, (font) => onChange({ font }))}
          {select('field-wait-frame', 'Frame', look.frame, FRAMES, (frame) => onChange({ frame }))}
        </div>
        <div className={styles.swatches}>
          {colour('field-wait-colour', 'Letter colour', look.text_color, (text_color) =>
            onChange({ text_color }),
          )}
          {colour(
            'field-wait-frame-colour',
            'Frame colour',
            look.frame_color,
            (frame_color) => onChange({ frame_color }),
            look.frame === 'none',
          )}
        </div>
      </div>

      <div className={page.field}>
        <label htmlFor="field-wait-text" className={styles.smallLabel}>
          Words at the top
        </label>
        <input
          id="field-wait-text"
          type="text"
          maxLength={WAIT_TEXT_MAX}
          placeholder="e.g. Santa is bringing your photos…"
          {...textFieldProps}
          value={words}
          onChange={(e) => onWords(e.target.value)}
          className={page.input}
          disabled={disabled}
        />
        {textError}
        <p id="help-wait-text" className={page.helperText}>
          Leave empty to show no words at the top (at most {WAIT_TEXT_MAX} characters).
        </p>
      </div>

      {style === 'santa' && (
        <>
          {text(
            'field-wait-call',
            "Santa's speech bubble",
            look.santa_call,
            24,
            (santa_call) => onChange({ santa_call }),
            DEFAULT_WAIT_LOOK.santa_call,
          )}
          {greeting(look.santa_greeting, DEFAULT_WAIT_LOOK.santa_greeting, (santa_greeting) =>
            onChange({ santa_greeting }),
          )}
        </>
      )}

      {style === 'snowman' && (
        <>
          {years}
          <div className={styles.triples}>
            {COUNTDOWN_STEPS.map((step, i) => (
              <div key={step}>
                {text(
                  `field-wait-count-${i}`,
                  step,
                  countdown[i] ?? '',
                  6,
                  (value) =>
                    onChange({
                      countdown: COUNTDOWN_STEPS.map((_, k) =>
                        k === i ? value : (countdown[k] ?? ''),
                      ),
                    }),
                  standardCountdown[i] ?? '',
                )}
              </div>
            ))}
          </div>
          {greeting(look.greeting, DEFAULT_WAIT_LOOK.greeting, (value) =>
            onChange({ greeting: value }),
          )}
          {photoSwitch}
        </>
      )}

      {style === 'gift' && (
        <>
          {years}
          {greeting(look.greeting, DEFAULT_WAIT_LOOK.greeting, (value) =>
            onChange({ greeting: value }),
          )}
          <div className={styles.pairs}>
            {WISH_CARDS.map((card, i) => (
              <div key={card}>
                {text(
                  `field-wait-wish-${i}`,
                  card,
                  look.wishes[i] ?? '',
                  24,
                  (wish) =>
                    onChange({
                      wishes: WISH_CARDS.map((_, k) => (k === i ? wish : (look.wishes[k] ?? ''))),
                    }),
                  DEFAULT_WAIT_LOOK.wishes[i] ?? '',
                )}
              </div>
            ))}
          </div>
          {photoSwitch}
        </>
      )}

      {style === 'valentine' && (
        <>
          {text(
            'field-wait-almost',
            'When the photo is nearly ready',
            look.almost,
            40,
            (almost) => onChange({ almost }),
            DEFAULT_WAIT_LOOK.almost,
          )}
          {text(
            'field-wait-love',
            'Greeting at the end',
            look.love_greeting,
            40,
            (love_greeting) => onChange({ love_greeting }),
            DEFAULT_WAIT_LOOK.love_greeting,
          )}
          {text(
            'field-wait-sign',
            'Sign at the bottom',
            look.sign,
            40,
            (sign) => onChange({ sign }),
            DEFAULT_WAIT_LOOK.sign,
          )}
          {photoSwitch}
        </>
      )}

      <p className={page.helperText}>An empty box shows the standard word.</p>
    </fieldset>
  )
}

/** The chosen look, playing on a small portrait booth screen, with the words as typed. */
function WaitPreview({ content }: { content: WaitContent }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [running, setRunning] = useState(false)
  const { style } = content
  // The address is fixed per look: typing sends the words to the running page, never reloads it.
  const [{ src, changes }] = useState(() => ({
    src: waitAddress(content, {
      picker: '0',
      auto: '1',
      duration: '17000',
      sample: '1',
    }),
    changes: waitChanges(content),
  }))
  const send = useMemo(
    () => (message: object) =>
      frame.current?.contentWindow?.postMessage(message, window.location.origin),
    [],
  )
  const replay = useMemo(() => () => send({ type: 'print:start' }), [send])

  useEffect(() => {
    let again = 0
    const hear = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return
      const type = (event.data as { type?: unknown } | null)?.type
      if (type === 'print:ready') setRunning(true)
      // The New Year looks hold their last picture; here they play over and over, like Santa.
      if (type === 'print:done' && style !== 'santa') again = window.setTimeout(replay, REPLAY_MS)
    }
    window.addEventListener('message', hear)
    return () => {
      window.clearTimeout(again)
      window.removeEventListener('message', hear)
    }
  }, [style, replay])

  useEffect(() => {
    if (running) changes(content).forEach(send)
  })

  return (
    <figure className={styles.preview}>
      <div className={styles.screen} data-look={style}>
        <iframe
          ref={frame}
          className={styles.frame}
          src={src}
          title="Preview of the waiting screen"
          tabIndex={-1}
          data-testid="wait-preview"
        />
      </div>
      <figcaption className={styles.caption}>
        Live preview
        <button type="button" className={styles.replay} onClick={replay}>
          Play again
        </button>
      </figcaption>
    </figure>
  )
}
