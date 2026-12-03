import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { RouterStats } from '../types'

const CHEAP_MODEL = 'haiku'
const LABELS = ['simple', 'complex'] as const

const stats = atom(
  { plugin: 'model-router', key: 'stats' } as const,
  { isOn: true, cheap: 0, main: 0, last: 'none' } as RouterStats,
  { shape: 'stats-1' },
)

// The route chosen for each running turn of the main conversation.
const routes = new Map<string, 'cheap' | 'main'>()

const GUIDE =
  'Label the request "simple" only if it is a small, low-risk chore a fast cheap model can do well: ' +
  'fix a typo, rename files, tidy notes, reformat text, a short factual answer, a quick lookup. ' +
  'Label it "complex" for anything involving planning, writing scripts or long content, ' +
  'multi-step coding, debugging, research, strategy or judgment. When unsure, "complex".\n\nRequest:\n'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'router',
      description: 'Model router: /router on, /router off, or /router to see stats',
    })
    const s = await read($, stats)
    $.ui.status(s.isOn ? 'router: on' : 'router: off')

    return next(e)
  })

  on('command.run', { command: 'router' }, async ($, e) => {
    const word = e.args.trim().toLowerCase()
    if (word === 'on' || word === 'off') {
      await update($, stats, s => ({ ...s, isOn: word === 'on' }))
      $.ui.status(word === 'on' ? 'router: on' : 'router: off')

      return { text: `Model router turned ${word}.` }
    }
    const s = await read($, stats)

    return {
      text:
        `Model router is ${s.isOn ? 'on' : 'off'}. ` +
        `This session: ${s.cheap} request(s) sent to Haiku, ${s.main} kept on your main model. ` +
        'Use /router on or /router off.',
    }
  })

  on('turn.start', async ($, e, next) => {
    // Only the main conversation's typed prompts; subagents keep their own model.
    if (e.agentId !== undefined || e.text.trim() === '') return next(e)
    const s = await read($, stats)
    if (!s.isOn) return next(e)

    let label: string | undefined
    try {
      label = await $.model.classify(GUIDE + e.text.slice(0, 4000), [...LABELS])
    } catch {
      label = undefined
    }
    const route: 'cheap' | 'main' = label === 'simple' ? 'cheap' : 'main'
    routes.set(e.turnId, route)
    await update($, stats, old => ({
      ...old,
      last: route,
      cheap: old.cheap + (route === 'cheap' ? 1 : 0),
      main: old.main + (route === 'main' ? 1 : 0),
    }))
    $.ui.status(route === 'cheap' ? 'router: Haiku (simple task)' : 'router: main model')

    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined && routes.get(e.turnId) === 'cheap') {
      return yield* next({ ...e, model: CHEAP_MODEL })
    }

    return yield* next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.turnId) routes.delete(e.turnId)

    return next(e)
  })
}
