export const calendarTimeZone = 'Europe/Moscow'

const minute = 60_000
const day = 24 * 60 * minute
export const slotStep = 5 * minute

const localDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: calendarTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const localOffset = new Intl.DateTimeFormat('en', {
  timeZone: calendarTimeZone,
  timeZoneName: 'longOffset',
})

type BookingDay = {
  date: string
  workingHours?: { startAt: number; endAt: number }
}

function moscowWorkTime(date: string, time: string) {
  const local = `${date}T${time}:00`
  const offset = localOffset.formatToParts(Date.parse(`${local}Z`))
    .find(({ type }) => type === 'timeZoneName')!.value
  return Date.parse(`${local}${offset.slice(3)}`)
}

export function bookingWindow(now: number): BookingDay[] {
  const firstDate = Date.parse(`${localDate.format(now)}T00:00:00Z`)

  return Array.from({ length: 14 }, (_, index) => {
    // Use UTC for arithmetic on calendar dates, independently of local offsets.
    const calendarDate = new Date(firstDate + index * day)
    const date = calendarDate.toISOString().slice(0, 10)
    const weekday = calendarDate.getUTCDay()
    if (weekday === 0 || weekday === 6) return { date }

    return {
      date,
      workingHours: {
        startAt: moscowWorkTime(date, '09:00'),
        endAt: moscowWorkTime(date, '18:00'),
      },
    }
  })
}

export function getSlotEnd({ workingHours }: BookingDay, startAt: number, durationMinutes: number, now: number) {
  if (!workingHours || startAt <= now || startAt < workingHours.startAt) return undefined

  const endAt = startAt + durationMinutes * minute
  if ((startAt - workingHours.startAt) % slotStep !== 0 || endAt > workingHours.endAt) return undefined

  return endAt
}

export function getBookingEnd(startAt: number, durationMinutes: number, now: number) {
  const date = localDate.format(startAt)
  const bookingDay = bookingWindow(now).find((day) => day.date === date)
  return bookingDay && getSlotEnd(bookingDay, startAt, durationMinutes, now)
}

export function formatUtcInstant(instant: number) {
  return new Date(instant).toISOString().replace(/\.\d{3}Z$/, 'Z')
}
