process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const mongoose = require('mongoose')

const Product = require('../../src/models/Product')
const productService = require('../../src/services/productService')

const MERCHANT_ID = new mongoose.Types.ObjectId()

function makeProduct(overrides = {}) {
  return {
    _id: new mongoose.Types.ObjectId(),
    merchantId: MERCHANT_ID,
    name: 'Rose Gold Earrings',
    description: 'Hand-finished rose gold drop earrings.',
    price: 1299,
    category: 'accessories',
    imageUrl: 'https://cdn.example.com/earrings.png',
    stock: 7,
    isActive: true,
    averageRating: 4.5,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-02'),
    ...overrides,
  }
}

/**
 * Stubs the `Product.find(...).sort().skip().limit()` chain plus
 * `countDocuments`, returning the captured filter/sort/skip/limit so each
 * test can assert on the query the service built.
 */
function mockQuery(results = [], total = results.length) {
  const captured = {}

  vi.spyOn(Product, 'find').mockImplementation((filter) => {
    captured.filter = filter
    return {
      sort(sort) {
        captured.sort = sort
        return this
      },
      skip(skip) {
        captured.skip = skip
        return this
      },
      limit(limit) {
        captured.limit = limit
        return Promise.resolve(results)
      },
    }
  })

  vi.spyOn(Product, 'countDocuments').mockImplementation((filter) => {
    captured.countFilter = filter
    return Promise.resolve(total)
  })

  return captured
}

describe('productService.list (public catalogue)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('always restricts the query to active products', async () => {
    const captured = mockQuery([])

    await productService.list({})

    expect(captured.filter.isActive).toBe(true)
    expect(captured.countFilter.isActive).toBe(true)
  })

  it('does not filter out out-of-stock products', async () => {
    const captured = mockQuery([makeProduct({ stock: 0 })])

    const result = await productService.list({})

    expect(captured.filter.stock).toBeUndefined()
    expect(result.data).toHaveLength(1)
    expect(result.data[0].stock).toBe(0)
  })

  it('builds a case-insensitive keyword filter across name, description, category and brand', async () => {
    const captured = mockQuery([])

    await productService.list({ keyword: 'earrings' })

    expect(captured.filter.$or).toHaveLength(4)
    expect(captured.filter.$or.map((clause) => Object.keys(clause)[0])).toEqual([
      'name',
      'description',
      'category',
      'brand',
    ])
    captured.filter.$or.forEach((clause) => {
      const pattern = Object.values(clause)[0]
      expect(pattern).toBeInstanceOf(RegExp)
      expect(pattern.flags).toContain('i')
      expect(pattern.source).toBe('earrings')
    })
  })

  it('accepts the `q` alias for `keyword`', async () => {
    const captured = mockQuery([])

    await productService.list({ q: 'lamp' })

    expect(captured.filter.$or[0].name.source).toBe('lamp')
  })

  it('escapes regex metacharacters in the keyword', async () => {
    const captured = mockQuery([])

    await productService.list({ keyword: 'a.*b' })

    expect(captured.filter.$or[0].name.source).toBe('a\\.\\*b')
  })

  it('lower-cases the category filter', async () => {
    const captured = mockQuery([])

    await productService.list({ category: 'Accessories' })

    expect(captured.filter.category).toBe('accessories')
  })

  it('applies min and max price bounds', async () => {
    const captured = mockQuery([])

    await productService.list({ minPrice: '100', maxPrice: '2000' })

    expect(captured.filter.price).toEqual({ $gte: 100, $lte: 2000 })
  })

  it('applies a lone min price bound', async () => {
    const captured = mockQuery([])

    await productService.list({ minPrice: '100' })

    expect(captured.filter.price).toEqual({ $gte: 100 })
  })

  it('ignores blank price params', async () => {
    const captured = mockQuery([])

    await productService.list({ minPrice: '', maxPrice: '   ' })

    expect(captured.filter.price).toBeUndefined()
  })

  it('rejects a non-numeric price bound', async () => {
    mockQuery([])

    await expect(productService.list({ minPrice: 'cheap' })).rejects.toMatchObject({
      statusCode: 400,
      field: 'minPrice',
    })
  })

  it('rejects a negative price bound', async () => {
    mockQuery([])

    await expect(productService.list({ maxPrice: '-5' })).rejects.toMatchObject({
      statusCode: 400,
      field: 'maxPrice',
    })
  })

  it('rejects an inverted price range', async () => {
    mockQuery([])

    await expect(
      productService.list({ minPrice: '500', maxPrice: '100' }),
    ).rejects.toMatchObject({ statusCode: 400, field: 'minPrice' })
  })

  it('combines keyword, category and price filters', async () => {
    const captured = mockQuery([makeProduct()], 1)

    await productService.list({
      keyword: 'earrings',
      category: 'Accessories',
      minPrice: 100,
      maxPrice: 2000,
    })

    expect(captured.filter.isActive).toBe(true)
    expect(captured.filter.category).toBe('accessories')
    expect(captured.filter.price).toEqual({ $gte: 100, $lte: 2000 })
    expect(captured.filter.$or).toHaveLength(4)
  })

  it('matches the brand facet case-insensitively but exactly', async () => {
    const captured = mockQuery([makeProduct()], 1)

    await productService.list({ brand: 'urban threads' })

    expect(captured.filter.brand).toBeInstanceOf(RegExp)
    expect(captured.filter.brand.source).toBe('^urban threads$')
    expect(captured.filter.brand.flags).toContain('i')
  })

  it('applies a minimum rating floor and rejects out-of-range values', async () => {
    const captured = mockQuery([makeProduct()], 1)

    await productService.list({ minRating: '4' })
    expect(captured.filter.averageRating).toEqual({ $gte: 4 })

    await expect(productService.list({ minRating: '7' })).rejects.toMatchObject({
      statusCode: 400,
    })
  })

  it('paginates with the `limit` alias and reports the envelope', async () => {
    const captured = mockQuery([makeProduct()], 40)

    const result = await productService.list({ page: '3', limit: '12' })

    expect(captured.skip).toBe(24)
    expect(captured.limit).toBe(12)
    expect(result).toMatchObject({ page: 3, pageSize: 12, total: 40 })
  })

  it('paginates with the contract `pageSize` name', async () => {
    const captured = mockQuery([], 0)

    await productService.list({ page: '2', pageSize: '5' })

    expect(captured.skip).toBe(5)
    expect(captured.limit).toBe(5)
  })

  it('defaults to a newest-first sort, with an id tiebreaker for stable paging', async () => {
    const captured = mockQuery([])

    await productService.list({})

    expect(captured.sort).toEqual({ createdAt: -1, _id: -1 })
  })

  it('supports price and name sorts', async () => {
    let captured = mockQuery([])
    await productService.list({ sort: 'price_asc' })
    expect(captured.sort).toEqual({ price: 1, _id: -1 })

    vi.restoreAllMocks()
    captured = mockQuery([])
    await productService.list({ sort: 'name_asc' })
    expect(captured.sort).toEqual({ name: 1, _id: -1 })
  })

  it('rejects an unknown sort key', async () => {
    mockQuery([])

    await expect(productService.list({ sort: 'cheapest' })).rejects.toMatchObject({
      statusCode: 400,
      field: 'sort',
    })
  })

  it('returns an empty data array rather than an error when nothing matches', async () => {
    mockQuery([], 0)

    const result = await productService.list({ keyword: 'nothing-matches-this' })

    expect(result.data).toEqual([])
    expect(result.total).toBe(0)
  })

  it('never exposes merchantId in the public projection', async () => {
    mockQuery([makeProduct()], 1)

    const result = await productService.list({})

    expect(result.data[0]).not.toHaveProperty('merchantId')
    expect(result.data[0]).toMatchObject({
      name: 'Rose Gold Earrings',
      category: 'accessories',
      price: 1299,
      stock: 7,
      isActive: true,
    })
  })
})

