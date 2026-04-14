import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { config, WINDOW_MS } from '../config.js'

type StrikeRecord = { timestamps: number[] }
type StrikeStore = Record<string, StrikeRecord>

function load(): StrikeStore {
  if (!existsSync(config.strikesFile)) return {}
  try {
    const raw = readFileSync(config.strikesFile, 'utf8')
    return JSON.parse(raw) as StrikeStore
  } catch (err) {
    console.error('[strikes] failed to load store, starting fresh:', err)
    return {}
  }
}

function save(store: StrikeStore): void {
  const dir = dirname(config.strikesFile)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  writeFileSync(config.strikesFile, JSON.stringify(store, null, 2), 'utf8')
}

const store: StrikeStore = load()

/** Remove timestamps outside the sliding window. */
function prune(record: StrikeRecord): void {
  const cutoff = Date.now() - WINDOW_MS
  record.timestamps = record.timestamps.filter((t) => t > cutoff)
}

/**
 * Registers a strike for `userJid` and returns the current strike count
 * within the 24h sliding window.
 */
export function increment(userJid: string): number {
  const record = store[userJid] ?? { timestamps: [] }
  prune(record)
  record.timestamps.push(Date.now())
  store[userJid] = record
  save(store)
  return record.timestamps.length
}

/** Clears the strike history for a user (e.g. after removal). */
export function reset(userJid: string): void {
  delete store[userJid]
  save(store)
}

/** Current strike count for a user without adding a new one. */
export function count(userJid: string): number {
  const record = store[userJid]
  if (!record) return 0
  prune(record)
  return record.timestamps.length
}
