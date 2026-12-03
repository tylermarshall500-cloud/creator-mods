import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { AgentRow, Note, SessionStats } from '../types'

const PANE = 'dashboard'
const NOTES_KEY = 'notes'

const agents = atom({ plugin: 'agent-dashboard', key: 'agents' } as const, [] as AgentRow[], {
  shape: 'agents-1',
})
const notes = atom({ plugin: 'agent-dashboard', key: 'notes' } as const, [] as Note[], {
  shape: 'notes-1',
})
const stats = atom(
  { plugin: 'agent-dashboard', key: 'stats' } as const,
  { model: '', prompts: 0, toolCalls: 0, filesTouched: [], costUsd: 0 } as SessionStats,
  { shape: 'stats-1' },
)

const FILE_TOOLS = new Set(['Edit', 'Write', 'NotebookEdit'])

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'dash', description: 'Open the dashboard pane' })
    await $.command.register({
      name: 'note',
      description: 'Save a note to your dashboard: /note <text>  (/note clear empties it)',
    })

    // Notes live in the store, so they carry across sessions.
    const saved = (await $.store.get(NOTES_KEY)) as Note[] | undefined
    if (Array.isArray(saved)) await update($, notes, () => saved)

    const refresh = async () => {
      const list = await $.agent.list()
      await update($, agents, () =>
        list.map(a => ({ id: a.id, name: a.name ?? a.description ?? a.type, status: a.status })),
      )
      const usage = await $.session.usage()
      const model = await $.session.model()
      await update($, stats, s => ({ ...s, model, costUsd: usage.cost?.usd ?? s.costUsd }), { lasts: 'transcript' })
    }
    await refresh()
    $.clock.every(3000, () => void refresh())
    void $.ui.open({ id: PANE, title: 'Dashboard' })

    return next(e)
  })

  on('command.run', { command: 'dash' }, async $ => {
    const opened = await $.ui.open({ id: PANE, title: 'Dashboard' })
    if (opened.isPlaced) return { text: 'Dashboard opened in the side panel.' }

    // The app showing this session did not draw the panel: show it as text instead.
    const surfaces = await $.session.surfaces()
    const a = await read($, agents)
    const n = await read($, notes)
    const s = await read($, stats)
    const lines = [
      'DASHBOARD',
      '',
      'Your agents:',
      ...(a.length === 0 ? ['  none yet'] : a.slice(-8).map(x => `  ${x.status.padEnd(9)} ${x.name.slice(0, 60)}`)),
      '',
      'This session:',
      `  Model: ${s.model || 'unknown'}`,
      `  Prompts: ${s.prompts}   Tool calls: ${s.toolCalls}   Files changed: ${s.filesTouched.length}`,
      `  Cost (estimate): $${s.costUsd.toFixed(2)}`,
      '',
      `Second brain (${n.length} notes):`,
      ...(n.length === 0 ? ['  add one with /note your idea'] : n.slice(-10).reverse().map(x => `  - ${x.text.slice(0, 100)}`)),
      '',
      `(The side panel was not drawn: ${opened.reason}. Attached apps: ${surfaces.length ? surfaces.join(', ') : 'none'}.)`,
    ]

    return { text: lines.join('\n') }
  })

  on('command.run', { command: 'note' }, async ($, e) => {
    const text = e.args.trim()
    if (text === '') return { text: 'Usage: /note <text>' }
    const now = await $.clock.now()
    const list = text === 'clear' ? [] : [...(await read($, notes)), { text, at: now }].slice(-100)
    await update($, notes, () => list)
    await $.store.set(NOTES_KEY, list)

    return { text: text === 'clear' ? 'Notes cleared.' : 'Note saved to your dashboard.' }
  })

  on('prompt.submit', async ($, e, next) => {
    // The person's own messages: typed in a terminal, or sent from the desktop/phone app.
    const kind = e.origin.kind
    if ((kind === 'composer' || kind === 'bridge' || kind === 'sdk') && !e.isMeta && !e.command) {
      await update($, stats, s => ({ ...s, prompts: s.prompts + 1 }), { lasts: 'transcript' })
    }

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const path = FILE_TOOLS.has(e.tool) ? ((e as { file_path?: unknown }).file_path as string | undefined) : undefined
    await update($, stats, s => ({
      ...s,
      toolCalls: s.toolCalls + 1,
      filesTouched:
        typeof path === 'string' && !s.filesTouched.includes(path)
          ? [...s.filesTouched, path].slice(-200)
          : s.filesTouched,
    }), { lasts: 'transcript' })

    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const a = await read($, agents)
    const n = await read($, notes)
    const s = await read($, stats)
    const running = a.filter(x => x.status === 'running' || x.status === 'pending' || x.status === 'waiting')

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="column">
          <Text bold>Your agents</Text>
          {a.length === 0 && <Text dimColor>No agents yet.</Text>}
          {a.slice(-8).map(x => (
            <Text dimColor={!running.includes(x)}>
              {x.status.padEnd(9)} {x.name.slice(0, 50)}
            </Text>
          ))}
        </Box>
        <Box flexDirection="column">
          <Text bold>This session</Text>
          <Text>Model: {s.model || '...'}</Text>
          <Text>Prompts: {s.prompts}   Tool calls: {s.toolCalls}   Files changed: {s.filesTouched.length}</Text>
          <Text dimColor>Cost (estimate): ${s.costUsd.toFixed(2)}</Text>
        </Box>
        <Box flexDirection="column">
          <Text bold>Second brain ({n.length} notes)</Text>
          {n.length === 0 && <Text dimColor>Add one with /note your idea here</Text>}
          {n.slice(-6).reverse().map(x => (
            <Text>• {x.text.slice(0, 80)}</Text>
          ))}
        </Box>
      </Box>
    )
  })
}
