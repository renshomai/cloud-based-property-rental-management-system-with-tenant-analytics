const express    = require('express');
const authenticate = require('../middleware/auth.middleware');
const allowRoles   = require('../middleware/rbac.middleware');
const {
  upload,
  listAvailableUnits,
  getUnit,
  updateUnit,
  deleteUnit,
  setUnitStatus,
  getUnitPhotos,
  uploadUnitPhotos,
  deleteUnitPhoto,
  setCoverPhoto,
  servePhoto,
} = require('../controllers/unit.controller');

const router = express.Router();

const managerOrAdmin = [authenticate, allowRoles('property_manager', 'system_admin')];

// Public routes — no auth required
router.get('/',    listAvailableUnits);   // ?status=available is the default; all returned rows are available
router.get('/:id', getUnit);

// Photo routes (REV-10)
router.get ('/:id/photos',                    getUnitPhotos);          // public
router.get ('/photos/:photoId/file',           servePhoto);            // public — streams image from GCS
router.post('/:id/photos',                     ...managerOrAdmin, upload.array('photos', 10), uploadUnitPhotos);
router.delete('/:id/photos/:photoId',          ...managerOrAdmin, deleteUnitPhoto);
router.patch ('/:id/photos/:photoId/cover',    ...managerOrAdmin, setCoverPhoto);

// Manager-only routes
router.patch ('/:id',        ...managerOrAdmin, updateUnit);
router.patch ('/:id/status', ...managerOrAdmin, setUnitStatus);
router.delete('/:id',        ...managerOrAdmin, deleteUnit);

module.exports = router;
