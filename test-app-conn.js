
const { connectDB } = require('./lib/db.ts');
const dotenv = require('dotenv');
dotenv.config();

async function testMainApp() {
    try {
        console.log("Testing connection using lib/db.ts...");
        await connectDB();
        console.log("✅ Main app connection via lib/db.ts successful!");
        process.exit(0);
    } catch (err) {
        console.error("❌ Main app connection failed:");
        console.error(err);
        process.exit(1);
    }
}

testMainApp();
