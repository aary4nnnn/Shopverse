import { useCallback } from 'react'
import { useLocalStorage } from './useLocalStorage'

const STORAGE_KEY = 'shopverse:recent-searches'
const MAX_RECENT = 6

// Stable identity so `useLocalStorage`'s storage listener isn't re-bound on
// every render.
const EMPTY = []

function normalizeEntry(entry) {
  if (typeof entry === 'string') {
    const term = entry.trim()
    if (!term) return null
    return { term, count: 1, lastSearchedAt: null }
  }

  if (!entry || typeof entry !== 'object') return null

  const term = String(entry.term ?? '').trim()
  if (!term) return null

  return {
    term,
    count: Number.isInteger(entry.count) && entry.count > 0 ? entry.count : 1,
    lastSearchedAt: entry.lastSearchedAt ?? null,
  }
}

function normalizeHistory(stored) {
  const list = Array.isArray(stored) ? stored : EMPTY

  return list
    .map(normalizeEntry)
    .filter(Boolean)
    .slice(0, MAX_RECENT)
}

/**
 * Per-browser history of committed searches. Kept in localStorage rather
 * than on the server so anonymous shoppers (User Story 3) get the same
 * behaviour as signed-in ones.
 */
export function useRecentSearches() {
  const [stored, setStored] = useLocalStorage(STORAGE_KEY, EMPTY)
  const history = normalizeHistory(stored)
  const recentSearches = history.map((entry) => entry.term)

  const addRecentSearch = useCallback(
    (term) => {
      const value = String(term ?? '').trim()
      if (!value) return

      setStored((previous) => {
        const now = new Date().toISOString()
        const list = normalizeHistory(previous)
        const existing = list.find((entry) => entry.term.toLowerCase() === value.toLowerCase())
        const deduped = list.filter((entry) => entry.term.toLowerCase() !== value.toLowerCase())

        return [
          {
            term: value,
            count: (existing?.count ?? 0) + 1,
            lastSearchedAt: now,
          },
          ...deduped,
        ].slice(0, MAX_RECENT)
      })
    },
    [setStored],
  )

  const removeRecentSearch = useCallback(
    (term) => {
      setStored((previous) =>
        normalizeHistory(previous).filter((entry) => entry.term !== String(term ?? '').trim()),
      )
    },
    [setStored],
  )

  const clearRecentSearches = useCallback(() => setStored([]), [setStored])

  return {
    recentSearches,
    recentHistory: history,
    addRecentSearch,
    removeRecentSearch,
    clearRecentSearches,
  }
}
