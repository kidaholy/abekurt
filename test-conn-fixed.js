
const mongoose = require('mongoose');
const dns = require('dns');
require('dotenv').config();

// Apply simple DNS fix for SRV
dns.setServers(['8.8.8.8', '8.8.4.4']);

async function testConn() {
    try {
        console.log("Connecting to:", process.env.MONGODB_URI);
        await mongoose.connect(process.env.MONGODB_URI, { 
            serverSelectionTimeoutMS: 3000,
            family: 4 // Force IPv4
        });
        console.log("✅ Connected successfully!");
        await mongoose.disconnect();
    } catch (err) {
        console.error("❌ Connection failed:");
        console.error(err);
    }
}

testConn();
