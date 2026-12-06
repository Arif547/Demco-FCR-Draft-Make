// scripts/restore.js - put a backup made by scripts/backup.js back into the database.
//
//   npm run restore -- backups/2026-12-06T14-30-00           shows what it would do (changes nothing)
//   npm run restore -- backups/2026-12-06T14-30-00 --yes     does it
//   add --only=users,projects   to restore only some collections
//   add --drop                  to empty each collection first (otherwise documents are added/overwritten by _id)
//
// This writes to the database named by MONGODB_URI. Check which database that is before you use --yes.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const readline = require('readline');
const dns = require('dns');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config({ path: path.join(__dirname, '..', '.env') });
if (process.env.DNS_SERVERS) dns.setServers(process.env.DNS_SERVERS.split(',').map((s) => s.trim()).filter(Boolean));

const { EJSON } = mongoose.mongo.BSON;
const has = (flag) => process.argv.includes(flag);
const argValue = (name) => {
    const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.slice(name.length + 3) : null;
};

async function main() {
    const dirArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
    if (!dirArg) throw new Error('Say which backup folder to restore, e.g. npm run restore -- backups/2026-12-06T14-30-00');
    const dir = path.resolve(dirArg);
    if (!fs.existsSync(path.join(dir, 'manifest.json'))) throw new Error(`${dir} is not a backup folder (no manifest.json)`);
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    const only = argValue('only') ? argValue('only').split(',').map((s) => s.trim()) : null;
    const names = Object.keys(manifest.collections).filter((n) => !only || only.includes(n));
    const apply = has('--yes');

    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/fcr_generator', { serverSelectionTimeoutMS: 8000 });
    const db = mongoose.connection.db;
    console.log(`Backup from ${manifest.createdAt} (database "${manifest.database}")`);
    console.log(`Target database: "${db.databaseName}"${has('--drop') ? '  (collections will be emptied first)' : ''}\n`);

    for (const name of names) {
        const info = manifest.collections[name];
        if (!apply) {
            console.log(`  would restore ${name}: ${info.documents} documents`);
            continue;
        }
        const col = db.collection(name);
        if (has('--drop')) await col.deleteMany({});
        const rl = readline.createInterface({ input: fs.createReadStream(path.join(dir, `${name}.ndjson.gz`)).pipe(zlib.createGunzip()), crlfDelay: Infinity });
        let batch = [];
        let total = 0;
        const flush = async () => {
            if (!batch.length) return;
            await col.bulkWrite(batch.map((doc) => ({ replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true } })), { ordered: false });
            total += batch.length;
            batch = [];
        };
        for await (const line of rl) {
            if (!line.trim()) continue;
            batch.push(EJSON.parse(line, { relaxed: false }));
            if (batch.length >= 500) await flush();
        }
        await flush();
        console.log(`  ${name}: restored ${total} documents`);
    }
    if (!apply) console.log('\nNothing was changed. Add --yes to restore.');
}

main()
    .catch((error) => {
        console.error('Restore failed:', error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
