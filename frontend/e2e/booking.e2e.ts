import { expect, test } from '@playwright/test'
import { fixedNow } from './fixed-time.ts'

test.use({ timezoneId: 'America/Los_Angeles' })
test.describe.configure({ retries: 0 })

test('гость выбирает тип встречи, дату и свободный слот по Москве', async ({ page }) => {
  await page.clock.setFixedTime(fixedNow)

  await page.goto('/')
  await page.getByRole('link', { name: 'Записаться на звонок' }).click()
  await expect(page).toHaveURL('/booking')
  await expect(page.getByText('Пока нет доступных типов встреч')).toBeVisible()

  await page.getByRole('link', { name: 'На главную' }).click()
  await page.getByRole('link', { name: 'Управление календарём' }).click()
  await expect(page).toHaveURL('/owner')

  const name = page.getByLabel('Название')
  const duration = page.getByLabel('Длительность, минуты')
  const description = page.getByLabel('Описание')
  await name.fill('Консультация')
  await duration.fill('30')
  await description.fill('Вводный звонок')
  await page.getByRole('button', { name: 'Создать тип встречи' }).click()

  await expect(page.getByRole('status')).toHaveText('Тип встречи создан')
  await expect(name).toHaveValue('')
  await expect(duration).toHaveValue('')
  await expect(description).toHaveValue('')

  await page.getByRole('link', { name: 'На главную' }).click()
  await page.getByRole('link', { name: 'Записаться на звонок' }).click()
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Консультация' }) })
  await expect(card).toBeVisible()
  await expect(card.getByText('Длительность: 30 мин.')).toBeVisible()
  await expect(card.getByText('Вводный звонок')).toBeVisible()
  await card.getByRole('button', { name: 'Выбрать' }).click()
  await expect(page).toHaveURL('/booking')

  const dates = page.getByRole('group', { name: 'Дата' })
  await expect(dates.getByRole('radio')).toHaveCount(14)
  await expect(dates.getByRole('radio').first()).toHaveAccessibleName('22 декабря 2026 г.')
  await expect(dates.getByRole('radio').last()).toHaveAccessibleName('4 января 2027 г.')
  await expect(dates.getByText('Нерабочий день')).toHaveCount(4)
  await expect(page.getByText('Время московское')).toBeVisible()
  await dates.getByRole('radio', { name: '22 декабря 2026 г.' }).check()
  const slot = page.getByRole('radio', { name: '10:00–10:30' })
  await slot.check()
  await expect(slot).toBeChecked()

  await page.getByRole('button', { name: 'К каталогу' }).click()
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: 'Выбрать' }).click()
  await expect(dates).toBeVisible()
  await page.reload()
  await expect(card).toBeVisible()
  await expect(dates).not.toBeVisible()
})
