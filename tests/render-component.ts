import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { runInNewContext } from "node:vm"

// Node's type stripping doesn't cover TSX. Use the web app's existing compiler and React.
const webRequire = createRequire(new URL("../web/package.json", import.meta.url))
const ts = webRequire("typescript")
export const { renderToStaticMarkup } = webRequire("react-dom/server")
export const { createElement } = webRequire("react")

export function loadComponent(file: string, imports: Record<string, unknown> = {}, globals = {}) {
  const source = readFileSync(new URL(`../web/components/${file}.tsx`, import.meta.url), "utf8")
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  })
  const exports: Record<string, any> = {}
  runInNewContext(outputText, {
    exports,
    require: (id: string) => imports[id] ?? webRequire(id),
    ...globals,
  })
  return exports
}
