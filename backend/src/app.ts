import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import fastifyStatic from '@fastify/static'
import Fastify from 'fastify'
import openapiGlue from 'fastify-openapi-glue'
import { bookingWindow, calendarTimeZone, formatUtcInstant, getSlotEnd, slotStep } from './calendar-time.ts'
import type { RouteHandlers } from './generated/fastify.gen.ts'
import type { ApiError, Availability, FieldError, MeetingType, Slot } from './generated/types.gen.ts'

const invalidNameMessage = 'Введите название длиной от 1 до 100 символов.'
const invalidDurationMessage = 'Введите целое число от 5 до 120, кратное 5.'
const meetingTypeFieldMessages: ReadonlyMap<string, string> = new Map([
  ['name', invalidNameMessage],
  ['durationMinutes', invalidDurationMessage],
  ['description', 'Введите описание длиной до 500 символов.'],
])

function availabilityFor(durationMinutes: number, now: number): Availability {
  const days = bookingWindow(now).map((day) => {
    const { date, workingHours } = day
    const slots: Slot[] = []
    if (workingHours) {
      for (let startAt = workingHours.startAt; startAt < workingHours.endAt; startAt += slotStep) {
        const endAt = getSlotEnd(day, startAt, durationMinutes, now)
        if (endAt !== undefined) {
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
  const meetingTypesByName = new Map<string, MeetingType>()
  const meetingTypesById = new Map<string, MeetingType>()
  app.addHook('onRoute', (route) => {
    const { schema } = route
    if (!schema || !('operationId' in schema)) return

    if (schema.operationId === 'listMeetingTypes' || schema.operationId === 'getAvailability') {
      const failureMessage = schema.operationId === 'listMeetingTypes'
        ? 'Не удалось загрузить каталог типов встреч.'
        : 'Не удалось загрузить свободные слоты.'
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

    if (schema.operationId !== 'createMeetingType') return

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
        const fieldErrors = (error.validation ?? []).flatMap(({ instancePath, params }) => {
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

      request.log.error({ err: error }, 'Не удалось создать тип встречи')
      return reply.code(500).send({ code: 'INTERNAL_ERROR', message: 'Не удалось создать тип встречи.' })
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

      const nameKey = name.toLowerCase()
      if (meetingTypesByName.has(nameKey)) {
        reply.code(409).send({
          code: 'MEETING_TYPE_NAME_TAKEN',
          message: 'Тип встречи с таким названием уже существует.',
          fieldErrors: [{ field: 'name', message: 'Выберите другое название.' }],
        })
        return
      }

      const meetingType: MeetingType = {
        id: randomUUID(),
        name,
        durationMinutes,
        ...(description?.trim() ? { description } : {}),
      }
      meetingTypesByName.set(nameKey, meetingType)
      meetingTypesById.set(meetingType.id, meetingType)
      reply.code(201).send(meetingType)
    },
    listMeetingTypes(_request, reply) {
      reply.code(200).send([...meetingTypesByName.values()])
    },
    getAvailability(request, reply) {
      const meetingType = meetingTypesById.get(request.params.meetingTypeId.toLowerCase())
      if (!meetingType) {
        reply.code(404).send({
          code: 'MEETING_TYPE_NOT_FOUND',
          message: 'Тип встречи не найден.',
        })
        return
      }

      reply.code(200).send(availabilityFor(meetingType.durationMinutes, now()))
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
