export type PrState = 'running' | 'failed' | 'passed' | 'skipped' | 'none'

export type PrChecks = {
  number: number
  url: string
  state: PrState
  passed: number
  failed: number
  running: number
  /** Names of the failed checks, in the order GitHub lists them. */
  failedNames: string[]
  /** True when the last refresh failed, so these are the last known results. */
  isStale: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'pr-checks': { checks: PrChecks | null }
  }
}
