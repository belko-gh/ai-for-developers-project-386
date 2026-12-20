import { MantineProvider } from '@mantine/core'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import App from './App.tsx'

test('главная объясняет гостю назначение сервиса и ведёт на страницу записи', () => {
  const html = renderToStaticMarkup(
    <MantineProvider>
      <App pathname="/" />
    </MantineProvider>,
  )

  expect(html).toMatch(/<h1\b[^>]*>Запись на звонок<\/h1>/)
  expect(html).toContain('Сервис для записи на звонок с владельцем календаря')
  expect(html).toMatch(/<a\b[^>]*href="\/booking"[^>]*>.*Перейти к записи.*<\/a>/)
})

test('страница записи сообщает о недоступности записи и ведёт на главную', () => {
  const html = renderToStaticMarkup(
    <MantineProvider>
      <App pathname="/booking" />
    </MantineProvider>,
  )

  expect(html).toContain('Запись пока недоступна')
  expect(html).toMatch(/<a\b[^>]*href="\/"[^>]*>.*На главную.*<\/a>/)
})
