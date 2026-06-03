
const { MongoClient } = require('mongodb');
const dns = require('dns');

// Apply DNS fix for SRV records
dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);

// CONFIGURATION (Using Classic Strings to bypass DNS errors)
const SOURCE_URI = "mongodb://kidustekle2015:holyunion@ac-qmbtntv-shard-00-00.sse4mox.mongodb.net:27017,ac-qmbtntv-shard-00-01.sse4mox.mongodb.net:27017,ac-qmbtntv-shard-00-02.sse4mox.mongodb.net:27017/abekurt?ssl=true&replicaSet=atlas-2nz7zo-shard-0&authSource=admin";
const DEST_URI = "mongodb://kidayos2014:holyunion@ac-uahrabp-shard-00-00.kgvorqp.mongodb.net:27017,ac-uahrabp-shard-00-01.kgvorqp.mongodb.net:27017,ac-uahrabp-shard-00-02.kgvorqp.mongodb.net:27017/abekurt?ssl=true&replicaSet=atlas-1seb45-shard-0&authSource=admin";

async function migrate() {
    const sourceClient = new MongoClient(SOURCE_URI);
    const destClient = new MongoClient(DEST_URI);

    try {
        console.log("🔄 Connecting to Source Cluster...");
        await sourceClient.connect();
        console.log("✅ Connected to Source Cluster.");

        console.log("🔄 Connecting to Destination Cluster...");
        await destClient.connect();
        console.log("✅ Connected to Destination Cluster.");

        const sourceDb = sourceClient.db();
        const destDb = destClient.db();

        const collections = await sourceDb.listCollections().toArray();
        console.log(`📦 Found ${collections.length} collections to migrate.`);

        for (const colDef of collections) {
            const colName = colDef.name;
            // Skip system collections
            if (colName.startsWith('system.')) continue;

            console.log(`\n📄 Migrating collection: ${colName}...`);

            const sourceCol = sourceDb.collection(colName);
            const destCol = destDb.collection(colName);

            // Fetch all documents from source
            const docs = await sourceCol.find({}).toArray();
            console.log(`   - Found ${docs.length} documents.`);

            if (docs.length > 0) {
                // Clear destination collection
                await destCol.deleteMany({});
                console.log(`   - Cleared destination collection.`);

                // Insert into destination
                const result = await destCol.insertMany(docs);
                console.log(`   - Successfully inserted ${result.insertedCount} documents.`);
            } else {
                console.log(`   - Skipping empty collection.`);
            }
        }

        console.log("\n✨ Migration completed successfully!");

    } catch (err) {
        console.error("\n❌ Migration failed:");
        console.error(err);
    } finally {
        await sourceClient.close();
        await destClient.close();
    }
}

migrate();
