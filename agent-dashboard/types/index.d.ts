export type AgentRow = { id: string; name: string; status: string }
export type Note = { text: string; at: number }
export type SessionStats = {
  model: string
  prompts: number
  toolCalls: number
  filesTouched: string[]
  costUsd: number
}

declare module 'claude-code' {
  interface PluginState {
    'agent-dashboard': {
      agents: Shaped<AgentRow[]>
      notes: Shaped<Note[]>
      stats: Shaped<SessionStats>
    }
  }
}
