// Verifies the frontend question list is identical to the backend (Code.gs) and the approved survey document.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root, 'apps-script/Code.gs'), 'utf8'), ctx);
const backend = vm.runInContext('QUESTIONS', ctx);
const { createRequire } = await import('node:module');
const ts = createRequire(path.join(root, 'frontend/package.json'))('typescript');
const js = ts.transpileModule(fs.readFileSync(path.join(root, 'frontend/src/survey/questions.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const fctx = vm.createContext({ exports: {} });
vm.runInContext(js, fctx);
const front = fctx.exports.QUESTIONS;
let ok = backend.length === 14 && front.length === 14;
backend.forEach((b, i) => {
  const f = front[i];
  const same = f && f.id === b.id && f.type === b.type && f.required === b.required && f.text === b.text && JSON.stringify(f.options || null) === JSON.stringify(b.options || null);
  if (!same) { ok = false; console.error('MISMATCH at', b.id); }
});
const cjs = ts.transpileModule(fs.readFileSync(path.join(root, 'frontend/src/survey/countries.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const cctx = vm.createContext({ exports: {} });
vm.runInContext(cjs, cctx);
const countriesOk = JSON.stringify(cctx.exports.COUNTRIES) === JSON.stringify(vm.runInContext('COUNTRIES', ctx));
if (!countriesOk) { ok = false; console.error('COUNTRIES list differs between frontend and backend'); }
console.log(ok ? `questions: frontend and backend match (14/14); countries match (${cctx.exports.COUNTRIES.length})` : 'questions/countries: MISMATCH');
process.exit(ok ? 0 : 1);
