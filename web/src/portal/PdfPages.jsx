import { useEffect, useRef, useState } from 'react'

// Shows a PDF's pages as pictures, as wide as the space there is. Phones can't show a PDF inside a page by themselves.
// The library that draws them is big, so it's only loaded here. "legacy" is the one for older phones too.
let library
const pdfjs = () =>
  (library ??= Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.mjs?worker')]).then(
    ([lib, { default: Worker }]) => {
      lib.GlobalWorkerOptions.workerPort = new Worker()
      return lib
    },
    (err) => {
      library = null // so the next try loads it again
      throw err
    },
  ))

export default function PdfPages({ blob, label }) {
  const box = useRef(null)
  const [state, setState] = useState('loading') // loading | done | failed
  useEffect(() => {
    let gone = false
    let task
    async function draw() {
      const lib = await pdfjs()
      const data = await blob.arrayBuffer()
      if (gone) return
      task = lib.getDocument({ data })
      const pdf = await task.promise
      const pages = []
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i)
        if (gone) return
        // Sharp enough to zoom in a little.
        const width = box.current.clientWidth * Math.min(3, Math.max(2, devicePixelRatio))
        const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width })
        const canvas = document.createElement('canvas')
        canvas.width = Math.floor(viewport.width)
        canvas.height = Math.floor(viewport.height)
        canvas.className = 'block w-full border-b border-black/10 last:border-0'
        await page.render({ canvas, viewport }).promise
        pages.push(canvas)
      }
      if (gone) return
      box.current.replaceChildren(...pages)
      setState('done')
    }
    draw().catch(() => !gone && setState('failed'))
    return () => {
      gone = true
      task?.destroy()
    }
  }, [blob])
  return (
    <>
      {state !== 'done' && <p className="px-4 py-16 text-center text-muted">{state === 'failed' ? 'We couldn’t show it here. Download it to see it.' : 'Loading the invoice…'}</p>}
      <div ref={box} role="img" aria-label={label} className={state === 'done' ? 'bg-white' : ''} />
    </>
  )
}
