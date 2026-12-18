const express = require('express')
const addressController = require('../controllers/addressController')
const authenticate = require('../middleware/authenticate')

const router = express.Router()

// The address book belongs to whoever is signed in; no role restriction.
router.use(authenticate)

router.get('/', addressController.listAddresses)
router.post('/', addressController.createAddress)
router.patch('/:id', addressController.updateAddress)
router.post('/:id/default', addressController.setDefaultAddress)
router.delete('/:id', addressController.deleteAddress)

module.exports = router
