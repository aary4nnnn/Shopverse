const express = require('express')

const productController = require('../controllers/productController')
const authenticate = require('../middleware/authenticate')
const optionalAuthenticate = require('../middleware/optionalAuthenticate')
const authorize = require('../middleware/authorize')

const router = express.Router()

const merchantOnly = [authenticate, authorize('merchant')]

// Public catalogue (User Story 3). Declared before the merchant routes that
// share the same verbs so the ordering below stays easy to read; `/mine`
// still precedes `/:id`, which is the only pair that can collide.
router.get('/', productController.listProducts)

// `/mine` is declared before `/:id` so it is never swallowed by the id param.
router.get('/mine', merchantOnly, productController.listMyProducts)
router.get('/mine/:id', merchantOnly, productController.getMyProduct)
router.get('/:id', optionalAuthenticate, productController.getProduct)
router.post('/', merchantOnly, productController.createProduct)
router.patch('/:id', merchantOnly, productController.updateProduct)
router.delete('/:id', merchantOnly, productController.deleteProduct)
router.post('/:id/restore', merchantOnly, productController.restoreProduct)

module.exports = router
