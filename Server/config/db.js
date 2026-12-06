// config/db.js - MongoDB connection configuration
const mongoose = require('mongoose');
const dns = require('dns');

// Optional: override the DNS servers Node uses (e.g. DNS_SERVERS=8.8.8.8,1.1.1.1).
// Needed on machines where Node picks a local resolver that refuses the SRV
// lookups behind mongodb+srv:// URIs (error: querySrv ECONNREFUSED).
if (process.env.DNS_SERVERS) {
    dns.setServers(process.env.DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean));
}

let connecting = null;
let listenersAdded = false;

/**
 * Connect to MongoDB. Safe to call many times: one attempt runs at a time and a connected
 * database is reused. Throws when it cannot connect (it does not stop the process), so a
 * hosting platform that runs the server as short-lived functions can simply try again on the next request.
 */
const connectDB = async () => {
    if (mongoose.connection.readyState === 1) return mongoose.connection;
    if (connecting) return connecting;
    connecting = (async () => {
        const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/fcr_generator';

        const conn = await mongoose.connect(mongoURI, {
            // Connection pool settings for production
            maxPoolSize: 10,
            serverSelectionTimeoutMS: 5000,
            socketTimeoutMS: 45000,
        });

        console.log(`MongoDB Connected: ${conn.connection.host}`);

        if (!listenersAdded) {
            listenersAdded = true;
            mongoose.connection.on('error', (err) => {
                console.error('MongoDB connection error:', err);
            });
            mongoose.connection.on('disconnected', () => {
                console.warn('MongoDB disconnected. Attempting to reconnect...');
            });
            mongoose.connection.on('reconnected', () => {
                console.log('MongoDB reconnected');
            });
        }
        return conn.connection;
    })();
    try {
        return await connecting;
    } finally {
        connecting = null;
    }
};

/**
 * Express middleware: make sure the database is connected before a request is handled.
 * If it is not, answer 503 so the visitor sees a clear message and the next request tries again.
 */
const requireDb = async (req, res, next) => {
    if (mongoose.connection.readyState === 1) return next();
    try {
        await connectDB();
        return next();
    } catch (error) {
        console.error('MongoDB is not reachable:', error.message);
        return res.status(503).json({
            error: 'Database unavailable',
            message: 'The service is busy right now. Please try again in a moment.',
        });
    }
};

module.exports = connectDB;
module.exports.requireDb = requireDb;
