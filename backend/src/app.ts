import { fileURLToPath } from 'node:url'
import fastifyStatic from '@fastify/static'
import Fastify from 'fastify'
import openapiGlue from 'fastify-openapi-glue'
import { createCalendarStore, type Interval } from './calendar-store.ts'
import { bookingWindow, calendarTimeZone, formatUtcInstant, getBookingEnd, getSlotEnd, slotStep } from './calendar-time.ts'
import type { RouteHandlers } from './generated/fastify.gen.ts'
import type { ApiError, Availability, FieldError, Slot } from './generated/types.gen.ts'

const invalidNameMessage = 'Введите название длиной от 1 до 100 символов.'
const invalidDurationMessage = 'Введите целое число от 5 до 120, кратное 5.'
const meetingTypeFieldMessages: ReadonlyMap<string, string> = new Map([
  ['name', invalidNameMessage],
  ['durationMinutes', invalidDurationMessage],
  ['description', 'Введите описание длиной до 500 символов.'],
])
const readFailureMessages: ReadonlyMap<string, string> = new Map([
  ['listMeetingTypes', 'Не удалось загрузить каталог типов встреч.'],
  ['getAvailability', 'Не удалось загрузить свободные слоты.'],
  ['listUpcomingMeetings', 'Не удалось загрузить список встреч.'],
])

function availabilityFor(durationMinutes: number, now: number, isOccupied: (interval: Interval) => boolean): Availability {
  const days = bookingWindow(now).map((day) => {
    const { date, workingHours } = day
    const slots: Slot[] = []
    if (workingHours) {
      for (let startAt = workingHours.startAt; startAt < workingHours.endAt; startAt += slotStep) {
        const endAt = getSlotEnd(day, startAt, durationMinutes, now)
        if (endAt !== undefined && !isOccupied({ startAt, endAt })) {
          slots.push({ startAt: formatUtcInstant(startAt), endAt: formatUtcInstant(endAt) })
        }
      }
    }
    return { date, isWorkingDay: workingHours !== undefined, slots }
  })
  // bookingWindow always returns exactly 14 days; map preserves that length.
  return { timeZone: calendarTimeZone, days: days as Availability['days'] }
}

