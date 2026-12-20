import { fileURLToPath } from 'node:url'
import fastifyStatic from '@fastify/static'
import Fastify from 'fastify'
import openapiGlue from 'fastify-openapi-glue'
import type { RouteHandlers } from './generated/fastify.gen.ts'

export function buildApp({ logger = false, serveFrontend = false } = {}) {
  const app = Fastify({ logger })
  const serviceHandlers: RouteHandlers = {
    getHealth(_request, reply) {
      reply.code(200).send({ status: 'ok' })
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
  }

  return app
}
