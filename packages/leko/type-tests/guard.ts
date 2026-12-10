/**
 * A guard needs a target, held by the compiler. `validate` and `error` are
 * questions about the element a step points at — DESIGN.md, **A failed
 * attempt** — so a step with no `target` is a `LekoUntargetedStep`, where both
 * are `never` and fail to compile even when they arrive on an object built
 * somewhere else. `resolve` is refused there by the same mechanism, being a
 * question about which element a target means — DESIGN.md, **Which of several
 * matches a selector means** — and `grace`, being how long that element is
 * waited for — DESIGN.md, **Target loss & recovery**.
 *
 * A guard needs a next control as well, held the same way. A targeted step
 * with `validate` is a `LekoGuardedStep`, where `awaits` is `never`, because a
 * step that awaits has no control — DESIGN.md, **The next control**. One
 * without it is a `LekoUnguardedStep`, where `error` is `never` too.
 */
import type { LekoGuardedStep, LekoStep, LekoTargetedStep } from '@annetaan/leko'
import { assertType, type Equal } from './assert.js'

export const guarded: LekoStep = { id: 'a', target: '#email', validate: () => true }

export const worded: LekoStep = {
  id: 'a',
  target: '#email',
  validate: () => false,
  error: 'That does not look like an email address yet.',
}

export const asked: LekoStep = {
  id: 'a',
  target: '#email',
  validate: () => false,
  error: (el) => `${(el as HTMLInputElement).value} is already taken.`,
}

// The two shapes a step with no target takes: a wait — DESIGN.md, **A step
// that waits** — and a note with the next control and nothing to guard.
export const waiting: LekoStep = { id: 'a', message: 'Loading…', awaits: 'draft-loaded' }
export const noted: LekoStep = { id: 'a', message: 'Check the totals before going on.' }

// @ts-expect-error — a guard needs a target.
export const unguardable: LekoStep = {
  id: 'confirm',
  message: 'Check the totals before going on.',
  validate: () => true,
}

// @ts-expect-error — the words for a failed guard need the guard's target.
export const wordless: LekoStep = {
  id: 'confirm',
  message: 'Check the totals before going on.',
  error: 'Not yet.',
}

export const chosen: LekoStep = { id: 'a', target: '.row', resolve: 'visible-first' }

// @ts-expect-error — which of several matches needs something matching.
export const unresolvable: LekoStep = {
  id: 'confirm',
  message: 'Check the totals before going on.',
  resolve: 'visible-first',
}

// The same structural refusal as below, for `resolve?: never`.
const chosenSomewhereElse = { id: 'confirm', resolve: 'visible-first' as const }
// @ts-expect-error — a rule for several matches does not find a target by
// travelling through a variable.
export const structurallyUnresolvable: LekoStep = chosenSomewhereElse

export const patient: LekoStep = { id: 'a', target: '.row', grace: 3000 }

// @ts-expect-error — nothing is looked for, so nothing is waited for.
export const ungraceful: LekoStep = {
  id: 'confirm',
  message: 'Check the totals before going on.',
  grace: 3000,
}

// The same structural refusal as below, for `grace?: never`.
const waitedSomewhereElse = { id: 'confirm', grace: 3000 }
// @ts-expect-error — a wait for a target does not find one by travelling
// through a variable.
export const structurallyUngraceful: LekoStep = waitedSomewhereElse

// Not a fresh literal, so no excess-property check applies: `validate?: never`
// on the untargeted step is what refuses this one.
const smuggled = { id: 'confirm', validate: () => true }
// @ts-expect-error — a guard does not find a target by travelling through a
// variable.
export const structurally: LekoStep = smuggled

export const awaiting: LekoStep = { id: 'a', target: '#email', awaits: 'email-checked' }

// @ts-expect-error — a step that awaits has no next control for a guard to hold.
export const guardedAwaiting: LekoStep = {
  id: 'a',
  target: '#email',
  awaits: 'email-checked',
  validate: () => true,
}

// @ts-expect-error — and so no failed attempt to put words to.
export const wordedAwaiting: LekoStep = {
  id: 'a',
  target: '#email',
  awaits: 'email-checked',
  error: 'Not yet.',
}

export const travelling: LekoStep = { id: 'a', target: '#email', awaits: { url: /\/done$/ } }

// @ts-expect-error — a URL is a signal too, and a guard is refused beside it.
export const guardedTravelling: LekoStep = {
  id: 'a',
  target: '#email',
  awaits: { url: /\/done$/ },
  validate: () => true,
}

export const pointed: LekoStep = { id: 'a', target: '#email' }

// @ts-expect-error — the words for a failed guard need the guard.
export const unguarded: LekoStep = { id: 'a', target: '#email', error: 'Not yet.' }

const awaitedSomewhereElse = { id: 'a', target: '#email', awaits: 'email-checked' }
export const structurallyAwaiting: LekoStep = awaitedSomewhereElse

const guardedSomewhereElse = { ...awaitedSomewhereElse, validate: () => true }
// @ts-expect-error — a guard beside a signal is refused through a variable too.
export const structurallyGuardedAwaiting: LekoStep = guardedSomewhereElse

const pointedSomewhereElse = { id: 'a', target: '#email' }
export const structurallyPointed: LekoStep = pointedSomewhereElse

const wordedSomewhereElse = { ...pointedSomewhereElse, error: 'Not yet.' }
// @ts-expect-error — and so are words with no guard.
export const structurallyUnguarded: LekoStep = wordedSomewhereElse

// `target` is what tells the two members apart, so a host that has one can
// read the guard off it.
export const narrowed = (step: LekoStep): void => {
  if (step.target !== undefined) {
    assertType<Equal<typeof step.validate, LekoTargetedStep['validate']>>()
    if (step.validate) {
      assertType<Equal<typeof step, LekoGuardedStep>>()
      assertType<Equal<typeof step.awaits, undefined>>()
    }
  } else {
    assertType<Equal<typeof step.validate, undefined>>()
  }
}
