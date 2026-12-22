import { expect, test } from '@playwright/test'

test('владелец создаёт тип встречи и видит очищенную форму', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'fastify', 'Сценарий создания выполняется на собранном приложении.')

  await page.goto('/')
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
})
