const express    = require('express');
const authenticate = require('../middleware/auth.middleware');
const allowRoles   = require('../middleware/rbac.middleware');
const {
  listAvailableUnits,
  getUnit,
  updateUnit,
  deleteUnit,
  setUnitStatus,
} = require('../controllers/unit.controller');

const router = express.Router();

const managerOrAdmin = [authenticate, allowRoles('property_manager', 'system_admin')];

// Public routes — no auth required
router.get('/',    listAvailableUnits);   // ?status=available is the default; all returned rows are available
router.get('/:id', getUnit);

// Manager-only routes
router.patch ('/:id',        ...managerOrAdmin, updateUnit);
router.patch ('/:id/status', ...managerOrAdmin, setUnitStatus);
router.delete('/:id',        ...managerOrAdmin, deleteUnit);

module.exports = router;
