import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { PrState } from '../types'
import { describe, lookUp } from './checks'

const checks = atom({ plugin: 'pr-checks', key: 'checks' } as const, null)

const FAST_MS = 15_000
const SLOW_MS = 60_000
// GitHub takes a moment to start checks after a push, so keep looking often.
const AFTER_TURN_MS = 120_000

const GLYPH: Record<PrState, string> = {
  running: '●',
  failed: '✗',
  passed: '✓',
  skipped: '»',
  none: '–',
}
const COLOR = {
  running: 'warning',
  failed: 'error',
  passed: 'success',
  skipped: 'suggestion',
  none: 'inactive',
} as const

// Mid-tones that read on both light and dark: an Svg can't see the theme.
const HUE: Record<PrState, string> = {
  running: '#C98A14',
  failed: '#E5484D',
  passed: '#2E9E4F',
  skipped: '#4F7BE8',
  none: '#8B8F98',
}

const DISC = '<circle cx="17" cy="17" r="6" stroke="none"/>'

// Each badge is drawn in its state's hue, with a white mark on a solid disc.
const BADGE: Record<PrState, string> = {
  running: `${DISC}<g fill="#fff" stroke="none"><circle cx="14.2" cy="17" r="1"/><circle cx="17" cy="17" r="1"/><circle cx="19.8" cy="17" r="1"/></g>`,
  failed: `${DISC}<path d="M15 15l4 4M19 15l-4 4" stroke="#fff" stroke-width="1.7"/>`,
  passed: `${DISC}<path d="M14.3 17.2l1.9 1.9 3.5-3.9" fill="none" stroke="#fff" stroke-width="1.7"/>`,
  // A skip-forward mark: checks exist, and none had to run.
  skipped: `${DISC}<path d="M14.2 14.7l2.3 2.3-2.3 2.3M17.6 14.7l2.3 2.3-2.3 2.3" fill="none" stroke="#fff" stroke-width="1.5"/>`,
  // Hollow with a dash: there are no checks at all.
  none: '<circle cx="17" cy="17" r="5.2" fill="none" stroke-width="1.6"/><path d="M15 17h4" stroke-width="1.7"/>',
}

const BRANCH =
  '<g stroke="#8B8F98"><circle cx="5.5" cy="5" r="2.4"/><circle cx="5.5" cy="18.5" r="2.4"/><path d="M5.5 7.4v8.7"/></g>'
const ARROW = '<path d="M17 10V7.5a2.5 2.5 0 0 0-2.5-2.5H11M13.4 2.4L10.8 5l2.6 2.6"/>'

/** A pull request icon whose arrow and corner badge take the status color. */
const icon = (state: PrState) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><g stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" stroke="${HUE[state]}"><g fill="none">${BRANCH}${ARROW}</g><g fill="${HUE[state]}">${BADGE[state]}</g></g></svg>`

let timer: Timer | undefined
let isLooking = false
let shouldLookAgain = false
let fastUntil = 0

async function refresh($: EngineInterface): Promise<void> {
  if (isLooking) {
    shouldLookAgain = true
    return
  }

  isLooking = true
  timer?.cancel()
  try {
    do {
      shouldLookAgain = false
      const found = await lookUp($)
      if (found.kind === 'error') {
        $.ui.log(`could not read PR checks: ${found.reason}`, { to: 'debug' })
        await update($, checks, last => last && { ...last, isStale: true })
      } else {
        await update($, checks, () => (found.kind === 'found' ? found.checks : null))
      }
    } while (shouldLookAgain)
  } finally {
    isLooking = false
    const isRunning = ((await read($, checks))?.running ?? 0) > 0
    const isFast = isRunning || (await $.clock.now()) < fastUntil
    timer = $.clock.after(isFast ? FAST_MS : SLOW_MS, () => void refresh($))
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    void refresh($)

    return started
  })

  // A turn may have pushed, opened a PR or switched branches.
  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      fastUntil = (await $.clock.now()) + AFTER_TURN_MS
      void refresh($)
    }

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const pr = await read($, checks)
    if (pr === null || e.props.hasSurvey) return next(e)

    const words = describe(pr)

    if (e.surface === 'terminal') {
      const { Box, Link, Text } = $.ui.resolve(e)

      return (
        <Box gap={1}>
          <Text color={COLOR[pr.state]}>{GLYPH[pr.state]}</Text>
          <Link href={pr.url} label={`PR #${pr.number}`} />
          <Text color={COLOR[pr.state]} wrap="truncate">
            {words}
          </Text>
          {pr.isStale ? <Text dimColor>(not updating)</Text> : null}
        </Box>
      )
    }

    const { Box, Link, Svg, Text } = $.ui.resolve(e)

    return (
      <Box gap="sm" alignItems="center">
        <Svg source={icon(pr.state)} alt={`Pull request: ${words}`} width={20} height={20} />
        <Link href={pr.url} label={`PR #${pr.number}`} />
        <Text color={COLOR[pr.state]} wrap="truncate">
          {words}
        </Text>
        {pr.isStale ? <Text dimColor>(not updating)</Text> : null}
      </Box>
    )
  })
}
