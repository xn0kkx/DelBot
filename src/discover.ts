import makeWASocket, {
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys'
import pino from 'pino'
import { config } from './config.js'

async function main(): Promise<void> {
  const { state, saveCreds } = await useMultiFileAuthState(config.authDir)
  const { version } = await fetchLatestBaileysVersion()
  const silent = pino({ level: 'silent' })

  const sock = makeWASocket({
    auth: state,
    logger: silent as unknown as ReturnType<typeof pino>,
    version,
    markOnlineOnConnect: false,
    getMessage: async () => undefined,
  })

  sock.ev.on('creds.update', saveCreds)

  await new Promise<void>((resolve, reject) => {
    sock.ev.on('connection.update', (u) => {
      if (u.connection === 'open') resolve()
      if (u.connection === 'close') reject(u.lastDisconnect?.error)
    })
  })

  const groups = await sock.groupFetchAllParticipating()
  const rows = Object.values(groups)
    .sort((a, b) => (a.subject || '').localeCompare(b.subject || ''))
    .map((g) => {
      const admins = g.participants.filter((p) => p.admin).length
      const meLid = sock.user?.lid?.split(':')[0]
      const meJid = sock.user?.id?.split(':')[0].split('@')[0]
      const botIsAdmin = g.participants.some(
        (p) =>
          (p.admin &&
            (p.id.startsWith(`${meJid}@`) || p.id.startsWith(`${meLid}@`))) ||
          false,
      )
      return {
        jid: g.id,
        name: g.subject,
        parent: g.linkedParent ?? '',
        isParent: (g as unknown as { isCommunityAnnounce?: boolean })
          .isCommunityAnnounce
          ? 'announce'
          : g.linkedParent
            ? 'sub'
            : 'standalone',
        participants: g.participants.length,
        admins,
        botIsAdmin,
      }
    })

  console.log('\n=== GROUPS (' + rows.length + ') ===\n')
  for (const r of rows) {
    console.log(
      `${r.name}\n  jid=${r.jid}\n  kind=${r.isParent}${r.parent ? ' parent=' + r.parent : ''}\n  participants=${r.participants} admins=${r.admins} botIsAdmin=${r.botIsAdmin}\n`,
    )
  }

  sock.end(undefined)
  process.exit(0)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
