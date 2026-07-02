const express    = require('express');
const authenticate = require('../middleware/auth.middleware');
const allowRoles   = require('../middleware/rbac.middleware');
const {
  listProperties,
  createProperty,
  updateProperty,
  deleteProperty,
  listUnits,
  createUnit,
} = require('../controllers/property.controller');

const router = express.Router();

const managerOrAdmin = [authenticate, allowRoles('property_manager', 'system_admin')];

router.get ('/',            ...managerOrAdmin, listProperties);
router.post('/',            ...managerOrAdmin, createProperty);
router.patch('/:id',        ...managerOrAdmin, updateProperty);
router.delete('/:id',       ...managerOrAdmin, deleteProperty);

router.get ('/:id/units',   ...managerOrAdmin, listUnits);
router.post('/:id/units',   ...managerOrAdmin, createUnit);

module.exports = router;
