const models = require('../../models');

// Creates every collection and builds all indexes declared in the schemas.
module.exports = {
  async up() {
    for (const [name, Model] of Object.entries(models)) {
      if (typeof Model.createCollection !== 'function') continue; // skip constants
      try {
        await Model.createCollection();
      } catch (e) {
        // collection already exists
      }
      await Model.syncIndexes();
      console.log(`  collection ready: ${name}`);
    }
  },
};
