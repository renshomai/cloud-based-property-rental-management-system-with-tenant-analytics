const express      = require('express');
const router       = express.Router();
const ctrl         = require('../controllers/maintenance.controller');
const authenticate = require('../middleware/auth.middleware');
const allowRoles   = require('../middleware/rbac.middleware');
const multer       = require('multer');

const upload  = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const tenant  = [authenticate, allowRoles('tenant')];
const manager = [authenticate, allowRoles('property_manager', 'system_admin')];
const auth    = [authenticate];

// Route order matters — named paths before :id
router.get('/my',    ...tenant,  ctrl.myRequests);
router.get('/stats', ...manager, ctrl.getStats);
router.post('/log',  ...manager, upload.single('photo'), ctrl.logRequest);

router.post('/',   ...tenant,  upload.single('photo'), ctrl.submitRequest);
router.get('/',    ...manager, ctrl.listRequests);
router.patch('/:id',                      ...manager, ctrl.updateRequest);
router.get('/:id/photo',                  ...auth,    ctrl.viewPhoto);
router.post('/:id/resolution-photo',      ...tenant,  upload.single('photo'), ctrl.uploadResolutionPhoto);
router.get('/:id/resolution-photo',       ...auth,    ctrl.viewResolutionPhoto);
router.get('/:id',                        ...auth,    ctrl.getRequest);

module.exports = router;
