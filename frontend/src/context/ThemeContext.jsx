import { createContext, useCallback, useEffect, useMemo } from 'react'
import { useLocalStorage } from '../hooks/useLocalStorage'

// eslint-disable-next-line react-refresh/only-export-components
export const ThemeContext = createContext(null)

/** Color palettes selectable independently of light/dark mode (theme.css). */
// eslint-disable-next-line react-refresh/only-export-components
export const PALETTES = [
  { id: 'coral', label: 'Coral', swatch: '#ea582c' },
  { id: 'ocean', label: 'Ocean', swatch: '#2563eb' },
  { id: 'forest', label: 'Forest', swatch: '#059669' },
  { id: 'violet', label: 'Violet', swatch: '#7c3aed' },
]

/**
 * Provides light/dark mode plus a color palette choice, applying the
 * `dark` class and `data-theme` attribute on `<html>` and persisting both
 * via `useLocalStorage` (research.md §2). Toggling dark mode always stays
 * within whichever palette is selected, since theme.css scopes dark
 * variants per-palette (`[data-theme='x'].dark`).
 */
export function ThemeProvider({ children }) {
  const [theme, setTheme] = useLocalStorage('shopverse.theme', 'light')
  const [palette, setPalette] = useLocalStorage('shopverse.palette', PALETTES[0].id)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  useEffect(() => {
    document.documentElement.dataset.theme = palette
  }, [palette])

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }, [setTheme])

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme, palette, setPalette, palettes: PALETTES }),
    [theme, setTheme, toggleTheme, palette, setPalette],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
