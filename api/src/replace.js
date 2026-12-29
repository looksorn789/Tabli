import { rename } from 'node:fs/promises'

// Puts a finished file in another's place. Windows refuses for a moment while something is reading the old one, as
// when several uploads arrive together, so this tries again. Only used on your computer.
export async function replaceFile(from, to, tries = 20) {
  try {
    await rename(from, to)
  } catch (err) {
    if (!['EPERM', 'EACCES', 'EBUSY'].includes(err.code) || tries <= 1) throw err
    await new Promise((r) => setTimeout(r, 10 + Math.random() * 20))
    return replaceFile(from, to, tries - 1)
  }
}
