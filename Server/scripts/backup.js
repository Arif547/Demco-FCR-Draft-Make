// scripts/backup.js - save a copy of the whole database to files you can keep.
//
//   npm run backup                 -> backups/2026-12-06T14-30-00/<collection>.ndjson.gz
//   npm run backup -- --keep=14    -> also delete the oldest copies, keeping the newest 14
//
// Why: MongoDB Atlas' free tier has no automatic backups. Run this on a schedule (see DEPLOY.md),
// and keep the files somewhere other than this computer. They contain everyone's data: don't commit them.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const { Readable } = require('stream');
const dns = require('dns');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config({ path: path.join(__dirname, '..', '.env') });
if (process.env.DNS_SERVERS) dns.setServers(process.env.DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean));

const { EJSON } = mongoose.mongo.BSON;
const ROOT = path.join(__dirname, '..', 'backups');

const argValue = (name) => {
    const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.slice(name.length + 3) : null;
};

/** One JSON document per line, so a huge collection never has to fit in memory */
async function* lines(cursor) {
    for await (const doc of cursor) yield `${EJSON.stringify(doc, { relaxed: false })}\n`;
}

async function main() {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/fcr_generator', { serverSelectionTimeoutMS: 8000 });
    const db = mongoose.connection.db;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const dir = path.join(ROOT, stamp);
    fs.mkdirSync(dir, { recursive: true });

    const collections = (await db.listCollections({}, { nameOnly: true }).toArray())
        .map((c) => c.name)
        .filter((n) => !n.startsWith('system.'));

    const manifest = { createdAt: new Date().toISOString(), database: db.databaseName, collections: {} };
    for (const name of collections) {
        const file = path.join(dir, `${name}.ndjson.gz`);
        await pipeline(Readable.from(lines(db.collection(name).find({}))), zlib.createGzip(), fs.createWriteStream(file));
        manifest.collections[name] = { documents: await db.collection(name).countDocuments({}), bytes: fs.statSync(file).size };
        console.log(`  ${name}: ${manifest.collections[name].documents} documents`);
    }
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
    console.log(`\nBackup saved to ${dir}`);

    const keep = Number(argValue('keep'));
    if (Number.isInteger(keep) && keep > 0 && fs.existsSync(ROOT)) {
        const old = fs.readdirSync(ROOT).filter((n) => /^\d{4}-\d\d-\d\dT/.test(n)).sort().slice(0, -keep);
        old.forEach((n) => fs.rmSync(path.join(ROOT, n), { recursive: true, force: true }));
        if (old.length) console.log(`Removed ${old.length} older ${old.length === 1 ? 'backup' : 'backups'} (keeping ${keep}).`);
    }
}

main()
    .catch((error) => {
        console.error('Backup failed:', error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
