import { useEffect, useId, useRef, useState } from 'react'
import { ChevronRight, Download, EllipsisVertical, FileImage, FileSpreadsheet, FileText, FileUp, FileVideo, FolderInput, FolderPlus, FolderUp, Images, LayoutGrid, List, PencilLine, Plus, Search, Trash2, Upload } from 'lucide-react'
import { MAX_FILE, MAX_TOTAL, fileSize } from '../../../api/src/limits.js'
import { day } from '../admin/shared.js'
import { Menu } from './Menus.jsx'
import { accept, acceptPhotos, download } from './files.jsx'
import { ofSite } from './site.jsx'
import { Problem, field, primary, quiet, useTask } from './ui.jsx'
import { dropped, picked } from './uploading.jsx'

// A website's files, in folders. Upload with the button or by dropping files and folders anywhere here. Drag something
// onto a folder to move it there, or use its menu. Phones get one Add button for everything, and a list.

const parentOf = (path) => path.split('/').slice(0, -1).join('/')
const nameOf = (path) => path.split('/').at(-1)
const inside = (path, folder) => !folder || path === folder || path.startsWith(`${folder}/`)
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
const n = (x, what) => `${x} ${what}${x === 1 ? '' : 's'}`
const size = (bytes) => fileSize(bytes).replace('.0 ', ' ')

// Every folder, also ones that only exist because a file or folder is in them.
function foldersOf(files, made) {
  const paths = new Set()
  for (let path of [...made.map((f) => f.path), ...files.map((f) => f.folder ?? '')]) for (; path; path = parentOf(path)) paths.add(path)
  return [...paths].map((path) => {
    const all = files.filter((f) => f.folder && inside(f.folder, path))
    return { path, name: nameOf(path), count: all.length, size: all.reduce((sum, f) => sum + f.size, 0) }
  })
}

function FolderArt({ className }) {
  const id = useId()
  return (
    <svg viewBox="0 0 84 64" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#a78bfa" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <path d="M2 7a5 5 0 0 1 5-5h20a6 6 0 0 1 4 2l5 5h41a5 5 0 0 1 5 5v14H2z" fill="#6d28d9" />
      <rect x="10" y="12" width="64" height="20" rx="2" fill="#fff" />
      <path d="M2 23a5 5 0 0 1 5-5h70a5 5 0 0 1 5 5v34a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5z" fill={`url(#${id})`} />
    </svg>
  )
}
const kindOf = (type) =>
  type.startsWith('image/') ? [FileImage, 'bg-emerald-400/15 text-emerald-500'] : type.startsWith('video/') ? [FileVideo, 'bg-pink-400/15 text-pink-500'] : /sheet|excel|csv/.test(type) ? [FileSpreadsheet, 'bg-green-400/15 text-green-500'] : [FileText, type.includes('pdf') ? 'bg-red-400/15 text-red-400' : 'bg-sky-400/15 text-sky-500']
function FileArt({ type, small }) {
  const [Icon, style] = kindOf(type)
  return (
    <span className={`grid shrink-0 place-items-center ${style} ${small ? 'size-10 rounded-xl' : 'h-16 w-14 rounded-2xl'}`}>
      <Icon className={small ? 'size-5' : 'size-7'} />
    </span>
  )
}

function Dialog({ title, onClose, children }) {
  const ref = useRef(null)
  const id = useId()
  useEffect(() => ref.current.showModal(), [])
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby={id} className="m-auto w-[min(94vw,26rem)] rounded-3xl border border-line bg-surface p-6 text-fg shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm">
      <h2 id={id} className="text-lg font-semibold tracking-tight break-words">
        {title}
      </h2>
      {children(() => ref.current.close())}
    </dialog>
  )
}

// Asks for a name. The ending of a file's name, like .jpg, stays as it is.
function NameDialog({ title, button, value = '', ending = '', onSave, onClose }) {
  const { busy, error, run } = useTask()
  return (
    <Dialog title={title} onClose={onClose}>
      {(close) => (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const name = new FormData(e.currentTarget).get('name').trim()
            run(async () => {
              if (!name) throw new Error('Type a name.')
              if (/[/\\]/.test(name)) throw new Error('A name can’t have / or \\ in it.')
              await onSave(name + ending)
              close()
            })
          }}
          className="mt-4 flex flex-col gap-4"
        >
          <span className="flex items-center gap-2">
            <input name="name" aria-label="Name" autoFocus onFocus={(e) => e.target.select()} defaultValue={value} maxLength={100} autoComplete="off" className={field} />
            {ending && <span className="text-muted">{ending}</span>}
          </span>
          <Problem>{error}</Problem>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={close} className={quiet}>
              Cancel
            </button>
            <button type="submit" disabled={busy} className={primary}>
              {busy ? 'Saving…' : button}
            </button>
          </div>
        </form>
      )}
    </Dialog>
  )
}

