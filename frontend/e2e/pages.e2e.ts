import { expect, test } from '@playwright/test'

test('гость видит назначение сервиса на главной', async ({ page }) => {
  const response = await page.goto('/')

  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'Запись на звонок' })).toBeVisible()
  await expect(page.getByText('Сервис для записи на звонок с владельцем календаря')).toBeVisible()
  expect((await page.reload())?.status()).toBe(200)
})

for (const [label, pathname] of [
  ['Записаться на звонок', '/booking'],
  ['Управление календарём', '/owner'],
]) {
  test(`после перехода «${label}» можно вернуться кнопкой браузера «Назад»`, async ({ page }) => {
    await page.goto('/')

    const link = page.getByRole('link', { name: label })
    await expect(link).toBeInViewport({ ratio: 1 })
    await link.click()
    await expect(page).toHaveURL(pathname)

    await page.goBack()
    await expect(page).toHaveURL('/')
    await expect(link).toBeVisible()
  })

  test(`со страницы ${pathname} можно вернуться на главную по ссылке`, async ({ page }) => {
    await page.goto(pathname)

    await page.getByRole('link', { name: 'На главную' }).click()
    await expect(page).toHaveURL('/')
  })
}

test('гость видит заглушку записи по прямой ссылке и после обновления', async ({ page }) => {
  const response = await page.goto('/booking')
  const placeholder = page.getByText('Запись пока недоступна', { exact: true })

  expect(response?.status()).toBe(200)
  await expect(placeholder).toBeVisible()
  expect((await page.reload())?.status()).toBe(200)
  await expect(placeholder).toBeVisible()
})

test('страницу владельца можно открыть напрямую и обновить', async ({ page }) => {
  const response = await page.goto('/owner')
  const heading = page.getByRole('heading', { name: 'Управление календарём' })
  const notice = page.getByText('Открытый учебный режим', { exact: false })

  expect(response?.status()).toBe(200)
  await expect(heading).toBeVisible()
  await expect(notice).toBeVisible()
  expect((await page.reload())?.status()).toBe(200)
  await expect(heading).toBeVisible()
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
