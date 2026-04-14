import type { GroupMetadata, WASocket } from '@whiskeysockets/baileys'

type CacheEntry = { metadata: GroupMetadata; expiresAt: number }

const CACHE_TTL_MS = 60_000
const cache = new Map<string, CacheEntry>()

/** Fetches group metadata with a 60s in-memory cache. */
export async function getMetadata(
  sock: WASocket,
  jid: string,
): Promise<GroupMetadata> {
  const now = Date.now()
  const hit = cache.get(jid)
  if (hit && hit.expiresAt > now) return hit.metadata

  const metadata = await sock.groupMetadata(jid)
  cache.set(jid, { metadata, expiresAt: now + CACHE_TTL_MS })
  return metadata
}

/** Invalidates cached metadata for a group (call on participant updates). */
export function invalidate(jid: string): void {
  cache.delete(jid)
}

/**
 * Checks whether `participantJid` is an admin or superadmin of the group.
 * Supports both `@s.whatsapp.net` and `@lid` participant formats.
 */
export function isAdmin(
  participantJid: string | undefined,
  metadata: GroupMetadata,
): boolean {
  if (!participantJid) return false
  const normalized = participantJid.split(':')[0]

  for (const p of metadata.participants) {
    if (!p.admin) continue
    const pid = p.id.split(':')[0]
    if (pid === normalized) return true
  }
  return false
}