function MoveDialog({ item, folders, onMove, onClose }) {
  const { busy, error, run } = useTask()
  const here = item.path === undefined ? (item.folder ?? '') : parentOf(item.path)
  const places = ['', ...folders.map((f) => f.path).sort((a, b) => a.localeCompare(b))].filter((p) => item.path === undefined || !p || !inside(p, item.path))
  return (
    <Dialog title={`Move “${item.name}” to`} onClose={onClose}>
      {(close) => (
        <>
          <ul className="mt-4 max-h-72 overflow-y-auto rounded-2xl border border-line p-1.5">
            {places.map((p) => (
              <li key={p}>
                <button
                  type="button"
                  disabled={busy || p === here}
                  onClick={() => run(async () => (await onMove(item, p), close()))}
                  style={{ paddingLeft: `${0.75 + (p ? p.split('/').length : 0) * 1.1}rem` }}
                  className="flex w-full items-center gap-3 rounded-xl py-2.5 pr-3 text-left text-[15px] font-medium outline-none transition hover:bg-surface-2 focus-visible:bg-surface-2 disabled:text-muted disabled:hover:bg-transparent"
                >
                  <FolderArt className="w-6 shrink-0" />
                  <span className="truncate">{p ? nameOf(p) : 'Files'}</span>
                  {p === here && <span className="ml-auto shrink-0 text-sm font-normal">It’s here</span>}
                </button>
              </li>
            ))}
          </ul>
          <Problem>{error}</Problem>
          <button type="button" onClick={close} className={`mt-4 w-full ${quiet}`}>
            Cancel
          </button>
        </>
      )}
    </Dialog>
  )
}

const Title = ({ name, total }) => (
  <h3 className="mb-3 text-xs font-semibold tracking-[.14em] uppercase">
    {name} <span className="ml-1 font-normal tracking-normal text-muted normal-case">{total} total</span>
  </h3>
)
const pick = 'flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] outline-none transition hover:bg-surface-2 focus-visible:bg-surface-2'
const Pick = ({ icon: Icon, onClick, red, className = '', children }) => (
  <button type="button" role="menuitem" onClick={onClick} className={`${pick} ${red ? 'text-red-400' : ''} ${className}`}>
    <Icon className={`size-[18px] ${red ? '' : 'text-muted'}`} /> {children}
  </button>
)
const MOVING = 'application/x-tabli-item'
const isUpload = (e) => e.dataTransfer.types.includes('Files')
const canMove = (e) => e.dataTransfer.types.includes(MOVING)

