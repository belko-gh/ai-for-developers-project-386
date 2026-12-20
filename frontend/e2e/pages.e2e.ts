import { expect, test } from '@playwright/test'

test('гость видит назначение сервиса на главной', async ({ page }) => {
  const response = await page.goto('/')

  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'Запись на звонок' })).toBeVisible()
  await expect(page.getByText('Сервис для записи на звонок с владельцем календаря')).toBeVisible()
  expect((await page.reload())?.status()).toBe(200)
})

test('гость переходит к записи и возвращается кнопкой браузера «Назад»', async ({ page }) => {
  await page.goto('/')

  const bookingLink = page.getByRole('link', { name: 'Перейти к записи' })
  await expect(bookingLink).toBeInViewport({ ratio: 1 })
  await bookingLink.click()
  await expect(page).toHaveURL('/booking')

  await page.goBack()
  await expect(page).toHaveURL('/')
  await expect(bookingLink).toBeVisible()
})

test('гость видит заглушку записи по прямой ссылке и после обновления', async ({ page }) => {
  const response = await page.goto('/booking')
  const placeholder = page.getByText('Запись пока недоступна', { exact: true })

  expect(response?.status()).toBe(200)
  await expect(placeholder).toBeVisible()
  expect((await page.reload())?.status()).toBe(200)
  await expect(placeholder).toBeVisible()
})

test('со страницы записи гость может вернуться на главную по ссылке', async ({ page }) => {
  await page.goto('/booking')

  await page.getByRole('link', { name: 'На главную' }).click()
  await expect(page).toHaveURL('/')
})

test('публичные страницы загружаются без запросов к API', async ({ page }) => {
  const apiRequests: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      apiRequests.push(pathname)
    }
  })

  for (const pathname of ['/', '/booking']) {
    await page.goto(pathname, { waitUntil: 'networkidle' })
  }

  expect(apiRequests).toEqual([])
})
