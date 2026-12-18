/**
 * Demo catalogue data: realistic shopping items for the storefront, consumed by
 * `scripts/seedCatalogue.js`. Image URLs point at Amazon's media CDN; the UI
 * shows a neutral placeholder if an image host is unreachable. Categories are
 * limited to the departments the storefront UI renders.
 */

// The two storefront merchants every demo product is listed under.
const MERCHANTS = [
  { key: 'merchant1', name: 'Merchant One', email: 'merchant1@gmail.com' },
  { key: 'merchant2', name: 'Merchant Two', email: 'merchant2@gmail.com' },
]

// Non-merchant demo logins created alongside the catalogue.
const ACCOUNTS = [
  { name: 'Shopverse Admin', email: 'admin@gmail.com', role: 'admin' },
  { name: 'Demo Customer', email: 'customer@gmail.com', role: 'customer' },
]

// Each product tags its source brand key; this maps those keys onto the two
// merchants above.
const PRODUCT_MERCHANT_MAP = {
  urban: 'merchant1',
  gadget: 'merchant1',
  home: 'merchant2',
  pantry: 'merchant2',
}

const PRODUCTS = [
  // Urban Threads - clothing, footwear, accessories
  {
    merchant: 'urban',
    brand: 'Urban Threads',
    name: 'Classic Cotton Crew Tee',
    description: 'Soft, breathable 100% cotton crew-neck t-shirt in a relaxed everyday fit.',
    price: 6.01,
    category: 'clothing',
    stock: 50,
    imageUrl: 'https://m.media-amazon.com/images/I/61ug1Om3kxL._SY879_.jpg',
  },
  {
    merchant: 'urban',
    brand: 'Urban Threads',
    name: 'Slim Fit Denim Jeans',
    description: 'Mid-rise slim fit jeans made from stretch denim for all-day comfort.',
    price: 22.88,
    category: 'clothing',
    stock: 25,
    imageUrl: 'https://m.media-amazon.com/images/I/519McQEMMrL._SX679_.jpg',
  },
  {
    merchant: 'urban',
    brand: 'Urban Threads',
    name: 'Lightweight Bomber Jacket',
    description: 'Water-resistant bomber jacket with ribbed cuffs, ideal for transitional weather.',
    price: 33.72,
    category: 'clothing',
    stock: 12,
    imageUrl: 'https://m.media-amazon.com/images/I/61CqfQUvBlL._SY879_.jpg',
  },
  {
    merchant: 'urban',
    brand: 'Urban Threads',
    name: 'Everyday Canvas Sneakers',
    description: 'Low-top canvas sneakers with a cushioned insole, available for daily wear.',
    price: 19.26,
    category: 'footwear',
    stock: 0,
    imageUrl: 'https://m.media-amazon.com/images/I/61rwK6CjkxL._SY695_.jpg',
  },
  {
    merchant: 'urban',
    brand: 'Urban Threads',
    name: 'Merino Wool Beanie',
    description: 'Warm merino wool beanie, hand-knit with a classic ribbed pattern.',
    price: 8.42,
    category: 'accessories',
    stock: 40,
    imageUrl: 'https://m.media-amazon.com/images/I/71IDCHhvtNL._SX679_.jpg',
  },

  // Gadget Hub - electronics
  {
    merchant: 'gadget',
    brand: 'Gadget Hub',
    name: 'Song Wireless Noise-Cancelling Headphones',
    description: 'Over-ear Bluetooth headphones with active noise cancellation and 30-hour battery life.',
    price: 337.34,
    category: 'electronics',
    stock: 18,
    imageUrl: 'https://m.media-amazon.com/images/I/61JI1UpiU4L._AC_UY327_FMwebp_QL65_.jpg',
  },
  {
    merchant: 'gadget',
    brand: 'Gadget Hub',
    name: 'Wireless Headphones',
    description: 'Over-ear Bluetooth headphones and 20-hour battery life.',
    price: 96.37,
    category: 'electronics',
    stock: 18,
    imageUrl: 'https://m.media-amazon.com/images/I/51rpbVmi9XL._AC_UY327_FMwebp_QL65_.jpg',
  },
  {
    merchant: 'gadget',
    brand: 'Gadget Hub',
    name: 'USB-C Fast Charger 65W',
    description: 'Compact GaN charger with dual USB-C ports supporting fast charging for phones and laptops.',
    price: 27.7,
    category: 'electronics',
    stock: 60,
    imageUrl: 'https://m.media-amazon.com/images/I/61sy28OxwJL._AC_UY327_FMwebp_QL65_.jpg',
  },
  {
    merchant: 'gadget',
    brand: 'Gadget Hub',
    name: 'Smart Fitness Band',
    description: 'Water-resistant fitness band tracking heart rate, sleep and step count with a week-long battery.',
    price: 42.16,
    category: 'electronics',
    stock: 22,
    imageUrl: 'https://m.media-amazon.com/images/I/71GVC-I+omL._AC_UL480_FMwebp_QL65_.jpg',
  },
  {
    merchant: 'gadget',
    brand: 'Gadget Hub',
    name: 'Mini Portable Bluetooth Speaker',
    description: 'Compact splash-proof speaker delivering rich bass for outdoor and indoor listening.',
    price: 24.08,
    category: 'electronics',
    stock: 0,
    imageUrl: 'https://m.media-amazon.com/images/I/71EVb0xUA1L._AC_UY327_FMwebp_QL65_.jpg',
  },
  {
    merchant: 'gadget',
    brand: 'Gadget Hub',
    name: '10000mAh Power Bank',
    description: 'Slim power bank with two output ports and fast-charging support for phones and tablets.',
    price: 18.06,
    category: 'electronics',
    stock: 35,
    imageUrl: 'https://m.media-amazon.com/images/I/71c6namRSHL._AC_UY327_FMwebp_QL65_.jpg',
  },

  // Home & Hearth - home-living (seedService category home-goods mapped to the UI slug)
  {
    merchant: 'home',
    brand: 'Home & Hearth',
    name: 'Non-Stick Ceramic Cookware Set',
    description: 'Five-piece non-stick ceramic cookware set, oven-safe and suitable for all stovetops.',
    price: 60.23,
    category: 'home-living',
    stock: 15,
    imageUrl: 'https://m.media-amazon.com/images/I/61bbjGbh6dL._AC_UL480_FMwebp_QL65_.jpg',
  },
  {
    merchant: 'home',
    brand: 'Home & Hearth',
    name: 'Memory Foam Pillow (Set of 2)',
    description: 'Contoured memory foam pillows with a breathable cover, designed for neck support.',
    price: 21.67,
    category: 'home-living',
    stock: 30,
    imageUrl: 'https://m.media-amazon.com/images/I/61XmYiEBsML._AC_SX416_CB1169409_QL70_.jpg',
  },
  {
    merchant: 'home',
    brand: 'Home & Hearth',
    name: 'Stainless Steel French Press',
    description: 'Double-walled stainless steel French press that keeps coffee hot for longer.',
    price: 15.65,
    category: 'home-living',
    stock: 20,
    imageUrl: 'https://m.media-amazon.com/images/I/61PdQpkYDJL._AC_UY327_FMwebp_QL65_.jpg',
  },
  {
    merchant: 'home',
    brand: 'Home & Hearth',
    name: 'Scented Soy Candle Trio',
    description: 'Set of three hand-poured soy candles in lavender, vanilla and sandalwood scents.',
    price: 10.83,
    category: 'home-living',
    stock: 0,
    imageUrl: 'https://m.media-amazon.com/images/I/61O5KwWkm5L._AC_SX416_CB1169409_QL70_.jpg',
  },
  {
    merchant: 'home',
    brand: 'Home & Hearth',
    name: 'Cotton Bath Towel Set',
    description: 'Six-piece 100% cotton bath towel set, soft and highly absorbent.',
    price: 19.26,
    category: 'home-living',
    stock: 28,
    imageUrl: 'https://m.media-amazon.com/images/I/71s0WqXoyAL._AC_UL480_FMwebp_QL65_.jpg',
  },

  // Fresh Pantry - grocery
  {
    merchant: 'pantry',
    brand: 'Fresh Pantry',
    name: 'Organic Rolled Oats 1kg',
    description: 'Whole-grain rolled oats, certified organic and sourced from local farms.',
    price: 4.2,
    category: 'grocery',
    stock: 100,
    imageUrl: 'https://m.media-amazon.com/images/I/81rN6ovMMPL._AC_UL480_FMwebp_QL65_.jpg',
  },
  {
    merchant: 'pantry',
    brand: 'Fresh Pantry',
    name: 'Cold-Pressed Olive Oil 500ml',
    description: 'Extra virgin olive oil, cold-pressed and bottled for maximum flavour retention.',
    price: 10.83,
    category: 'grocery',
    stock: 45,
    imageUrl: 'https://m.media-amazon.com/images/I/71089EODIaL._SX679_.jpg',
  },
  {
    merchant: 'pantry',
    brand: 'Fresh Pantry',
    name: 'Assorted Herbal Tea Box (20 bags)',
    description: 'A caffeine-free assortment of chamomile, peppermint and hibiscus herbal teas.',
    price: 6.01,
    category: 'grocery',
    stock: 60,
    imageUrl: 'https://m.media-amazon.com/images/I/71y7Yq19ThL._AC_UL480_FMwebp_QL65_.jpg',
  },
  {
    merchant: 'pantry',
    brand: 'Fresh Pantry',
    name: 'Raw Forest Honey 500g',
    description: 'Unprocessed raw honey harvested from forest apiaries, rich in natural enzymes.',
    price: 7.82,
    category: 'grocery',
    stock: 0,
    imageUrl: 'https://m.media-amazon.com/images/I/71GlG952JZL._AC_SX416_CB1169409_QL70_.jpg',
  },
  {
    merchant: 'pantry',
    brand: 'Fresh Pantry',
    name: 'Mixed Nuts & Dried Fruit Pack',
    description: 'A protein-rich trail mix of almonds, cashews, raisins and dried cranberries.',
    price: 9.02,
    category: 'grocery',
    stock: 55,
    imageUrl: 'https://m.media-amazon.com/images/I/61dyYkauKOL._AC_UL480_FMwebp_QL65_.jpg',
  },
]

module.exports = { MERCHANTS, ACCOUNTS, PRODUCT_MERCHANT_MAP, PRODUCTS }
