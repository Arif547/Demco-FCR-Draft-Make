// server.js - Production-ready Express Server for FCR SaaS
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

// Load environment variables
dotenv.config();

// Import config & routes
const connectDB = require('./config/db');
const authRoutes = require('./routes/auth');
const projectRoutes = require('./routes/projects');
const orgRoutes = require('./routes/organizations');
const billingRoutes = require('./routes/billing');
const adminRoutes = require('./routes/admin');
const siteRoutes = require('./routes/site');
const feedbackRoutes = require('./routes/feedback');
const { blockSuspended } = require('./middleware/blockSuspended');

const app = express();
const PORT = process.env.PORT || 5000;

// Behind Vercel / Railway / Render / nginx the real visitor address is in X-Forwarded-For.
// Without this every visitor looks like the proxy, so the rate limits below would be shared by everyone.
app.set('trust proxy', 1);

// ===========================================
// SECURITY MIDDLEWARE
// ===========================================

// Helmet: secure HTTP headers
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// CORS: restrict to allowed origins
const allowedOrigins = process.env.CORS_ORIGINS
    ? process.env.CORS_ORIGINS.split(',').map(o => o.trim())
    : ['http://localhost:5173', 'http://localhost:3000'];

app.use(cors({
    origin: (origin, callback) => {
        // Allow requests with no origin (mobile apps, curl, etc.) in development
        if (!origin && process.env.NODE_ENV !== 'production') {
            return callback(null, true);
        }
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        callback(new Error(`CORS: Origin ${origin} not allowed`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Rate limiting: prevent abuse
const isProduction = process.env.NODE_ENV === 'production';

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    // Offices share one IP and the app saves as people copy boxes, so this is generous: it stops abuse, not normal use
    max: 1000, // per IP per window
    skip: () => !isProduction, // no limit while developing locally
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: 'Too many requests',
        message: 'Please try again in a few minutes.',
    },
});

// Stricter rate limit for auth endpoints
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20, // Only 20 auth attempts per 15 min
    // Profile reads (GET /api/auth/me) happen on every page load; only count writes
    // such as register/sign-in, and don't limit at all while developing locally.
    skip: (req) => !isProduction || req.method === 'GET',
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: 'Too many authentication attempts',
        message: 'Please try again later.',
    },
});

// The Feedback form is open to everyone, so it is limited more: a few messages per hour per visitor
const feedbackLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 10,
    skip: () => !isProduction,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: 'Too many messages',
        message: 'You sent a lot of feedback just now. Please try again in an hour.',
    },
});

// ===========================================
// GENERAL MIDDLEWARE
// ===========================================

// Compression: gzip responses
app.use(compression());

// Request logging
if (process.env.NODE_ENV === 'production') {
    app.use(morgan('combined'));
} else {
    app.use(morgan('dev'));
}

// Body parsing with size limits
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ===========================================
// ROUTES
// ===========================================

// Health check (public)
app.get('/api/health', (req, res) => {
    res.json({
        status: 'OK',
        version: '2.0.0',
        timestamp: new Date().toISOString(),
        mongodb: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected',
        environment: process.env.NODE_ENV || 'development',
    });
});

// Auth routes (with auth-specific rate limiting)
app.use('/api/auth', authLimiter, authRoutes);

// Project routes (with general rate limiting)
app.use('/api/projects', apiLimiter, blockSuspended, projectRoutes);

// Organization routes
app.use('/api/organizations', apiLimiter, blockSuspended, orgRoutes);

// bKash billing (users) and the admin dashboard (site admins only)
app.use('/api/site', apiLimiter, siteRoutes);
app.use('/api/feedback', feedbackLimiter, feedbackRoutes);
app.use('/api/billing', apiLimiter, billingRoutes);
app.use('/api/admin', apiLimiter, adminRoutes);

// ===========================================
// ERROR HANDLING
// ===========================================

// CORS error handler
app.use((err, req, res, next) => {
    if (err.message && err.message.startsWith('CORS:')) {
        return res.status(403).json({
            error: 'CORS Error',
            message: 'This origin is not allowed to access this API.',
        });
    }
    next(err);
});

// Global error handler
app.use((error, req, res, next) => {
    console.error('Unhandled error:', error);

    const statusCode = error.statusCode || 500;
    const message = process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : error.message;

    res.status(statusCode).json({
        error: 'Server Error',
        message,
        ...(process.env.NODE_ENV !== 'production' && { stack: error.stack }),
    });
});

// 404 handler
app.use('*', (req, res) => {
    res.status(404).json({
        error: 'Not Found',
        message: `Route ${req.method} ${req.originalUrl} not found`,
    });
});

// ===========================================
// START SERVER
// ===========================================

const startServer = async () => {
    await connectDB();

    app.listen(PORT, () => {
        console.log(`\n🚀 FCR SaaS Server running on port ${PORT}`);
        console.log(`📋 Environment: ${process.env.NODE_ENV || 'development'}`);
        console.log(`❤️  Health check: http://localhost:${PORT}/api/health`);
        console.log(`🔐 Auth routes: /api/auth/*`);
        console.log(`📁 Project routes: /api/projects/*\n`);
    });
};

startServer().catch(console.error);

// Graceful shutdown
const gracefulShutdown = async (signal) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    await mongoose.connection.close();
    console.log('MongoDB connection closed.');
    process.exit(0);
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

module.exports = app; // Export for testing