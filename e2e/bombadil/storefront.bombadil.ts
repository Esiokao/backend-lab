// Zero-token autonomous UI property-based fuzzing specification (Antithesis Bombadil).
//
// Role in our testing architecture:
// - Runs off-peak in Nightly alongside bounded LLM Agentic E2E (@e2e-dev/web).
// - Bombadil explores arbitrary click/input/navigation sequences at 0 LLM cost,
//   checking universal runtime health and domain UI invariants at every state.
// - Every exported property below is grounded in an explicit frontend contract.

import { always, eventually, now } from '@antithesishq/bombadil'
import { extract } from '@antithesishq/bombadil/browser'

// Re-export built-in browser defaults:
// - Properties: noHttpErrorCodes, noUncaughtExceptions,
//               noUnhandledPromiseRejections, noConsoleErrors
// - Actions:    defaultActions (clicks, inputs, scroll, navigation, wait)
export * from '@antithesishq/bombadil/browser/defaults'

// --- State Extractors (purely observational, JSON-serializable) ---------

const pageTitle = extract((state) => state.document.title ?? '')

const appRootTextLength = extract((state) => {
  const root = state.document.getElementById('app')
  return (root?.innerText ?? '').trim().length
})

const hasBrokenFormattingToken = extract((state) => {
  const text = state.document.body?.innerText ?? ''
  // Match unmistakable JS coercion leaks ($NaN, [object Object]), avoiding
  // false positives if Bombadil types "undefined" into a search box.
  return /\$NaN\b|\[object Object\]/.test(text)
})

const hasNegativePriceDisplay = extract((state) => {
  const text = state.document.body?.innerText ?? ''
  return /-\$\d|\$-\d/.test(text)
})

const cartBadgeText = extract((state) => {
  const badge = state.document.querySelector('.cart-count-badge')
  return badge ? (badge.textContent ?? '').trim() : null
})

const hasBusyRegion = extract(
  (state) => state.document.querySelector('[aria-busy="true"]') !== null
)

const openHeaderPopoversCount = extract((state) => {
  const accountMenu = state.document.querySelector(
    '.user-menu[role="menu"][aria-label="Account menu"]'
  )
  const notificationPanel = state.document.querySelector(
    '.notification-panel, [aria-label="Notifications"][role="dialog"]'
  )
  return (accountMenu ? 1 : 0) + (notificationPanel ? 1 : 0)
})

// --- Domain UI Invariants -----------------------------------------------

// Contract (frontend/src/router/index.ts): every route sets document.title
// ("<Page> · Backend Lab"), so the tab title must never become blank.
export const documentHasNonEmptyTitle = always(
  () => pageTitle.current.trim().length > 0
)

// Contract (frontend/index.html + App.vue): <div id="app"> starts empty during
// SPA boot/reload, so Vue must mount visible content within 5s (catches real
// white-screen crashes without false-failing on the initial hydration frame).
export const appRootEventuallyMounts = always(
  now(() => appRootTextLength.current === 0).implies(
    eventually(() => appRootTextLength.current > 0).within(5, 'seconds')
  )
)

// Contract (StorefrontView.vue / CartView.vue): price formatting and labels
// must never leak "$NaN" or "[object Object]" into visible UI text.
export const noBrokenTextFormatting = always(
  () => !hasBrokenFormattingToken.current
)

// Contract (StorefrontView.vue / CartView.vue): product prices and totals are
// non-negative currency amounts; negative dollar strings must never render.
export const noNegativeVisiblePrices = always(
  () => !hasNegativePriceDisplay.current
)

// Contract (StorefrontHeader.vue): .cart-count-badge is rendered only when
// cartCount() > 0 and displays a positive integer 1..99 or "99+".
export const cartBadgeIsValidPositiveCount = always(() => {
  const raw = cartBadgeText.current
  if (raw === null) return true
  if (raw === '99+') return true
  const n = Number(raw)
  return Number.isInteger(n) && n >= 1 && n <= 99
})

// Contract (StorefrontHeader.vue usePopover): account menu and notification
// popover are mutually exclusive and must never stay open simultaneously.
export const headerPopoversAreMutuallyExclusive = always(
  () => openHeaderPopoversCount.current <= 1
)

// Contract (StorefrontView / CartView / OrdersView): any async region marked
// aria-busy="true" must eventually settle rather than hang indefinitely.
export const loadingIndicatorsEventuallyResolve = always(
  now(() => hasBusyRegion.current).implies(
    eventually(() => !hasBusyRegion.current).within(10, 'seconds')
  )
)
