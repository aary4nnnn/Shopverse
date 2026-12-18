const request = require('supertest')

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const app = require('../../src/app')
const searchService = require('../../src/services/searchService')
const { ValidationError } = require('../../src/utilities/AppError')

describe('/api/search integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('returns autocomplete suggestions without any authentication', async () => {
    const suggestions = {
      data: [
        { type: 'category', label: 'accessories', term: 'accessories', value: 'accessories' },
        { type: 'product', id: 'p1', label: 'Rose Gold Earrings', term: 'Rose Gold Earrings' },
      ],
      keyword: 'ear',
    }
    const spy = vi.spyOn(searchService, 'getSuggestions').mockResolvedValue(suggestions)

    const response = await request(app).get('/api/search/suggestions?keyword=ear&limit=5')

    expect(response.status).toBe(200)
    expect(response.body).toEqual(suggestions)
    expect(spy).toHaveBeenCalledWith('ear', '5')
  })

  it('accepts the `q` alias for the keyword', async () => {
    const spy = vi.spyOn(searchService, 'getSuggestions').mockResolvedValue({ data: [] })

    await request(app).get('/api/search/suggestions?q=lamp')

    expect(spy).toHaveBeenCalledWith('lamp', undefined)
  })

  it('returns trending searches', async () => {
    vi.spyOn(searchService, 'getTrending').mockResolvedValue({
      data: [{ term: 'earrings', count: 12, source: 'searches' }],
    })

    const response = await request(app).get('/api/search/trending')

    expect(response.status).toBe(200)
    expect(response.body.data[0].term).toBe('earrings')
  })

  it('returns did-you-mean alternatives for a fruitless keyword', async () => {
    vi.spyOn(searchService, 'getAlternatives').mockResolvedValue({
      data: [{ type: 'category', label: 'lighting', term: 'lighting', value: 'lighting' }],
      keyword: 'lightng lamp',
    })

    const response = await request(app).get('/api/search/alternatives?keyword=lightng%20lamp')

    expect(response.status).toBe(200)
    expect(response.body.data[0].term).toBe('lighting')
  })

  it('records a committed search term', async () => {
    const spy = vi
      .spyOn(searchService, 'recordSearch')
      .mockResolvedValue({ term: 'earrings', count: 3 })

    const response = await request(app).post('/api/search/record').send({ term: 'Earrings' })

    expect(response.status).toBe(201)
    expect(response.body).toEqual({ term: 'earrings', count: 3 })
    expect(spy).toHaveBeenCalledWith('Earrings')
  })

  it('rejects a term that is too short with the shared error envelope', async () => {
    vi.spyOn(searchService, 'recordSearch').mockRejectedValue(
      new ValidationError('Search term must be at least 2 characters', 'term'),
    )

    const response = await request(app).post('/api/search/record').send({ term: 'a' })

    expect(response.status).toBe(400)
    expect(response.body.error.code).toBe('VALIDATION_ERROR')
  })
})
