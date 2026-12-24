import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_WAIT_LOOK } from '../../shared/waitScreen'
import { PhotoWait } from './PhotoWait'

/** What the animation page says to the booth, as if from inside its frame. */
function fromAnimation(type: string) {
  const frame = screen.getByTitle('Waiting animation') as HTMLIFrameElement
  window.dispatchEvent(
    new MessageEvent('message', {
      data: { type },
      origin: window.location.origin,
      source: frame.contentWindow,
    }),
  )
}

function sentToAnimation() {
  const frame = screen.getByTitle('Waiting animation') as HTMLIFrameElement
  return vi.spyOn(frame.contentWindow as Window, 'postMessage')
}

describe('PhotoWait', () => {
  afterEach(() => vi.useRealTimers())

  it('shows the animation with the event words, without a picker or a loop of its own', () => {
    render(<PhotoWait label="Making your photos…" headline="Santa is coming" ready={false} />)
    const frame = screen.getByTitle('Waiting animation')
    const address = new URL(frame.getAttribute('src') ?? '', 'http://booth')
    expect(address.pathname).toMatch(/print-animation\.html$/)
    expect(address.searchParams.get('headline')).toBe('Santa is coming')
    expect(address.searchParams.get('picker')).toBe('0')
    expect(address.searchParams.get('auto')).toBe('0')
    expect(screen.getByRole('status')).toHaveTextContent('Making your photos…')
  })

  it('shows the event picture behind Santa, also when it changes later', () => {
    const { rerender } = render(
      <PhotoWait label="Waiting" ready={false} background="/api/booth/start/wait?v=abc" />,
    )
    const frame = screen.getByTitle('Waiting animation')
    const address = new URL(frame.getAttribute('src') ?? '', 'http://booth')
    expect(address.searchParams.get('background')).toBe('/api/booth/start/wait?v=abc')
    const sent = sentToAnimation()
    act(() => fromAnimation('print:ready'))
    rerender(<PhotoWait label="Waiting" ready={false} background={null} />)
    expect(sent).toHaveBeenLastCalledWith(
      { type: 'print:background', url: '' },
      window.location.origin,
    )
  })

  it('shows the look the event chose, also when it becomes known later', () => {
    const { rerender } = render(<PhotoWait label="Waiting" ready={false} />)
    const details = { ...DEFAULT_WAIT_LOOK, year_from: '2569', year_to: '2570', show_photo: false }
    rerender(<PhotoWait label="Waiting" ready={false} look="gift" details={details} />)
    const address = new URL(
      screen.getByTitle('Waiting animation').getAttribute('src') ?? '',
      'http://booth',
    )
    expect(address.pathname).toMatch(/gift-animation\.html$/)
    expect(address.searchParams.get('auto')).toBe('0') // it waits for the photos
    expect(address.searchParams.get('from')).toBe('2569')
    expect(address.searchParams.get('to')).toBe('2570')
    expect(address.searchParams.get('ending')).toBe('cards')
    expect(address.searchParams.has('sample')).toBe(false) // never a drawn photo for guests

    rerender(<PhotoWait label="Waiting" ready={false} look="snowman" details={details} />)
    expect(screen.getByTitle('Waiting animation').getAttribute('src')).toMatch(
      /snowman-animation\.html\?/,
    )

    rerender(
      <PhotoWait label="Waiting" ready={false} look="valentine" details={{ ...details, sign: 'รักนะ' }} />,
    )
    const love = new URL(screen.getByTitle('Waiting animation').getAttribute('src') ?? '', 'http://booth')
    expect(love.pathname).toMatch(/valentine-animation\.html$/)
    expect(love.searchParams.get('greeting')).toBe("Happy Valentine's Day")
    expect(love.searchParams.get('sign')).toBe('รักนะ')
    expect(love.searchParams.get('ending')).toBe('scene')
    expect(love.searchParams.get('auto')).toBe('0')
  })

  it('goes on at once when the animation never started', () => {
    const onDone = vi.fn()
    const { rerender } = render(<PhotoWait label="Waiting" ready={false} onDone={onDone} />)
    expect(onDone).not.toHaveBeenCalled()
    rerender(<PhotoWait label="Waiting" ready onDone={onDone} />)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('tells Santa how far the upload is, so he paces himself', () => {
    const { rerender } = render(<PhotoWait label="Waiting" ready={false} />)
    const sent = sentToAnimation()
    act(() => fromAnimation('print:ready'))
    rerender(<PhotoWait label="Waiting" ready={false} progress={0.4} />)
    expect(sent).toHaveBeenCalledWith(
      { type: 'print:progress', value: 0.4 },
      window.location.origin,
    )
    rerender(<PhotoWait label="Waiting" ready={false} progress={null} />)
    expect(sent).not.toHaveBeenCalledWith(
      { type: 'print:progress', value: null },
      window.location.origin,
    )
  })

  it('lets a running animation end first, then goes on once', () => {
    const onDone = vi.fn()
    const { rerender } = render(<PhotoWait label="Waiting" ready={false} onDone={onDone} />)
    const sent = sentToAnimation()
    act(() => fromAnimation('print:ready'))

    rerender(<PhotoWait label="Waiting" ready photo="/photo.jpg" onDone={onDone} />)
    expect(sent).toHaveBeenCalledWith(
      { type: 'print:finish', photo: '/photo.jpg' },
      window.location.origin,
    )
    expect(onDone).not.toHaveBeenCalled()

    act(() => fromAnimation('print:done'))
    act(() => fromAnimation('print:done'))
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('never keeps the guest waiting on an animation that does not end', () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    const { rerender } = render(<PhotoWait label="Waiting" ready={false} onDone={onDone} />)
    act(() => fromAnimation('print:ready'))
    rerender(<PhotoWait label="Waiting" ready onDone={onDone} />)
    act(() => {
      vi.advanceTimersByTime(24000)
    })
    expect(onDone).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('ignores messages from anywhere but its own animation', () => {
    const onDone = vi.fn()
    render(<PhotoWait label="Waiting" ready={false} onDone={onDone} />)
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', { data: { type: 'print:done' }, origin: 'http://elsewhere' }),
      )
    })
    expect(onDone).not.toHaveBeenCalled()
  })
})
