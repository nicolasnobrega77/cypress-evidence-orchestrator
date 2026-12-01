import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const excluded = new Set(['.git', 'node_modules', 'evidence']);
const ignoredFiles = new Set(['prepublish-check.mjs', 'package-lock.json']);
const rules = [
  { label: 'endereço privado absoluto', regex: /\/home\/[A-Za-z0-9._-]+\//i },
  { label: 'webhook externo', regex: /webhook\.(?:cool|site)/i },
  { label: 'possível e-mail', regex: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i },
  { label: 'possível segredo', regex: /(?:bearer|api[-_]?key|secret|password)\s*[:=]\s*["'][^"']{8,}/i },
  { label: 'identificador numérico longo', regex: /\b\d{8,}\b/ },
];

function filesIn(folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    if (excluded.has(entry.name)) return [];
    const target = path.join(folder, entry.name);
    return entry.isDirectory() ? filesIn(target) : [target];
  });
}

const findings = [];
for (const file of filesIn(root)) {
  if (ignoredFiles.has(path.basename(file))) continue;
  const content = fs.readFileSync(file, 'utf8');
  for (const rule of rules) {
    if (rule.regex.test(content)) findings.push(`${path.relative(root, file)}: ${rule.label}`);
  }
}

if (findings.length) {
  console.error(`Sanitização reprovada:\n${findings.map((item) => `- ${item}`).join('\n')}`);
  process.exit(1);
}
console.log('Sanitização aprovada: nenhum padrão sensível conhecido foi encontrado.');
