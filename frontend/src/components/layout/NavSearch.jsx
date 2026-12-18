import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ClockIcon, CloseIcon, SearchIcon, TagIcon, TrendIcon } from '../ui/icons'
import { FallbackImage } from '../ui/FallbackImage'
import { useDebounce } from '../../hooks/useDebounce'
import { useRecentSearches } from '../../hooks/useRecentSearches'
import { fetchSuggestions, fetchTrendingSearches, recordSearch } from '../../services/searchApi'
import { formatCategory, formatCurrency } from '../../utilities/format'
import { cn } from '../../utilities/cn'

const MIN_SUGGEST_LENGTH = 2
const SUGGEST_DEBOUNCE_MS = 250

const EMPTY_LIST = []

const LEADING_ICON = { recent: ClockIcon, trending: TrendIcon }

/** One row of the suggestion listbox. */
function Option({ option, isActive, optionId, onSelect, onRemove }) {
  const Leading = LEADING_ICON[option.kind] ?? TagIcon

  return (
    <div
      id={optionId}
      role="option"
      aria-selected={isActive}
      // `mousedown` fires before the input's blur, so the panel is still open.
      onMouseDown={(event) => {
        event.preventDefault()
        onSelect(option)
      }}
      className={cn(
        'group flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors',
        isActive ? 'bg-primary/10' : 'hover:bg-surface',
      )}
    >
      {option.kind === 'product' && option.imageUrl ? (
        <FallbackImage
          src={option.imageUrl}
          alt=""
          className="h-8 w-8 shrink-0 rounded-md object-cover"
        />
      ) : (
        <Leading className="h-4 w-4 shrink-0 text-muted" />
      )}

      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm text-text">{option.label}</span>
        {option.hint && <span className="block truncate text-xs text-muted">{option.hint}</span>}
      </span>

      {option.kind === 'product' && option.price !== undefined && (
        <span className="shrink-0 text-xs font-medium text-muted">
          {formatCurrency(option.price)}
        </span>
      )}

      {onRemove && (
        <button
          type="button"
          onMouseDown={(event) => {
            event.preventDefault()
            event.stopPropagation()
            onRemove(option)
          }}
          aria-label={`Remove ${option.label} from recent searches`}
          className="shrink-0 rounded-full p-1 text-muted opacity-0 transition-opacity hover:bg-bg hover:text-text focus:opacity-100 group-hover:opacity-100"
        >
          <CloseIcon className="h-3 w-3" />
        </button>
      )}
    </div>
  )
}

/**
 * Global storefront search that lives in the top navbar. The keyword is only
 * written to the URL (`/catalogue?keyword=…`) when the shopper commits —
 * Enter, or picking a suggestion — so typing never navigates underneath them.
 *
 * Focusing the box opens a panel of recent and trending searches; typing
 * replaces it with debounced autocomplete suggestions from the API.
 */
