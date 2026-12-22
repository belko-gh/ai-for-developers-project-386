/// <reference lib="dom" />

import { expect, test, type Page } from '@playwright/test'
import type { AvailabilityDay } from '../src/api/generated/types.gen.ts'

const meetingType = {
  id: '4b8dc135-0a17-4f4f-8938-d6fae2ad86a5',
  name: 'Консультация',
  durationMinutes: 30,
}

const initialDays: AvailabilityDay[] = [
  { date: '2026-12-22', isWorkingDay: true, slots: [] },
  { date: '2026-12-23', isWorkingDay: true, slots: [{ startAt: '2026-12-23T06:00:00Z', endAt: '2026-12-23T06:30:00Z' }] },
  { date: '2026-12-24', isWorkingDay: true, slots: [] },
  { date: '2026-12-25', isWorkingDay: true, slots: [] },
  { date: '2026-12-26', isWorkingDay: false, slots: [] },
  { date: '2026-12-27', isWorkingDay: false, slots: [] },
  { date: '2026-12-28', isWorkingDay: true, slots: [] },
  { date: '2026-12-29', isWorkingDay: true, slots: [] },
  { date: '2026-12-30', isWorkingDay: true, slots: [] },
  { date: '2026-12-31', isWorkingDay: true, slots: [] },
  { date: '2027-01-01', isWorkingDay: true, slots: [] },
  { date: '2027-01-02', isWorkingDay: false, slots: [] },
  { date: '2027-01-03', isWorkingDay: false, slots: [] },
  { date: '2027-01-04', isWorkingDay: true, slots: [] },
]

async function returnToTab(page: Page) {
  // Headless Chromium can keep all its pages visible, even when another page is opened.
  await page.evaluate(() => {
    for (const visibilityState of ['hidden', 'visible']) {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: visibilityState })
      document.dispatchEvent(new Event('visibilitychange'))
    }
  })
}

test('календарь обновляется в полночь и при возврате на вкладку', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-22T20:59:00Z') })
  await page.clock.pauseAt(new Date('2026-12-22T20:59:59Z'))

  let catalog = [meetingType]
  let days = initialDays
  await page.route('**/api/meeting-types', (route) => route.fulfill({ json: catalog }))
  await page.route(`**/api/meeting-types/${meetingType.id}/availability`, (route) => (
    catalog.length > 0
      ? route.fulfill({ json: { timeZone: 'Europe/Moscow', days } })
      : route.fulfill({ status: 404, json: { code: 'MEETING_TYPE_NOT_FOUND', message: 'Тип встречи не найден.' } })
  ))

  await page.goto('/booking')
  await page.getByRole('button', { name: 'Выбрать' }).click()
  const date = page.getByRole('radio', { name: '23 декабря 2026 г.' })
  const slot = page.getByRole('radio', { name: '09:00–09:30' })
  await expect(page.getByRole('radio', { name: '22 декабря 2026 г.' })).toHaveAccessibleDescription('Нет свободных слотов')
  await date.check()
  await slot.check()

  days = [...initialDays.slice(1), { date: '2027-01-05', isWorkingDay: true, slots: [] }]
  await page.clock.runFor(1000)
  await expect(page.getByRole('radio', { name: '5 января 2027 г.' })).toBeVisible()
  await expect(page.getByRole('radio', { name: '22 декабря 2026 г.' })).not.toBeVisible()
  await expect(date).toBeChecked()
  await expect(slot).toBeChecked()

  days = days.map((day) => ({ ...day, slots: [] }))
  await returnToTab(page)
  await expect(page.getByText('На ближайшие 14 дней свободных слотов нет')).toBeVisible()
  await expect(date).toBeChecked()
  await expect(slot).not.toBeVisible()

  catalog = []
  await returnToTab(page)
  await expect(page.getByRole('heading', { name: 'Каталог типов встреч' })).toBeVisible()
  await expect(page.getByText('Этот тип встречи больше недоступен')).toBeVisible()
  await expect(page.getByText('Пока нет доступных типов встреч')).toBeVisible()
})
