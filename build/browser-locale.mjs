import fs from "fs";
import path from "path";
import { rollup } from "rollup";
import ts from "typescript";

// Browser locales are loaded by a plain <script>. Bundle imported message
// modules as well so no import/export statement escapes into the IIFE.
export async function compileBrowserLocale(sourcePath, { aliases = [], globals = [] } = {}) {
  const bundle = await rollup({
    input: sourcePath,
    plugins: [{
      name: "avue-browser-locale-typescript",
      resolveId(source, importer) {
        if (!importer || !source.startsWith(".")) return null;
        const absolutePath = path.resolve(path.dirname(importer), source);
        return [absolutePath, `${absolutePath}.ts`, path.join(absolutePath, "index.ts")]
          .find(filePath => fs.existsSync(filePath) && fs.statSync(filePath).isFile()) || null;
      },
      transform(code, id) {
        if (!id.endsWith(".ts")) return null;
        return {
          code: ts.transpileModule(code, {
            fileName: id,
            compilerOptions: {
              target: ts.ScriptTarget.ES2018,
              module: ts.ModuleKind.ESNext,
            },
          }).outputText,
          map: null,
        };
      },
    }],
  });

  try {
    const { output } = await bundle.generate({ format: "iife", name: "locale", exports: "default" });
    const code = output.find(item => item.type === "chunk").code;
    const aliasAssignments = aliases
      .map(alias => `  global.AVUE_LANG[${JSON.stringify(alias)}] = locale;`)
      .join("\n");
    const globalAssignments = globals
      .map(name => `  global[${JSON.stringify(name)}] = locale;`)
      .join("\n");
    return [
      "(function (global) {",
      code.trim(),
      "  global.AVUE_LANG = global.AVUE_LANG || {};",
      aliasAssignments,
      globalAssignments,
      "})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);",
      "",
    ].join("\n");
  } finally {
    await bundle.close();
  }
}
