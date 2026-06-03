
const mongoose = require('mongoose');
const env = require('dotenv').config().parsed;

async function test() {
  try {
    console.log("Using URI from .env:", process.env.MONGODB_URI);
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    console.log("✅ Successfully connected to MongoDB from .env values!");
    await mongoose.disconnect();
  } catch (err) {
    console.error("❌ Connection failed with .env value:");
    console.error(err.message);
  }
}
test();
