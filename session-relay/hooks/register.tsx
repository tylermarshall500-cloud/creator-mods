import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { RelayMessage } from '../types'

// Sessions on one machine share this mod's store: it is the mailbox.
const REGISTRY = 'sessions' // { [name]: lastSeenMs }
const inboxKey = (name: string) => `inbox:${name}`
const STALE_MS = 60_000
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

const myName = atom({ plugin: 'session-relay', key: 'name' } as const, '', { shape: 'name-1' })

type Registry = Record<string, number>

async function registry($: EngineInterface): Promise<Registry> {
  const r = (await $.store.get(REGISTRY)) as Registry | undefined
  return r && typeof r === 'object' ? r : {}
}

async function heartbeat($: EngineInterface, name: string) {
  const r = await registry($)
  await $.store.set(REGISTRY, { ...r, [name]: await $.clock.now() })
}

async function liveSessions($: EngineInterface): Promise<string[]> {
  const r = await registry($)
  const now = await $.clock.now()
  return Object.keys(r).filter(k => now - (r[k] ?? 0) < STALE_MS).sort()
}

async function send($: EngineInterface, from: string, to: string, text: string) {
  const key = inboxKey(to)
  for (let tries = 0; tries < 5; tries++) {
    const held = (await $.store.get(key, { isVersioned: true })) as { value?: RelayMessage[]; version: number }
    const list = Array.isArray(held.value) ? held.value : []
    const msg: RelayMessage = { from, to, text, at: await $.clock.now() }
    const { isSet } = await $.store.set(key, [...list, msg].slice(-50), { ifVersion: held.version })
    if (isSet) return true
  }
  return false
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // Claim the first free letter: Session A, Session B, ...
    let name = await read($, myName)
    if (!name) {
      const live = await liveSessions($)
      name = LETTERS.find(l => !live.includes(l)) ?? `S${Math.floor(Math.random() * 1000)}`
      await update($, myName, () => name)
    }
    await heartbeat($, name)
    $.ui.status(`Session ${name}`)

    await $.command.register({ name: 'relay', description: 'Show this session\'s relay name and the other live sessions' })
    await $.command.register({ name: 'relay-name', description: 'Rename this session for the relay: /relay-name planner' })
    await $.command.register({ name: 'relay-send', description: 'Message another session: /relay-send B build the plan I just wrote' })

    await $.tool.register({
      name: 'relay_send',
      description:
        'Send a message to another Claude Code session on this machine (for example hand a finished plan from the planning session to the building session). ' +
        'The other session receives it as a new message and acts on it. Use relay_list first to see live session names.',
      inputSchema: {
        type: 'object',
        properties: {
          to: { type: 'string', description: 'Target session name, e.g. "B"' },
          message: { type: 'string', description: 'The full message or handoff, self-contained' },
        },
        required: ['to', 'message'],
      },
      isDeferred: false,
    })
    await $.tool.register({
      name: 'relay_list',
      description: 'List the names of the Claude Code sessions on this machine you can message with relay_send, and this session\'s own name.',
      inputSchema: { type: 'object', properties: {} },
      isDeferred: false,
      isReadOnly: true,
    })

    // Every few seconds: stay listed, and deliver any waiting mail as a new turn.
    $.clock.every(4000, () => {
      void (async () => {
        const me = await read($, myName)
        await heartbeat($, me)
        const key = inboxKey(me)
        const held = (await $.store.get(key, { isVersioned: true })) as { value?: RelayMessage[]; version: number }
        const list = Array.isArray(held.value) ? held.value : []
        if (list.length === 0) return
        const { isDeleted } = await $.store.delete(key, { ifVersion: held.version })
        if (!isDeleted) return
        for (const m of list) {
          $.ui.toast(`Message from Session ${m.from}`)
          await $.prompt.submit({
            text: `[Relay message from Session ${m.from} to you, Session ${m.to}]\n\n${m.text}\n\n(Reply with the relay_send tool to "${m.from}" when you have something to hand back.)`,
          })
        }
      })()
    })

    return next(e)
  })

  on('tool.run', { tool: 'mcp__session-relay__relay_list' }, async $ => {
    const me = await read($, myName)
    const others = (await liveSessions($)).filter(n => n !== me)
    return {
      result: `You are Session ${me}. Other live sessions: ${others.length ? others.join(', ') : 'none right now'}.`,
    }
  })

  on('tool.run', { tool: 'mcp__session-relay__relay_send' }, async ($, e) => {
    const input = (e as { input?: { to?: string; message?: string } }).input ?? (e as { to?: string; message?: string })
    const to = String(input.to ?? '').trim()
    const message = String(input.message ?? '').trim()
    const me = await read($, myName)
    if (!to || !message) return { deny: 'Both "to" and "message" are needed.' }
    if (to === me) return { deny: 'That is this session.' }
    const ok = await send($, me, to, message)
    return ok ? { result: `Sent to Session ${to}.` } : { deny: 'The mailbox was busy; try again.' }
  })

  on('command.run', { command: 'relay' }, async $ => {
    const me = await read($, myName)
    const others = (await liveSessions($)).filter(n => n !== me)
    return { text: `This is Session ${me}. Other live sessions: ${others.length ? others.join(', ') : 'none'}.` }
  })

  on('command.run', { command: 'relay-name' }, async ($, e) => {
    const name = e.args.trim().replace(/\s+/g, '-').slice(0, 24)
    if (!name) return { text: 'Usage: /relay-name <name>' }
    await update($, myName, () => name)
    await heartbeat($, name)
    $.ui.status(`Session ${name}`)
    return { text: `This session is now "${name}".` }
  })

  on('command.run', { command: 'relay-send' }, async ($, e) => {
    const [to, ...rest] = e.args.trim().split(/\s+/)
    const text = rest.join(' ')
    if (!to || !text) return { text: 'Usage: /relay-send <session> <message>' }
    const ok = await send($, await read($, myName), to, text)
    return { text: ok ? `Sent to Session ${to}.` : 'Could not send; try again.' }
  })
}
