/**
 * npm run check:texts — the console's texts hold the same keys in English, French and Spanish, and every
 * file of lib/i18n/extra/<language> is listed in lib/i18n/dict/<language>.ts. A key missing in one
 * language would be shown as its code: only the language in use is downloaded, there is no fallback.
 */
import { readFileSync, readdirSync } from "node:fs"
import ts from "typescript"

const root = new URL("../lib/i18n/", import.meta.url)
const LANGS = ["en", "fr", "es"]
let wrong = 0
const fail = (text) => { wrong++; console.error(text) }

function keys(url) {
  const file = ts.createSourceFile("x.ts", readFileSync(url, "utf8"), ts.ScriptTarget.Latest, true)
  const out = new Set()
  const walk = (n) => {
    if (ts.isPropertyAssignment(n)) {
      const key = n.name.text
      if (out.has(key)) fail(`${url.pathname.split("/i18n/")[1]}: "${key}" twice`)
      out.add(key)
    }
    ts.forEachChild(n, walk)
  }
  walk(file)
  return out
}

const areas = new Set(LANGS.flatMap((l) => readdirSync(new URL(`extra/${l}/`, root))))
for (const l of LANGS) {
  const dict = readFileSync(new URL(`dict/${l}.ts`, root), "utf8")
  for (const a of areas) if (!dict.includes(`"../extra/${l}/${a.replace(".ts", "")}"`)) fail(`dict/${l}.ts does not list ${a}`)
}
for (const [name, at] of [["core", (l) => `${l}.ts`], ...[...areas].map((a) => [a, (l) => `extra/${l}/${a}`])]) {
  const by = LANGS.map((l) => keys(new URL(at(l), root)))
  const all = new Set(by.flatMap((s) => [...s]))
  by.forEach((s, i) => { for (const k of all) if (!s.has(k)) fail(`${name}: "${k}" missing in ${LANGS[i]}`) })
}
console.log(wrong ? `${wrong} problem(s)` : "Texts: the three languages hold the same keys.")
process.exit(wrong ? 1 : 0)
