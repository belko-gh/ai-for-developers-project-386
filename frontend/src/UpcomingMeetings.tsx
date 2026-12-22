import { Alert, Button, Group, List, Stack, Text, Title } from '@mantine/core'
import { useEffect, useState } from 'react'
import { listUpcomingMeetings, type UpcomingMeeting } from './api/generated'
import { formatMoscowDate, formatMoscowInterval } from './moscow-time.ts'

type UpcomingList =
  | { status: 'loading' | 'failed' }
  | { status: 'loaded'; meetings: UpcomingMeeting[] }

export default function UpcomingMeetings() {
  const [list, setList] = useState<UpcomingList>({ status: 'loading' })

  useEffect(() => {
    if (list.status !== 'loading') return

    const controller = new AbortController()
    const { signal } = controller

    async function loadMeetings() {
      try {
        const { data } = await listUpcomingMeetings({ signal })
        if (!signal.aborted) {
          setList(data ? { status: 'loaded', meetings: data } : { status: 'failed' })
        }
      } catch {
        if (!signal.aborted) setList({ status: 'failed' })
      }
    }

    void loadMeetings()
    return () => controller.abort()
  }, [list.status])

  return (
    <Stack component="section" aria-labelledby="upcoming-meetings-heading">
      <Group justify="space-between">
        <Title order={2} id="upcoming-meetings-heading">Предстоящие встречи</Title>
        <Button type="button" loading={list.status === 'loading'} onClick={() => setList({ status: 'loading' })}>
          Обновить
        </Button>
      </Group>
      <Text>Время московское</Text>
      {list.status === 'loading' && <Text role="status">Загружаем список встреч…</Text>}
      {list.status === 'failed' && <Alert color="red" role="alert">Не удалось загрузить список встреч</Alert>}
      {list.status === 'loaded' && (
        list.meetings.length === 0 ? <Text role="status">Предстоящих встреч нет</Text> : (
          <List spacing="xs">
            {list.meetings.map(({ meetingTypeName, startAt, endAt }) => (
              <List.Item key={startAt} style={{ overflowWrap: 'anywhere' }}>
                <Text fw={600}>{meetingTypeName}</Text>
                <Text>{formatMoscowDate(startAt)}</Text>
                <Text>{formatMoscowInterval(startAt, endAt)}</Text>
              </List.Item>
            ))}
          </List>
        )
      )}
    </Stack>
  )
}
