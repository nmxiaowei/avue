// Match the default-import interop supplied by browser bundlers. The installed
// Element Plus CJS FormItem directly constructs require('async-validator').
// Restore the module exports as soon as Element Plus captures the constructor.
const validatorPath = require.resolve('async-validator', { paths: [require.resolve('element-plus')] });
const validatorModule = require(validatorPath);
try {
  require.cache[validatorPath].exports = validatorModule.default || validatorModule;
  module.exports = require('element-plus');
} finally {
  require.cache[validatorPath].exports = validatorModule;
}
