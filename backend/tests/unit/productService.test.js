process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const mongoose = require('mongoose')

const Product = require('../../src/models/Product')
const productService = require('../../src/services/productService')
const { ForbiddenError, NotFoundError, ValidationError } = require('../../src/utilities/AppError')

const MERCHANT_ID = new mongoose.Types.ObjectId().toString()
const OTHER_MERCHANT_ID = new mongoose.Types.ObjectId().toString()
const PRODUCT_ID = new mongoose.Types.ObjectId().toString()

function validInput(overrides = {}) {
  return {
    name: 'Aurora Desk Lamp',
    description: 'A warm, dimmable desk lamp with a brushed aluminium finish.',
    price: 49.99,
    category: 'Lighting',
    stock: 12,
    ...overrides,
  }
}

function productDoc(overrides = {}) {
  return {
    _id: PRODUCT_ID,
    merchantId: MERCHANT_ID,
    ...validInput(),
    category: 'lighting',
    imageUrl: '',
    isActive: true,
    averageRating: 0,
    save: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('productService', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('creates a product owned by the requesting merchant', async () => {
    vi.spyOn(Product, 'create').mockImplementation(async (doc) => ({ _id: PRODUCT_ID, ...doc }))

    const product = await productService.create(MERCHANT_ID, validInput())

    expect(Product.create).toHaveBeenCalledWith(
      expect.objectContaining({ merchantId: MERCHANT_ID, category: 'lighting' }),
    )
    expect(product).toMatchObject({ id: PRODUCT_ID, merchantId: MERCHANT_ID, stock: 12 })
  })

  it.each([
    ['price', { price: -1 }],
    ['stock', { stock: 2.5 }],
    ['name', { name: 'x' }],
    ['imageUrl', { imageUrl: 'not-a-url' }],
  ])('rejects an invalid %s', async (field, overrides) => {
    await expect(productService.create(MERCHANT_ID, validInput(overrides))).rejects.toMatchObject({
      name: ValidationError.name,
      field,
    })
  })

  it('refuses to update another merchant’s product', async () => {
    vi.spyOn(Product, 'findById').mockResolvedValue(productDoc())

    await expect(
      productService.update(PRODUCT_ID, OTHER_MERCHANT_ID, { price: 10 }),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('applies a partial update without requiring every field', async () => {
    const doc = productDoc()
    vi.spyOn(Product, 'findById').mockResolvedValue(doc)

    const product = await productService.update(PRODUCT_ID, MERCHANT_ID, { stock: 0 })

    expect(doc.save).toHaveBeenCalled()
    expect(product.stock).toBe(0)
    expect(product.name).toBe('Aurora Desk Lamp')
  })

  it('soft-deletes instead of removing the document', async () => {
    const doc = productDoc()
    vi.spyOn(Product, 'findById').mockResolvedValue(doc)

    const product = await productService.softDelete(PRODUCT_ID, MERCHANT_ID)

    expect(doc.save).toHaveBeenCalled()
    expect(product.isActive).toBe(false)
  })

  it('reports a missing product as not found', async () => {
    vi.spyOn(Product, 'findById').mockResolvedValue(null)

    await expect(productService.getMine(PRODUCT_ID, MERCHANT_ID)).rejects.toBeInstanceOf(
      NotFoundError,
    )
  })

  it('scopes the merchant listing to its own products', async () => {
    const query = {
      sort: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([productDoc()]),
    }
    vi.spyOn(Product, 'find').mockReturnValue(query)
    vi.spyOn(Product, 'countDocuments').mockResolvedValue(1)

    const result = await productService.listMine(MERCHANT_ID, { status: 'active' })

    expect(Product.find).toHaveBeenCalledWith({ merchantId: MERCHANT_ID, isActive: true })
    expect(result).toMatchObject({ page: 1, total: 1 })
    expect(result.data).toHaveLength(1)
  })
})
