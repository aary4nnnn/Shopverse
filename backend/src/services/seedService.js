const mongoose = require('mongoose')

const User = require('../models/User')
const Product = require('../models/Product')
const SECURITY_QUESTIONS = require('../config/securityQuestions')
const { hash } = require('../utilities/hash')

// Shared demo credentials — documented in the route's response so whoever
// seeds a dev/demo environment can log in as any merchant immediately.
const DEMO_PASSWORD = 'Shopverse123!'
const DEMO_SECURITY_ANSWER = 'Buddy'

const MERCHANT_SEEDS = [
  {
    name: 'Aarav Mehta',
    email: 'aarav.mehta@shopverse-demo.test',
    brand: 'Urban Threads',
    products: [
      {
        name: 'Classic Cotton Crew Tee',
        description: 'Soft, breathable 100% cotton crew-neck t-shirt in a relaxed everyday fit.',
        price: 6.01,
        category: 'clothing',
        stock: 50,
        imageUrl: 'https://m.media-amazon.com/images/I/61ug1Om3kxL._SY879_.jpg',
      },
      {
        name: 'Slim Fit Denim Jeans',
        description: 'Mid-rise slim fit jeans made from stretch denim for all-day comfort.',
        price: 22.88,
        category: 'clothing',
        stock: 25,
        imageUrl: 'https://m.media-amazon.com/images/I/519McQEMMrL._SX679_.jpg',
      },
      {
        name: 'Lightweight Bomber Jacket',
        description: 'Water-resistant bomber jacket with ribbed cuffs, ideal for transitional weather.',
        price: 33.72,
        category: 'clothing',
        stock: 12,
        imageUrl: 'https://m.media-amazon.com/images/I/61CqfQUvBlL._SY879_.jpg',
      },
      {
        name: 'Everyday Canvas Sneakers',
        description: 'Low-top canvas sneakers with a cushioned insole, available for daily wear.',
        price: 19.26,
        category: 'footwear',
        stock: 0,
        imageUrl: 'https://m.media-amazon.com/images/I/61rwK6CjkxL._SY695_.jpg',
      },
      {
        name: 'Merino Wool Beanie',
        description: 'Warm merino wool beanie, hand-knit with a classic ribbed pattern.',
        price: 8.42,
        category: 'accessories',
        stock: 40,
        imageUrl: 'https://m.media-amazon.com/images/I/71IDCHhvtNL._SX679_.jpg',
      },
    ],
  },
  {
    name: 'Priya Nair',
    email: 'priya.nair@shopverse-demo.test',
    brand: 'Gadget Hub',
    products: [
      {
        name: 'Song Wireless Noise-Cancelling Headphones',
        description: 'Over-ear Bluetooth headphones with active noise cancellation and 30-hour battery life.',
        price: 337.34,
        category: 'electronics',
        stock: 18,
        imageUrl: 'https://m.media-amazon.com/images/I/61JI1UpiU4L._AC_UY327_FMwebp_QL65_.jpg',
      },
      {
        name: 'Wireless Headphones',
        description: 'Over-ear Bluetooth headphones and 20-hour battery life.',
        price: 96.37,
        category: 'electronics',
        stock: 18,
        imageUrl: 'https://m.media-amazon.com/images/I/51rpbVmi9XL._AC_UY327_FMwebp_QL65_.jpg',
      },
      {
        name: 'USB-C Fast Charger 65W',
        description: 'Compact GaN charger with dual USB-C ports supporting fast charging for phones and laptops.',
        price: 27.7,
        category: 'electronics',
        stock: 60,
        imageUrl: 'https://m.media-amazon.com/images/I/61sy28OxwJL._AC_UY327_FMwebp_QL65_.jpg',
      },
      {
        name: 'Smart Fitness Band',
        description: 'Water-resistant fitness band tracking heart rate, sleep and step count with a week-long battery.',
        price: 42.16,
        category: 'electronics',
        stock: 22,
        imageUrl: 'https://m.media-amazon.com/images/I/71GVC-I+omL._AC_UL480_FMwebp_QL65_.jpg',
      },
      {
        name: 'Mini Portable Bluetooth Speaker',
        description: 'Compact splash-proof speaker delivering rich bass for outdoor and indoor listening.',
        price: 24.08,
        category: 'electronics',
        stock: 0,
        imageUrl: 'https://m.media-amazon.com/images/I/71EVb0xUA1L._AC_UY327_FMwebp_QL65_.jpg',
      },
      {
        name: '10000mAh Power Bank',
        description: 'Slim power bank with two output ports and fast-charging support for phones and tablets.',
        price: 18.06,
        category: 'electronics',
        stock: 35,
        imageUrl: 'https://m.media-amazon.com/images/I/71c6namRSHL._AC_UY327_FMwebp_QL65_.jpg',
      },
    ],
  },
  {
    name: 'Noah Williams',
    email: 'noah.williams@shopverse-demo.test',
    brand: 'Home & Hearth',
    products: [
      {
        name: 'Non-Stick Ceramic Cookware Set',
        description: 'Five-piece non-stick ceramic cookware set, oven-safe and suitable for all stovetops.',
        price: 60.23,
        category: 'home-goods',
        stock: 15,
        imageUrl: 'https://m.media-amazon.com/images/I/61bbjGbh6dL._AC_UL480_FMwebp_QL65_.jpg',
      },
      {
        name: 'Memory Foam Pillow (Set of 2)',
        description: 'Contoured memory foam pillows with a breathable cover, designed for neck support.',
        price: 21.67,
        category: 'home-goods',
        stock: 30,
        imageUrl: 'https://m.media-amazon.com/images/I/61XmYiEBsML._AC_SX416_CB1169409_QL70_.jpg',
      },
      {
        name: 'Stainless Steel French Press',
        description: 'Double-walled stainless steel French press that keeps coffee hot for longer.',
        price: 15.65,
        category: 'home-goods',
        stock: 20,
        imageUrl: 'https://m.media-amazon.com/images/I/61PdQpkYDJL._AC_UY327_FMwebp_QL65_.jpg',
      },
      {
        name: 'Scented Soy Candle Trio',
        description: 'Set of three hand-poured soy candles in lavender, vanilla and sandalwood scents.',
        price: 10.83,
        category: 'home-goods',
        stock: 0,
        imageUrl: 'https://m.media-amazon.com/images/I/61O5KwWkm5L._AC_SX416_CB1169409_QL70_.jpg',
      },
      {
        name: 'Cotton Bath Towel Set',
        description: 'Six-piece 100% cotton bath towel set, soft and highly absorbent.',
        price: 19.26,
        category: 'home-goods',
        stock: 28,
        imageUrl: 'https://m.media-amazon.com/images/I/71s0WqXoyAL._AC_UL480_FMwebp_QL65_.jpg',
      },
    ],
  },
  {
    name: 'Sara Ahmed',
    email: 'sara.ahmed@shopverse-demo.test',
    brand: 'Fresh Pantry',
    products: [
      {
        name: 'Organic Rolled Oats 1kg',
        description: 'Whole-grain rolled oats, certified organic and sourced from local farms.',
        price: 4.2,
        category: 'grocery',
        stock: 100,
        imageUrl: 'https://m.media-amazon.com/images/I/81rN6ovMMPL._AC_UL480_FMwebp_QL65_.jpg',
      },
      {
        name: 'Cold-Pressed Olive Oil 500ml',
        description: 'Extra virgin olive oil, cold-pressed and bottled for maximum flavour retention.',
        price: 10.83,
        category: 'grocery',
        stock: 45,
        imageUrl: 'https://m.media-amazon.com/images/I/71089EODIaL._SX679_.jpg',
      },
      {
        name: 'Assorted Herbal Tea Box (20 bags)',
        description: 'A caffeine-free assortment of chamomile, peppermint and hibiscus herbal teas.',
        price: 6.01,
        category: 'grocery',
        stock: 60,
        imageUrl: 'https://m.media-amazon.com/images/I/71y7Yq19ThL._AC_UL480_FMwebp_QL65_.jpg',
      },
      {
        name: 'Raw Forest Honey 500g',
        description: 'Unprocessed raw honey harvested from forest apiaries, rich in natural enzymes.',
        price: 7.82,
        category: 'grocery',
        stock: 0,
        imageUrl: 'https://m.media-amazon.com/images/I/71GlG952JZL._AC_SX416_CB1169409_QL70_.jpg',
      },
      {
        name: 'Mixed Nuts & Dried Fruit Pack',
        description: 'A protein-rich trail mix of almonds, cashews, raisins and dried cranberries.',
        price: 9.02,
        category: 'grocery',
        stock: 55,
        imageUrl: 'https://m.media-amazon.com/images/I/61dyYkauKOL._AC_UL480_FMwebp_QL65_.jpg',
      },
    ],
  },
]

