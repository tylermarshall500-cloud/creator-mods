export type RouterStats = {
  isOn: boolean
  cheap: number
  main: number
  last: 'cheap' | 'main' | 'none'
}

declare module 'claude-code' {
  interface PluginState {
    'model-router': { stats: Shaped<RouterStats> }
  }
}
