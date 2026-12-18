const PAGE_SIZE = 100
const MAX_PAGES = 10

/**
 * Collects every item from a `{ data, total }` paginated endpoint.
 * Stops at `MAX_PAGES` pages so a runaway list cannot stall the profile page.
 */
export async function fetchAllPages(fetchPage, params = {}) {
  const items = []
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await fetchPage({ ...params, page, pageSize: PAGE_SIZE })
    items.push(...result.data)
    if (items.length >= result.total || result.data.length < PAGE_SIZE) break
  }
  return items
}
