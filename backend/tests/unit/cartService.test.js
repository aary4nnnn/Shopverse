process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const mongoose = require('mongoose')

const Cart = require('../../src/models/Cart')
const Product = require('../../src/models/Product')
const cartService = require('../../src/services/cartService')
const {
  ConflictError,
  NotFoundError,
  ValidationError,
} = require('../../src/utilities/AppError')

const CUSTOMER_ID = new mongoose.Types.ObjectId().toString()
const PRODUCT_ID = new mongoose.Types.ObjectId().toString()
const OTHER_PRODUCT_ID = new mongoose.Types.ObjectId().toString()

function productDoc(overrides = {}) {
  return {
    _id: new mongoose.Types.ObjectId(PRODUCT_ID),
    name: 'Aurora Desk Lamp',
    description: 'A warm, dimmable desk lamp.',
    price: 49.99,
    category: 'lighting',
    imageUrl: '',
    stock: 5,
    isActive: true,
    ...overrides,
  }
}

function cartDoc(items = []) {
  return {
    customerId: CUSTOMER_ID,
    items,
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    save: vi.fn().mockResolvedValue(undefined),
  }
}

function cartItem(productId, quantity) {
  return { productId: new mongoose.Types.ObjectId(productId), quantity }
}

describe('cartService', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('creates an empty cart on first read', async () => {
    vi.spyOn(Cart, 'findOne').mockResolvedValue(null)
    vi.spyOn(Cart, 'create').mockResolvedValue(cartDoc([]))

    const cart = await cartService.get(CUSTOMER_ID)

    expect(Cart.create).toHaveBeenCalledWith({ customerId: CUSTOMER_ID, items: [] })
    expect(cart).toMatchObject({ items: [], itemCount: 0, total: 0, totalQuantity: 0 })
  })

  it('adds an item and computes the line subtotal and total from current prices', async () => {
    const doc = cartDoc([])
    vi.spyOn(Cart, 'findOne').mockResolvedValue(doc)
    vi.spyOn(Product, 'findById').mockResolvedValue(productDoc())
    vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])

    const cart = await cartService.addItem(CUSTOMER_ID, { productId: PRODUCT_ID, quantity: 2 })

    expect(doc.save).toHaveBeenCalled()
    expect(cart.items).toHaveLength(1)
    expect(cart.items[0]).toMatchObject({ productId: PRODUCT_ID, quantity: 2, lineSubtotal: 99.98 })
    expect(cart.total).toBe(99.98)
    expect(cart.totalQuantity).toBe(2)
  })

  it('merges a repeat add into the existing line instead of duplicating it', async () => {
    const doc = cartDoc([cartItem(PRODUCT_ID, 1)])
    vi.spyOn(Cart, 'findOne').mockResolvedValue(doc)
    vi.spyOn(Product, 'findById').mockResolvedValue(productDoc())
    vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])

    const cart = await cartService.addItem(CUSTOMER_ID, { productId: PRODUCT_ID, quantity: 2 })

    expect(doc.items).toHaveLength(1)
    expect(cart.items[0].quantity).toBe(3)
  })

  it('refuses an add that would exceed current stock', async () => {
    vi.spyOn(Cart, 'findOne').mockResolvedValue(cartDoc([cartItem(PRODUCT_ID, 4)]))
    vi.spyOn(Product, 'findById').mockResolvedValue(productDoc({ stock: 5 }))

    await expect(
      cartService.addItem(CUSTOMER_ID, { productId: PRODUCT_ID, quantity: 2 }),
    ).rejects.toBeInstanceOf(ConflictError)
  })

  it.each([0, -1, 2.5, 'two'])('rejects the invalid quantity %s', async (quantity) => {
    vi.spyOn(Cart, 'findOne').mockResolvedValue(cartDoc([]))
    vi.spyOn(Product, 'findById').mockResolvedValue(productDoc())

    await expect(
      cartService.addItem(CUSTOMER_ID, { productId: PRODUCT_ID, quantity }),
    ).rejects.toMatchObject({ name: ValidationError.name, field: 'quantity' })
  })

  it('refuses to add a de-listed product', async () => {
    vi.spyOn(Product, 'findById').mockResolvedValue(productDoc({ isActive: false }))

    await expect(
      cartService.addItem(CUSTOMER_ID, { productId: PRODUCT_ID, quantity: 1 }),
    ).rejects.toBeInstanceOf(NotFoundError)
  })

  it('updates a line quantity within stock', async () => {
    const doc = cartDoc([cartItem(PRODUCT_ID, 1)])
    vi.spyOn(Cart, 'findOne').mockResolvedValue(doc)
    vi.spyOn(Product, 'findById').mockResolvedValue(productDoc())
    vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])

    const cart = await cartService.updateItem(CUSTOMER_ID, PRODUCT_ID, { quantity: 4 })

    expect(cart.items[0].quantity).toBe(4)
    expect(cart.total).toBe(199.96)
  })

  it('refuses to update an item that is not in the cart', async () => {
    vi.spyOn(Cart, 'findOne').mockResolvedValue(cartDoc([]))
    vi.spyOn(Product, 'findById').mockResolvedValue(productDoc())

    await expect(
      cartService.updateItem(CUSTOMER_ID, PRODUCT_ID, { quantity: 1 }),
    ).rejects.toBeInstanceOf(NotFoundError)
  })

  it('removes an item and recalculates the total', async () => {
    const doc = cartDoc([cartItem(PRODUCT_ID, 2), cartItem(OTHER_PRODUCT_ID, 1)])
    vi.spyOn(Cart, 'findOne').mockResolvedValue(doc)
    vi.spyOn(Product, 'find').mockResolvedValue([
      productDoc({ _id: new mongoose.Types.ObjectId(OTHER_PRODUCT_ID), price: 10, name: 'Mug' }),
    ])

    const cart = await cartService.removeItem(CUSTOMER_ID, PRODUCT_ID)

    expect(doc.items).toHaveLength(1)
    expect(cart.total).toBe(10)
  })

  it('clears every line', async () => {
    const doc = cartDoc([cartItem(PRODUCT_ID, 2)])
    vi.spyOn(Cart, 'findOne').mockResolvedValue(doc)
    vi.spyOn(Product, 'find').mockResolvedValue([])

    const cart = await cartService.clear(CUSTOMER_ID)

    expect(doc.save).toHaveBeenCalled()
    expect(cart.items).toEqual([])
    expect(cart.total).toBe(0)
  })

  it('flags a line whose stock dropped below the stored quantity', async () => {
    vi.spyOn(Cart, 'findOne').mockResolvedValue(cartDoc([cartItem(PRODUCT_ID, 3)]))
    vi.spyOn(Product, 'find').mockResolvedValue([productDoc({ stock: 1 })])

    const cart = await cartService.get(CUSTOMER_ID)

    expect(cart.items[0].exceedsStock).toBe(true)
    expect(cart.hasUnavailableItems).toBe(true)
    expect(cart.total).toBe(0)
  })
})
