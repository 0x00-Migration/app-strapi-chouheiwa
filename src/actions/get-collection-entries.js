// get_collection_entries: read-only listing of a collection type's entries.
// Defaults to published versions only, so drafts never leak on the default
// path; drafts require an explicit status: "draft".

import {
  ActionError,
  adminFetch,
  assertCollection,
  contentTypePath,
  isPlainObject,
  requireSession,
  resultOf,
  throwIfAborted,
} from './strapi.js'

const MAX_PAGE = 10_000
const MAX_PAGE_SIZE = 100

const validate = (args) => {
  if (!isPlainObject(args)) throw new ActionError('invalid_input', 'Arguments must be an object.')
  const collection = assertCollection(args.collection)
  const status = args.status === undefined ? 'published' : args.status
  if (status !== 'published' && status !== 'draft') {
    throw new ActionError('invalid_input', 'status must be "published" (default) or "draft".')
  }
  const page = args.page === undefined ? 1 : args.page
  const pageSize = args.pageSize === undefined ? 10 : args.pageSize
  if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) {
    throw new ActionError('invalid_input', `page must be an integer between 1 and ${MAX_PAGE}.`)
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    throw new ActionError('invalid_input', `pageSize must be an integer between 1 and ${MAX_PAGE_SIZE}.`)
  }
  return { collection, status, page, pageSize }
}

const itemOf = (document) => ({
  documentId: typeof document?.documentId === 'string' ? document.documentId : null,
  title: typeof document?.title === 'string' ? document.title : null,
  status: typeof document?.status === 'string' ? document.status : null,
  publishedAt: document?.publishedAt ?? null,
  createdAt: document?.createdAt ?? null,
  updatedAt: document?.updatedAt ?? null,
})

export async function getCollectionEntries(args, call) {
  try {
    const input = validate(args)
    throwIfAborted(call.signal)
    await requireSession(call.signal)

    call.progress(0.3, `Listing ${input.status} entries of ${input.collection}`)
    const query = new URLSearchParams({
      status: input.status,
      page: String(input.page),
      pageSize: String(input.pageSize),
      sort: 'createdAt:DESC',
    })
    const body = await adminFetch(`${contentTypePath(input.collection)}?${query}`, { signal: call.signal })
    const results = Array.isArray(body?.results) ? body.results : []
    const pagination = isPlainObject(body?.pagination) ? body.pagination : {}
    call.progress(0.9, 'Entries listed')
    return {
      ok: true,
      output: {
        collection: input.collection,
        status: input.status,
        items: results.map(itemOf),
        total: Number.isInteger(pagination.total) ? pagination.total : results.length,
        page: Number.isInteger(pagination.page) ? pagination.page : input.page,
        pageSize: Number.isInteger(pagination.pageSize) ? pagination.pageSize : input.pageSize,
        pageCount: Number.isInteger(pagination.pageCount) ? pagination.pageCount : 1,
      },
    }
  } catch (error) {
    return resultOf(error)
  }
}