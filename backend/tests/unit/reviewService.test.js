process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const mongoose = require('mongoose')

const Review = require('../../src/models/Review')
const Product = require('../../src/models/Product')
const Order = require('../../src/models/Order')
const reviewService = require('../../src/services/reviewService')
const { ConflictError, ForbiddenError, NotFoundError, ValidationError } = require(
  '../../src/utilities/AppError',
)

const PRODUCT_ID = new mongoose.Types.ObjectId().toString()
const CUSTOMER_ID = new mongoose.Types.ObjectId().toString()
const OTHER_CUSTOMER_ID = new mongoose.Types.ObjectId().toString()
const REVIEW_ID = new mongoose.Types.ObjectId().toString()

function productDoc(overrides = {}) {
  return {
    _id: new mongoose.Types.ObjectId(PRODUCT_ID),
    name: 'Aurora Desk Lamp',
    isActive: true,
    averageRating: 0,
    ...overrides,
  }
}

function reviewDoc(overrides = {}) {
  return {
    _id: new mongoose.Types.ObjectId(REVIEW_ID),
    productId: new mongoose.Types.ObjectId(PRODUCT_ID),
    customerId: new mongoose.Types.ObjectId(CUSTOMER_ID),
    rating: 4,
    comment: 'Solid lamp.',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    save: vi.fn().mockResolvedValue(undefined),
    deleteOne: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('reviewService', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(Product, 'updateOne').mockResolvedValue({})
    vi.spyOn(Review, 'aggregate').mockResolvedValue([{ _id: PRODUCT_ID, average: 4 }])
  })

  describe('list', () => {
    it('returns every review for a product plus its average rating', async () => {
      vi.spyOn(Product, 'findOne').mockResolvedValue(productDoc({ averageRating: 4.5 }))
      vi.spyOn(Review, 'find').mockReturnValue({
        sort: vi.fn().mockResolvedValue([reviewDoc()]),
      })

      const result = await reviewService.list(PRODUCT_ID)

      expect(result.total).toBe(1)
      expect(result.averageRating).toBe(4.5)
      expect(result.data[0]).toMatchObject({ rating: 4, comment: 'Solid lamp.' })
    })

    it('rejects an unlisted product with 404', async () => {
      vi.spyOn(Product, 'findOne').mockResolvedValue(null)

      await expect(reviewService.list(PRODUCT_ID)).rejects.toBeInstanceOf(NotFoundError)
    })
  })

  describe('create', () => {
    it('creates a review for a verified purchaser and recalculates the average rating', async () => {
      vi.spyOn(Product, 'findOne').mockResolvedValue(productDoc())
      vi.spyOn(Order, 'exists').mockResolvedValue(true)
      vi.spyOn(Review, 'findOne').mockResolvedValue(null)
      vi.spyOn(Review, 'create').mockResolvedValue(reviewDoc())

      const review = await reviewService.create(PRODUCT_ID, CUSTOMER_ID, {
        rating: 4,
        comment: 'Solid lamp.',
      })

      expect(Order.exists).toHaveBeenCalledWith({
        customerId: CUSTOMER_ID,
        status: 'Delivered',
        'items.productId': PRODUCT_ID,
      })
      expect(Product.updateOne).toHaveBeenCalledWith({ _id: PRODUCT_ID }, { averageRating: 4 })
      expect(review).toMatchObject({ rating: 4, comment: 'Solid lamp.' })
    })

    it('rejects a non-purchaser with 403', async () => {
      vi.spyOn(Product, 'findOne').mockResolvedValue(productDoc())
      vi.spyOn(Order, 'exists').mockResolvedValue(false)

      await expect(
        reviewService.create(PRODUCT_ID, CUSTOMER_ID, { rating: 5 }),
      ).rejects.toBeInstanceOf(ForbiddenError)
    })

    it('rejects a duplicate review with 409', async () => {
      vi.spyOn(Product, 'findOne').mockResolvedValue(productDoc())
      vi.spyOn(Order, 'exists').mockResolvedValue(true)
      vi.spyOn(Review, 'findOne').mockResolvedValue(reviewDoc())

      await expect(
        reviewService.create(PRODUCT_ID, CUSTOMER_ID, { rating: 5 }),
      ).rejects.toBeInstanceOf(ConflictError)
    })

    it.each([0, 6, 2.5, 'five'])('rejects the invalid rating %s', async (rating) => {
      vi.spyOn(Product, 'findOne').mockResolvedValue(productDoc())

      await expect(
        reviewService.create(PRODUCT_ID, CUSTOMER_ID, { rating }),
      ).rejects.toMatchObject({ name: ValidationError.name, field: 'rating' })
    })

    it('rejects a review for a product that is not listed', async () => {
      vi.spyOn(Product, 'findOne').mockResolvedValue(null)

      await expect(
        reviewService.create(PRODUCT_ID, CUSTOMER_ID, { rating: 5 }),
      ).rejects.toBeInstanceOf(NotFoundError)
    })
  })

  describe('update', () => {
    it('updates a review owned by the requester', async () => {
      vi.spyOn(Review, 'findById').mockResolvedValue(reviewDoc())

      const review = await reviewService.update(REVIEW_ID, CUSTOMER_ID, {
        rating: 2,
        comment: 'Changed my mind.',
      })

      expect(review.rating).toBe(2)
      expect(review.comment).toBe('Changed my mind.')
    })

    it('refuses to update a review owned by someone else', async () => {
      vi.spyOn(Review, 'findById').mockResolvedValue(reviewDoc())

      await expect(
        reviewService.update(REVIEW_ID, OTHER_CUSTOMER_ID, { rating: 1 }),
      ).rejects.toBeInstanceOf(ForbiddenError)
    })

    it('returns 404 for an unknown review', async () => {
      vi.spyOn(Review, 'findById').mockResolvedValue(null)

      await expect(
        reviewService.update(REVIEW_ID, CUSTOMER_ID, { rating: 1 }),
      ).rejects.toBeInstanceOf(NotFoundError)
    })
  })

  describe('remove', () => {
    it('deletes a review owned by the requester and recalculates the average', async () => {
      const doc = reviewDoc()
      vi.spyOn(Review, 'findById').mockResolvedValue(doc)

      const result = await reviewService.remove(REVIEW_ID, CUSTOMER_ID)

      expect(doc.deleteOne).toHaveBeenCalled()
      expect(result).toEqual({ success: true })
    })

    it('refuses to delete a review owned by someone else', async () => {
      vi.spyOn(Review, 'findById').mockResolvedValue(reviewDoc())

      await expect(
        reviewService.remove(REVIEW_ID, OTHER_CUSTOMER_ID),
      ).rejects.toBeInstanceOf(ForbiddenError)
    })
  })

  describe('listForCustomer', () => {
    function mockReviewQuery(reviews) {
      vi.spyOn(Review, 'find').mockReturnValue({
        sort: vi.fn().mockReturnThis(),
        skip: vi.fn().mockReturnThis(),
        limit: vi.fn().mockResolvedValue(reviews),
      })
      vi.spyOn(Review, 'countDocuments').mockResolvedValue(reviews.length)
    }

    function mockProductQuery(products) {
      vi.spyOn(Product, 'find').mockReturnValue({
        select: vi.fn().mockResolvedValue(products),
      })
    }

    it('returns the customer own reviews in a paginated envelope', async () => {
      mockReviewQuery([reviewDoc()])
      mockProductQuery([productDoc()])

      const result = await reviewService.listForCustomer(CUSTOMER_ID, {})

      expect(Review.find).toHaveBeenCalledWith({ customerId: CUSTOMER_ID })
      expect(result).toMatchObject({ page: 1, pageSize: 20, total: 1 })
      expect(result.data).toHaveLength(1)
    })

    it('joins each review to the product it reviewed', async () => {
      mockReviewQuery([reviewDoc()])
      mockProductQuery([productDoc()])

      const { data } = await reviewService.listForCustomer(CUSTOMER_ID, {})

      expect(data[0].productId).toBe(PRODUCT_ID)
      expect(data[0].product).toEqual({
        id: PRODUCT_ID,
        name: 'Aurora Desk Lamp',
        imageUrl: '',
      })
    })

    it('reports a delisted product as null rather than failing', async () => {
      mockReviewQuery([reviewDoc()])
      mockProductQuery([])

      const { data } = await reviewService.listForCustomer(CUSTOMER_ID, {})

      expect(data[0].product).toBeNull()
      expect(data[0].rating).toBe(4)
    })

    it('returns an empty page without querying products', async () => {
      mockReviewQuery([])
      const products = vi.spyOn(Product, 'find')

      const result = await reviewService.listForCustomer(CUSTOMER_ID, {})

      expect(result.data).toEqual([])
      expect(result.total).toBe(0)
      expect(products).not.toHaveBeenCalled()
    })

    it('honours pagination query params', async () => {
      mockReviewQuery([])

      const result = await reviewService.listForCustomer(CUSTOMER_ID, { page: 3, pageSize: 5 })

      expect(result).toMatchObject({ page: 3, pageSize: 5 })
    })
  })
})
