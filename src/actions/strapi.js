// Shared helpers for the Strapi DopameOS action handlers.
// Requests reuse the logged-in admin session (the localStorage jwtToken or the
// auth cookie the Admin panel itself uses) and stay on the page's own origin.
// Nothing here elevates permissions, fabricates a login or touches the database.

const TOKEN_KEY = 'jwtToken'
const MAX_MESSAGE = 300

export class ActionError extends Error {
  constructor(code, message, status) {
    super(message)
    this.code = code
    this.status = status
  }
}

const clean = (message) =>
  String(message).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, MAX_MESSAGE)

export const fail = (code, message) => ({ error: { code, message: clean(message) } })

export const resultOf = (error) =>
  error instanceof ActionError
    ? fail(error.code, error.message)
    : fail('failed', error instanceof Error ? error.message : String(error))

export const isPlainObject = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const throwIfAborted = (signal) => {
  if (signal?.aborted) throw new ActionError('cancelled', 'The action was cancelled.')
}

export const delay = (ms, signal) =>
  new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer)
      reject(new ActionError('cancelled', 'The action was cancelled.'))
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    if (signal?.aborted) return onAbort()
    signal?.addEventListener('abort', onAbort, { once: true })
  })

const readToken = () => {
  try {
    const stored = window.localStorage.getItem(TOKEN_KEY)
    if (stored) {
      const token = JSON.parse(stored)
      if (typeof token === 'string' && token) return token
    }
  } catch {
    // Unreadable storage falls through to the cookie, like the Admin client.
  }
  try {
    const match = document.cookie.match(/(?:^|;\s*)jwtToken=([^;]*)/)
    if (match) {
      const token = decodeURIComponent(match[1])
      if (token) return token
    }
  } catch {
    // No cookie access: treated as logged out below.
  }
  return null
}

const codeForStatus = (status) => {
  if (status === 401) return 'auth_required'
  if (status === 403) return 'permission_denied'
  if (status === 404) return 'not_found'
  if (status === 413) return 'too_large'
  if (status === 400 || status === 422) return 'invalid_input'
  return 'failed'
}

const messageForStatus = (status, body) => {
  const given = isPlainObject(body?.error) ? body.error.message : body?.message
  if (typeof given === 'string' && given) return given
  if (status === 401) return 'The admin session is missing or expired; log in to the Strapi admin panel first.'
  if (status === 403) return 'The logged-in admin is not allowed to perform this operation.'
  if (status === 404) return 'The requested Strapi resource was not found.'
  return `Strapi returned HTTP ${status}.`
}

// Same-origin admin API call. `formData` is sent as multipart (the browser sets
// the boundary); `body` is sent as JSON. Throws ActionError with a stable code.
export async function adminFetch(path, { method = 'GET', body, formData, signal } = {}) {
  const token = readToken()
  if (!token) {
    throw new ActionError('auth_required', 'No logged-in Strapi admin session; log in to the admin panel first.')
  }
  const headers = { Accept: 'application/json', Authorization: `Bearer ${token}` }
  let payload
  if (formData !== undefined) {
    payload = formData
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  let response
  try {
    response = await fetch(`${window.location.origin}${path}`, {
      method,
      headers,
      body: payload,
      credentials: 'include',
      signal,
    })
  } catch {
    throwIfAborted(signal)
    throw new ActionError('backend_unavailable', 'The Strapi backend could not be reached; it may be restarting.')
  }
  let parsed = null
  try {
    parsed = await response.json()
  } catch {
    // Non-JSON body (proxy error page, empty answer): keep null.
  }
  if (!response.ok) {
    throw new ActionError(codeForStatus(response.status), messageForStatus(response.status, parsed), response.status)
  }
  return parsed
}

// Verifies the current session before any mutation or read. 401 -> auth_required,
// 403 -> permission_denied; both are surfaced verbatim to the caller.
export async function requireSession(signal) {
  await adminFetch('/admin/users/me', { signal })
}

export const COLLECTION_UID = /^api::[a-z][a-z0-9]*(?:-[a-z0-9]+)*\.[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
export const DOCUMENT_ID = /^[A-Za-z0-9]{1,64}$/

export const assertCollection = (value) => {
  if (typeof value !== 'string' || !COLLECTION_UID.test(value)) {
    throw new ActionError('invalid_input', 'collection must be a collection-type UID like api::article.article.')
  }
  return value
}

export const assertDocumentId = (value) => {
  if (typeof value !== 'string' || !DOCUMENT_ID.test(value)) {
    throw new ActionError('invalid_input', 'documentId must be 1-64 letters or digits.')
  }
  return value
}

export const contentTypePath = (uid) => `/content-manager/collection-types/${encodeURIComponent(uid)}`