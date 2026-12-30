import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

export default function CopyButton({ text, children = 'Copy' }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard can be blocked; the text is still visible to copy by hand.
    }
  }
  return (
    <button type="button" onClick={copy} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-surface-2 px-3 text-sm font-medium text-fg transition hover:bg-line">
      {copied ? <Check className="size-4 text-emerald-400" /> : <Copy className="size-4" />}
      {copied ? 'Copied' : children}
    </button>
  )
}
