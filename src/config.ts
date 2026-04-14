import 'dotenv/config'

function intEnv(name: string, fallback: number): number {
  const v = process.env[name]
  if (!v) return fallback
  const n = parseInt(v, 10)
  if (Number.isNaN(n)) throw new Error(`Invalid integer for ${name}: ${v}`)
  return n
}

export const config = {
  strikeLimit: intEnv('STRIKE_LIMIT', 3),
  windowHours: intEnv('WINDOW_HOURS', 24),
  logLevel: (process.env.LOG_LEVEL ?? 'info') as
    | 'trace'
    | 'debug'
    | 'info'
    | 'warn'
    | 'error',
  authDir: './auth_info',
  dataDir: './data',
  strikesFile: './data/strikes.json',
} as const

export const WINDOW_MS = config.windowHours * 60 * 60 * 1000
