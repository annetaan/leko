import { resolve } from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'

import { generate, type Options, type Report, watch } from './generate.js'
import { say, untold } from './unread.js'

/**
 * Keep `leko-signals.d.ts` current while `vite dev` runs, and write it once
 * before a build.
 *
 * With this in place nobody runs anything. An engineer writes
 * `leko.reached('order-saved')`, saves, and the name is offered on `awaits` in
 * the story they write next. That is the whole point of the generator, and a
 * command somebody has to remember to run is not it.
 *
 * The watch hands the compiler only the files that changed, so an edit costs
 * those rather than the project. Vite is not asked to reload anything: the
 * file that changed is a declaration file, which no bundle contains and no
 * browser ever sees.
 *
 * Through Vite's logger it prints the uses of `reached()` the scan could not
 * read, and an `out` the project does not include, when the dev server starts
 * or a build begins, and again only when they change — `say` in `unread.ts`
 * decides which.
 *
 * A relative `project` or `out` is read against Vite's root, and a missing
 * `project` is Vite's root itself, so `vite build web` finds `web/tsconfig.json`
 * from the parent directory.
 */
export function lekoSignals(options: Options = {}): Plugin {
  let stop: (() => void) | undefined
  let config: ResolvedConfig
  let told = untold
  const remedy = options.strict === false ? null : 'pass strict: false'

  const rooted = (): Options => ({
    ...options,
    project: resolve(config.root, options.project ?? '.'),
    out: options.out && resolve(config.root, options.out),
  })

  const tell = (report: Report): void => {
    const next = say(
      told,
      { out: report.out, unread: report.result.unread, included: report.included },
      { from: config.root, remedy, elsewhere: 'set out to somewhere that tsconfig already reads' },
    )
    told = next.told
    for (const w of next.warnings) config.logger.warn(`[leko-signals] ${w}`)
  }

  return {
    name: 'leko-signals',

    configResolved(resolved) {
      config = resolved
    },

    configureServer() {
      stop?.()
      stop = watch(rooted(), tell)
    },

    buildStart() {
      // `configureServer` never runs for a build, and a build should not be the
      // one place the vocabulary is allowed to be stale.
      if (!stop) tell(generate(rooted()))
    },

    closeBundle() {
      stop?.()
      stop = undefined
    },
  }
}

export default lekoSignals
