const Product = require('../models/Product')
const SearchTerm = require('../models/SearchTerm')
const { AppError, ValidationError } = require('../utilities/AppError')

const MIN_TERM_LENGTH = 2
const MAX_TERM_LENGTH = 60
const DEFAULT_LIMIT = 8
const MAX_LIMIT = 20

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Lower-cases, collapses whitespace and caps the length of a raw search term. */
function normalizeTerm(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, MAX_TERM_LENGTH)
    .toLowerCase()
}

function parseLimit(value) {
  const parsed = Number.parseInt(value, 10)
  if (!Number.isFinite(parsed)) return DEFAULT_LIMIT
  return Math.min(MAX_LIMIT, Math.max(1, parsed))
}

function mapSearchError(error) {
  if (error instanceof AppError) return error
  return new AppError('Search operation failed')
}

/**
 * Bumps the counter for a term the shopper actually committed to (submit or
 * suggestion click) — not every debounced keystroke, which would make the
 * trending list a list of prefixes.
 */
async function recordSearch(rawTerm) {
  const term = normalizeTerm(rawTerm)

  if (term.length < MIN_TERM_LENGTH) {
    throw new ValidationError(
      `Search term must be at least ${MIN_TERM_LENGTH} characters`,
      'term',
    )
  }

  const update = { $inc: { count: 1 }, $set: { lastSearchedAt: new Date() } }
  const options = { new: true, upsert: true, setDefaultsOnInsert: true }

  try {
    const doc = await SearchTerm.findOneAndUpdate({ term }, update, options)
    return { term: doc.term, count: doc.count }
  } catch (error) {
    // Two concurrent upserts of a brand-new term race on the unique index;
    // the loser just applies the increment to the row the winner created.
    if (error?.code === 11000) {
      const doc = await SearchTerm.findOneAndUpdate({ term }, update, { new: true })
      if (doc) return { term: doc.term, count: doc.count }
    }
    throw mapSearchError(error)
  }
}

/** Most-searched terms, topped up with popular categories on a cold database. */
async function getTrending(limitInput) {
  try {
    const limit = parseLimit(limitInput)

    const recorded = await SearchTerm.find({ count: { $gt: 0 } })
      .sort({ count: -1, lastSearchedAt: -1 })
      .limit(limit)
      .lean()

    const data = recorded.map((entry) => ({
      term: entry.term,
      count: entry.count,
      source: 'searches',
    }))

    if (data.length < limit) {
      const seen = new Set(data.map((entry) => entry.term))

      const categories = await Product.aggregate([
        { $match: { isActive: true } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: limit },
      ])

      categories.forEach((entry) => {
        const term = normalizeTerm(entry._id)
        if (!term || seen.has(term) || data.length >= limit) return
        seen.add(term)
        data.push({ term, count: entry.count, source: 'catalogue' })
      })
    }

    return { data }
  } catch (error) {
    throw mapSearchError(error)
  }
}

/** Builds the suggestion list for a regex that products/categories/brands may match. */
async function collectSuggestions(pattern, limit) {
  const [products, categories, brands] = await Promise.all([
    Product.find({ isActive: true, $or: [{ name: pattern }, { brand: pattern }] })
      .select('name category brand price imageUrl averageRating')
      .sort({ averageRating: -1, _id: -1 })
      .limit(limit)
      .lean(),
    Product.distinct('category', { isActive: true, category: pattern }),
    Product.distinct('brand', { isActive: true, brand: pattern }),
  ])

  const data = []
  const seen = new Set()

  function push(entry) {
    const key = `${entry.type}:${entry.term.toLowerCase()}`
    if (seen.has(key) || data.length >= limit) return
    seen.add(key)
    data.push(entry)
  }

  categories.filter(Boolean).sort().slice(0, 2).forEach((category) =>
    push({ type: 'category', label: category, term: category, value: category }),
  )

  brands.filter(Boolean).sort().slice(0, 2).forEach((brand) =>
    push({ type: 'brand', label: brand, term: brand, value: brand }),
  )

  products.forEach((product) =>
    push({
      type: 'product',
      id: product._id.toString(),
      label: product.name,
      term: product.name,
      category: product.category,
      brand: product.brand || '',
      price: product.price,
      imageUrl: product.imageUrl || '',
      averageRating: product.averageRating ?? 0,
    }),
  )

  return data
}

/** Type-ahead suggestions for the navbar search box. */
async function getSuggestions(rawKeyword, limitInput) {
  try {
    const keyword = normalizeTerm(rawKeyword)
    const limit = parseLimit(limitInput)

    if (keyword.length < MIN_TERM_LENGTH) {
      return { data: [], keyword }
    }

    const data = await collectSuggestions(new RegExp(escapeRegex(keyword), 'i'), limit)
    return { data, keyword }
  } catch (error) {
    throw mapSearchError(error)
  }
}

/**
 * "Did you mean …" candidates for a keyword that returned nothing. Each word
 * is retried on its own and then as a truncated prefix, which recovers the
 * common cases of an over-specific phrase and a trailing typo.
 */
async function getAlternatives(rawKeyword, limitInput) {
  try {
    const keyword = normalizeTerm(rawKeyword)
    const limit = parseLimit(limitInput)

    if (keyword.length < MIN_TERM_LENGTH) {
      return { data: [], keyword }
    }

    const words = keyword.split(' ').filter((word) => word.length >= 3)
    const candidates = [...new Set(words)]

    const condensed = keyword.replace(/\s+/g, '')
    if (condensed.length > 4) {
      candidates.push(condensed.slice(0, Math.max(4, condensed.length - 2)))
    }

    const data = []
    const seen = new Set([keyword])

    for (const candidate of candidates) {
      if (data.length >= limit) break

      const matches = await collectSuggestions(
        new RegExp(escapeRegex(candidate), 'i'),
        limit - data.length,
      )

      matches.forEach((match) => {
        const key = match.term.toLowerCase()
        if (seen.has(key) || data.length >= limit) return
        seen.add(key)
        data.push(match)
      })
    }

    return { data, keyword }
  } catch (error) {
    throw mapSearchError(error)
  }
}

module.exports = {
  recordSearch,
  getTrending,
  getSuggestions,
  getAlternatives,
  normalizeTerm,
  MIN_TERM_LENGTH,
}
