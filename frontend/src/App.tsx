import { Container, Stack, Text, Title } from '@mantine/core'
import { useEffect, useState } from 'react'
import { getHealth } from './api/generated'

export default function App() {
  const [status, setStatus] = useState('Проверяем доступность API…')

  useEffect(() => {
    const controller = new AbortController()

    async function checkHealth() {
      try {
        const { data } = await getHealth({
          baseUrl: window.location.origin,
          signal: controller.signal,
          throwOnError: true,
        })
        if (!controller.signal.aborted) {
          setStatus(data.status === 'ok' ? 'API доступен' : 'Неожиданный ответ API')
        }
      } catch {
        if (!controller.signal.aborted) {
          setStatus('API недоступен')
        }
      }
    }

    void checkHealth()
    return () => controller.abort()
  }, [])

  return (
    <Container component="main" size="sm" py="xl">
      <Stack>
        <Title>Календарь звонков</Title>
        <Text role="status">{status}</Text>
      </Stack>
    </Container>
  )
}
