import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../useTheme.js'

export default function ThemeToggle() {
  const [theme, toggleTheme] = useTheme()
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="inline-flex items-center gap-2 rounded-full text-sm text-muted transition hover:text-fg"
    >
      {theme === 'dark' ? (
        <Moon className="size-4 text-accent" fill="currentColor" strokeWidth={0} />
      ) : (
        <Sun className="size-4 text-accent" />
      )}
      {theme === 'dark' ? 'Dark' : 'Light'} mode
    </button>
  )
}
