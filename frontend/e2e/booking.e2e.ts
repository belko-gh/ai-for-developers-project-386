import { expect, test } from '@playwright/test'

test('гость видит в каталоге тип встречи, созданный владельцем', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'fastify', 'Сквозной сценарий выполняется на собранном приложении.')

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
})
