process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const mongoose = require('mongoose')

const Wallet = require('../../src/models/Wallet')
const WalletTransaction = require('../../src/models/WalletTransaction')
const walletService = require('../../src/services/walletService')
const { ConflictError } = require('../../src/utilities/AppError')

const CUSTOMER_ID = new mongoose.Types.ObjectId().toString()
const WALLET_ID = new mongoose.Types.ObjectId()
const ORDER_ID = new mongoose.Types.ObjectId()

function walletDoc(overrides = {}) {
  return {
    _id: WALLET_ID,
    customerId: CUSTOMER_ID,
    balance: 0,
    ...overrides,
  }
}

describe('walletService', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  describe('getOrCreateForCustomer', () => {
    it('returns the existing wallet without creating a new one', async () => {
      const wallet = walletDoc({ balance: 50 })
      vi.spyOn(Wallet, 'findOne').mockResolvedValue(wallet)
      const createSpy = vi.spyOn(Wallet, 'create')

      const result = await walletService.getOrCreateForCustomer(CUSTOMER_ID)

      expect(result).toBe(wallet)
      expect(createSpy).not.toHaveBeenCalled()
    })

    it('creates a zero-balance wallet on first use', async () => {
      vi.spyOn(Wallet, 'findOne').mockResolvedValue(null)
      vi.spyOn(Wallet, 'create').mockResolvedValue(walletDoc())

      const result = await walletService.getOrCreateForCustomer(CUSTOMER_ID)

      expect(Wallet.create).toHaveBeenCalledWith({ customerId: CUSTOMER_ID, balance: 0 })
      expect(result.balance).toBe(0)
    })
  })

  describe('getForCustomer', () => {
    it('returns the balance and transaction history newest-first', async () => {
      vi.spyOn(Wallet, 'findOne').mockResolvedValue(walletDoc({ balance: 42.5 }))
      const sort = vi.fn().mockResolvedValue([
        {
          _id: new mongoose.Types.ObjectId(),
          type: 'cashback_credit',
          amount: 10,
          orderId: ORDER_ID,
          createdAt: new Date('2026-01-02'),
        },
      ])
      vi.spyOn(WalletTransaction, 'find').mockReturnValue({ sort })

      const result = await walletService.getForCustomer(CUSTOMER_ID)

      expect(result.balance).toBe(42.5)
      expect(result.transactions).toHaveLength(1)
      expect(result.transactions[0]).toMatchObject({
        type: 'cashback_credit',
        amount: 10,
        orderId: ORDER_ID.toString(),
      })
      expect(sort).toHaveBeenCalledWith({ createdAt: -1 })
    })
  })

  describe('credit', () => {
    it('increments the balance and logs a cashback_credit transaction', async () => {
      vi.spyOn(Wallet, 'findOne').mockResolvedValue(walletDoc({ balance: 10 }))
      vi.spyOn(Wallet, 'findOneAndUpdate').mockResolvedValue(walletDoc({ balance: 15 }))
      vi.spyOn(WalletTransaction, 'create').mockResolvedValue({})

      const result = await walletService.credit(CUSTOMER_ID, 5, { orderId: ORDER_ID })

      expect(result.balance).toBe(15)
      expect(WalletTransaction.create).toHaveBeenCalledWith({
        walletId: WALLET_ID,
        type: 'cashback_credit',
        amount: 5,
        orderId: ORDER_ID,
      })
    })

    it('is a no-op for a zero or negative amount', async () => {
      vi.spyOn(Wallet, 'findOne').mockResolvedValue(walletDoc({ balance: 10 }))
      const updateSpy = vi.spyOn(Wallet, 'findOneAndUpdate')
      const createSpy = vi.spyOn(WalletTransaction, 'create')

      await walletService.credit(CUSTOMER_ID, 0)

      expect(updateSpy).not.toHaveBeenCalled()
      expect(createSpy).not.toHaveBeenCalled()
    })
  })

  describe('debit', () => {
    it('atomically decrements the balance and logs a spend_debit transaction', async () => {
      vi.spyOn(Wallet, 'findOne').mockResolvedValue(walletDoc({ balance: 20 }))
      vi.spyOn(Wallet, 'findOneAndUpdate').mockResolvedValue(walletDoc({ balance: 12 }))
      vi.spyOn(WalletTransaction, 'create').mockResolvedValue({ _id: 'txn1' })

      const result = await walletService.debit(CUSTOMER_ID, 8, { orderId: ORDER_ID })

      expect(result.wallet.balance).toBe(12)
      expect(result.transactionId).toBe('txn1')
      expect(Wallet.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: WALLET_ID, balance: { $gte: 8 } },
        { $inc: { balance: -8 } },
        { new: true },
      )
      expect(WalletTransaction.create).toHaveBeenCalledWith({
        walletId: WALLET_ID,
        type: 'spend_debit',
        amount: -8,
        orderId: ORDER_ID,
      })
    })

    it('rejects a debit larger than the available balance', async () => {
      vi.spyOn(Wallet, 'findOne').mockResolvedValue(walletDoc({ balance: 5 }))
      vi.spyOn(Wallet, 'findOneAndUpdate').mockResolvedValue(null)

      await expect(walletService.debit(CUSTOMER_ID, 50)).rejects.toBeInstanceOf(ConflictError)
    })

    it('is a no-op for a zero amount', async () => {
      vi.spyOn(Wallet, 'findOne').mockResolvedValue(walletDoc({ balance: 5 }))

      const result = await walletService.debit(CUSTOMER_ID, 0)

      expect(result.transactionId).toBeNull()
    })
  })

  describe('releaseDebit', () => {
    it('refunds the balance and deletes the stray transaction', async () => {
      vi.spyOn(Wallet, 'updateOne').mockResolvedValue({})
      vi.spyOn(WalletTransaction, 'deleteOne').mockResolvedValue({})

      await walletService.releaseDebit(CUSTOMER_ID, 8, 'txn1')

      expect(Wallet.updateOne).toHaveBeenCalledWith(
        { customerId: CUSTOMER_ID },
        { $inc: { balance: 8 } },
      )
      expect(WalletTransaction.deleteOne).toHaveBeenCalledWith({ _id: 'txn1' })
    })

    it('is a no-op for a zero amount', async () => {
      const updateSpy = vi.spyOn(Wallet, 'updateOne')

      await walletService.releaseDebit(CUSTOMER_ID, 0, 'txn1')

      expect(updateSpy).not.toHaveBeenCalled()
    })
  })

  describe('reverse', () => {
    it('reverses the full amount when the balance covers it', async () => {
      vi.spyOn(Wallet, 'findOne').mockResolvedValue(walletDoc({ balance: 30 }))
      vi.spyOn(Wallet, 'findOneAndUpdate').mockResolvedValue(walletDoc({ balance: 20 }))
      vi.spyOn(WalletTransaction, 'create').mockResolvedValue({})

      await walletService.reverse(CUSTOMER_ID, 10, { orderId: ORDER_ID })

      expect(Wallet.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: WALLET_ID, balance: { $gte: 10 } },
        { $inc: { balance: -10 } },
        { new: true },
      )
      expect(WalletTransaction.create).toHaveBeenCalledWith({
        walletId: WALLET_ID,
        type: 'reversal',
        amount: -10,
        orderId: ORDER_ID,
      })
      expect(WalletTransaction.create).toHaveBeenCalledTimes(1)
    })

    it('floors at zero and records the unrecovered shortfall separately', async () => {
      vi.spyOn(Wallet, 'findOne').mockResolvedValue(walletDoc({ balance: 4 }))
      vi.spyOn(Wallet, 'findOneAndUpdate').mockResolvedValue(walletDoc({ balance: 0 }))
      vi.spyOn(WalletTransaction, 'create').mockResolvedValue({})

      await walletService.reverse(CUSTOMER_ID, 10, { orderId: ORDER_ID })

      expect(Wallet.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: WALLET_ID, balance: { $gte: 4 } },
        { $inc: { balance: -4 } },
        { new: true },
      )
      expect(WalletTransaction.create).toHaveBeenNthCalledWith(1, {
        walletId: WALLET_ID,
        type: 'reversal',
        amount: -4,
        orderId: ORDER_ID,
      })
      expect(WalletTransaction.create).toHaveBeenNthCalledWith(2, {
        walletId: WALLET_ID,
        type: 'shortfall_adjustment',
        amount: -6,
        orderId: ORDER_ID,
      })
    })

    it('records only a shortfall_adjustment when the balance is already zero', async () => {
      vi.spyOn(Wallet, 'findOne').mockResolvedValue(walletDoc({ balance: 0 }))
      const updateSpy = vi.spyOn(Wallet, 'findOneAndUpdate')
      vi.spyOn(WalletTransaction, 'create').mockResolvedValue({})

      await walletService.reverse(CUSTOMER_ID, 10, { orderId: ORDER_ID })

      expect(updateSpy).not.toHaveBeenCalled()
      expect(WalletTransaction.create).toHaveBeenCalledTimes(1)
      expect(WalletTransaction.create).toHaveBeenCalledWith({
        walletId: WALLET_ID,
        type: 'shortfall_adjustment',
        amount: -10,
        orderId: ORDER_ID,
      })
    })

    it('is a no-op for a zero amount', async () => {
      vi.spyOn(Wallet, 'findOne').mockResolvedValue(walletDoc({ balance: 10 }))
      const createSpy = vi.spyOn(WalletTransaction, 'create')

      await walletService.reverse(CUSTOMER_ID, 0)

      expect(createSpy).not.toHaveBeenCalled()
    })
  })
})