export function NavSearch({ className, onSubmitted, id = 'nav-search' }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()

  const urlKeyword = params.get('keyword') ?? ''
  const [value, setValue] = useState(urlKeyword)
  const suggestKeyword = useDebounce(value.trim(), SUGGEST_DEBOUNCE_MS)
  // Tracks the keyword this component last wrote to the URL, so external
  // changes (filter chips, back button) flow back into the input exactly once.
  const syncedKeyword = useRef(urlKeyword)

  const [isOpen, setIsOpen] = useState(false)
  // Both pieces of state carry the key they belong to, so a stale list is
  // discarded by derivation rather than by a reset effect.
  const [activeOption, setActiveOption] = useState({ signature: '', index: -1 })
  const [loadedSuggestions, setLoadedSuggestions] = useState({
    keyword: '',
    data: [],
    failed: false,
  })
  const [trending, setTrending] = useState([])
  const containerRef = useRef(null)
  const inputRef = useRef(null)

  const suggestions =
    loadedSuggestions.keyword === suggestKeyword ? loadedSuggestions.data : EMPTY_LIST

  const isTyping = value.trim().length >= MIN_SUGGEST_LENGTH
  const isSuggesting = isTyping && loadedSuggestions.keyword !== suggestKeyword
  const suggestionsFailed =
    loadedSuggestions.keyword === suggestKeyword && loadedSuggestions.failed

  const { recentSearches, addRecentSearch, removeRecentSearch, clearRecentSearches } =
    useRecentSearches()

  useEffect(() => {
    if (urlKeyword === syncedKeyword.current) return
    syncedKeyword.current = urlKeyword
    setValue(urlKeyword)
  }, [urlKeyword])

  // Trending is fetched once, the first time the panel opens.
  useEffect(() => {
    if (!isOpen || trending.length > 0) return undefined
    let cancelled = false

    fetchTrendingSearches(6)
      .then((result) => {
        if (!cancelled) setTrending(result?.data ?? [])
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [isOpen, trending.length])

  useEffect(() => {
    if (suggestKeyword.length < MIN_SUGGEST_LENGTH) return undefined

    let cancelled = false

    fetchSuggestions(suggestKeyword, 8)
      .then((result) => {
        if (!cancelled) {
          setLoadedSuggestions({
            keyword: suggestKeyword,
            data: result?.data ?? [],
            failed: false,
          })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedSuggestions({ keyword: suggestKeyword, data: EMPTY_LIST, failed: true })
        }
      })

    return () => {
      cancelled = true
    }
  }, [suggestKeyword])

  useEffect(() => {
    function handlePointerDown(event) {
      if (!containerRef.current?.contains(event.target)) setIsOpen(false)
    }

    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [])

  const pushKeyword = useCallback(
    (keyword) => {
      const onCatalogue = location.pathname === '/catalogue'
      syncedKeyword.current = keyword

      if (!keyword && !onCatalogue) return

      const next = new URLSearchParams(onCatalogue ? location.search : '')
      if (keyword) next.set('keyword', keyword)
      else next.delete('keyword')
      next.delete('page')

      navigate({ pathname: '/catalogue', search: next.toString() }, { replace: onCatalogue })
    },
    [location.pathname, location.search, navigate],
  )

  // Sections are only a visual grouping — the keyboard walks the flattened list.
  const sections = useMemo(() => {
    if (isTyping) {
      return [
        {
          key: 'suggestions',
          title: 'Suggestions',
          options: suggestions.map((item) => ({
            kind: item.type,
            label: item.label,
            term: item.term,
            value: item.value,
            id: item.id,
            price: item.price,
            imageUrl: item.imageUrl,
            hint:
              item.type === 'category'
                ? 'in Categories'
                : item.type === 'brand'
                  ? 'in Brands'
                  : formatCategory(item.category),
          })),
        },
      ].filter((section) => section.options.length > 0)
    }

    return [
      {
        key: 'recent',
        title: 'Recent searches',
        removable: true,
        options: recentSearches.map((term) => ({ kind: 'recent', label: term, term })),
      },
      {
        key: 'trending',
        title: 'Trending searches',
        options: trending.map((entry) => ({
          kind: 'trending',
          label: entry.term,
          term: entry.term,
        })),
      },
    ].filter((section) => section.options.length > 0)
  }, [isTyping, suggestions, recentSearches, trending])

  const flatOptions = useMemo(() => sections.flatMap((section) => section.options), [sections])

  const optionsSignature = useMemo(
    () => flatOptions.map((option) => `${option.kind}:${option.id ?? option.term}`).join('|'),
    [flatOptions],
  )

  const activeIndex = activeOption.signature === optionsSignature ? activeOption.index : -1

  const moveActive = useCallback(
    (resolveIndex) =>
      setActiveOption((current) => ({
        signature: optionsSignature,
        index: resolveIndex(current.signature === optionsSignature ? current.index : -1),
      })),
    [optionsSignature],
  )

  const commit = useCallback(
    (term) => {
      const keyword = String(term ?? '').trim()
      if (!keyword) return

      setValue(keyword)
      addRecentSearch(keyword)
      recordSearch(keyword)
      pushKeyword(keyword)
      setIsOpen(false)
      onSubmitted?.()
    },
    [addRecentSearch, pushKeyword, onSubmitted],
  )

  const selectOption = useCallback(
    (option) => {
      if (option.kind === 'product' && option.id) {
        addRecentSearch(option.term)
        recordSearch(option.term)
        setIsOpen(false)
        inputRef.current?.blur()
        navigate(`/products/${option.id}`)
        onSubmitted?.()
        return
      }

      if (option.kind === 'category' || option.kind === 'brand') {
        const next = new URLSearchParams()
        next.set(option.kind, option.value ?? option.term)
        syncedKeyword.current = ''
        setValue('')
        setIsOpen(false)
        inputRef.current?.blur()
        navigate({ pathname: '/catalogue', search: next.toString() })
        onSubmitted?.()
        return
      }

      commit(option.term)
      inputRef.current?.blur()
    },
    [addRecentSearch, commit, navigate, onSubmitted],
  )

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      setIsOpen(false)
      return
    }

    if (!isOpen || flatOptions.length === 0) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveActive((index) => (index + 1) % flatOptions.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveActive((index) => (index <= 0 ? flatOptions.length - 1 : index - 1))
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault()
      selectOption(flatOptions[activeIndex])
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    commit(value)
  }

  const listboxId = `${id}-listbox`
  const hasOptions = flatOptions.length > 0
  const emptyMessage = isSuggesting
    ? 'Searching…'
    : suggestionsFailed
      ? 'Suggestions are unavailable right now — press Enter to search.'
      : isTyping
        ? `No matches for "${value.trim()}" — press Enter to search anyway.`
        : 'Start typing to search the catalogue.'
  let optionIndex = -1

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <form role="search" onSubmit={handleSubmit} className="relative w-full">
        <label htmlFor={id} className="sr-only">
          Search products
        </label>
        <SearchIcon
          className={cn(
            'pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors',
            isOpen ? 'text-primary' : 'text-muted',
          )}
        />
        <input
          id={id}
          ref={inputRef}
          type="search"
          value={value}
          onChange={(event) => {
            setValue(event.target.value)
            setIsOpen(true)
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined}
          autoComplete="off"
          placeholder="Search for earrings, lamps, mugs…"
          className={cn(
            'h-10 w-full rounded-full border border-border bg-surface pl-10 pr-10 text-sm text-text',
            'shadow-sm transition-all duration-150 placeholder:text-muted hover:border-muted/60',
            'focus:border-primary focus:bg-bg focus:outline-none focus:ring-2 focus:ring-primary/20',
            // The browser's native search clear button would duplicate ours.
            '[&::-webkit-search-cancel-button]:appearance-none',
            // Keep the focused styling while the panel is open, even on blur.
            isOpen && 'border-primary bg-bg ring-2 ring-primary/20',
          )}
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              setValue('')
              pushKeyword('')
              inputRef.current?.focus()
            }}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted transition-colors hover:bg-surface hover:text-text"
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        )}

        {isOpen && (
          <div
            id={listboxId}
            role="listbox"
            aria-label="Search suggestions"
            className="animate-slide-down absolute left-0 right-0 top-[calc(100%+4px)] z-50 max-h-[min(70vh,26rem)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-bg p-1.5 shadow-xl"
          >
            {!hasOptions && (
              <p className="px-2.5 py-2 text-sm text-muted" aria-live="polite">
                {emptyMessage}
              </p>
            )}

            {sections.map((section, sectionIndex) => (
              <div
                key={section.key}
                role="group"
                aria-label={section.title}
                className={cn(sectionIndex > 0 && 'mt-1 border-t border-border/70 pt-1')}
              >
                <div className="flex items-center justify-between px-2.5 py-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    {section.title}
                  </span>
                  {section.removable && (
                    <button
                      type="button"
                      onMouseDown={(event) => {
                        event.preventDefault()
                        clearRecentSearches()
                      }}
                      className="text-[11px] font-medium text-muted underline-offset-2 hover:text-primary hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div>
                  {section.options.map((option) => {
                    optionIndex += 1
                    const currentIndex = optionIndex

                    return (
                      <Option
                        key={`${option.kind}-${option.id ?? option.term}`}
                        optionId={`${id}-option-${currentIndex}`}
                        option={option}
                        isActive={currentIndex === activeIndex}
                        onSelect={selectOption}
                        onRemove={
                          section.removable ? (entry) => removeRecentSearch(entry.term) : undefined
                        }
                      />
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </form>
    </div>
  )
}
