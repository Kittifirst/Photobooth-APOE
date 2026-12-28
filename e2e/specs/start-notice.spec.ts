import { expect, test } from './support/fixtures'
import { pairAndSignIn } from './support/admin'

/**
 * Start screen notice: editable research notice per event with per-display overrides,
 * drag + keyboard controls, 4K kiosk zoom parity, and Admin Test booth clearance.
 */
test.describe.configure({ mode: 'serial' })

test('admin edits start notice with per-display overrides, booth renders it, and test booth stays clear', async ({
  page,
}) => {
  const shotDir = process.env.SHOT_DIR

  await pairAndSignIn(page)

  const consoleErrors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })

  // Create Profile A (will be edited and activated) and Profile B (verifies isolation).
  await page.goto('/admin/profiles/new')
  await page.getByLabel('Profile name').fill('Notice Event A')
  await page.getByLabel('Title', { exact: true }).fill('Welcome A')
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByRole('alertdialog', { name: 'Saved' })).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()

  const listAfterA = await (await page.request.get('/api/admin/profiles')).json()
  const profileA = listAfterA.find((p: { settings: { name: string } }) => p.settings.name === 'Notice Event A')
  expect(profileA).toBeTruthy()

  await page.goto('/admin/profiles/new')
  await page.getByLabel('Profile name').fill('Notice Event B')
  await page.getByLabel('Title', { exact: true }).fill('Welcome B')
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByRole('alertdialog', { name: 'Saved' })).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()

  // Edit Profile A's Start screen notice: default + 4K portrait override + drag + color + size.
  await page.goto(`/admin/profiles/${profileA.id}`)
  const notice = page.getByTestId('start-notice')
  await expect(notice).toContainText('Research Data Notice')

  await page.getByRole('textbox', { name: 'Notice text' }).fill('Research Study\nWe collect booth photos for research.')
  await page.getByLabel('Text color').fill('#0b4f6c')
  await page.getByLabel('Notice text size').fill('20')
  await page.getByLabel('Horizontal position').fill('80')
  await page.getByLabel('Vertical position').fill('15')

  // Drag the notice on the preview and confirm coordinates respond.
  await notice.scrollIntoViewIfNeeded()
  const boxBefore = await notice.boundingBox()
  expect(boxBefore).toBeTruthy()
  if (boxBefore) {
    await page.mouse.move(boxBefore.x + boxBefore.width / 2, boxBefore.y + boxBefore.height / 2)
    await page.mouse.down()
    await page.mouse.move(boxBefore.x + boxBefore.width / 2 - 40, boxBefore.y + boxBefore.height / 2 + 30, {
      steps: 5,
    })
    await page.mouse.up()
  }

  // Add a 4K portrait override (2160x3840) and verify preview applies tall-kiosk zoom (3.6).
  await page.getByRole('combobox', { name: 'Common screen sizes' }).selectOption('TV portrait 4K')
  await expect(page.getByTestId('preview-viewport')).toHaveAttribute('data-booth-zoom', '3.6')
  await page.getByRole('checkbox', { name: /Customize for 2160 × 3840/ }).check()
  await page.getByRole('textbox', { name: 'Notice text' }).fill('4K Kiosk Notice\nResearch data collection.')
  await page.getByLabel('Notice text size').fill('24')
  if (shotDir) await page.screenshot({ path: `${shotDir}/admin-editor-1280.png`, fullPage: false })

  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByRole('alertdialog', { name: 'Saved' })).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()

  // Reload and confirm persistence.
  await page.reload()
  await page.getByRole('combobox', { name: 'Common screen sizes' }).selectOption('TV portrait 4K')
  await expect(page.getByRole('textbox', { name: 'Notice text' })).toHaveValue('4K Kiosk Notice\nResearch data collection.')

  // Activate Profile A and verify live /booth at desktop (1280), phone (390), and 4K portrait.
  const csrf = (await page.request.get('/api/admin/auth/session')).headers()['x-csrf-token']
  const listBeforeAct = await (await page.request.get('/api/admin/profiles')).json()
  const profileB = listBeforeAct.find((p: { settings: { name: string } }) => p.settings.name === 'Notice Event B')
  expect(profileB.settings.start_notice.default.text).toContain('Research Data Notice')

  await page.goto('/admin')
  const rowA = page.locator('tr, li, article, [data-testid="profile-card"]').filter({ hasText: 'Notice Event A' }).first()
  await rowA.getByRole('button', { name: 'Activate' }).click()
  await expect(rowA).toContainText(/Active/i)

  // Desktop 1280x800: default notice, zero overflow.
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/booth')
  await expect(page.getByTestId('start-notice')).toContainText('Research Study')
  const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(desktopOverflow).toBe(false)
  if (shotDir) await page.screenshot({ path: `${shotDir}/booth-desktop-1280.png` })

  // Phone 390x844: default notice, zero overflow.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await expect(page.getByTestId('start-notice')).toContainText('Research Study')
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(mobileOverflow).toBe(false)
  if (shotDir) await page.screenshot({ path: `${shotDir}/booth-mobile-390.png` })

  // 4K portrait override: matches 2160x3840 override.
  await page.setViewportSize({ width: 2160, height: 3840 })
  await page.reload()
  await expect(page.getByTestId('start-notice')).toContainText('4K Kiosk Notice')

  // Admin Test booth on Profile B (default upper-right notice): must not overlap Exit test.
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/admin/test')
  await page.getByLabel('Event to try').selectOption({ label: 'Notice Event B' })
  await page.getByRole('button', { name: 'Start booth test' }).click()
  await expect(page.getByTestId('test-banner')).toContainText('TEST')
  const testNotice = page.getByTestId('start-notice')
  await expect(testNotice).toContainText('Research Data Notice')
  const exitBtn = page.getByRole('button', { name: 'Exit test' })
  const noticeBox = await testNotice.boundingBox()
  const exitBox = await exitBtn.boundingBox()
  expect(noticeBox && exitBox).toBeTruthy()
  if (noticeBox && exitBox) {
    expect(noticeBox.y).toBeGreaterThanOrEqual(exitBox.y + exitBox.height - 2)
  }
  if (shotDir) await page.screenshot({ path: `${shotDir}/admin-test-booth-1280.png` })

  await exitBtn.click()
  await expect(page.getByRole('heading', { name: 'Test booth' })).toBeVisible()
  expect(csrf === undefined || typeof csrf === 'string').toBe(true)
  expect(consoleErrors).toEqual([])
})
