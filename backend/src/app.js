const express = require('express')
const cors = require('cors')

const env = require('./config/env')
const requestLogger = require('./middleware/requestLogger')
const errorHandler = require('./middleware/errorHandler')
const { NotFoundError } = require('./utilities/AppError')
const authRoutes = require('./routes/authRoutes')
const addressRoutes = require('./routes/addressRoutes')
const productRoutes = require('./routes/productRoutes')
const searchRoutes = require('./routes/searchRoutes')
const devRoutes = require('./routes/devRoutes')
const cartRoutes = require('./routes/cartRoutes')
const orderRoutes = require('./routes/orderRoutes')
const reviewRoutes = require('./routes/reviewRoutes')
const myReviewRoutes = require('./routes/myReviewRoutes')
const couponRoutes = require('./routes/couponRoutes')
const walletRoutes = require('./routes/walletRoutes')
const adminRoutes = require('./routes/adminRoutes')

const app = express()

app.use(cors())
app.use(express.json())
app.use(requestLogger)

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok' })
})

app.use('/api/auth', authRoutes)
app.use('/api/addresses', addressRoutes)
app.use('/api/products', productRoutes)
app.use('/api/search', searchRoutes)
app.use('/api/cart', cartRoutes)
app.use('/api/orders', orderRoutes)
app.use('/api/products/:productId/reviews', reviewRoutes)
app.use('/api/reviews/mine', myReviewRoutes)
app.use('/api/coupons', couponRoutes)
app.use('/api/wallet', walletRoutes)
app.use('/api/admin', adminRoutes)

// Destructive, unauthenticated-by-design seeding utility (not a spec'd user
// story) — never mounted in production so it can't be reached outside local/demo use.
if (env.nodeEnv !== 'production') {
  app.use('/api/dev', devRoutes)
}

app.use((req, res, next) => {
  next(new NotFoundError(`No route for ${req.method} ${req.originalUrl}`))
})

// Error handler must be registered last so it catches errors from every
// route/middleware above it (constitution §4).
app.use(errorHandler)

module.exports = app
