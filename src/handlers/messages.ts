import {
  isJidGroup,
  type BaileysEventMap,
  type WASocket,
} from '@whiskeysockets/baileys'
import { config } from '../config.js'
import { log } from '../log.js'
import { getMetadata, isAdmin } from '../services/group.js'
import { increment, reset } from '../services/strikes.js'
import { getTargets, isTarget } from '../services/targets.js'

type MessagesUpsert = BaileysEventMap['messages.upsert']

/**
 * Moderation loop:
 * - Ignore own messages, non-group messages, messages outside the target group.
 * - Ignore admins.
 * - Delete the message, register a strike, notify the user with a mention.
 * - On reaching STRIKE_LIMIT inside the 24h window, remove the user.
 */
export function registerMessageHandler(sock: WASocket): void {
  sock.ev.on('messages.upsert', async (upsert: MessagesUpsert) => {
    log.info(`upsert: type=${upsert.type} n=${upsert.messages.length}`)
    if (upsert.type !== 'notify') return

    for (const msg of upsert.messages) {
      try {
        await handleMessage(sock, msg)
      } catch (err) {
        log.error('handler error', err)
      }
    }
  })
}

async function handleMessage(
  sock: WASocket,
  msg: MessagesUpsert['messages'][number],
): Promise<void> {
  const remoteJid = msg.key.remoteJid
  const sender = msg.key.participant
  const hasContent = !!msg.message
  log.info(
    `msg: jid=${remoteJid} sender=${sender ?? '-'} fromMe=${msg.key.fromMe} hasContent=${hasContent}`,
  )

  if (msg.key.fromMe) return
  if (!remoteJid || !isJidGroup(remoteJid)) {
    return
  }

  // Always log group traffic so we can map the community sub-groups.
  try {
    const md = await getMetadata(sock, remoteJid)
    log.info(
      `  group seen: ${remoteJid} name="${md.subject}" participants=${md.participants.length}`,
    )
  } catch {
    log.info(`  group seen: ${remoteJid} (metadata unavailable)`)
  }

  const targets = getTargets()
  if (targets.length === 0) {
    log.info(`  discovery: ${remoteJid} (no targets selected yet)`)
    return
  }

  if (!isTarget(remoteJid)) {
    log.info(`  skip: jid not in targets`)
    return
  }
  if (!sender) {
    log.info('  skip: no sender/participant')
    return
  }

  const metadata = await getMetadata(sock, remoteJid)
  const senderIsAdmin = isAdmin(sender, metadata)
  log.info(
    `  metadata: participants=${metadata.participants.length} admins=${metadata.participants.filter((p) => p.admin).length} isAdmin(${sender})=${senderIsAdmin}`,
  )
  if (senderIsAdmin) {
    log.info('  skip: sender is admin')
    return
  }

  // Non-admin sent a message in the moderated group → delete it.
  await sock.sendMessage(remoteJid, { delete: msg.key })

  const strikes = increment(sender)
  const numero = sender.split('@')[0].split(':')[0]
  const target = getTargets().find((t) => t.jid === remoteJid)
  const label = target
    ? target.community
      ? `${target.community} / ${target.name}`
      : target.name
    : remoteJid
  log.info(`[${label}] deleted message from ${numero} — strikes ${strikes}/${config.strikeLimit}`)

  if (strikes >= config.strikeLimit) {
    try {
      await sock.groupParticipantsUpdate(remoteJid, [sender], 'remove')
      reset(sender)
      log.info(`removed ${numero} from group after ${config.strikeLimit} strikes`)
      await sock.sendMessage(remoteJid, {
        text: `@${numero} foi removido da comunidade após atingir ${config.strikeLimit} strikes em ${config.windowHours}h.`,
        mentions: [sender],
      })
    } catch (err) {
      log.error(`failed to remove ${numero}`, err)
      await sock.sendMessage(remoteJid, {
        text: `@${numero} atingiu ${strikes}/${config.strikeLimit} strikes, mas não consegui remover automaticamente (verifique as permissões do bot).`,
        mentions: [sender],
      })
    }
    return
  }

  const restantes = config.strikeLimit - strikes
  await sock.sendMessage(remoteJid, {
    text:
      `@${numero} sua mensagem foi removida.\n` +
      `Strikes: ${strikes}/${config.strikeLimit}\n` +
      `Faltam ${restantes} mensagem${restantes === 1 ? '' : 's'} para você ser removido da comunidade (janela de ${config.windowHours}h).`,
    mentions: [sender],
  })
}
