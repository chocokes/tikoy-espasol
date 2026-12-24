// Serves the built site the way Netlify does: applies _headers and the SPA fallback.
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.env.SITE_DIR || path.join(__dirname, '..'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.avif': 'image/avif', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const csp = /Content-Security-Policy: (.*)/.exec(fs.readFileSync(path.join(root, '_headers'), 'utf8'))[1];
http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'content-security-policy': csp });
  fs.createReadStream(file).pipe(res);
}).listen(Number(process.env.PORT || 4173));
