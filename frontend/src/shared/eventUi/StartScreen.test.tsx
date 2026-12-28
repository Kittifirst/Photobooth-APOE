import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { THEME_CATALOG } from '../../features/admin/testing/themeCatalog.fixture'
import { StartScreen } from './StartScreen'
import { DEFAULT_NOTICE } from './startNotice'

const TOKENS = THEME_CATALOG.presets[0]?.tokens ?? {}

describe('StartScreen', () => {
  it('shows only one centred logo and one Start button', async () => {
    const onStart = vi.fn()
    render(
      <StartScreen
        tokens={TOKENS}
        backgroundImageUrl="/bg.jpg"
        logoUrl="/logo.png"
        startText="Let's go"
        onStart={onStart}
      />,
    )
    const screenEl = screen.getByRole('group', { name: 'Start screen' })
    expect(screenEl.style.backgroundImage).toContain('/bg.jpg')
    expect(within(screenEl).getAllByRole('img')).toHaveLength(1)
    expect(within(screenEl).getByRole('img', { name: 'Event logo' })).toHaveAttribute('src', '/logo.png')
    expect(within(screenEl).getAllByRole('button')).toHaveLength(1)
    expect(within(screenEl).queryByRole('textbox')).toBeNull()
    await userEvent.click(within(screenEl).getByRole('button', { name: "Let's go" }))
    expect(onStart).toHaveBeenCalledTimes(1)
  })

  it("uses the client's logo without an event logo, or when the logo fails to load", () => {
    const { rerender } = render(<StartScreen tokens={TOKENS} startText="" />)
    expect(screen.getByRole('img', { name: 'a Place on earth .' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument() // empty text falls back

    rerender(<StartScreen tokens={TOKENS} logoUrl="/missing.png" startText="Start" />)
    fireEvent.error(screen.getByRole('img', { name: 'Event logo' }))
    expect(screen.queryByRole('img', { name: 'Event logo' })).toBeNull()
    expect(screen.getByRole('img', { name: 'a Place on earth .' })).toBeInTheDocument()
  })

  it('renders a notice with high-contrast backing, custom styles, image, hides blank, and shifts clear in test booth', () => {
    const { rerender } = render(
      <StartScreen
        tokens={TOKENS}
        startText="Start"
        notice={{ ...DEFAULT_NOTICE, text: 'Research Notice\nLine 2', color: '#a81728', size: 8, x: 100, y: 0 }}
        inTestBooth
      />,
    )
    const notice = screen.getByTestId('start-notice')
    expect(notice).toHaveTextContent('Research Notice')
    expect(notice).toHaveStyle({ color: '#a81728', backgroundColor: '#ffffff', fontSize: '8px' })
    expect(notice.parentElement).toHaveAttribute('data-test-booth')

    rerender(
      <StartScreen
        tokens={TOKENS}
        startText="Start"
        notice={{
          ...DEFAULT_NOTICE,
          text: 'Transparent boxed',
          color: '#f8fafc',
          bg_mode: 'transparent',
          border_color: '#ffcc00',
          width_pct: 80,
          min_height_px: 40,
          x: 0,
          y: 100,
        }}
        noticeImageUrl="/api/booth/start/notice?v=1"
      />,
    )
    const styled = screen.getByTestId('start-notice')
    expect(styled).toHaveStyle({
      backgroundColor: 'rgba(0, 0, 0, 0)',
      width: '80%',
      minHeight: '40px',
    })
    expect(styled.querySelector('img')).toHaveAttribute('src', '/api/booth/start/notice?v=1')
    expect(styled.parentElement).not.toHaveAttribute('data-test-booth')

    rerender(
      <StartScreen
        tokens={TOKENS}
        startText="Start"
        notice={{ ...DEFAULT_NOTICE, text: '   ' }}
      />,
    )
    expect(screen.queryByTestId('start-notice')).toBeNull()
  })

  it('drags the notice within its bounds and reports clamped percentages', () => {
    const onMove = vi.fn()
    render(
      <StartScreen
        tokens={TOKENS}
        startText="Start"
        notice={{ ...DEFAULT_NOTICE, text: 'Drag me', x: 0, y: 0 }}
        onMoveNotice={onMove}
      />,
    )
    const notice = screen.getByTestId('start-notice')
    const area = notice.parentElement
    if (!area) throw new Error('missing notice area')
    vi.spyOn(area, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 500, 500))
    vi.spyOn(notice, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100))
    notice.setPointerCapture = vi.fn()
    notice.hasPointerCapture = vi.fn(() => true)

    fireEvent.pointerDown(notice, { button: 0, isPrimary: true, pointerId: 1, clientX: 20, clientY: 20 })
    fireEvent.pointerMove(notice, { pointerId: 1, clientX: 220, clientY: 320 })
    expect(onMove).toHaveBeenCalledWith({ x: 50, y: 75 })
  })
})
