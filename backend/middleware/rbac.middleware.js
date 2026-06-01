/**
 * Role-Based Access Control (RBAC) middleware factory
 * Usage: router.post('/admin-only', allowRoles('system_admin'), controller)
 */
const allowRoles = (...allowedRoles) => {
  return (req, res, next) => {
    // Require JWT to be verified first
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    const userRole = req.user.role;

    // Check if user's role is in the allowed list
    if (!allowedRoles.includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Required roles: ${allowedRoles.join(', ')}. Your role: ${userRole}`,
      });
    }

    next();
  };
};

module.exports = {
  allowRoles,
};
