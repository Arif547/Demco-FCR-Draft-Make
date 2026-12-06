// middleware/validate.js - Input validation middleware using express-validator
const { validationResult } = require('express-validator');

/**
 * Middleware to check validation results from express-validator chains.
 * Place after your validation rules in the route chain.
 * 
 * Usage:
 *   router.post('/projects', 
 *     [body('name').notEmpty().trim()], 
 *     handleValidation, 
 *     createProject
 *   );
 */
const handleValidation = (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
        return res.status(400).json({
            error: 'Validation Error',
            details: errors.array().map(err => ({
                field: err.path,
                message: err.msg,
                value: err.value
            }))
        });
    }

    next();
};

module.exports = { handleValidation };
