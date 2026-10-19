const { createSourceLoader: createLoader } = require('./source-loader.cjs');

// Preserve the original callable-loader API for input fixtures.
function createSourceLoader(mocks = {}) {
  return createLoader({ mocks });
}

module.exports = { createSourceLoader, loadSource: createSourceLoader() };