/**
 * Deletes every document from every currently registered Mongoose model.
 * Deliberately generic (rather than naming `User`/`Product` explicitly) so
 * it continues to wipe *all* existing data — per the route's contract — as
 * later user stories register more models (Cart, Order, Coupon, Wallet, ...).
 */
async function clearAllCollections() {
  const modelNames = mongoose.modelNames()
  await Promise.all(modelNames.map((name) => mongoose.model(name).deleteMany({})))
  return modelNames
}

/** Creates the demo merchants and their product listings. */
async function seedMerchantsAndProducts() {
  const passwordHash = await hash(DEMO_PASSWORD)
  const securityAnswerHash = await hash(DEMO_SECURITY_ANSWER)

  let productCount = 0
  const merchants = []

  for (const seed of MERCHANT_SEEDS) {
    const merchant = await User.create({
      name: seed.name,
      email: seed.email,
      passwordHash,
      role: 'merchant',
      securityQuestion: SECURITY_QUESTIONS[0],
      securityAnswerHash,
    })

    await Product.insertMany(
      seed.products.map((product) => ({
        brand: seed.brand ?? '',
        ...product,
        merchantId: merchant._id,
      })),
    )

    productCount += seed.products.length
    merchants.push({ id: merchant._id.toString(), name: merchant.name, email: merchant.email })
  }

  return { merchants, productCount, demoPassword: DEMO_PASSWORD }
}

/** Wipes all existing data and replaces it with the fixed mock dataset above. */
async function resetAndSeed() {
  const clearedCollections = await clearAllCollections()
  const { merchants, productCount, demoPassword } = await seedMerchantsAndProducts()

  return {
    clearedCollections,
    merchantsCreated: merchants.length,
    productsCreated: productCount,
    merchants,
    demoPassword,
  }
}

module.exports = { resetAndSeed }
