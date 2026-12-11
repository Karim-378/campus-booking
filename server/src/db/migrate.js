/**
 * Tiny versioned migration runner (MongoDB has no built-in migrations).
 * Each file in ./migrations exports { up() } and runs once, in filename order.
 * Applied files are recorded in the `schemamigrations` collection.
 * To add a change: create migrations/003_your_change.js and run `npm run migrate`.
 */
const fs = require('fs');
const path = require('path');
const { connect, disconnect, mongoose } = require('./connect');

const MigrationRecord =
  mongoose.models.SchemaMigration ||
  mongoose.model(
    'SchemaMigration',
    new mongoose.Schema({
      name: { type: String, required: true, unique: true },
      applied_at: { type: Date, default: Date.now },
    })
  );

async function migrate() {
  await connect();
  const dir = path.join(__dirname, 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort();
  for (const file of files) {
    if (await MigrationRecord.exists({ name: file })) continue;
    // eslint-disable-next-line global-require, import/no-dynamic-require
    await require(path.join(dir, file)).up();
    await MigrationRecord.create({ name: file });
    console.log(`Applied migration ${file}`);
  }
}

if (require.main === module) {
  migrate()
    .then(() => {
      console.log('Migrations complete');
      return disconnect();
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}

module.exports = migrate;
