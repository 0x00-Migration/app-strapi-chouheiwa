// save_entry: create or update a collection-type draft through the Content
// Manager, optionally publish it, and optionally upload a cover image from
// base64 through the same-origin upload API. No local file paths are accepted.

import {
  ActionError,
  adminFetch,
  assertCollection,
  assertDocumentId,
  contentTypePath,
  isPlainObject,
  requireSession,
  resultOf,
  throwIfAborted,
} from './strapi.js'

const DATA_KEY = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/
const FORBIDDEN_KEYS = new Set(['constructor', 'prototype', '__proto__'])
const RESERVED_KEYS = new Set([
  'id', 'documentId', 'createdAt', 'updatedAt', 'publishedAt',
  'createdBy', 'updatedBy', 'locale', 'localizations', 'status',
])
const MAX_DATA_KEYS = 50
const MAX_STRING_VALUE = 100_000
const MAX_DATA_BYTES = 256 * 1024
const MAX_ARRAY_ITEMS = 100

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_BASE64_CHARS = 7_000_000
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/
const IMAGE_NAME = /^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,195}\.(png|jpe?g|gif|webp)$/i
const EXTENSION_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }

const detectMime = (bytes) => {
  const starts = (...prefix) => prefix.every((byte, index) => bytes[index] === byte)
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (starts(0x47, 0x49, 0x46, 0x38)) return 'image/gif'
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return 'image/webp'
  }
  return null
}

const decodeCover = (cover) => {
  if (!isPlainObject(cover)) throw new ActionError('invalid_input', 'cover must be an object {name, dataBase64}.')
  const { name, dataBase64 } = cover
  if (typeof name !== 'string' || !IMAGE_NAME.test(name) || name.includes('..')) {
    throw new ActionError('invalid_input', 'cover.name must be a plain image file name (png, jpg, jpeg, gif or webp), without paths.')
  }
  if (typeof dataBase64 !== 'string' || !dataBase64 || dataBase64.length > MAX_BASE64_CHARS || dataBase64.length % 4 !== 0 || !BASE64.test(dataBase64)) {
    throw new ActionError('invalid_input', 'cover.dataBase64 must be strict base64 (no data: URL prefix, no whitespace).')
  }
  let binary
  try {
    binary = window.atob(dataBase64)
  } catch {
    throw new ActionError('invalid_input', 'cover.dataBase64 is not valid base64.')
  }
  if (binary.length > MAX_IMAGE_BYTES) {
    throw new ActionError('too_large', `cover image exceeds the ${MAX_IMAGE_BYTES / (1024 * 1024)} MiB limit.`)
  }
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  const mime = detectMime(bytes)
  if (!mime) {
    throw new ActionError('invalid_input', 'cover image must be a real PNG, JPEG, GIF or WebP file (magic bytes checked).')
  }
  const extension = name.slice(name.lastIndexOf('.') + 1).toLowerCase()
  if (EXTENSION_MIME[extension] !== mime) {
    throw new ActionError('invalid_input', `cover.name extension ".${extension}" does not match the detected image type ${mime}.`)
  }
  return { name, bytes, mime }
}

const validateDataValue = (value, key, depth) => {
  if (value === null) return null
  const type = typeof value
  if (type === 'string') {
    if (value.length > MAX_STRING_VALUE) throw new ActionError('invalid_input', `data.${key} exceeds ${MAX_STRING_VALUE} characters.`)
    return value
  }
  if (type === 'number') {
    if (!Number.isFinite(value)) throw new ActionError('invalid_input', `data.${key} must be a finite number.`)
    return value
  }
  if (type === 'boolean') return value
  if (Array.isArray(value) && depth === 0) {
    if (value.length > MAX_ARRAY_ITEMS) throw new ActionError('invalid_input', `data.${key} exceeds ${MAX_ARRAY_ITEMS} items.`)
    return value.map((item) => validateDataValue(item, key, 1))
  }
  throw new ActionError('invalid_input', `data.${key} must be a string, number, boolean, null or a flat array of those; nested objects are not supported.`)
}

const validateData = (data) => {
  if (!isPlainObject(data)) throw new ActionError('invalid_input', 'data must be an object of field values.')
  const keys = Object.keys(data)
  if (keys.length > MAX_DATA_KEYS) throw new ActionError('invalid_input', `data has more than ${MAX_DATA_KEYS} keys.`)
  const cleaned = {}
  for (const key of keys) {
    if (!DATA_KEY.test(key) || FORBIDDEN_KEYS.has(key) || RESERVED_KEYS.has(key)) {
      throw new ActionError('invalid_input', `data key "${key}" is not a writable field name.`)
    }
    cleaned[key] = validateDataValue(data[key], key, 0)
  }
  if (JSON.stringify(cleaned).length > MAX_DATA_BYTES) {
    throw new ActionError('too_large', `data exceeds ${MAX_DATA_BYTES / 1024} KiB.`)
  }
  return cleaned
}

