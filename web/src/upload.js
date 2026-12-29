import { MAX_COVER } from '../../api/src/limits.js'

// Sends a file straight to storage, reporting how far it is (0 to 1).
export function put({ url, headers }, file, onProgress) {
  return new Promise((resolve, reject) => {
    const failed = () => reject(new Error('Upload failed. Check your connection and try again.'))
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onload = () => (xhr.status < 300 ? resolve() : failed())
    xhr.onerror = failed
    xhr.send(file)
  })
}

const WIDTH = 1920 // HD
const HEIGHT = 8600 // iPhones can't draw anything much bigger
// A picture as a JPG small enough to load quickly. A screenshot of a whole page can be very long.
async function shrink(file) {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error('That picture couldn’t be opened. Use a JPG, PNG or WebP.')
  })
  const scale = Math.min(1, WIDTH / picture.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(picture.width * scale)
  canvas.height = Math.min(Math.round(picture.height * scale), HEIGHT)
  const pen = canvas.getContext('2d')
  pen.fillStyle = '#fff' // behind see-through pictures
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.drawImage(picture, 0, 0, canvas.width, picture.height * scale)
  picture.close()
  const save = (quality) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('That picture couldn’t be opened.'))), 'image/jpeg', quality))
  const small = await save(0.85)
  return small.size > MAX_COVER ? save(0.6) : small
}

// Uploads a picture of a website. `start` asks the API for a link; returns the new file's id.
export async function uploadPicture(file, start) {
  const small = await shrink(file)
  const { file: saved, upload } = await start({ name: 'page.jpg', size: small.size })
  await put(upload, small, () => {})
  return saved.id
}