export function buildApp({ logger = false, serveFrontend = false, now = Date.now } = {}) {
  const app = Fastify({ logger, ajv: { customOptions: { coerceTypes: false, removeAdditional: false } } })
  const calendar = createCalendarStore()
  app.addHook('onRoute', (route) => {
    const { schema } = route
    if (!schema || !('operationId' in schema) || typeof schema.operationId !== 'string') return

    const failureMessage = readFailureMessages.get(schema.operationId)
    if (failureMessage) {
      route.onRequest = async (_request, reply) => {
        reply.header('Cache-Control', 'no-store')
      }
      route.errorHandler = (error, request, reply) => {
        if (error.validation) {
          return reply.code(400).send({ code: 'INVALID_REQUEST', message: 'Некорректный запрос.' } satisfies ApiError)
        }
        request.log.error({ err: error }, failureMessage)
        return reply.code(500).send({
          code: 'INTERNAL_ERROR',
          message: failureMessage,
        } satisfies ApiError)
      }
      return
    }

    const isMeetingType = schema.operationId === 'createMeetingType'
    if (!isMeetingType && schema.operationId !== 'createMeeting') return

    // For this flat object, translate TypeSpec's OpenAPI 3.1 keyword to JSON Schema draft-07.
    const body = schema.body as {
      content: { 'application/json': { schema: Record<string, unknown> } }
    }
    const jsonSchema = body.content['application/json'].schema
    const { unevaluatedProperties, ...properties } = jsonSchema
    body.content['application/json'].schema = { ...properties, additionalProperties: unevaluatedProperties }

    route.onRequest = async (request, reply) => {
      if (request.mediaType !== 'application/json') {
        const body: ApiError = {
          code: 'UNSUPPORTED_MEDIA_TYPE',
          message: 'Отправьте запрос в формате application/json.',
        }
        return reply.code(415).send(body)
      }
    }

    route.errorHandler = (error, request, reply) => {
      if (error.statusCode && error.statusCode < 500) {
        const fieldErrors = (isMeetingType ? error.validation ?? [] : []).flatMap(({ instancePath, params }) => {
          const field = params.missingProperty ?? params.additionalProperty ?? instancePath.slice(1)
          if (typeof field !== 'string' || field === '') return []
          return [{ field, message: meetingTypeFieldMessages.get(field) ?? 'Недопустимое поле.' }]
        })
        const body: ApiError = {
          code: 'INVALID_REQUEST',
          message: 'Некорректный запрос.',
          ...(fieldErrors.length > 0 ? { fieldErrors } : {}),
        }
        return reply.code(400).send(body)
      }

      const message = isMeetingType ? 'Не удалось создать тип встречи.' : 'Не удалось создать встречу.'
      request.log.error({ err: error }, message)
      return reply.code(500).send({ code: 'INTERNAL_ERROR', message })
    }
  })

  const serviceHandlers: RouteHandlers = {
    getHealth(_request, reply) {
      reply.code(200).send({ status: 'ok' })
    },
    createMeetingType(request, reply) {
      const { name: rawName, durationMinutes, description } = request.body
      const name = rawName.trim()
      const fieldErrors: FieldError[] = []
      if (name.length === 0 || [...name].length > 100) {
        fieldErrors.push({ field: 'name', message: invalidNameMessage })
      }
      if (durationMinutes % 5 !== 0) {
        fieldErrors.push({ field: 'durationMinutes', message: invalidDurationMessage })
      }
      if (fieldErrors.length > 0) {
        reply.code(400).send({ code: 'INVALID_REQUEST', message: 'Некорректный запрос.', fieldErrors })
        return
      }

      const meetingType = calendar.createMeetingType({
        name,
        durationMinutes,
        ...(description?.trim() ? { description } : {}),
      })
      if (!meetingType) {
        reply.code(409).send({
          code: 'MEETING_TYPE_NAME_TAKEN',
          message: 'Тип встречи с таким названием уже существует.',
          fieldErrors: [{ field: 'name', message: 'Выберите другое название.' }],
        })
        return
      }

      reply.code(201).send(meetingType)
    },
    listMeetingTypes(_request, reply) {
      reply.code(200).send(calendar.listMeetingTypes())
    },
    getAvailability(request, reply) {
      const meetingType = calendar.findMeetingType(request.params.meetingTypeId.toLowerCase())
      if (!meetingType) {
        reply.code(404).send({
          code: 'MEETING_TYPE_NOT_FOUND',
          message: 'Тип встречи не найден.',
        })
        return
      }

      reply.code(200).send(availabilityFor(meetingType.durationMinutes, now(), calendar.isOccupied))
    },
    createMeeting(request, reply) {
      const meetingTypeId = request.body.meetingTypeId.toLowerCase()
      const attemptId = request.body.attemptId.toLowerCase()
      // Fastify's date-time validation rejects invalid Gregorian dates before normalizing the offset.
      const startAt = Date.parse(request.body.startAt)
      const previous = calendar.findSuccessfulAttempt(attemptId)
      if (previous) {
        if (previous.meeting.meetingTypeId === meetingTypeId && previous.meeting.startAt === startAt) {
          reply.code(201).send(previous.confirmation)
        } else {
          reply.code(409).send({
            code: 'ATTEMPT_MISMATCH',
            message: 'Эта попытка уже использована для другого бронирования.',
          })
        }
        return
      }

      const meetingType = calendar.findMeetingType(meetingTypeId)
      if (!meetingType) {
        reply.code(404).send({
          code: 'MEETING_TYPE_NOT_FOUND',
          message: 'Тип встречи не найден.',
        })
        return
      }

      const endAt = getBookingEnd(startAt, meetingType.durationMinutes, now())
      if (endAt === undefined) {
        reply.code(422).send({
          code: 'SLOT_UNAVAILABLE',
          message: 'Выбранное время больше недоступно.',
        })
        return
      }

      const confirmation = calendar.bookMeeting(attemptId, meetingType, { startAt, endAt })
      if (!confirmation) {
        reply.code(409).send({ code: 'SLOT_TAKEN', message: 'Выбранный слот уже занят.' })
        return
      }

      reply.code(201).send(confirmation)
    },
    listUpcomingMeetings(_request, reply) {
      reply.code(200).send(calendar.listUpcomingMeetings(now()))
    },
  }

  app.register(openapiGlue, {
    specification: fileURLToPath(new URL('../../api/openapi.yaml', import.meta.url)),
    serviceHandlers,
  })

  if (serveFrontend) {
    app.register(fastifyStatic, {
      root: fileURLToPath(new URL('../../frontend/dist/', import.meta.url)),
    })
    app.get('/booking', (_request, reply) => reply.sendFile('index.html'))
    app.get('/owner', (_request, reply) => reply.sendFile('index.html'))
  }

  return app
}
