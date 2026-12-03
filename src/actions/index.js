// Registration entry for the Strapi DopameOS product actions. The admin entry
// script imports this module from the package's admin assets at page load and
// calls registerStrapiActions(); names must match acde.config.jsonc exactly.

import { actions } from 'acde:actions'
import { createCollectionType } from './create-collection-type.js'
import { saveEntry } from './save-entry.js'
import { getCollectionEntries } from './get-collection-entries.js'

const HANDLERS = [
  ['create_collection_type', createCollectionType],
  ['save_entry', saveEntry],
  ['get_collection_entries', getCollectionEntries],
]

export function registerStrapiActions() {
  for (const [name, handler] of HANDLERS) actions.handle(name, handler)
}