export default function Drive({ data, save, uploader, path }) {
  const { client } = data
  const { files, folders: made } = ofSite(data, client)
  const active = client.status === 'won'
  const all = foldersOf(files, made)
  const here = all.some((f) => f.path === path) ? path : '' // one that was deleted leads back to the top
  const [view, setView] = useState(() => localStorage.getItem('filesView') ?? (matchMedia('(min-width: 40rem)').matches ? 'grid' : 'list'))
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState(null)
  const [over, setOver] = useState(null) // where something is being dragged: a folder's path, or 'page' for uploads
  const { error, run } = useTask()
  const filePicker = useRef(null)
  const folderPicker = useRef(null)
  const photoPicker = useRef(null)
  const words = search.trim().toLowerCase()
  const grid = view === 'grid'
  const used = data.files.reduce((sum, f) => sum + f.size, 0)

  const folders = all.filter((f) => (words ? f.name.toLowerCase().includes(words) && inside(f.path, here) && f.path !== here : parentOf(f.path) === here)).sort(byName)
  const shown = files.filter((f) => (words ? f.name.toLowerCase().includes(words) && inside(f.folder ?? '', here) : (f.folder ?? '') === here)).sort(byName)
  const linkTo = (p) => `#website/${client.id}/files${p ? `/${p.split('/').map(encodeURIComponent).join('/')}` : ''}`
  const under = (name, p = here) => (p ? `${p}/${name}` : name)
  const show = (v) => (setView(v), localStorage.setItem('filesView', v))
  // Starts at the top of a folder with no search left over.
  useEffect(() => setSearch(''), [path])

  const move = (item, to) => (item.path === undefined ? save(`/files/${item.id}`, 'PATCH', { folder: to }) : save('/folders', 'PATCH', { path: item.path, to: under(item.name, to) }))
  const upload = (list) => list.length && uploader.add(client.id, list)
  const drag = (item) => ({
    draggable: true,
    onDragStart: (e) => {
      e.dataTransfer.setData(MOVING, JSON.stringify(item.path === undefined ? { id: item.id, name: item.name, folder: item.folder } : { path: item.path, name: item.name }))
      e.dataTransfer.effectAllowed = 'move'
    },
    onDragEnd: () => setOver(null),
  })
  // Lets things be dropped into the folder at `p`: ones from here move, ones from the computer upload.
  const target = (p) => ({
    onDragOver: (e) => {
      if (!canMove(e) && !(active && isUpload(e))) return
      e.preventDefault()
      e.stopPropagation()
      setOver(p)
    },
    onDragLeave: (e) => !e.currentTarget.contains(e.relatedTarget) && setOver(null),
    onDrop: (e) => {
      if (!canMove(e) && !(active && isUpload(e))) return
      e.preventDefault()
      e.stopPropagation()
      setOver(null)
      if (isUpload(e)) return dropped(e.dataTransfer, p).then(upload)
      const item = JSON.parse(e.dataTransfer.getData(MOVING))
      if (item.path === undefined ? (item.folder ?? '') === p : parentOf(item.path) === p || inside(p, item.path)) return
      run(() => move(item, p))
    },
  })
  const page = {
    onDragOver: (e) => {
      if (!active || !isUpload(e)) return
      e.preventDefault()
      setOver('page')
    },
    onDragLeave: (e) => !e.currentTarget.contains(e.relatedTarget) && setOver(null),
    onDrop: (e) => {
      if (!active || !isUpload(e)) return
      e.preventDefault()
      setOver(null)
      dropped(e.dataTransfer, here).then(upload)
    },
  }

  const newFolder = () => setDialog({ type: 'new' })
  const rename = (item) => setDialog({ type: 'rename', item })
  const remove = (item) => {
    const what = item.path === undefined ? `Delete ${item.name}? We won’t be able to use it any more.` : `Delete the folder ${item.name}${item.count ? ` and the ${n(item.count, 'file')} in it` : ''}? We won’t be able to use them any more.`
    if (confirm(what)) run(() => (item.path === undefined ? save(`/files/${item.id}`, 'DELETE') : save('/folders/delete', 'POST', { path: item.path })))
  }
  const options = (item) => (
    <Menu
      label={`Options for ${item.name}`}
      buttonClass={`grid size-9 place-items-center rounded-lg text-muted transition hover:bg-fg/10 hover:text-fg ${grid ? 'lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100' : ''}`}
      panelClass="top-full right-0 mt-1 w-44 py-1.5"
      button={<EllipsisVertical className="size-[18px]" />}
    >
      {item.path === undefined && (
        <Pick icon={Download} onClick={() => download(item.id)}>
          Download
        </Pick>
      )}
      <Pick icon={PencilLine} onClick={() => rename(item)}>
        Rename
      </Pick>
      <Pick icon={FolderInput} onClick={() => setDialog({ type: 'move', item })}>
        Move to…
      </Pick>
      <Pick icon={Trash2} red onClick={() => remove(item)}>
        Delete
      </Pick>
    </Menu>
  )

  const tile = 'group relative flex flex-col items-center rounded-2xl border px-3 pt-6 pb-5 text-center transition'
  const row = 'group relative flex items-center gap-4 border-b border-line px-3 py-2.5 transition last:border-0'
  const cover = 'outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-accent' // the whole tile opens it
  const itemOf = (item) => {
    const folder = item.path !== undefined
    const lit = folder && over === item.path
    const where = words && (folder ? parentOf(item.path) : item.folder)
    const facts = [folder ? n(item.count, 'file') : null, folder && !item.count ? null : size(item.size), !folder && !grid && day.format(new Date(item.at)), where && `in ${where.replaceAll('/', ' / ')}`].filter(Boolean).join(' · ')
    const name = folder ? (
      <a href={linkTo(item.path)} draggable={false} className={cover}>
        {item.name}
      </a>
    ) : (
      <button type="button" onClick={() => download(item.id)} title={`Download ${item.name}`} className={`max-w-full text-left [overflow-wrap:anywhere] ${cover}`}>
        {item.name}
      </button>
    )
    return (
      <li key={item.path ?? item.id} {...drag(item)} {...(folder && target(item.path))} className={grid ? `${tile} ${lit ? 'border-accent bg-accent/15' : 'border-transparent hover:border-line hover:bg-surface has-[details[open]]:border-line has-[details[open]]:bg-surface'} has-[details[open]]:z-20` : `${row} ${lit ? 'bg-accent/15' : 'hover:bg-surface-2/60'} has-[details[open]]:z-20`}>
        {folder ? <FolderArt className={grid ? 'h-16' : 'w-10 shrink-0'} /> : <FileArt type={item.type} small={!grid} />}
        <span className={grid ? 'mt-3 w-full' : 'min-w-0 flex-1'}>
          <span className={`font-medium ${grid ? 'line-clamp-2 [overflow-wrap:anywhere]' : 'block truncate'}`}>{name}</span>
          <span className="block truncate text-sm text-muted">{facts}</span>
        </span>
        <span className={grid ? 'absolute top-2 right-2 z-10' : 'relative z-10'}>{options(item)}</span>
      </li>
    )
  }
  const lists = grid ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5' : 'rounded-2xl border border-line bg-surface'
  const views = (
    <div role="group" aria-label="View" className="flex rounded-xl border border-line bg-surface p-1">
      {[
        ['grid', LayoutGrid, 'As a grid'],
        ['list', List, 'As a list'],
      ].map(([id, Icon, label]) => (
        <button key={id} type="button" aria-pressed={view === id} aria-label={label} title={label} onClick={() => show(id)} className={`grid h-[34px] w-9 place-items-center rounded-lg transition ${view === id ? 'bg-accent/20 text-accent' : 'text-muted hover:text-fg'}`}>
          <Icon className="size-[18px]" />
        </button>
      ))}
    </div>
  )
  const crumbs = here ? here.split('/').map((_, i, parts) => parts.slice(0, i + 1).join('/')) : []

  return (
    <section aria-label="Files" {...page} className="relative flex min-h-[26rem] flex-col gap-6">
      <div className="flex items-start justify-between gap-4 sm:flex-wrap">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-1 text-2xl font-semibold tracking-tight">
            {['', ...crumbs].map((p, i) => (
              <span key={p} className="flex min-w-0 items-center gap-1">
                {i > 0 && <ChevronRight className="size-5 shrink-0 text-muted" />}
                {p === here ? (
                  <span className="break-words">{p ? nameOf(p) : 'Files'}</span>
                ) : (
                  <a href={linkTo(p)} {...target(p)} className={`rounded-lg px-1 text-muted transition hover:text-fg ${over === p ? 'bg-accent/20 text-fg' : ''}`}>
                    {p ? nameOf(p) : 'Files'}
                  </a>
                )}
              </span>
            ))}
          </h2>
          <p className="mt-1 text-[15px] text-muted">
            {used ? size(used) : 'Nothing'} of {size(MAX_TOTAL)} used{data.websites.length > 1 && ' by all your websites'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="max-sm:hidden">{views}</span>
          {active && (
            <>
              <button type="button" onClick={newFolder} className="hidden h-11 items-center gap-2 rounded-xl border border-accent/50 sm:inline-flex px-4 text-[15px] font-medium text-accent outline-none transition hover:bg-accent/10 focus-visible:ring-2 focus-visible:ring-accent">
                <Plus className="size-[18px]" /> New folder
              </button>
              <Menu
                label="Upload"
                buttonClass={primary}
                panelClass="top-full right-0 mt-2 w-48 py-1.5"
                button={
                  <>
                    <Plus className="size-[18px] sm:hidden" />
                    <span className="sm:hidden">Add</span>
                    <Upload className="size-[18px] max-sm:hidden" />
                    <span className="max-sm:hidden">Upload</span>
                  </>
                }
              >
                <Pick icon={Images} onClick={() => photoPicker.current.click()} className="hidden pointer-coarse:flex">
                  Photos
                </Pick>
                <Pick icon={FileUp} onClick={() => filePicker.current.click()}>
                  Files
                </Pick>
                <Pick icon={FolderUp} onClick={() => folderPicker.current.click()}>
                  A folder
                </Pick>
                <Pick icon={FolderPlus} onClick={newFolder} className="border-t border-line sm:hidden">
                  New folder
                </Pick>
              </Menu>
              {[
                [filePicker, { accept }],
                [photoPicker, { accept: acceptPhotos }],
                [folderPicker, { webkitdirectory: '' }],
              ].map(([ref, kind], i) => (
                <input
                  key={i}
                  ref={ref}
                  type="file"
                  multiple
                  hidden
                  {...kind}
                  onChange={(e) => {
                    upload(picked(e.target.files, here))
                    e.target.value = ''
                  }}
                />
              ))}
            </>
          )}
        </div>
      </div>

      {(all.length > 0 || files.length > 0) && (
        <div className="flex items-center gap-3">
          <label className="relative block min-w-0 flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={here ? `Search in ${nameOf(here)}` : 'Search files and folders'} aria-label="Search files and folders" className={`${field} pl-10`} />
          </label>
          <span className="sm:hidden">{views}</span>
        </div>
      )}
      <Problem>{error}</Problem>

      {words && !folders.length && !shown.length && <p className="py-10 text-center text-muted">Nothing here is called “{search.trim()}”.</p>}
      {(folders.length > 0 || (active && !words)) && (
        <div className={folders.length ? '' : 'max-sm:hidden'}>
          <Title name="Folders" total={folders.length} />
          <ul className={lists}>
            {folders.map(itemOf)}
            {active && grid && !words && (
              <li className="max-sm:hidden">
                <button type="button" onClick={newFolder} className={`${tile} w-full border-transparent outline-none hover:border-line hover:bg-surface focus-visible:ring-2 focus-visible:ring-accent`}>
                  <span className="grid h-16 w-20 place-items-center rounded-2xl border-2 border-dashed border-line text-muted">
                    <Plus className="size-6" />
                  </span>
                  <span className="mt-3 font-medium">New folder</span>
                  <span className="text-sm text-muted">Photos, menus, logos…</span>
                </button>
              </li>
            )}
            {!grid && !folders.length && <li className="px-4 py-4 text-muted">No folders here yet.</li>}
          </ul>
        </div>
      )}
      {shown.length > 0 && (
        <div>
          <Title name="Files" total={shown.length} />
          <ul className={lists}>
            {shown.map(itemOf)}
          </ul>
        </div>
      )}
      {!words && !shown.length && (
        <div className={`${folders.length ? 'max-sm:hidden' : ''} grid flex-1 place-items-center rounded-3xl border-2 border-dashed border-line px-6 py-12 text-center max-sm:border-0 max-sm:py-6`}>
          <div>
            <Upload className="mx-auto size-8 text-muted" />
            <p className={`mt-3 text-lg font-semibold ${active ? 'pointer-coarse:hidden' : ''}`}>{active ? 'Drop files or folders here' : 'No files here'}</p>
            {active && (
              <button type="button" onClick={() => photoPicker.current.click()} className={`mt-3 hidden pointer-coarse:inline-flex ${primary.replace('inline-flex ', '')}`}>
                <Images className="size-[18px]" /> Choose photos
              </button>
            )}
            {active && <p className="mt-1 text-[15px] text-muted">Photos, videos, PDFs or documents, up to {size(MAX_FILE)} each</p>}
          </div>
        </div>
      )}

      {over === 'page' && (
        <div className="pointer-events-none absolute -inset-3 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-accent bg-accent/15 backdrop-blur-[2px]">
          <p className="rounded-2xl bg-violet-600 px-5 py-3 font-semibold text-white shadow-xl">Drop to upload to {here ? nameOf(here) : 'Files'}</p>
        </div>
      )}
      {dialog?.type === 'new' && <NameDialog title="New folder" button="Create" onSave={(name) => save('/folders', 'POST', { path: under(name) })} onClose={() => setDialog(null)} />}
      {dialog?.type === 'rename' && (
        <NameDialog
          title={`Rename “${dialog.item.name}”`}
          button="Rename"
          value={dialog.item.path === undefined ? dialog.item.name.replace(/\.[^.]+$/, '') : dialog.item.name}
          ending={dialog.item.path === undefined ? dialog.item.name.match(/\.[^.]+$/)?.[0] : ''}
          onSave={(name) => (dialog.item.path === undefined ? save(`/files/${dialog.item.id}`, 'PATCH', { name }) : save('/folders', 'PATCH', { path: dialog.item.path, to: under(name, parentOf(dialog.item.path)) }))}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'move' && <MoveDialog item={dialog.item} folders={all} onMove={move} onClose={() => setDialog(null)} />}
    </section>
  )
}