describe('productService.getById (public detail)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('returns an active product without merchantId for an anonymous visitor', async () => {
    const product = makeProduct()
    vi.spyOn(Product, 'findById').mockResolvedValue(product)

    const result = await productService.getById(product._id.toString())

    expect(result.id).toBe(product._id.toString())
    expect(result).not.toHaveProperty('merchantId')
  })

  it('404s on a malformed ObjectId without hitting the database', async () => {
    const findById = vi.spyOn(Product, 'findById')

    await expect(productService.getById('not-an-id')).rejects.toMatchObject({
      statusCode: 404,
    })
    expect(findById).not.toHaveBeenCalled()
  })

  it('404s when the product does not exist', async () => {
    vi.spyOn(Product, 'findById').mockResolvedValue(null)

    await expect(
      productService.getById(new mongoose.Types.ObjectId().toString()),
    ).rejects.toMatchObject({ statusCode: 404 })
  })

  it('404s on an inactive product for an anonymous visitor', async () => {
    const product = makeProduct({ isActive: false })
    vi.spyOn(Product, 'findById').mockResolvedValue(product)

    await expect(productService.getById(product._id.toString())).rejects.toMatchObject({
      statusCode: 404,
    })
  })

  it('404s on an inactive product for a different merchant', async () => {
    const product = makeProduct({ isActive: false })
    vi.spyOn(Product, 'findById').mockResolvedValue(product)

    await expect(
      productService.getById(product._id.toString(), {
        id: new mongoose.Types.ObjectId().toString(),
        role: 'merchant',
      }),
    ).rejects.toMatchObject({ statusCode: 404 })
  })

  it('lets the owning merchant preview their inactive product', async () => {
    const product = makeProduct({ isActive: false })
    vi.spyOn(Product, 'findById').mockResolvedValue(product)

    const result = await productService.getById(product._id.toString(), {
      id: MERCHANT_ID.toString(),
      role: 'merchant',
    })

    expect(result.isActive).toBe(false)
    expect(result.merchantId).toBe(MERCHANT_ID.toString())
  })

  it('returns an out-of-stock product instead of hiding it', async () => {
    const product = makeProduct({ stock: 0 })
    vi.spyOn(Product, 'findById').mockResolvedValue(product)

    const result = await productService.getById(product._id.toString())

    expect(result.stock).toBe(0)
  })
})
