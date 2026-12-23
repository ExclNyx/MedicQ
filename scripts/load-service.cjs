const fs = require('node:fs');
const ts = require('typescript');

// Muat layanan aplikasi dengan dependensi tes atau emulator, tanpa konfigurasi produksi.
module.exports = function service(name, imports = {}) {
  const { outputText } = ts.transpileModule(fs.readFileSync('src/services/' + name + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const result = {};
  new Function('exports', 'require', outputText)(result, id => imports[id]);
  return result;
};
