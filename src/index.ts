import { startBot } from './bot.js'
import { log } from './log.js'

process.on('unhandledRejection', (reason) => {
  log.warn(`unhandledRejection ignored: ${reason instanceof Error ? reason.message : String(reason)}`)
})

process.on('uncaughtException', (err) => {
  log.warn(`uncaughtException ignored: ${err.message}`)
})

async function main(): Promise<void> {
  const sock = await startBot()

  const shutdown = (signal: string): void => {
    console.log(`\n[delbot] received ${signal}, shutting down...`)
    try {
      sock.end(undefined)
    } catch {
      // ignore
    }
    process.exit(0)
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

main().catch((err) => {
  console.error('[delbot] fatal error:', err)
  process.exit(1)
})
