// create_collection_type: build a collection type through the Content-Type
// Builder API, then wait for the automatic Strapi restart to complete.

import {
  ActionError,
  adminFetch,
  delay,
  isPlainObject,
  requireSession,
  resultOf,
  throwIfAborted,
} from './strapi.js'

const FIELD_TYPES = new Set(['text', 'richtext', 'media'])
const FIELD_NAME = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/
const KEBAB_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const RESERVED_FIELDS = new Set([
  'id', 'documentId', 'createdAt', 'updatedAt', 'publishedAt',
  'createdBy', 'updatedBy', 'locale', 'localizations',
])
const MAX_FIELDS = 50
const RESTART_TIMEOUT_MS = 180_000
const POLL_MS = 2_000

const slugify = (displayName) =>
  displayName
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')

const validate = (args) => {
  if (!isPlainObject(args)) throw new ActionError('invalid_input', 'Arguments must be an object.')
  const { displayName, singularName, pluralName, fields } = args
  if (typeof displayName !== 'string' || !displayName.trim() || displayName.trim().length > 100) {
    throw new ActionError('invalid_input', 'displayName must be a non-empty string of at most 100 characters.')
  }
  if (!Array.isArray(fields) || fields.length < 1 || fields.length > MAX_FIELDS) {
    throw new ActionError('invalid_input', `fields must be an array of 1-${MAX_FIELDS} field definitions.`)
  }
  const seen = new Set()
  const validatedFields = fields.map((field, index) => {
    if (!isPlainObject(field)) throw new ActionError('invalid_input', `fields[${index}] must be an object.`)
    const { name, type, required, multiple } = field
    if (typeof name !== 'string' || !FIELD_NAME.test(name) || RESERVED_FIELDS.has(name)) {
      throw new ActionError('invalid_input', `fields[${index}].name must be a letter-led identifier (letters, digits, _) and not a reserved Strapi field.`)
    }
    if (seen.has(name)) throw new ActionError('invalid_input', `fields[${index}].name "${name}" is duplicated.`)
    seen.add(name)
    if (!FIELD_TYPES.has(type)) {
      throw new ActionError('invalid_input', `fields[${index}].type must be one of text, richtext, media.`)
    }
    if (required !== undefined && typeof required !== 'boolean') {
      throw new ActionError('invalid_input', `fields[${index}].required must be a boolean.`)
    }
    if (multiple !== undefined) {
      if (type !== 'media' || typeof multiple !== 'boolean') {
        throw new ActionError('invalid_input', `fields[${index}].multiple is a boolean only valid on media fields.`)
      }
    }
    return { name, type, required: required === true, multiple: multiple === true }
  })
  const singular = singularName !== undefined ? singularName : slugify(displayName.trim())
  const plural = pluralName !== undefined ? pluralName : `${singular}s`
  for (const [label, value] of [['singularName', singular], ['pluralName', plural]]) {
    if (typeof value !== 'string' || !KEBAB_NAME.test(value) || value.length > 64) {
      throw new ActionError('invalid_input', `${label} must be kebab-case (a-z, digits, single hyphens, letter-led, at most 64 characters); pass it explicitly when displayName cannot derive it.`)
    }
  }
  if (singular === plural) {
    throw new ActionError('invalid_input', 'singularName and pluralName must differ.')
  }
  return { displayName: displayName.trim(), singularName: singular, pluralName: plural, fields: validatedFields }
}

const attributeFor = (field) => {
  if (field.type === 'text') return { type: 'string', required: field.required }
  if (field.type === 'richtext') return { type: 'richtext', required: field.required }
  return { type: 'media', multiple: field.multiple, allowedTypes: ['images'], required: field.required }
}

const listContentTypes = async (signal) => {
  const body = await adminFetch('/content-type-builder/content-types', { signal })
  return Array.isArray(body?.data) ? body.data : []
}

// The new UID only appears in the builder list once the reloaded process has
// registered the schema, so its presence is the restart-completion signal.
const waitForRestart = async (uid, call, startedAt) => {
  for (;;) {
    throwIfAborted(call.signal)
    const elapsed = Date.now() - startedAt
    if (elapsed >= RESTART_TIMEOUT_MS) {
      throw new ActionError(
        'restart_timeout',
        `Strapi did not finish restarting within ${RESTART_TIMEOUT_MS / 1000}s after creating ${uid}. The schema was saved; verify the model in the admin panel before using it.`,
      )
    }
    const share = Math.min(0.9, 0.3 + (0.6 * elapsed) / RESTART_TIMEOUT_MS)
    call.progress(share, `Waiting for Strapi to restart (${Math.round(elapsed / 1000)}s)`)
    try {
      const types = await listContentTypes(call.signal)
      if (types.some((type) => type?.uid === uid)) return
    } catch (error) {
      if (['auth_required', 'permission_denied', 'cancelled'].includes(error.code)) throw error
      // Network failures and 5xx are expected while the process restarts.
    }
    await delay(POLL_MS, call.signal)
  }
}

export async function createCollectionType(args, call) {
  const startedAt = Date.now()
  try {
    const input = validate(args)
    throwIfAborted(call.signal)
    await requireSession(call.signal)

    call.progress(0.05, 'Checking existing content types')
    const uid = `api::${input.singularName}.${input.singularName}`
    const existing = await listContentTypes(call.signal)
    if (existing.some((type) => type?.uid === uid)) {
      throw new ActionError('already_exists', `Content type ${uid} already exists.`)
    }

    call.progress(0.15, `Creating collection type ${input.displayName}`)
    const attributes = Object.fromEntries(input.fields.map((field) => [field.name, attributeFor(field)]))
    let createdUid = uid
    try {
      const created = await adminFetch('/content-type-builder/content-types', {
        method: 'POST',
        signal: call.signal,
        body: {
          contentType: {
            displayName: input.displayName,
            singularName: input.singularName,
            pluralName: input.pluralName,
            kind: 'collectionType',
            draftAndPublish: true,
            attributes,
          },
          components: [],
        },
      })
      if (typeof created?.data?.uid === 'string') createdUid = created.data.uid
    } catch (error) {
      if (error.code !== 'backend_unavailable') throw error
      // The restart can cut the answer after the schema was written. Only
      // continue when the model is actually listed; never report a guess.
      call.progress(0.25, 'Creation answer lost; checking whether the model was saved')
      let listed = false
      try {
        listed = (await listContentTypes(call.signal)).some((type) => type?.uid === uid)
      } catch {
        // Still restarting; the wait loop below keeps polling.
      }
      if (!listed) throw error
    }

    await waitForRestart(createdUid, call, startedAt)
    call.progress(0.95, 'Strapi restarted; model is available')
    return {
      ok: true,
      output: {
        uid: createdUid,
        displayName: input.displayName,
        singularName: input.singularName,
        pluralName: input.pluralName,
        draftAndPublish: true,
        fields: input.fields,
        restarted: true,
      },
    }
  } catch (error) {
    return resultOf(error)
  }
}