'use strict';

const http = require('http');
const net = require('net');
const tls = require('tls');
const dns = require('dns').promises;
const { URL } = require('url');
const { WebSocketServer, WebSocket } = require('ws');

const PORT = parseInt(process.env.PORT || '8080', 10);
const ALLOW_PRIVATE = process.env.ALLOW_PRIVATE === '1';
const MAX_CONNECTIONS = parseInt(process.env.MAX_CONNECTIONS || '200', 10);
const CONNECT_TIMEOUT_MS = parseInt(process.env.CONNECT_TIMEOUT_MS || '12000', 10);
const IDLE_TIMEOUT_MS = parseInt(process.env.IDLE_TIMEOUT_MS || '180000', 10);
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || '*';

let activeConnections = 0;

function isPrivateIp(ip) {
  if (!ip) return true;
  if (ip === '::1' || ip === '::') return true;
  if (ip.startsWith('::ffff:')) {
    return isPrivateIp(ip.slice(7));
  }
  const lower = ip.toLowerCase();
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return true;
  }
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  const a = Number(parts[0]);
  const b = Number(parts[1]);
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true;
  return false;
}

async function resolveTarget(host) {
  if (net.isIP(host)) {
    return { address: host, family: net.isIP(host) };
  }
  return dns.lookup(host, { family: 0 });
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200);
    res.end(JSON.stringify({
      ok: true,
      service: 'j2me-ws-tcp-proxy',
      wsPath: '/__proxy',
      activeConnections,
    }));
    return;
  }
  res.writeHead(404);
  res.end(JSON.stringify({ error: 'Not found' }));
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });

server.on('upgrade', (req, socket, head) => {
  let parsed;
  try {
    parsed = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch (_) {
    socket.destroy();
    return;
  }

  if (parsed.pathname !== '/__proxy' && parsed.pathname !== '/') {
    socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
    socket.destroy();
    return;
  }

  if (activeConnections >= MAX_CONNECTIONS) {
    socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
    socket.destroy();
    return;
  }

  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req, parsed);
  });
});

wss.on('connection', async (ws, _req, parsed) => {
  const host = (parsed.searchParams.get('host') || '').trim();
  const port = parseInt(parsed.searchParams.get('port') || '', 10);

  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
    try { ws.send('err invalid host or port'); } catch (_) {}
    ws.close();
    return;
  }

  activeConnections++;
  let tcp = null;
  let stream = null;
  let started = false;
  let closed = false;
  const pendingBuffers = [];

  function cleanup() {
    if (closed) return;
    closed = true;
    activeConnections = Math.max(0, activeConnections - 1);
    if (stream && stream !== tcp) {
      try { stream.destroy(); } catch (_) {}
    }
    if (tcp) {
      try { tcp.destroy(); } catch (_) {}
    }
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      try { ws.close(); } catch (_) {}
    }
  }

  function sendErr(msg) {
    if (ws.readyState === WebSocket.OPEN) {
      try { ws.send('err ' + msg); } catch (_) {}
    }
    cleanup();
  }

  function pipeStream(s) {
    stream = s;
    s.setTimeout(IDLE_TIMEOUT_MS, () => cleanup());
    s.on('data', (chunk) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(chunk, { binary: true });
      }
    });
    s.on('end', () => cleanup());
    s.on('error', () => cleanup());
    s.on('close', () => cleanup());

    while (pendingBuffers.length > 0 && !closed) {
      s.write(pendingBuffers.shift());
    }
  }

  ws.on('close', cleanup);
  ws.on('error', cleanup);

  ws.on('message', (data, isBinary) => {
    if (closed) return;

    if (!isBinary) {
      const cmd = data.toString().trim();
      if (!started && (cmd === 'start' || cmd === 'tls')) {
        started = true;
        if (!tcp) return;
        if (cmd === 'tls') {
          const tlsSocket = tls.connect({
            socket: tcp,
            servername: net.isIP(host) ? undefined : host,
            rejectUnauthorized: false,
          });
          tlsSocket.on('error', () => cleanup());
          pipeStream(tlsSocket);
        } else {
          pipeStream(tcp);
        }
      } else if (cmd === 'shut') {
        if (stream) {
          try { stream.end(); } catch (_) {}
        }
      }
      return;
    }

    const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
    if (!started) {
      pendingBuffers.push(buf);
    } else if (stream) {
      try { stream.write(buf); } catch (_) { cleanup(); }
    } else {
      pendingBuffers.push(buf);
    }
  });

  try {
    const resolved = await resolveTarget(host);
    if (closed) return;

    if (!ALLOW_PRIVATE && isPrivateIp(resolved.address)) {
      sendErr('blocked private address');
      return;
    }

    let connected = false;
    tcp = net.createConnection({ host: resolved.address, port });
    tcp.setNoDelay(true);

    const connectTimer = setTimeout(() => {
      if (!connected) {
        sendErr('connection timeout');
      }
    }, CONNECT_TIMEOUT_MS);

    tcp.once('connect', () => {
      connected = true;
      clearTimeout(connectTimer);
      if (closed) return;
      if (ws.readyState === WebSocket.OPEN) {
        ws.send('ok');
      }
      if (started && !stream) {
        pipeStream(tcp);
      }
    });

    tcp.once('error', (err) => {
      clearTimeout(connectTimer);
      sendErr(err.message || 'tcp error');
    });
  } catch (err) {
    sendErr(err.message || 'dns error');
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`j2me-ws-tcp-proxy listening on :${PORT} (ws path: /__proxy)`);
});
