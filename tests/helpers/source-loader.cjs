const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');

const repository = path.resolve(__dirname, '../..');
const repositoryRequire = createRequire(path.join(repository, 'package.json'));
const ts = repositoryRequire('typescript');
const { parse } = repositoryRequire('@vue/compiler-sfc');
const aliases = {
  src: 'src', core: 'src/core', utils: 'src/utils', global: 'src/global',
  locale: 'src/locale', plugin: 'src/plugin', common: 'packages/core', packages: 'packages',
};

// Module mocks and browser globals belong to one loader instance. Options and
// helpers are transpiled in memory; distribution bundles are never produced.
function createSourceLoader({ mocks = {}, resolveMock, globals = {} } = {}) {
  const cache = new Map();
  const document = globals.document || globalThis.document || {
    body: { clientWidth: 1440 }, documentElement: { clientHeight: 900 },
  };
  const window = globals.window || new Proxy({}, {
    get(_target, key) { return (globalThis.window || globalThis)[key]; },
  });
  const Element = globals.Element || globalThis.Element || class Element {};

  function resolveSource(base) {
    const candidates = [base, ...['.ts', '.js', '.vue', '.json'].map(ext => base + ext),
      ...['index.ts', 'index.js', 'index.vue'].map(file => path.join(base, file))];
    return candidates.find(file => fs.existsSync(file) && fs.statSync(file).isFile());
  }

  function loadSource(relative) {
    const filename = resolveSource(path.resolve(repository, relative));
    if (!filename) throw new Error(`Source file not found: ${relative}`);
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} };
    cache.set(filename, module);
    let source = fs.readFileSync(filename, 'utf8');
    if (filename.endsWith('.json')) {
      module.exports = JSON.parse(source);
      return module.exports;
    }
    let compileFilename = filename;
    if (filename.endsWith('.vue')) {
      const { descriptor, errors } = parse(source, { filename });
      if (errors.length) throw errors[0];
      if (!descriptor.script) throw new Error(`Options script not found: ${relative}`);
      source = descriptor.script.content;
      compileFilename += descriptor.script.lang === 'ts' ? '.ts' : '.js';
    }
    const nativeRequire = createRequire(filename);
    const sourceRequire = request => {
      if (Object.prototype.hasOwnProperty.call(mocks, request)) return mocks[request];
      const resolvedMock = resolveMock?.(request, filename);
      if (resolvedMock !== undefined) return resolvedMock;
      const prefix = request.split('/')[0];
      let candidate;
      if (request.startsWith('.')) candidate = path.resolve(path.dirname(filename), request);
      else if (aliases[prefix]) candidate = path.join(repository, aliases[prefix], request.slice(prefix.length + 1));
      if (candidate) {
        const resolved = resolveSource(candidate);
        if (resolved) return loadSource(resolved);
      }
      return nativeRequire(request);
    };
    const compiled = ts.transpileModule(source, {
      fileName: compileFilename,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true,
      },
    });
    vm.runInThisContext(`(function(require,module,exports,document,window,Element){\n${compiled.outputText}\n})`, { filename })(
      sourceRequire, module, module.exports, document, window, Element,
    );
    return module.exports;
  }

  loadSource.load = loadSource;
  loadSource.component = relative => loadSource(relative).default;
  return loadSource;
}

function uiComponentMock(request, from) {
  const file = from.replace(/\\/g, '/');
  if (request === 'common/components/form/index' || request === 'common/components/icon/index' ||
      (request === './menu' && file.endsWith('/form/index.vue')) ||
      (file.endsWith('/crud/index.vue') && request.startsWith('./') && request !== './config')) {
    return { __esModule: true, default: { render: () => null } };
  }
}

module.exports = { createSourceLoader, uiComponentMock, repository };