const validate = (args) => {
  if (!isPlainObject(args)) throw new ActionError('invalid_input', 'Arguments must be an object.')
  const collection = assertCollection(args.collection)
  const documentId = args.documentId !== undefined ? assertDocumentId(args.documentId) : undefined
  const data = validateData(args.data)
  if (args.publish !== undefined && typeof args.publish !== 'boolean') {
    throw new ActionError('invalid_input', 'publish must be a boolean.')
  }
  const cover = args.cover !== undefined ? decodeCover(args.cover) : undefined
  return { collection, documentId, data, publish: args.publish === true, cover }
}

// The Content Manager list answers with the schemas the session may see, so a
// missing type surfaces as not_found and unknown data keys are rejected before
// any write.
const findSchema = async (collection, signal) => {
  const body = await adminFetch('/content-manager/content-types', { signal })
  const types = Array.isArray(body?.data) ? body.data : []
  const schema = types.find((type) => type?.uid === collection)
  if (!schema) throw new ActionError('not_found', `Collection type ${collection} does not exist or is not visible to this session.`)
  if (schema.kind !== 'collectionType') throw new ActionError('invalid_input', `${collection} is not a collection type.`)
  return schema
}

const assertDataKeys = (schema, data) => {
  const attributes = isPlainObject(schema.attributes) ? schema.attributes : {}
  for (const key of Object.keys(data)) {
    if (!Object.prototype.hasOwnProperty.call(attributes, key)) {
      throw new ActionError('invalid_input', `data key "${key}" is not a field of ${schema.uid}.`)
    }
  }
}

const uploadCover = async (cover, call) => {
  call.progress(0.1, `Uploading cover image ${cover.name}`)
  const form = new FormData()
  form.append('files', new Blob([cover.bytes], { type: cover.mime }), cover.name)
  form.append('fileInfo', JSON.stringify({ name: cover.name }))
  const uploaded = await adminFetch('/upload', { method: 'POST', formData: form, signal: call.signal })
  const file = Array.isArray(uploaded) ? uploaded[0] : uploaded
  if (!file || !Number.isInteger(file.id)) {
    throw new ActionError('failed', 'The upload API did not return a file id.')
  }
  return { id: file.id, name: file.name, url: file.url, mime: file.mime, size: file.size }
}

const hasPublishedVersion = async (collection, documentId, signal) => {
  try {
    const body = await adminFetch(`${contentTypePath(collection)}/${documentId}?status=published`, { signal })
    return Boolean(body?.data?.documentId && body?.data?.publishedAt)
  } catch (error) {
    if (error.code === 'not_found') return false
    throw error
  }
}

export async function saveEntry(args, call) {
  try {
    const input = validate(args)
    throwIfAborted(call.signal)
    await requireSession(call.signal)

    call.progress(0.05, 'Checking the collection schema')
    const schema = await findSchema(input.collection, call.signal)
    assertDataKeys(schema, input.data)
    const draftAndPublish = schema.options?.draftAndPublish !== false

    const data = { ...input.data }
    let cover
    if (input.cover) {
      const attribute = schema.attributes?.cover
      if (!attribute || attribute.type !== 'media') {
        throw new ActionError('invalid_input', `${input.collection} has no media field named "cover".`)
      }
      cover = await uploadCover(input.cover, call)
      data.cover = attribute.multiple === true ? [cover.id] : cover.id
    }

    // Create, update and publish answers are {data: document, meta}.
    let document
    if (input.documentId === undefined) {
      call.progress(0.4, 'Creating draft entry')
      document = (await adminFetch(contentTypePath(input.collection), { method: 'POST', body: data, signal: call.signal }))?.data
    } else {
      call.progress(0.4, 'Updating draft entry')
      document = (await adminFetch(`${contentTypePath(input.collection)}/${input.documentId}`, {
        method: 'PUT',
        body: data,
        signal: call.signal,
      }))?.data
    }
    const documentId = document?.documentId
    if (typeof documentId !== 'string' || !documentId) {
      throw new ActionError('failed', 'The Content Manager did not return a documentId.')
    }

    let published = false
    if (input.publish) {
      if (!draftAndPublish) throw new ActionError('invalid_input', `${input.collection} has draft & publish disabled; it cannot be published.`)
      call.progress(0.7, 'Publishing entry')
      const publishedDocument = (await adminFetch(`${contentTypePath(input.collection)}/${documentId}/actions/publish`, {
        method: 'POST',
        signal: call.signal,
      }))?.data
      published = Boolean(publishedDocument?.publishedAt)
      if (!published) throw new ActionError('failed', 'The publish action did not return a published version.')
      document = publishedDocument
    } else {
      published = draftAndPublish ? await hasPublishedVersion(input.collection, documentId, call.signal) : true
    }

    call.progress(0.95, 'Entry saved')
    const title = typeof document?.title === 'string' ? document.title : (typeof data.title === 'string' ? data.title : null)
    return {
      ok: true,
      output: {
        collection: input.collection,
        documentId,
        title,
        status: input.publish ? 'published' : 'draft',
        published,
        ...(cover && { cover }),
      },
    }
  } catch (error) {
    return resultOf(error)
  }
}