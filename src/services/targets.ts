import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const FILE = './data/groups.json'

export type Target = { jid: string; name: string; community?: string }
type Store = { targets: Target[] }

let cached: Target[] | null = null

function load(): Target[] {
  if (cached !== null) return cached
  if (!existsSync(FILE)) {
    cached = []
    return cached
  }
  try {
    const parsed = JSON.parse(readFileSync(FILE, 'utf8')) as Store
    cached = Array.isArray(parsed.targets) ? parsed.targets : []
  } catch {
    cached = []
  }
  return cached
}

export function getTargets(): Target[] {
  return load()
}

export function setTargets(targets: Target[]): void {
  cached = [...targets]
  const dir = dirname(FILE)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  writeFileSync(FILE, JSON.stringify({ targets: cached }, null, 2))
}

export function isTarget(jid: string): boolean {
  return load().some((t) => t.jid === jid)
}

export function getTargetName(jid: string): string | undefined {
  return load().find((t) => t.jid === jid)?.name
}
