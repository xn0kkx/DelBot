function ts(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export const log = {
  info: (msg: string): void => console.log(`[${ts()}] INFO  ${msg}`),
  warn: (msg: string): void => console.log(`[${ts()}] WARN  ${msg}`),
  error: (msg: string, err?: unknown): void => {
    const suffix = err instanceof Error ? ` — ${err.message}` : err ? ` — ${String(err)}` : ''
    console.log(`[${ts()}] ERROR ${msg}${suffix}`)
  },
}
