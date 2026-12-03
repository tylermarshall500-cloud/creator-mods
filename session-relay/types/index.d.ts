export type RelayMessage = { from: string; to: string; text: string; at: number }

declare module 'claude-code' {
  interface PluginState {
    'session-relay': { name: Shaped<string> }
  }
}
