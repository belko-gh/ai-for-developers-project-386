import { afterEach, beforeEach, expect, test } from 'vitest'
import { buildApp } from '../src/app.ts'
import type { Availability } from '../src/generated/types.gen.ts'

let app: ReturnType<typeof buildApp>
let now: number

beforeEach(() => {
  now = Date.parse('2026-12-22T20:59:59.999Z')
  app = buildApp({ now: () => now })
})

afterEach(async () => {
  await app.close()
})

async function createMeetingType(durationMinutes: number) {
  const response = await app.inject({
    method: 'POST',
    url: '/api/meeting-types',
    payload: { name: 'Консультация', durationMinutes },
  })
  expect(response.statusCode).toBe(201)
  return response.json<{ id: string }>().id
}

function getAvailability(id: string) {
  return app.inject({ method: 'GET', url: `/api/meeting-types/${id}/availability` })
}

test('returns all 14 Moscow dates in order and advances the window at Moscow midnight', async () => {
  const id = await createMeetingType(30)
  const beforeMidnight = await getAvailability(id)
  expect(beforeMidnight.statusCode).toBe(200)
  expect(beforeMidnight.headers['cache-control']).toBe('no-store')
  expect(beforeMidnight.json()).toMatchObject({
    timeZone: 'Europe/Moscow',
    days: [
      { date: '2026-12-22', isWorkingDay: true, slots: [] },
      { date: '2026-12-23', isWorkingDay: true },
      { date: '2026-12-24', isWorkingDay: true },
      { date: '2026-12-25', isWorkingDay: true },
      { date: '2026-12-26', isWorkingDay: false, slots: [] },
      { date: '2026-12-27', isWorkingDay: false, slots: [] },
      { date: '2026-12-28', isWorkingDay: true },
      { date: '2026-12-29', isWorkingDay: true },
      { date: '2026-12-30', isWorkingDay: true },
      { date: '2026-12-31', isWorkingDay: true },
      { date: '2027-01-01', isWorkingDay: true },
      { date: '2027-01-02', isWorkingDay: false, slots: [] },
      { date: '2027-01-03', isWorkingDay: false, slots: [] },
      { date: '2027-01-04', isWorkingDay: true },
    ],
  })

  now += 1
  const atMidnight = await getAvailability(id)
  expect(atMidnight.statusCode).toBe(200)
  expect(atMidnight.json<Availability>().days).toEqual([
    ...beforeMidnight.json<Availability>().days.slice(1),
    { date: '2027-01-05', isWorkingDay: true, slots: expect.any(Array) },
  ])
})

test('offers strictly future UTC starts on the five-minute grid that fit the meeting duration', async () => {
  now = Date.parse('2026-12-22T06:00:00Z')
  const response = await getAvailability(await createMeetingType(30))
  expect(response.statusCode).toBe(200)
  const [today, tomorrow] = response.json<Availability>().days

  expect(today.slots[0]).toEqual({ startAt: '2026-12-22T06:05:00Z', endAt: '2026-12-22T06:35:00Z' })
  expect(today.slots.at(-1)).toEqual({ startAt: '2026-12-22T14:30:00Z', endAt: '2026-12-22T15:00:00Z' })
  expect(today.slots).toHaveLength(102)
  for (const [index, slot] of today.slots.entries()) {
    expect(slot.startAt).toMatch(/^2026-12-22T\d{2}:\d{2}:00Z$/)
    expect(slot.endAt).toMatch(/^2026-12-22T\d{2}:\d{2}:00Z$/)
    expect(Date.parse(slot.endAt) - Date.parse(slot.startAt)).toBe(30 * 60_000)
    if (index > 0) {
      expect(Date.parse(slot.startAt) - Date.parse(today.slots[index - 1].startAt)).toBe(5 * 60_000)
    }
  }
  expect(tomorrow.slots[0]).toEqual({ startAt: '2026-12-23T06:00:00Z', endAt: '2026-12-23T06:30:00Z' })
})

test('distinguishes malformed UUIDv4 from unknown IDs and looks up IDs in either case', async () => {
  const id = await createMeetingType(5)
  const upperCase = await getAvailability(id.toUpperCase())
  expect(upperCase.statusCode).toBe(200)
  expect(upperCase.json()).toEqual((await getAvailability(id)).json())

  const invalid = await getAvailability('4b8dc135-0a17-1f4f-8938-d6fae2ad86a5')
  expect(invalid.statusCode).toBe(400)
  expect(invalid.json()).toMatchObject({ code: 'INVALID_REQUEST' })

  const unknown = await getAvailability('4B8DC135-0A17-4F4F-8938-D6FAE2AD86A5')
  expect(unknown.statusCode).toBe(404)
  expect(unknown.json()).toMatchObject({ code: 'MEETING_TYPE_NOT_FOUND' })
})
