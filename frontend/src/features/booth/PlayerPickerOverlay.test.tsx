/** Tests of the "Who is playing?" dialog and the start screen around it. */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiClientProvider } from '../../shared/api/ApiClientContext'
import { createApiClient } from '../../shared/api/client'
import { BoothStartPage } from './BoothStartPage'
import { PlayerPickerOverlay } from './PlayerPickerOverlay'

const PEOPLE = [
  { id: 'a', codename: 'Amber-Heron-1', photo: '', closest: false },
  { id: 'b', codename: 'Amber-Ibis-2', photo: '', closest: true },
]

afterEach(() => {
  vi.useRealTimers()
  sessionStorage.clear()
})

const face = (name: string) => screen.getByRole('button', { name: new RegExp(name) })

describe('PlayerPickerOverlay', () => {
  it('pre-selects the closest face and takes several', async () => {
    const onDone = vi.fn()
    render(<PlayerPickerOverlay people={PEOPLE} timeoutSeconds={30} onDone={onDone} />)
    expect(face('Ibis')).toHaveAttribute('aria-pressed', 'true')
    expect(face('Heron')).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(face('Heron'))
    await userEvent.click(screen.getByRole('button', { name: /· Start$/ }))
    expect(onDone).toHaveBeenCalledWith(['b', 'a'], false)
  })

  it('skips with the button or Escape', () => {
    const onDone = vi.fn()
    render(<PlayerPickerOverlay people={PEOPLE} timeoutSeconds={30} onDone={onDone} />)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: /Skip/ }))
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(onDone).toHaveBeenCalledWith([], false)
  })

  it('uses the pre-selected face and marks it a guess when nobody answers', () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    render(<PlayerPickerOverlay people={PEOPLE} timeoutSeconds={3} onDone={onDone} />)
    for (let second = 0; second < 3; second += 1) act(() => void vi.advanceTimersByTime(1000))
    expect(onDone).toHaveBeenCalledWith(['b'], true)
  })
})

describe('the start screen with "who is playing?"', () => {
  it('asks, reports the start, and reports the end when the booth is back', async () => {
    const reports: Record<string, unknown>[] = []
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
    const keys = { get: () => 'k'.repeat(43), set: () => undefined, clear: () => undefined }
    const client = createApiClient(async (input, init) => {
      const url = String(input)
      if (url.endsWith('/face-gate/status')) return json({ enabled: false })
      if (url.endsWith('/face-gate/players'))
        return json({ picker: { enabled: true, timeout_s: 30 }, people: PEOPLE })
      if (url.endsWith('/face-gate/plays')) {
        reports.push(JSON.parse(String(init?.body)) as Record<string, unknown>)
        return json({ ok: true })
      }
      return json({
        frames: [],
        layouts: [],
        allow_surprise_me: false,
        page_zoom_locked: false,
        camera_zoom_mode: 'off' as const,
        camera_zoom: 1,
        theme: {},
        start_screen: { start_button_text: 'Start', logo_url: null, background_url: null },
      })
    }, keys)
    const router = createMemoryRouter(
      [
        { path: '/booth', element: <BoothStartPage /> },
        { path: '/booth/frames', element: <p>frames</p> },
      ],
      { initialEntries: ['/booth'] },
    )
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ApiClientProvider client={client}>
          <RouterProvider router={router} />
        </ApiClientProvider>
      </QueryClientProvider>,
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Start' }))
    expect(router.state.location.pathname).toBe('/booth')
    await userEvent.click(await screen.findByRole('button', { name: /· Start$/ }))
    expect(await screen.findByText('frames')).toBeInTheDocument()
    expect(reports).toMatchObject([{ event: 'start', players: ['b'], guessed: false }])

    await act(() => router.navigate('/booth'))
    await vi.waitFor(() => expect(reports).toHaveLength(2))
    expect(reports[1]).toMatchObject({ event: 'end', play_id: reports[0]?.play_id })
  })
})
