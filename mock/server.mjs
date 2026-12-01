import http from 'node:http';
import { randomUUID } from 'node:crypto';

const port = Number(process.env.PORT || 4173);

function json(response, status, body, headers = {}) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...headers,
  });
  response.end(JSON.stringify(body));
}

function page(caseId) {
  const safeCaseId = caseId.replace(/[^A-Za-z0-9_-]/g, 'unknown');
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Laboratório de evidências</title>
    <style>
      :root { color-scheme: dark; font-family: Inter, system-ui, sans-serif; }
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #07111f; color: #e6edf7; }
      main { width: min(720px, 88vw); padding: 40px; border: 1px solid #29415f; border-radius: 18px; background: #0e1c2f; box-shadow: 0 24px 80px #0008; }
      .tag { color: #7dd3fc; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
      h1 { margin: 12px 0; font-size: clamp(28px, 5vw, 48px); }
      #status { margin-top: 28px; padding: 18px; border-radius: 12px; background: #132941; }
      .ok { color: #86efac; } .expired { color: #fca5a5; }
    </style>
  </head>
  <body>
    <main data-cy="case-card">
      <div class="tag">Ambiente sintético local</div>
      <h1>Caso ${safeCaseId}</h1>
      <p>A página consulta uma API mock para demonstrar captura temporal e correlação.</p>
      <div id="status" data-cy="status">Aguardando verificação...</div>
    </main>
    <script>
      const caseId = ${JSON.stringify(safeCaseId)};
      fetch('/api/check-access?caseId=' + encodeURIComponent(caseId), {
        headers: { 'x-correlation-id': crypto.randomUUID() }
      })
        .then(async (response) => ({ status: response.status, body: await response.json() }))
        .then(({ status, body }) => {
          const target = document.querySelector('#status');
          target.className = status === 200 ? 'ok' : 'expired';
          target.textContent = body.message + ' | correlation: ' + body.correlationId;
        })
        .catch((error) => {
          document.querySelector('#status').textContent = 'Erro técnico: ' + error.message;
        });
    </script>
  </body>
</html>`;
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${port}`);
  if (request.method === 'GET' && url.pathname === '/health') {
    json(response, 200, { status: 'ok' });
    return;
  }
  if (request.method === 'GET' && url.pathname.startsWith('/case/')) {
    const caseId = decodeURIComponent(url.pathname.split('/').pop());
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    response.end(page(caseId));
    return;
  }
  if (request.method === 'GET' && url.pathname === '/api/check-access') {
    const caseId = url.searchParams.get('caseId') || 'unknown';
    const sequence = Number(caseId.replace(/\D/g, '') || 0);
    const accessible = sequence % 3 !== 0;
    const correlationId = request.headers['x-correlation-id'] || randomUUID();
    json(response, accessible ? 200 : 410, {
      caseId,
      state: accessible ? 'ACCESSIBLE' : 'EXPIRED',
      message: accessible ? 'Acesso disponível' : 'Acesso expirado',
      observedAt: new Date().toISOString(),
      correlationId,
    }, { 'x-correlation-id': correlationId });
    return;
  }
  json(response, 404, { error: 'route_not_found' });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Mock local disponível em http://127.0.0.1:${port}`);
});
