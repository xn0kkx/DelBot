import { Boom } from '@hapi/boom'
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WASocket,
} from '@whiskeysockets/baileys'
import pino from 'pino'
import qrcode from 'qrcode-terminal'
import { config } from './config.js'
import { registerMessageHandler } from './handlers/messages.js'
import { log } from './log.js'
import { invalidate } from './services/group.js'
import { runGroupPicker } from './services/selection.js'
import { getTargets } from './services/targets.js'

// Silence all Baileys internal logs. We emit our own readable lines via log.ts.
const silentLogger = pino({ level: 'silent' })

export async function startBot(): Promise<WASocket> {
  const { state, saveCreds } = await useMultiFileAuthState(config.authDir)
  const { version, isLatest } = await fetchLatestBaileysVersion()
  log.info(
    `starting (baileys v${version.join('.')}${isLatest ? '' : ' — outdated'})`,
  )

  const sock = makeWASocket({
    auth: state,
    logger: silentLogger as unknown as ReturnType<typeof pino>,
    version,
    markOnlineOnConnect: false,
    // Required for Baileys to answer retry receipts when decryption fails
    // on the peer side. We don't store outbound messages, so returning
    // undefined is fine — it just unblocks the retry protocol so inbound
    // messages keep flowing instead of being dropped silently.
    getMessage: async () => undefined,
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update

    if (qr) {
      console.log('\n[delbot] Escaneie o QR Code abaixo com o WhatsApp:\n')
      qrcode.generate(qr, { small: true })
    }

    if (connection === 'connecting') {
      log.info('connecting to WhatsApp...')
    }

    if (connection === 'open') {
      const user = sock.user?.id ?? '?'
      log.info(`connected as ${user}`)
      const targets = getTargets()
      if (targets.length === 0) {
        runGroupPicker(sock).catch((err) => log.error('picker failed', err))
      } else {
        log.info(`moderating ${targets.length} group(s):`)
        targets.forEach((t) => {
          const prefix = t.community ? `[${t.community}] ` : ''
          log.info(`  - ${prefix}${t.name} (${t.jid})`)
        })
      }
    }

    if (connection === 'close') {
      const statusCode = (lastDisconnect?.error as Boom | undefined)?.output
        ?.statusCode
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut
      const reason = lastDisconnect?.error?.message ?? 'unknown'

      log.warn(
        `connection closed (code=${statusCode ?? '?'}, reason=${reason})${shouldReconnect ? ' — reconnecting in 2s' : ''}`,
      )

      if (shouldReconnect) {
        setTimeout(() => {
          startBot().catch((err) => log.error('reconnection failed', err))
        }, 2_000)
      } else {
        log.error(
          'logged out — delete ./auth_info and restart to re-scan QR',
        )
      }
    }
  })

  // Invalidate group metadata cache when participants change.
  sock.ev.on('group-participants.update', (ev) => {
    invalidate(ev.id)
  })

  registerMessageHandler(sock)

  return sock
}
