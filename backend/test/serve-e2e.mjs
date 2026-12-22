import { fixedNow } from '../../frontend/e2e/fixed-time.ts'
import { buildApp } from '../dist/app.js'

const app = buildApp({ serveFrontend: true, now: () => fixedNow })
await app.listen({ host: '127.0.0.1', port: 3000 })
