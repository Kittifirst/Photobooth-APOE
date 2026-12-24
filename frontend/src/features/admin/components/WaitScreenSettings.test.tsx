import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import type { ProfileSettings } from '../../../shared/api/adminClient'
import { DEFAULT_WAIT_LOOK } from '../../../shared/waitScreen'
import { WaitScreenSettings } from './WaitScreenSettings'

type Fields = Pick<ProfileSettings, 'wait_style' | 'wait_text' | 'wait_look'>

function Editor({ start, onChange }: { start: Fields; onChange?: (fields: Fields) => void }) {
  const [fields, setFields] = useState(start)
  return (
    <WaitScreenSettings
      settings={fields}
      disabled={false}
      onChange={(change) =>
        setFields((current) => {
          const next = { ...current, ...change }
          onChange?.(next)
          return next
        })
      }
    />
  )
}

describe('WaitScreenSettings', () => {
  it('has a picture place in each of the three layers and shows them in the preview', () => {
    render(
      <WaitScreenSettings
        settings={{ wait_style: 'santa', wait_text: '', wait_look: DEFAULT_WAIT_LOOK }}
        disabled={false}
        onChange={() => undefined}
        pictures={{ background: '/a/back', middle: '/a/middle', front: '/a/front' }}
        picturePicker={(layer) => <p>upload: {layer.label}</p>}
      />,
    )
    const places = screen.getAllByText(/^upload:/).map((place) => place.textContent)
    expect(places).toEqual(['upload: Front layer', 'upload: Middle layer', 'upload: Background'])
    const preview = screen.getByTitle('Preview of the waiting screen')
    const address = new URL(preview.getAttribute('src') ?? '', 'http://admin')
    expect(address.searchParams.get('background')).toBe('/a/back')
    expect(address.searchParams.get('middle')).toBe('/a/middle')
    expect(address.searchParams.get('front')).toBe('/a/front')
  })

  it('names each look by its name only', () => {
    render(<Editor start={{ wait_style: 'santa', wait_text: '', wait_look: DEFAULT_WAIT_LOOK }} />)
    const names = screen.getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)
    expect(names).toEqual([
      '🎅Santa delivery',
      '⛄New Year snowman',
      '🎁New Year gift box',
      '💝Valentine carousel',
    ])
  })

  it("lets the organizer change Santa's letters and words too", async () => {
    render(<Editor start={{ wait_style: 'santa', wait_text: 'Hi', wait_look: DEFAULT_WAIT_LOOK }} />)
    const preview = screen.getByTitle('Preview of the waiting screen') as HTMLIFrameElement
    const address = new URL(preview.getAttribute('src') ?? '', 'http://admin')
    expect(address.searchParams.get('headfont')).toBe('mitr')
    expect(address.searchParams.get('greeting')).toBe('Merry Christmas')
    expect(address.searchParams.get('call')).toBe('Ho Ho Ho!')
    const sent = vi.spyOn(preview.contentWindow as Window, 'postMessage')
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', { data: { type: 'print:ready' }, source: preview.contentWindow }),
      )
    })
    await userEvent.type(screen.getByLabelText("Santa's speech bubble"), '!')
    expect(sent).toHaveBeenLastCalledWith(
      { type: 'print:call', text: 'Ho Ho Ho!!' },
      window.location.origin,
    )
    await userEvent.clear(screen.getByLabelText('Greeting at the end'))
    await userEvent.type(screen.getByLabelText('Greeting at the end'), 'สุขสันต์')
    expect(sent).toHaveBeenLastCalledWith(
      { type: 'print:greeting', text: 'สุขสันต์' },
      window.location.origin,
    )
    await userEvent.selectOptions(screen.getByLabelText('Letters'), 'mali')
    expect(sent).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'print:headline', text: 'Hi', font: 'mali' }),
      window.location.origin,
    )
  })

  it('lets the organizer change the snowman countdown and keep the photo hidden', async () => {
    const changed = vi.fn()
    render(
      <Editor
        start={{ wait_style: 'snowman', wait_text: '', wait_look: DEFAULT_WAIT_LOOK }}
        onChange={changed}
      />,
    )
    const preview = screen.getByTitle('Preview of the waiting screen') as HTMLIFrameElement
    const address = new URL(preview.getAttribute('src') ?? '', 'http://admin')
    expect(address.searchParams.get('count')).toBe('3|2|1')
    expect(address.searchParams.get('ending')).toBe('photo')
    const sent = vi.spyOn(preview.contentWindow as Window, 'postMessage')
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', { data: { type: 'print:ready' }, source: preview.contentWindow }),
      )
    })
    await userEvent.clear(screen.getByLabelText('Last count'))
    await userEvent.type(screen.getByLabelText('Last count'), 'GO')
    expect(sent).toHaveBeenLastCalledWith(
      { type: 'print:count', items: ['3', '2', 'GO'] },
      window.location.origin,
    )
    await userEvent.click(screen.getByRole('switch', { name: /photo at the end/ }))
    expect(sent).toHaveBeenLastCalledWith(
      { type: 'print:ending', value: 'year' },
      window.location.origin,
    )
    expect(changed).toHaveBeenLastCalledWith(
      expect.objectContaining({
        wait_look: expect.objectContaining({ countdown: ['3', '2', 'GO'], show_photo: false }) as unknown,
      }),
    )
  })

  it('offers Santa as a card, chosen, with a live preview of it', () => {
    render(<Editor start={{ wait_style: 'santa', wait_text: 'Hello', wait_look: DEFAULT_WAIT_LOOK }} />)
    expect(screen.getByRole('radio', { name: /Santa delivery/ })).toBeChecked()
    // Only the looks the booth really has are offered.
    expect(screen.getAllByRole('radio')).toHaveLength(4)
    const preview = screen.getByTitle('Preview of the waiting screen')
    const address = new URL(preview.getAttribute('src') ?? '', 'http://admin')
    expect(address.pathname).toMatch(/print-animation\.html$/)
    expect(address.searchParams.get('auto')).toBe('1') // it plays on its own, over and over
    expect(address.searchParams.get('headline')).toBe('Hello')
    // The New Year words belong to the other looks.
    expect(screen.queryByLabelText('New year')).toBeNull()
    expect(screen.queryByLabelText('Last count')).toBeNull()
  })

  it('plays the gift box with its own words, and changes them while it runs', async () => {
    const changed = vi.fn()
    render(
      <Editor
        start={{ wait_style: 'santa', wait_text: 'Hello', wait_look: DEFAULT_WAIT_LOOK }}
        onChange={changed}
      />,
    )
    await userEvent.click(screen.getByRole('radio', { name: /New Year gift box/ }))
    const preview = screen.getByTitle('Preview of the waiting screen') as HTMLIFrameElement
    const address = new URL(preview.getAttribute('src') ?? '', 'http://admin')
    expect(address.pathname).toMatch(/gift-animation\.html$/)
    expect(address.searchParams.get('to')).toBe('2027')
    expect(address.searchParams.get('ending')).toBe('photo')
    expect(address.searchParams.get('sample')).toBe('1') // no guest here: a drawn photo

    const sent = vi.spyOn(preview.contentWindow as Window, 'postMessage')
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', { data: { type: 'print:ready' }, source: preview.contentWindow }),
      )
    })
    expect(sent).not.toHaveBeenCalled() // it already started with these words
    await userEvent.type(screen.getByLabelText('New year'), '!')
    expect(sent).toHaveBeenLastCalledWith(
      { type: 'print:years', from: '2026', to: '2027!' },
      window.location.origin,
    )
    await userEvent.type(screen.getByLabelText('Heart card'), 's')
    expect(sent).toHaveBeenLastCalledWith(
      { type: 'print:wishes', items: ['Happiness', 'Success', 'Loves', 'Good Health'] },
      window.location.origin,
    )
    await userEvent.selectOptions(screen.getByLabelText('Frame'), 'line')
    expect(sent).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'print:headline', text: 'Hello', frame: 'line' }),
      window.location.origin,
    )
    expect(changed).toHaveBeenLastCalledWith(
      expect.objectContaining({
        wait_style: 'gift',
        wait_look: expect.objectContaining({ year_to: '2027!', frame: 'line' }) as unknown,
      }),
    )
  })

  it('plays the Valentine carousel with its own words, and changes them while it runs', async () => {
    const changed = vi.fn()
    render(
      <Editor
        start={{ wait_style: 'santa', wait_text: 'Hello', wait_look: DEFAULT_WAIT_LOOK }}
        onChange={changed}
      />,
    )
    await userEvent.click(screen.getByRole('radio', { name: /Valentine carousel/ }))
    const preview = screen.getByTitle('Preview of the waiting screen') as HTMLIFrameElement
    const address = new URL(preview.getAttribute('src') ?? '', 'http://admin')
    expect(address.pathname).toMatch(/valentine-animation\.html$/)
    expect(address.searchParams.get('greeting')).toBe("Happy Valentine's Day")
    expect(address.searchParams.get('almost')).toBe('Almost Ready')
    expect(address.searchParams.get('sign')).toBe('Made with Love')
    expect(address.searchParams.get('ending')).toBe('photo')
    expect(address.searchParams.has('to')).toBe(false) // no years on the carousel
    // Its own words, not the New Year ones.
    expect(screen.queryByLabelText('New year')).toBeNull()
    expect(screen.queryByLabelText('Heart card')).toBeNull()

    const sent = vi.spyOn(preview.contentWindow as Window, 'postMessage')
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', { data: { type: 'print:ready' }, source: preview.contentWindow }),
      )
    })
    expect(sent).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText('Sign at the bottom'), '!')
    expect(sent).toHaveBeenLastCalledWith(
      { type: 'print:sign', text: 'Made with Love!' },
      window.location.origin,
    )
    await userEvent.clear(screen.getByLabelText('When the photo is nearly ready'))
    await userEvent.type(screen.getByLabelText('When the photo is nearly ready'), 'ใกล้แล้ว')
    expect(sent).toHaveBeenLastCalledWith(
      { type: 'print:almost', text: 'ใกล้แล้ว' },
      window.location.origin,
    )
    await userEvent.click(screen.getByRole('switch', { name: /photo at the end/ }))
    expect(sent).toHaveBeenLastCalledWith(
      { type: 'print:ending', value: 'scene' },
      window.location.origin,
    )
    expect(changed).toHaveBeenLastCalledWith(
      expect.objectContaining({
        wait_style: 'valentine',
        wait_look: expect.objectContaining({ sign: 'Made with Love!', almost: 'ใกล้แล้ว', show_photo: false }) as unknown,
      }),
    )
  })

  it('offers the wishes only for the gift box', async () => {
    render(<Editor start={{ wait_style: 'snowman', wait_text: '', wait_look: DEFAULT_WAIT_LOOK }} />)
    expect(screen.getByLabelText('Old year')).toHaveValue('2026')
    expect(screen.queryByLabelText('Heart card')).toBeNull()
    expect(screen.getByLabelText('Frame colour')).toBeDisabled() // nothing to colour yet
    await userEvent.selectOptions(screen.getByLabelText('Frame'), 'fill')
    expect(screen.getByLabelText('Frame colour')).toBeEnabled()
  })

  it('shows the words in the preview as they are typed', async () => {
    const changed = vi.fn()
    render(<Editor start={{ wait_style: 'santa', wait_text: '', wait_look: DEFAULT_WAIT_LOOK }} onChange={changed} />)
    const preview = screen.getByTitle('Preview of the waiting screen') as HTMLIFrameElement
    const sent = vi.spyOn(preview.contentWindow as Window, 'postMessage')
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'print:ready' },
          origin: window.location.origin,
          source: preview.contentWindow,
        }),
      )
    })
    await userEvent.type(screen.getByLabelText('Words at the top'), 'Hi')
    expect(changed).toHaveBeenLastCalledWith({ wait_style: 'santa', wait_text: 'Hi', wait_look: DEFAULT_WAIT_LOOK })
    expect(sent).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'print:headline', text: 'Hi' }),
      window.location.origin,
    )

    await userEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(sent).toHaveBeenLastCalledWith({ type: 'print:start' }, window.location.origin)
  })
})
