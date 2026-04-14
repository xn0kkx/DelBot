# DelBot — Notas de Sessão

Última sessão: 2026-04-13

## Estado atual

- Projeto implementado: `src/{index,bot,config,log}.ts`, `src/handlers/messages.ts`, `src/services/{strikes,group}.ts`.
- Typecheck limpo (`npx tsc --noEmit`).
- Logger pino do Baileys silenciado; saída humana via `src/log.ts`.
- Handlers `unhandledRejection` / `uncaughtException` em `src/index.ts` evitam crash em erros transitórios do Baileys.
- Documentação Obsidian: `1-Projects/Masteryaf/delbot.md` + changelog em `main.md`.

## Configuração em uso (`.env`)

```
GROUP_JID=120363421873988596@g.us
STRIKE_LIMIT=3
WINDOW_HOURS=24
LOG_LEVEL=warn
```

## Bug resolvido — 2026-04-13

**Sintoma:** mensagens de não-admins não eram deletadas. Log cheio de
`Failed to decrypt message with any known session... Bad MAC` vindo direto
do `libsignal`. Nenhum `messages.upsert` chegando ao handler (confirmado
com logs instrumentados).

**Causa raiz (três fatores somados):**

1. **`makeWASocket` sem `getMessage`.** Baileys 6.7 exige esse callback para
   responder retry receipts. Sem ele, quando o peer pede retry por falha de
   decript, o bot não responde → o peer desiste → Baileys descarta a mensagem
   silenciosamente sem nunca emitir `messages.upsert`. Era *o* motivo do
   handler nunca ver nada.
2. **`npm run dev` = `tsx watch`.** Reinícios do processo em cima de
   `auth_info/` ativa corrompem prekeys/sessions do Signal, gerando Bad MAC
   persistentes. Usar `npm run start` em sessão de trabalho real.
3. **`markOnlineOnConnect` default true** disputava presença com o dispositivo
   primário, agravando o problema.

**Fix aplicado em `src/bot.ts`:**

```ts
const sock = makeWASocket({
  auth: state,
  logger: silentLogger as unknown as ReturnType<typeof pino>,
  version,
  markOnlineOnConnect: false,
  getMessage: async () => undefined,
})
```

Em seguida: matar processos tsx antigos, `rm -rf auth_info`, `npm run start`,
escanear novo QR. Handler voltou a receber mensagens.

## Logs de diagnóstico removidos

O traço por-mensagem adicionado em `src/handlers/messages.ts` (upsert fired,
msg:, skip …) foi removido agora que a causa está identificada. Só restam
os logs de produção: `deleted message from X — strikes Y/Z` e `removed X`.

## Comandos úteis

```bash
# Iniciar (sem watch!)
cd /home/n0kk/Projects/Masteryaf/DelBot && npm run start

# Matar instâncias zumbi
pkill -9 -f "tsx.*src/index.ts"

# Zerar sessão (força novo QR)
rm -rf auth_info

# Checar processos
pgrep -af "tsx.*src/index"
```

## Regra de ouro

**Nunca use `npm run dev` (tsx watch) com uma sessão pareada.** Restarts
sobre `auth_info/` corrompem o estado do Signal. Use `npm run start` e
reinicie manualmente quando quiser pegar mudanças de código.

## Arquivos estáveis

- `src/bot.ts` — setup do socket (com `getMessage` + `markOnlineOnConnect: false`), reconexão, QR via `qrcode-terminal`.
- `src/handlers/messages.ts` — loop de moderação enxuto (delete + strike + remove).
- `src/log.ts` — formatador de log humano.
- `src/index.ts` — bootstrap + handlers de erro globais.
- `src/services/strikes.ts` — janela deslizante 24h persistida em `data/strikes.json`.
- `src/services/group.ts` — cache de metadata (TTL 60s) + `isAdmin` com suporte a LID.
- `src/config.ts` — loader de `.env`.
