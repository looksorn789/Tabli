// The white pill button. Pass `href` for a link or `onClick` for a button.
export default function PrimaryButton({ children, href, onClick, size = 'md', className = '' }) {
  const cls = `inline-flex items-center justify-center gap-2 bg-invert font-medium text-invert-fg shadow-[inset_0_-3px_0_rgb(0_0_0/0.14),0_1px_2px_rgb(0_0_0/0.3)] transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:translate-y-0 ${
    size === 'sm' ? 'h-10 rounded-xl px-4 text-[15px]' : 'h-12 rounded-2xl px-6 text-[17px]'
  } ${className}`

  if (href) {
    return (
      <a href={href} className={cls}>
        {children}
      </a>
    )
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {children}
    </button>
  )
}
