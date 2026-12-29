// What customers can upload. The website imports this file too, so both always agree.
export const MAX_FILE = 25 * 1024 * 1024
export const MAX_FILES = 10 // on one message
export const MAX_TOTAL = 500 * 1024 * 1024 // for one customer

// Web pages and programs are left out on purpose.
export const FILE_TYPES = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic', svg: 'image/svg+xml',
  pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  mp4: 'video/mp4', mov: 'video/quicktime',
}
export const typeOf = (name) => {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase()
  return ext && Object.hasOwn(FILE_TYPES, ext) ? FILE_TYPES[ext] : null
}
export const fileSize = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

export const MAX_CHAT = 2000 // characters in one chat message
