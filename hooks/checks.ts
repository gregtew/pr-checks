import type { EngineInterface } from 'claude-code'

import type { PrChecks, PrState } from '../types'

export type Lookup =
  | { kind: 'found'; checks: PrChecks }
  | { kind: 'no-pr' }
  | { kind: 'error'; reason: string }

type Check = { name: string; bucket: string }

// What gh says when there is simply no PR to show, as opposed to a failure.
const NO_PR =
  /no pull requests found|not a git repository|not on any branch|no git remotes|none of the git remotes/i
const NO_CHECKS = /no checks reported/i

async function gh($: EngineInterface, args: readonly string[]) {
  try {
    return await $.process.run(['gh', ...args], {
      timeoutMs: 20_000,
      env: { GH_PROMPT_DISABLED: '1', NO_COLOR: '1' },
    })
  } catch (error) {
    // gh is not installed, or it ran past the timeout.
    return { exitCode: -1, stdout: '', stderr: String(error) }
  }
}

/** Sorts gh's buckets: pass, fail, cancel, pending, skipping. */
export function summarize(checks: readonly Check[]) {
  const failedNames = checks
    .filter(check => check.bucket === 'fail' || check.bucket === 'cancel')
    .map(check => check.name)
  const failed = failedNames.length
  const running = checks.filter(check => check.bucket === 'pending').length
  const passed = checks.filter(check => check.bucket === 'pass').length

  let state: PrState = 'passed'
  if (checks.length === 0) state = 'none'
  else if (failed > 0) state = 'failed'
  else if (running > 0) state = 'running'
  else if (passed === 0) state = 'skipped'

  return { state, passed, failed, running, failedNames }
}

/** Reads the open PR of the session's current branch, and its checks. */
export async function lookUp($: EngineInterface): Promise<Lookup> {
  if ((await $.session.repo()) === null) return { kind: 'no-pr' }

  const view = await gh($, ['pr', 'view', '--json', 'number,url,state'])
  if (view.exitCode !== 0) {
    return NO_PR.test(view.stderr)
      ? { kind: 'no-pr' }
      : { kind: 'error', reason: view.stderr.trim() }
  }

  try {
    const pr: { number: number; url: string; state: string } = JSON.parse(view.stdout)
    if (pr.state !== 'OPEN') return { kind: 'no-pr' }

    // By URL, so a branch switch between the two calls can't mix up PRs.
    const list = await gh($, ['pr', 'checks', pr.url, '--json', 'name,bucket'])
    const hasNoChecks = list.exitCode !== 0 && NO_CHECKS.test(list.stderr)
    if (list.exitCode !== 0 && !hasNoChecks) {
      return { kind: 'error', reason: list.stderr.trim() }
    }

    const checks: Check[] = hasNoChecks ? [] : JSON.parse(list.stdout)
    return {
      kind: 'found',
      checks: { number: pr.number, url: pr.url, ...summarize(checks), isStale: false },
    }
  } catch (error) {
    return { kind: 'error', reason: `unreadable gh output: ${String(error)}` }
  }
}

const plural = (count: number) => (count === 1 ? 'check' : 'checks')

/** The words beside the icon. */
export function describe(checks: PrChecks): string {
  const { state, passed, failed, running, failedNames } = checks

  if (state === 'none') return 'No checks'
  if (state === 'skipped') return 'All checks skipped'
  if (state === 'running') return `Checks running, ${passed} of ${passed + running} done`
  if (state === 'passed') {
    return passed === 1 ? '1 check passed' : `All ${passed} checks passed`
  }

  const shown = failedNames.slice(0, 2).join(', ')
  const more = failed > 2 ? ` and ${failed - 2} more` : ''
  const rest = running > 0 ? ` (${running} still running)` : ''
  return `${failed} ${plural(failed)} failed: ${shown}${more}${rest}`
}
