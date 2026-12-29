import { UserError } from './errors.js'
import { readDoc, writeDoc } from './settings.js'

// Your own sections on the Leads page, in order: [{ id: 's-1a2b3c4d', name: 'San Diego' }].
// A lead is in one when its `sectionId` is that id. They're only for the admin, so they're stored apart from the
// website's settings, which anyone can read.

export const SECTION_ID = /^s-[a-z0-9]{4,32}$/
const MAX = 50

export const getSections = async () => (await readDoc('sections')) ?? []

// Saves the whole list: that adds, renames, reorders and deletes. Leads in a deleted section stay in All leads.
export async function saveSections(list) {
  if (!Array.isArray(list)) throw new UserError(400, 'Invalid sections.')
  if (list.length > MAX) throw new UserError(400, `You can have up to ${MAX} sections.`)
  const sections = list.map((s) => ({ id: s?.id, name: typeof s?.name === 'string' ? s.name.trim().replace(/\s+/g, ' ') : '' }))
  if (sections.some((s) => typeof s.id !== 'string' || !SECTION_ID.test(s.id))) throw new UserError(400, 'Invalid sections.')
  if (sections.some((s) => !s.name || s.name.length > 40)) throw new UserError(400, 'Give the section a name (up to 40 characters).')
  if (new Set(sections.map((s) => s.id)).size !== sections.length || new Set(sections.map((s) => s.name.toLowerCase())).size !== sections.length) {
    throw new UserError(400, 'You already have a section with that name.')
  }
  await writeDoc('sections', sections)
  return sections
}
