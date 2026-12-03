import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'agent-dashboard',
  component: 'Pane',
  requestId: 'dashboard',
  props: {
    title: 'Dashboard',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

test('the dashboard counts a tool call and draws it', async ($, on) => {
  // Each hook here stands for the engine beneath the mod.
  on('command.register', () => ({ value: { command: 'dash' } }))
  on('tool.register', () => ({ value: { tool: 'notes_read' } }))
  on('store.get', () => ({ value: undefined }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { cost: { usd: 1.5 } } as never }))
  on('session.model', () => ({ value: 'test-model' }))
  on('clock.every', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'ls' })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const row = await ui.find({ type: 'Text', text: /Tool calls/ })
  expect(row?.text).toContain('Tool calls: 1')
  const model = await ui.find({ type: 'Text', text: /Model/ })
  expect(model?.text).toContain('test-model')
  await ui.unmount()
})
