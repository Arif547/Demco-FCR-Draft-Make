// middleware/requireAdmin.js - only site admins (use after verifyToken)
const User = require('../models/User');
const { isAdminUser } = require('../config/billing');

const requireAdmin = async (req, res, next) => {
    try {
        const user = await User.findOne({ firebaseUid: req.user.uid });
        if (!isAdminUser(user)) {
            return res.status(403).json({ error: 'Admins only' });
        }
        req.dbUser = user;
        next();
    } catch (error) {
        console.error('Admin check failed:', error);
        res.status(500).json({ error: 'Admin check failed' });
    }
};

module.exports = { requireAdmin };
