const asyncHandler = require('../utilities/asyncHandler')
const searchService = require('../services/searchService')

/** Type-ahead suggestions for the storefront search box — public, no auth. */
const getSuggestions = asyncHandler(async (req, res) => {
  const result = await searchService.getSuggestions(
    req.query.keyword ?? req.query.q,
    req.query.limit,
  )
  res.status(200).json(result)
})

/** Most-searched terms, shown when the search box is focused but empty. */
const getTrending = asyncHandler(async (req, res) => {
  const result = await searchService.getTrending(req.query.limit)
  res.status(200).json(result)
})

/** "Did you mean …" candidates offered when a search returns no products. */
const getAlternatives = asyncHandler(async (req, res) => {
  const result = await searchService.getAlternatives(
    req.query.keyword ?? req.query.q,
    req.query.limit,
  )
  res.status(200).json(result)
})

/** Records a committed search so it can feed the trending list. */
const recordSearch = asyncHandler(async (req, res) => {
  const result = await searchService.recordSearch(req.body?.term)
  res.status(201).json(result)
})

module.exports = { getSuggestions, getTrending, getAlternatives, recordSearch }
