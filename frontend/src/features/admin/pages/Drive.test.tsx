import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { FakeAdminServer } from '../testing/fakeAdminServer'
import { renderAdmin } from '../testing/renderAdmin'

describe('Google Drive panel', () => {
  it('opens a dialog that takes the key file', async () => {
    const server = new FakeAdminServer()
    server.signedIn = true
    renderAdmin('/admin/system', { server })
    const panel = await screen.findByRole('region', { name: 'Google Drive' })
    await userEvent.click(within(panel).getByRole('button', { name: /Connect Google Drive/ }))
    const dialog = screen.getByRole('dialog', { name: 'Connect Google Drive' })
    const connect = within(dialog).getByRole('button', { name: /· Connect$/ })
    expect(connect).toBeDisabled()
    await userEvent.upload(
      within(dialog).getByLabelText(/Key file from Google/),
      new File(['{"installed":{}}'], 'client.json', { type: 'application/json' }),
    )
    expect(connect).toBeEnabled()
  })

  it('offers changing the account once connected', async () => {
    const server = new FakeAdminServer()
    server.signedIn = true
    server.driveStatus = { ...server.driveStatus, state: 'connected', connected: true }
    renderAdmin('/admin/system', { server })
    const panel = await screen.findByRole('region', { name: 'Google Drive' })
    expect(within(panel).getByRole('button', { name: /Change account/ })).toBeEnabled()
    expect(within(panel).getByRole('button', { name: /Disconnect/ })).toBeEnabled()
  })

  it('signs in again without disconnecting, so the folder stays', async () => {
    const server = new FakeAdminServer()
    server.signedIn = true
    server.driveStatus = { ...server.driveStatus, state: 'connected', connected: true }
    renderAdmin('/admin/system', { server })
    const panel = await screen.findByRole('region', { name: 'Google Drive' })
    await userEvent.click(within(panel).getByRole('button', { name: /Reconnect/ }))
    expect(await within(panel).findByText(/Waiting for Google/)).toBeVisible()
    expect(server.driveConnects).toEqual([{ client_json: '', folder_url: '' }])
    for (const name of [/Reconnect/, /Change account/, /Disconnect/])
      expect(within(panel).getByRole('button', { name })).toBeDisabled()
  })

  it('shows the folder that will be used again after disconnecting', async () => {
    const server = new FakeAdminServer()
    server.signedIn = true
    server.driveStatus = {
      ...server.driveStatus,
      client_saved: true,
      folder_url: 'https://drive.google.com/drive/folders/main1',
    }
    renderAdmin('/admin/system', { server })
    const panel = await screen.findByRole('region', { name: 'Google Drive' })
    expect(within(panel).getByRole('link', { name: /previous folder/ })).toHaveAttribute(
      'href',
      server.driveStatus.folder_url,
    )
    await userEvent.click(within(panel).getByRole('button', { name: /Connect Google Drive/ }))
    expect(screen.getByRole('dialog')).toHaveTextContent(/Leave empty to keep using/)
  })

  it('previews and saves the words for when only Wi-Fi works', async () => {
    const server = new FakeAdminServer()
    server.signedIn = true
    renderAdmin('/admin/system', { server })
    const panel = await screen.findByRole('region', { name: 'Google Drive' })
    const preview = within(within(panel).getByRole('group', { name: 'Preview' }))
    const message = within(panel).getByRole('textbox', { name: /Message/ })
    expect(preview.getByTestId('wifi-note')).toHaveTextContent('Join our Wi-Fi')
    expect(within(panel).getByRole('button', { name: /Save/ })).toBeDisabled()
    await userEvent.clear(message)
    await userEvent.type(message, 'Wi-Fi: SHOP')
    expect(preview.getByTestId('wifi-note')).toHaveTextContent('Wi-Fi: SHOP')
    await userEvent.click(within(panel).getByRole('button', { name: /Save/ }))
    expect(await within(panel).findByText(/Saved/)).toBeVisible()
    expect(server.driveStatus.wifi_note).toBe('Wi-Fi: SHOP')
    await userEvent.click(within(panel).getByRole('button', { name: /Use the original/ }))
    expect(await preview.findByText(/Join our Wi-Fi/)).toBeVisible()
    expect(server.driveStatus.wifi_note).toBe('')
  })
})
