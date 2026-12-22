import { Alert, Anchor, Button, Card, Container, Stack, Text, Title } from '@mantine/core'
import { useCallback, useEffect, useState } from 'react'
import { listMeetingTypes, type MeetingType } from './api/generated'
import MeetingTypeCalendar from './MeetingTypeCalendar.tsx'

type Catalog =
  | { status: 'loading' | 'failed' }
  | { status: 'loaded'; meetingTypes: MeetingType[] }

export default function BookingPage() {
  const [catalog, setCatalog] = useState<Catalog>({ status: 'loading' })
  const [meetingType, setMeetingType] = useState<MeetingType>()
  const [meetingTypeMissing, setMeetingTypeMissing] = useState(false)

  const returnToCatalog = useCallback((missing: boolean) => {
    setMeetingType(undefined)
    setMeetingTypeMissing(missing)
    if (missing) setCatalog({ status: 'loading' })
  }, [])

  useEffect(() => {
    if (catalog.status !== 'loading') return

    const controller = new AbortController()
    const { signal } = controller

    async function loadCatalog() {
      try {
        const { data } = await listMeetingTypes({ signal })
        if (!signal.aborted) {
          setCatalog(data ? { status: 'loaded', meetingTypes: data } : { status: 'failed' })
        }
      } catch {
        if (!signal.aborted) setCatalog({ status: 'failed' })
      }
    }

    void loadCatalog()
    return () => controller.abort()
  }, [catalog.status])

  if (meetingType) {
    return (
      <Container component="main" size="xs" py="xl">
        <Stack>
          <Anchor href="/">На главную</Anchor>
          <MeetingTypeCalendar meetingType={meetingType} onReturn={returnToCatalog} />
        </Stack>
      </Container>
    )
  }

  return (
    <Container component="main" size="xs" py="xl">
      <Stack>
        <Title>Каталог типов встреч</Title>
        <Anchor href="/">На главную</Anchor>
        {meetingTypeMissing && <Alert role="alert">Этот тип встречи больше недоступен</Alert>}
        {catalog.status === 'loading' && <Text role="status">Загружаем каталог типов встреч…</Text>}
        {catalog.status === 'failed' && (
          <Stack gap="xs" align="start">
            <Alert color="red" role="alert">Не удалось загрузить каталог типов встреч</Alert>
            <Button onClick={() => setCatalog({ status: 'loading' })}>Повторить</Button>
          </Stack>
        )}
        {catalog.status === 'loaded' && catalog.meetingTypes.length === 0 && (
          <Text role="status">Пока нет доступных типов встреч</Text>
        )}
        {catalog.status === 'loaded' && catalog.meetingTypes.map((meetingType) => (
          <Card key={meetingType.id} component="article" withBorder style={{ overflowWrap: 'anywhere' }}>
            <Stack gap="xs">
              <Title order={2}>{meetingType.name}</Title>
              <Text>Длительность: {meetingType.durationMinutes} мин.</Text>
              {meetingType.description && (
                <Text style={{ whiteSpace: 'pre-wrap' }}>{meetingType.description}</Text>
              )}
              <Button onClick={() => {
                setMeetingTypeMissing(false)
                setMeetingType(meetingType)
              }}>
                Выбрать
              </Button>
            </Stack>
          </Card>
        ))}
      </Stack>
    </Container>
  )
}
