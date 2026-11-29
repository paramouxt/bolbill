import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.css', ['app.css', 'text/css; charset=utf-8']],
  ['/app.mjs', ['app.mjs', 'text/javascript; charset=utf-8']],
  ['/billing.mjs', ['billing.mjs', 'text/javascript; charset=utf-8']],
  ['/pdf.mjs', ['pdf.mjs', 'text/javascript; charset=utf-8']],
]);

const server = createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const asset = assets.get(request.url.split('?')[0]);
  if (!asset) {
    response.writeHead(404).end('Page not found');
    return;
  }

  try {
    const [name, contentType] = asset;
    const content = await readFile(new URL(`./public/${name}`, import.meta.url));
    response.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': content.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
    });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end('Could not load this file');
  }
});

const host = process.argv.includes('--container') ? '0.0.0.0' : '127.0.0.1';
server.listen(3000, host, () => console.log('BolBill is running at http://localhost:3000'));
