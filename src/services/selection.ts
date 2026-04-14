import readline from 'node:readline'
import type { GroupMetadata, WASocket } from '@whiskeysockets/baileys'
import { log } from '../log.js'
import { setTargets, type Target } from './targets.js'

type Entry = {
  jid: string
  name: string
  size: number
  community?: string
  isCommunity: boolean
}

export async function runGroupPicker(sock: WASocket): Promise<Target[]> {
  log.info('fetching participating groups...')
  const groups = await sock.groupFetchAllParticipating()
  const all: GroupMetadata[] = Object.values(groups)

  const communityName = new Map<string, string>()
  for (const g of all) {
    if (g.isCommunity) communityName.set(g.id, g.subject || '(sem nome)')
  }

  const entries: Entry[] = all.map((g) => ({
    jid: g.id,
    name: g.subject || '(sem nome)',
    size: g.participants.length,
    community: g.linkedParent ? communityName.get(g.linkedParent) : undefined,
    isCommunity: g.isCommunity === true,
  }))

  if (entries.length === 0) {
    log.warn('no groups found — bot is not a member of any group yet')
    return []
  }

  // Group by community; communities themselves listed as headers.
  type Bucket = { label: string; items: Entry[] }
  const buckets = new Map<string, Bucket>()
  const standaloneKey = '__standalone__'

  for (const e of entries) {
    if (e.isCommunity) continue // community parents shown as headers, not selectable rows
    const key = e.community ?? standaloneKey
    const label = e.community ?? 'Grupos standalone'
    if (!buckets.has(key)) buckets.set(key, { label, items: [] })
    buckets.get(key)!.items.push(e)
  }

  // Stable order: communities alphabetical, standalone last.
  const ordered: Bucket[] = [...buckets.entries()]
    .filter(([k]) => k !== standaloneKey)
    .map(([, v]) => v)
    .sort((a, b) => a.label.localeCompare(b.label))
  const standalone = buckets.get(standaloneKey)
  if (standalone) ordered.push(standalone)

  // Continuous numbering across buckets for user input.
  console.log('\n[delbot] Grupos disponíveis:')
  const flat: Entry[] = []
  let n = 1
  for (const bucket of ordered) {
    bucket.items.sort((a, b) => a.name.localeCompare(b.name))
    console.log(`\n  ── ${bucket.label} ──`)
    for (const e of bucket.items) {
      const num = String(n).padStart(2, ' ')
      console.log(`  ${num}. ${e.name} (${e.size} participantes) — ${e.jid}`)
      flat.push(e)
      n++
    }
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  })
  const answer: string = await new Promise((resolve) => {
    rl.question(
      '\n[delbot] Selecione os grupos a moderar (ex: 1,3,5 — vazio = nenhum): ',
      (a) => {
        rl.close()
        resolve(a)
      },
    )
  })

  const indices = Array.from(
    new Set(
      answer
        .split(',')
        .map((s) => parseInt(s.trim(), 10))
        .filter((v) => Number.isInteger(v) && v >= 1 && v <= flat.length),
    ),
  )

  const selected: Target[] = indices.map((i) => {
    const e = flat[i - 1]
    return { jid: e.jid, name: e.name, community: e.community }
  })
  setTargets(selected)

  if (selected.length === 0) {
    log.warn('no groups selected — nothing will be moderated')
  } else {
    log.info(`selected ${selected.length} group(s):`)
    selected.forEach((t) => {
      const prefix = t.community ? `[${t.community}] ` : ''
      log.info(`  - ${prefix}${t.name} (${t.jid})`)
    })
  }
  return selected
}
