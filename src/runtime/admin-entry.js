// React temporarily assigns window.event while dispatching native events.
// libacde exposes a configurable getter without a setter; retain its current
// value while allowing those assignments, before any Admin code executes.
const eventDescriptor = Object.getOwnPropertyDescriptor(window, 'event')
if (eventDescriptor?.configurable && !eventDescriptor.set && !eventDescriptor.writable) {
  Object.defineProperty(window, 'event', {
    value: window.event,
    writable: true,
    configurable: true,
    enumerable: eventDescriptor.enumerable,
  })
}

// acdev 0.1.3 follows the backend's / -> /admin HTTP redirect while retaining
// location.pathname === '/'. Normalize that entry before React Router mounts.
if (window.location.pathname === '/') {
  window.history.replaceState(null, '', '/admin' + window.location.search + window.location.hash)
}

// Strapi's sidebar navigations (Settings, Content-Type Builder, ...) wrap their
// links in an inline `min-width: 100%; display: table` box. The webview resolves
// that table's intrinsic size to 0x0, collapsing every link/button so they are
// reported hidden and refuse click/keyboard activation even though their
// semantics (text, href, tabindex) are correct. Rendering the wrapper as a block
// lets normal flow size the items. The rule is scoped to nav landmarks and this
// exact inline pattern, and is present before the Admin mounts, so it neither
// masks page content nor depends on a post-mount recalc.
const settingsNavStyle = document.createElement('style')
settingsNavStyle.id = 'dopame-settings-nav'
settingsNavStyle.textContent =
  'nav div[style*="display: table"]{display:block!important;}'
document.head.appendChild(settingsNavStyle)

// Some Strapi modals (e.g. the Content-Type Builder field picker) render a visible
// heading but never wire it as the Radix DialogTitle, so the content's
// aria-labelledby / aria-describedby reference ids that do not exist. Radix logs
// "`DialogContent` requires a `DialogTitle`" (error) plus a missing-Description
// warning, and assistive tech gets no accessible name. Connect the dialog's real
// heading to the referenced id so it is genuinely labelled; fall back to a
// visually-hidden title when there is no heading. Scoped to dialog landmarks.
const dialogA11yStyle = document.createElement('style')
dialogA11yStyle.id = 'dopame-dialog-a11y'
dialogA11yStyle.textContent =
  '.dopame-vh{position:absolute!important;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0;}'
document.head.appendChild(dialogA11yStyle)

const fixDialogReference = (dialog, attribute) => {
  const id = dialog.getAttribute(attribute)
  if (!id || document.getElementById(id)) return
  const heading = dialog.querySelector('h1,h2,h3,h4,h5,h6,[role="heading"]')
  if (attribute === 'aria-labelledby') {
    if (heading && !heading.id) { heading.id = id; return }
    const title = document.createElement('span')
    title.id = id
    title.className = 'dopame-vh'
    title.textContent = dialog.getAttribute('aria-label') || heading?.textContent || 'Dialog'
    dialog.prepend(title)
  } else if (heading && !heading.id && dialog.getAttribute('aria-labelledby') !== id) {
    heading.id = id
  } else {
    // No description node exists; a dangling aria-describedby only confuses
    // assistive tech, so drop the broken reference.
    dialog.removeAttribute(attribute)
  }
}

const wireDialog = (dialog) => {
  fixDialogReference(dialog, 'aria-labelledby')
  fixDialogReference(dialog, 'aria-describedby')
}

const dialogSelector = '[role="dialog"],[role="alertdialog"]'
const wireInsertedNode = (node) => {
  if (!node || (node.nodeType !== 1 && node.nodeType !== 11)) return
  if (node.nodeType === 1 && node.matches(dialogSelector)) wireDialog(node)
  for (const dialog of node.querySelectorAll(dialogSelector)) wireDialog(dialog)
}

// Radix checks for the title in a passive effect that React flushes synchronously
// on the opening click, before a MutationObserver microtask can run. Wiring the
// heading during the DOM insertion itself (commit phase) labels the dialog before
// that check, so the accessible name exists and the error never fires.
for (const method of ['appendChild', 'insertBefore', 'replaceChild']) {
  const original = Node.prototype[method]
  Node.prototype[method] = function (node, ...rest) {
    const result = original.call(this, node, ...rest)
    wireInsertedNode(node)
    return result
  }
}

const fixDialogs = () => {
  for (const dialog of document.querySelectorAll(dialogSelector)) wireDialog(dialog)
}
const dialogObserver = new MutationObserver(fixDialogs)
dialogObserver.observe(document.documentElement, {
  subtree: true, attributes: true,
  attributeFilter: ['role', 'aria-labelledby', 'aria-describedby'],
})

// DopameOS product actions: register the handlers declared in acde.config.jsonc
// as soon as the document loads, so calls the runtime holds for a handler (10 s)
// are picked up even before the Admin SPA mounts. The module is staged into the
// admin assets beside this entry script; a missing module or declaration must
// not break the Admin, and an unregistered action honestly answers no_handler.
import('/admin/dopame-actions/index.js')
  .then((module) => module.registerStrapiActions())
  .catch((error) => {
    console.error('[dopame] action handlers not registered:', error?.message ?? error)
  })
