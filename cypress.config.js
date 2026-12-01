const fs = require('node:fs');
const path = require('node:path');
const { defineConfig } = require('cypress');

function safeName(value) {
  return String(value ?? 'unknown')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

function redact(value) {
  const secretKeys = /authorization|cookie|token|secret|api[-_]?key/i;
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [
      key,
      secretKeys.test(key) ? '[REDACTED]' : redact(item),
    ]));
  }
  return value;
}

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(redact(value), null, 2)}\n`, 'utf8');
}

const evidenceRoot = path.resolve(
  process.env.EVIDENCE_ROOT || path.join(__dirname, 'evidence', 'manual-run'),
);
const wave = safeName(process.env.WAVE || 'A');
const shard = safeName(process.env.SHARD_INDEX || '0');

module.exports = defineConfig({
  video: true,
  screenshotOnRunFailure: true,
  trashAssetsBeforeRuns: false,
  pageLoadTimeout: 15000,
  defaultCommandTimeout: 8000,
  requestTimeout: 8000,
  responseTimeout: 8000,
  videosFolder: path.join(evidenceRoot, '04-videos', `wave-${wave}`, `shard-${shard}`),
  screenshotsFolder: path.join(evidenceRoot, '03-screenshots-staging', `wave-${wave}`, `shard-${shard}`),
  e2e: {
    baseUrl: process.env.BASE_URL || 'http://127.0.0.1:4173',
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: false,
    setupNodeEvents(on, config) {
      on('task', {
        writeEvidence(payload) {
          const caseFolder = path.join(
            evidenceRoot,
            '02-cases',
            `wave-${safeName(payload.wave)}`,
            safeName(payload.caseId),
          );
          writeJson(path.join(caseFolder, '01-identification.json'), {
            caseId: payload.caseId,
            wave: payload.wave,
            shardIndex: payload.shardIndex,
            plannedState: payload.plannedState,
            targetAt: payload.targetAt,
          });
          writeJson(path.join(caseFolder, '02-timeline.json'), payload.timeline);
          writeJson(path.join(caseFolder, '03-network-captures.json'), payload.captures);
          writeJson(path.join(caseFolder, '04-observation.json'), {
            captureCount: payload.captures.length,
            technicalError: payload.technicalError || null,
            classification: 'OBSERVATION_ONLY',
          });
          return { caseFolder };
        },
        writeWorkerStatus(payload) {
          writeJson(
            path.join(evidenceRoot, '01-run', 'workers', `wave-${wave}-shard-${shard}.json`),
            payload,
          );
          return null;
        },
      });

      on('after:screenshot', (details) => {
        const match = path.basename(details.path).match(/^(wave-[A-Za-z0-9_-]+)--(CASE-[0-9]+)--final\.png$/);
        if (!match) return details;
        const destination = path.join(
          evidenceRoot,
          '02-cases',
          safeName(match[1]),
          safeName(match[2]),
          '05-final-screen.png',
        );
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.copyFileSync(details.path, destination);
        return details;
      });
      return config;
    },
  },
});
