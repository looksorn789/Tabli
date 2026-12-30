import { ChevronRight } from 'lucide-react'

// A small box with one fact in it, on the dashboards.
export const tile = 'rounded-2xl border border-line bg-surface p-5 transition'
export const TileTop = ({ icon: Icon, color, link = true, children }) => (
  <span className="flex items-center gap-2.5 text-xs font-medium tracking-wide text-muted uppercase">
    <Icon className={`size-5 ${color}`} />
    <span className="flex-1">{children}</span>
    {link && <ChevronRight className="size-5 transition group-hover:translate-x-0.5" />}
  </span>
)
// Without `href` it only says something.
export const Tile = ({ href, icon, color, title, value, note, tone = 'text-muted' }) => {
  const Box = href ? 'a' : 'div'
  return (
    <Box href={href} className={`group flex flex-col outline-none ${href ? 'hover:border-accent/50 focus-visible:ring-2 focus-visible:ring-accent' : ''} ${tile}`}>
      <TileTop icon={icon} color={color} link={Boolean(href)}>
        {title}
      </TileTop>
      <span className="mt-4 text-xl font-semibold tracking-tight">{value}</span>
      <span className={`mt-1 text-sm ${tone}`}>{note}</span>
    </Box>
  )
}
