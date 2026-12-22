import { Alert, Button, Fieldset, Radio, ScrollArea, SimpleGrid, Stack, Text, Title } from '@mantine/core'
import { useCallback, useEffect, useState } from 'react'
import { createMeeting, getAvailability, type Availability, type BookingConfirmation, type MeetingType, type Slot } from './api/generated'
import { formatCalendarDate, formatMoscowDate, formatMoscowInterval, millisecondsUntilMoscowMidnight } from './moscow-time.ts'

type Calendar =
  | { status: 'loading' | 'failed' }
  | { status: 'loaded'; availability: Availability }

type Selection = { date?: string; startAt?: string }

type Booking =
  | { status: 'ready' | 'pending' | 'failed'; slot: Slot; attemptId: string }
  | { status: 'confirmed'; confirmation: BookingConfirmation }

export default function MeetingTypeCalendar({ meetingType, onReturn }: {
  meetingType: MeetingType
  onReturn: (missing: boolean) => void
}) {
  const [calendar, setCalendar] = useState<Calendar>({ status: 'loading' })
  const [selection, setSelection] = useState<Selection>({})
  const [version, setVersion] = useState(0)
  const [booking, setBooking] = useState<Booking>()
  const showingCalendar = booking === undefined

  const refresh = useCallback(() => {
    setCalendar({ status: 'loading' })
    setVersion((previous) => previous + 1)
  }, [])

  useEffect(() => {
    if (!showingCalendar) return

    const controller = new AbortController()
    const { signal } = controller
    const timer = window.setTimeout(refresh, millisecondsUntilMoscowMidnight(Date.now()))

    function onVisibilityChange() {
      if (document.visibilityState === 'visible') refresh()
    }

    async function loadAvailability() {
      try {
        const { data, error } = await getAvailability({ path: { meetingTypeId: meetingType.id }, signal })
        if (signal.aborted) return
        if (error?.code === 'MEETING_TYPE_NOT_FOUND') {
          onReturn(true)
          return
        }
        if (!data) {
          setCalendar({ status: 'failed' })
          return
        }

        setCalendar({ status: 'loaded', availability: data })
        setSelection((previous) => {
          const day = data.days.find(({ date }) => date === previous.date)
          if (!day) return {}
          return day.slots.some(({ startAt }) => startAt === previous.startAt) ? previous : { date: day.date }
        })
      } catch {
        if (!signal.aborted) setCalendar({ status: 'failed' })
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    void loadAvailability()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [meetingType.id, onReturn, refresh, showingCalendar, version])

  const days = calendar.status === 'loaded' ? calendar.availability.days : undefined
  const selectedDay = days?.find(({ date }) => date === selection.date)
  const selectedSlot = selectedDay?.slots.find(({ startAt }) => startAt === selection.startAt)

  async function confirmBooking() {
    if (!booking || booking.status === 'pending' || booking.status === 'confirmed') return

    setBooking({ ...booking, status: 'pending' })
    try {
      const { data, response } = await createMeeting({
        body: { meetingTypeId: meetingType.id, startAt: booking.slot.startAt, attemptId: booking.attemptId },
      })
      if (response?.status === 201 && data) {
        setBooking({ status: 'confirmed', confirmation: data })
        return
      }
    } catch {
      setBooking({ ...booking, status: 'failed' })
      return
    }
    setBooking({ ...booking, status: 'failed' })
  }

  if (booking) {
    const confirmed = booking.status === 'confirmed'
    const { startAt, endAt } = confirmed ? booking.confirmation : booking.slot
    const pending = booking.status === 'pending'

    return (
      <>
        <Title>{confirmed ? 'Встреча забронирована' : 'Подтверждение бронирования'}</Title>
        <Text fw={600}>{confirmed ? booking.confirmation.meetingTypeName : meetingType.name}</Text>
        <Text>{formatMoscowDate(startAt)}</Text>
        <Text>{formatMoscowInterval(startAt, endAt)}</Text>
        <Text>Время московское</Text>
        {!confirmed && (
          <>
            {booking.status === 'failed' && <Alert color="red" role="alert">Не удалось подтвердить бронирование</Alert>}
            <Button loading={pending} onClick={confirmBooking}>Подтвердить бронирование</Button>
            <Button variant="default" disabled={pending} onClick={() => {
              setBooking(undefined)
              refresh()
            }}>
              К выбору времени
            </Button>
          </>
        )}
        <Button variant="default" onClick={() => onReturn(false)}>К каталогу</Button>
      </>
    )
  }

  return (
    <>
      <Title>{meetingType.name}</Title>
      <Button variant="default" onClick={() => onReturn(false)}>К каталогу</Button>
      <Text>Время московское</Text>
      {calendar.status === 'loading' && <Text role="status">Загружаем свободные слоты…</Text>}
      {calendar.status === 'failed' && (
        <Stack gap="xs" align="start">
          <Alert color="red" role="alert">Не удалось загрузить свободные слоты</Alert>
          <Button onClick={refresh}>Повторить</Button>
        </Stack>
      )}
      {days && (
        <>
          {days.every(({ slots }) => slots.length === 0) && (
            <Text role="status">На ближайшие 14 дней свободных слотов нет</Text>
          )}
          <Fieldset legend="Дата">
            <SimpleGrid cols={2}>
              {days.map(({ date, isWorkingDay, slots }) => (
                <Radio
                  key={date}
                  name="date"
                  label={formatCalendarDate(date)}
                  description={!isWorkingDay ? 'Нерабочий день' : slots.length === 0 ? 'Нет свободных слотов' : undefined}
                  checked={date === selection.date}
                  onChange={() => setSelection({ date })}
                />
              ))}
            </SimpleGrid>
          </Fieldset>
        </>
      )}
      {selectedDay && selectedDay.slots.length > 0 && (
        <Fieldset legend="Свободные слоты">
          <ScrollArea.Autosize mah={280} type="auto">
            <SimpleGrid cols={2} p={4}>
              {selectedDay.slots.map(({ startAt, endAt }) => (
                <Radio
                  key={startAt}
                  name="slot"
                  label={formatMoscowInterval(startAt, endAt)}
                  checked={startAt === selection.startAt}
                  onChange={() => setSelection({ date: selectedDay.date, startAt })}
                />
              ))}
            </SimpleGrid>
          </ScrollArea.Autosize>
        </Fieldset>
      )}
      {selectedSlot && (
        <Button onClick={() => setBooking({ status: 'ready', slot: selectedSlot, attemptId: crypto.randomUUID() })}>
          Перейти к подтверждению
        </Button>
      )}
    </>
  )
}
