// config/db.js - MongoDB connection configuration
const mongoose = require('mongoose');
const dns = require('dns');

// Optional: override the DNS servers Node uses (e.g. DNS_SERVERS=8.8.8.8,1.1.1.1).
// Needed on machines where Node picks a local resolver that refuses the SRV
// lookups behind mongodb+srv:// URIs (error: querySrv ECONNREFUSED).
if (process.env.DNS_SERVERS) {
    dns.setServers(process.env.DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean));
}

const connectDB = async () => {
    try {
        const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/fcr_generator';

        const conn = await mongoose.connect(mongoURI, {
            // Connection pool settings for production
            maxPoolSize: 10,
            serverSelectionTimeoutMS: 5000,
            socketTimeoutMS: 45000,
        });

        console.log(`MongoDB Connected: ${conn.connection.host}`);

        // Handle connection events
        mongoose.connection.on('error', (err) => {
            console.error('MongoDB connection error:', err);
        });

        mongoose.connection.on('disconnected', () => {
            console.warn('MongoDB disconnected. Attempting to reconnect...');
        });

        mongoose.connection.on('reconnected', () => {
            console.log('MongoDB reconnected');
        });

        return conn;
    } catch (error) {
        console.error('MongoDB connection error:', error);
        process.exit(1);
    }
};

module.exports = connectDB;
