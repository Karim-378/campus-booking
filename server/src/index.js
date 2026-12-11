const http = require('http');
const config = require('./config');
const app = require('./app');
const { connect } = require('./db/connect');
const migrate = require('./db/migrate');
const realtime = require('./services/realtime');
const jobs = require('./services/jobs');

async function main() {
  try {
    await connect();
  } catch (e) {
    console.error('\nCould not connect to MongoDB. Check MONGODB_URI in server/.env and that MongoDB is running.');
    console.error(e.message);
    process.exit(1);
  }
  await migrate(); // idempotent: safe on every boot (handy on free hosting tiers)
  const server = http.createServer(app);
  realtime.init(server);
  jobs.start();
  server.listen(config.port, () => console.log(`API listening on :${config.port}`));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
