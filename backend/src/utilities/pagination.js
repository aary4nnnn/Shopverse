const DEFAULT_PAGE = 1
const DEFAULT_PAGE_SIZE = 20
const MAX_PAGE_SIZE = 100

/**
 * Parses `page`/`pageSize` query params shared by every list endpoint
 * (FR-024, FR-040, FR-042). Falls back to sane defaults and clamps
 * `pageSize` to avoid unbounded result sets.
 */
function parsePagination(query = {}) {
  const page = Math.max(DEFAULT_PAGE, Number.parseInt(query.page, 10) || DEFAULT_PAGE)
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Number.parseInt(query.pageSize, 10) || DEFAULT_PAGE_SIZE),
  )
  const skip = (page - 1) * pageSize

  return { page, pageSize, skip }
}

/**
 * Builds the `{ data, page, pageSize, total }` envelope used by list
 * endpoints per contracts/api.md.
 */
function buildPaginatedResponse(data, { page, pageSize }, total) {
  return { data, page, pageSize, total }
}

module.exports = { parsePagination, buildPaginatedResponse }
