import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FaceGateOverlay } from './FaceGateOverlay'

describe('FaceGateOverlay', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('auto-allows immediately when backend reports matched face', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          allowed: true,
          outcome: 'matched',
          alias: 'MiceFan',
          person_id: 'P001',
          enroll_url: '',
          total_faces: 1,
          matched_faces: 1,
          unregistered_faces: 0,
        }),
      }),
    )
    const onAllowed = vi.fn()
    render(<FaceGateOverlay open={true} onAllowed={onAllowed} onCancel={vi.fn()} />)
    await waitFor(() => expect(onAllowed).toHaveBeenCalledWith('MiceFan'))
  })

  it('shows enroll link on denial and unlocks via Staff Bypass', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          allowed: false,
          outcome: 'denied',
          alias: '',
          person_id: '',
          enroll_url: 'http://127.0.0.1:8642/app/faces/enroll.html',
          total_faces: 1,
          matched_faces: 0,
          unregistered_faces: 1,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          allowed: true,
          outcome: 'bypass',
          alias: 'STAFF_BYPASS',
          person_id: '',
          enroll_url: '',
          total_faces: 0,
          matched_faces: 0,
          unregistered_faces: 0,
        }),
      })
    vi.stubGlobal('fetch', fetchMock)

    const onAllowed = vi.fn()
    render(<FaceGateOverlay open={true} onAllowed={onAllowed} onCancel={vi.fn()} />)
    await screen.findByText(/enroll\.html/)

    fireEvent.click(screen.getByText(/Staff Bypass/))
    fireEvent.change(screen.getByLabelText('Staff bypass code'), { target: { value: '9999' } })
    fireEvent.click(screen.getByText('ปลดล็อก'))

    await waitFor(() => expect(onAllowed).toHaveBeenCalledWith('STAFF_BYPASS'))
  })
})
