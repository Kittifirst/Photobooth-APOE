import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ApiClientProvider } from '../../shared/api/ApiClientContext'
import { createApiClient } from '../../shared/api/client'
import { FaceGateOverlay } from './FaceGateOverlay'

const KEY = 'k'.repeat(43)
const DENIED = {
  allowed: false,
  outcome: 'denied',
  alias: '',
  enroll_url: 'http://192.168.1.10:8642/app/faces/enroll.html',
  enroll_qr_svg: '<svg xmlns="http://www.w3.org/2000/svg"/>',
}

function renderGate(...answers: unknown[]) {
  const fetcher = vi.fn(async (path: string, init?: RequestInit) => {
    void path
    void init
    const body = answers.length > 1 ? answers.shift() : answers[0]
    return new Response(JSON.stringify(body), { status: 200 })
  })
  const keys = { get: () => KEY, set: () => undefined, clear: () => undefined }
  const onAllowed = vi.fn()
  render(
    <ApiClientProvider client={createApiClient(fetcher, keys)}>
      <FaceGateOverlay open onAllowed={onAllowed} onCancel={vi.fn()} />
    </ApiClientProvider>,
  )
  return { fetcher, onAllowed }
}

describe('FaceGateOverlay', () => {
  it('lets a registered face in, sending the kiosk device key', async () => {
    const { fetcher, onAllowed } = renderGate({ allowed: true, outcome: 'matched', alias: 'MiceFan' })
    await waitFor(() => expect(onAllowed).toHaveBeenCalledWith('MiceFan'))
    const call = fetcher.mock.calls[0]
    expect(call?.[0]).toBe('/api/booth/face-gate/check')
    expect(Object.values(call?.[1]?.headers ?? {})).toContain(KEY)
  })

  it('shows the registration QR on denial and unlocks with the staff code', async () => {
    const { onAllowed } = renderGate(DENIED, { allowed: true, outcome: 'bypass', alias: 'STAFF_BYPASS' })
    expect(await screen.findByRole('img', { name: /QR/ })).toHaveAttribute(
      'src',
      expect.stringContaining('data:image/svg+xml'),
    )
    expect(screen.getByRole('link')).toHaveTextContent('enroll.html')

    fireEvent.click(screen.getByText(/Staff code/))
    fireEvent.change(screen.getByLabelText('Staff bypass code'), { target: { value: '9999' } })
    fireEvent.click(screen.getByText(/Unlock/))

    await waitFor(() => expect(onAllowed).toHaveBeenCalledWith('STAFF_BYPASS'))
  })

  it('checks again when asked', async () => {
    const { fetcher, onAllowed } = renderGate(DENIED, { allowed: true, outcome: 'matched', alias: 'A' })
    fireEvent.click(await screen.findByText(/Check again/))
    await waitFor(() => expect(onAllowed).toHaveBeenCalledWith('A'))
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})
