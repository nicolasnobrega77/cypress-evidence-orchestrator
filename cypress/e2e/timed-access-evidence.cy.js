const cases = require('../fixtures/access-cases.json');

// Estes valores são públicos e operacionais. Cypress 16 usa expose() em vez
// do antigo Cypress.env(), removido por segurança.
const wave = String(Cypress.expose('WAVE') || 'A').toUpperCase();
const targetAt = String(Cypress.expose('TARGET_AT') || new Date().toISOString());
const shardIndex = Number(Cypress.expose('SHARD_INDEX') || 0);
const shardCount = Number(Cypress.expose('SHARD_COUNT') || 1);
const captureTimeoutMs = Number(Cypress.expose('CAPTURE_TIMEOUT_MS') || 3000);
const selectedCases = cases.filter((_item, index) => index % shardCount === shardIndex);

let currentEvidence;
let evidenceWritten;

function nowIso() {
  return new Date().toISOString();
}

function waitUntilTarget() {
  return cy.then(() => {
    const epoch = Date.parse(targetAt);
    if (!Number.isFinite(epoch)) throw new Error(`TARGET_AT inválido: ${targetAt}`);
    const remaining = epoch - Date.now();
    return remaining > 0 ? cy.wait(remaining, { log: false }) : null;
  });
}

function writeEvidence() {
  if (!currentEvidence || evidenceWritten) return cy.wrap(null, { log: false });
  currentEvidence.timeline.finishedAt = nowIso();
  return cy.task('writeEvidence', currentEvidence, { log: false }).then(() => {
    evidenceWritten = true;
  });
}

describe(`Timed evidence collection - wave ${wave} - shard ${shardIndex}`, () => {
  before(() => {
    if (!selectedCases.length) throw new Error(`Shard ${shardIndex} sem casos.`);
    cy.task('writeWorkerStatus', {
      wave,
      shardIndex,
      shardCount,
      targetAt,
      readyAt: nowIso(),
      cases: selectedCases.map((item) => item.caseId),
    });
  });

  beforeEach(() => {
    currentEvidence = null;
    evidenceWritten = false;
  });

  afterEach(() => {
    if (!currentEvidence) return;
    writeEvidence();
    cy.screenshot(`wave-${wave}--${currentEvidence.caseId}--final`, {
      capture: 'viewport',
      overwrite: true,
    });
  });

  selectedCases.forEach((testCase) => {
    it(`[OBSERVATION][${wave}] ${testCase.caseId}`, () => {
      const captures = [];
      currentEvidence = {
        wave,
        shardIndex,
        caseId: testCase.caseId,
        plannedState: testCase.plannedState,
        targetAt,
        captures,
        technicalError: null,
        timeline: { testStartedAt: nowIso(), navigationStartedAt: null, finishedAt: null },
      };

      cy.intercept('GET', '**/api/check-access**', (request) => {
        const startedAt = Date.now();
        const capture = {
          request: {
            method: request.method,
            url: request.url,
            sentAt: new Date(startedAt).toISOString(),
            headers: request.headers,
          },
          response: null,
        };
        captures.push(capture);
        request.continue((response) => {
          capture.response = {
            statusCode: response.statusCode,
            receivedAt: nowIso(),
            durationMs: Date.now() - startedAt,
            correlationId: response.headers['x-correlation-id'] || null,
            headers: response.headers,
            body: response.body,
          };
        });
      });

      waitUntilTarget();
      cy.then(() => { currentEvidence.timeline.navigationStartedAt = nowIso(); });
      cy.visit(testCase.path, { failOnStatusCode: false });
      cy.get('[data-cy="case-card"]').should('be.visible');
      cy.get('[data-cy="status"]', { timeout: captureTimeoutMs })
        .should('not.contain.text', 'Aguardando');
      cy.then(writeEvidence);
    });
  });
});
