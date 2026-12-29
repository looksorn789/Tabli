import { useState } from 'react'
import { GripVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { inSection } from './filters.js'

const newId = () => `s-${Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('')}`
const tool = 'grid size-6 shrink-0 place-items-center rounded-md text-muted hover:bg-line hover:text-fg'

function NameInput({ initial = '', label, onSave, onClose }) {
  const [name, setName] = useState(initial)
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    if (!name.trim() || name.trim() === initial) return onClose()
    setBusy(true)
    const ok = await onSave(name.trim())
    setBusy(false)
    if (ok) onClose()
  }
  return (
    <form onSubmit={submit}>
      <input
        autoFocus
        aria-label={label}
        placeholder="Section name"
        maxLength={40}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        onBlur={submit}
        className="h-9 w-full rounded-lg border border-accent bg-bg px-2.5 text-sm outline-none"
      />
    </form>
  )
}

// The sections you made, under Leads: drag to reorder, rename, delete, and add. `save(list)` returns true when saved.
export default function CustomSections({ sections, leads, current, onOpen, save }) {
  const [editing, setEditing] = useState(null) // a section's id, or 'new'
  const [dragged, setDragged] = useState(null)
  const [over, setOver] = useState(null)

  function move(id, to) {
    const from = sections.findIndex((s) => s.id === id)
    if (from < 0 || to < 0 || to >= sections.length || from === to) return
    const next = [...sections]
    next.splice(to, 0, ...next.splice(from, 1))
    save(next)
  }
  const count = (id) => leads.filter(inSection(id)).length

  return (
    <>
      {sections.map((s, i) =>
        editing === s.id ? (
          <li key={s.id}>
            <NameInput initial={s.name} label={`New name for ${s.name}`} onClose={() => setEditing(null)} onSave={(name) => save(sections.map((x) => (x.id === s.id ? { ...x, name } : x)))} />
          </li>
        ) : (
          <li
            key={s.id}
            onDragOver={(e) => {
              if (!dragged) return
              e.preventDefault()
              setOver(s.id)
            }}
            onDrop={(e) => {
              e.preventDefault()
              if (dragged) move(dragged, i)
            }}
            className={`flex h-9 items-center rounded-lg pr-1.5 text-sm transition ${current === s.id ? 'bg-surface-2 font-medium text-fg' : 'text-fg/65 hover:bg-surface hover:text-fg'} ${dragged === s.id ? 'opacity-40' : over === s.id && dragged ? 'ring-1 ring-accent' : ''}`}
          >
            <button
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', s.name) // Firefox won't start a drag without it
                e.dataTransfer.setDragImage(e.currentTarget.parentElement, 10, 18)
                setDragged(s.id)
              }}
              onDragEnd={() => {
                setDragged(null)
                setOver(null)
              }}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                e.preventDefault()
                move(s.id, i + (e.key === 'ArrowUp' ? -1 : 1))
              }}
              aria-label={`Move ${s.name}: drag, or press the up and down arrows`}
              className="grid h-full w-6 shrink-0 cursor-grab place-items-center text-muted hover:text-fg active:cursor-grabbing"
            >
              <GripVertical className="size-3.5" />
            </button>
            <button type="button" title={s.name} onClick={() => onOpen(s.id)} aria-current={current === s.id ? 'page' : undefined} className="h-full min-w-0 flex-1 truncate text-left">
              {s.name}
            </button>
            <button type="button" onClick={() => setEditing(s.id)} aria-label={`Rename ${s.name}`} className={tool}>
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={async () => {
                const n = count(s.id)
                if (!confirm(`Delete the section ${s.name}?${n ? ` Its ${n} lead${n === 1 ? '' : 's'} stay${n === 1 ? 's' : ''} in All leads.` : ''}`)) return
                if ((await save(sections.filter((x) => x.id !== s.id))) && current === s.id) onOpen('all')
              }}
              aria-label={`Delete ${s.name}`}
              className={`${tool} hover:text-red-400`}
            >
              <Trash2 className="size-3.5" />
            </button>
            <span className="ml-1 min-w-6 rounded-full bg-surface-2 px-2 py-0.5 text-center text-xs font-semibold text-muted tabular-nums">{count(s.id)}</span>
          </li>
        ),
      )}
      <li className="mt-1">
        {editing === 'new' ? (
          <NameInput
            label="New section"
            onClose={() => setEditing(null)}
            onSave={async (name) => {
              const id = newId()
              if (!(await save([...sections, { id, name }]))) return false
              onOpen(id)
              return true
            }}
          />
        ) : (
          <button type="button" onClick={() => setEditing('new')} className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-fg/25 text-sm font-medium text-fg/80 transition hover:border-accent hover:text-fg">
            <Plus className="size-4" /> Section
          </button>
        )}
      </li>
    </>
  )
}
