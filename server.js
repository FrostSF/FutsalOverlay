/**
 * RLCS Overlay — Servidor WebSocket v3
 * ─────────────────────────────────────
 * Instalar:  npm install ws
 * Ejecutar:  node server.js
 *
 * Si aparece "address already in use":
 *   Windows:  taskkill /F /IM node.exe
 *   O cierra la terminal anterior y vuelve a abrir.
 */
const http  = require('http');
const path  = require('path');
const fs    = require('fs');

let WebSocket, WebSocketServer;
try {
  const wsLib = require('ws');
  WebSocket       = wsLib.WebSocket || wsLib;
  WebSocketServer = wsLib.WebSocketServer || wsLib.Server;
} catch(e) {
  console.error('\n Modulo "ws" no encontrado. Ejecuta: npm install ws\n');
  process.exit(1);
}

const PORT    = 3456;
let lastState = null;
let clientId  = 0;
const clients = new Map();

const httpServer = http.createServer((req, res) => {
  let fileName = (req.url === '/' || req.url === '') ? 'overlay_panel_v10.html' : req.url.slice(1);
  fileName = path.basename(fileName);
  const filePath = path.join(__dirname, fileName);
  const ext  = path.extname(fileName).toLowerCase();
  const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css'};
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found: ' + fileName); return; }
    res.writeHead(200, {'Content-Type': mime[ext] || 'application/octet-stream'});
    res.end(data);
  });
});

const wss = new WebSocketServer({ server: httpServer });

wss.on('connection', (socket, req) => {
  const id = ++clientId;
  clients.set(id, socket);
  const ip = req.socket.remoteAddress || '?';
  console.log('  + #' + id + ' conectado  ' + ip + '  (activos: ' + clients.size + ')');
  if (lastState) socket.send(JSON.stringify({type:'state', state:lastState}));

  socket.on('message', rawMsg => {
    let msg; try { msg = JSON.parse(rawMsg.toString()); } catch { return; }
    if (msg.type === 'state') {
      lastState = msg.state;
      // Retransmitir a todos MENOS al remitente — evita el loop
      for (const [cid, client] of clients) {
        if (cid !== id && client.readyState === WebSocket.OPEN)
          client.send(JSON.stringify({type:'state', state:lastState}));
      }
    }
    if (msg.type === 'panel-init' && lastState)
      socket.send(JSON.stringify({type:'state', state:lastState}));
  });

  socket.on('close', () => { clients.delete(id); console.log('  - #' + id + ' desconectado  (activos: ' + clients.size + ')'); });
  socket.on('error', () => clients.delete(id));
});

httpServer.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.error('\nERROR: El puerto ' + PORT + ' ya esta en uso.');
    console.error('Solucion Windows:  taskkill /F /IM node.exe');
    console.error('Luego:             node server.js\n');
  } else {
    console.error('Error:', err.message);
  }
  process.exit(1);
});

httpServer.listen(PORT, '0.0.0.0', () => {
  const nets = require('os').networkInterfaces();
  const ips  = [];
  for (const ifaces of Object.values(nets))
    for (const iface of ifaces)
      if (iface.family === 'IPv4' && !iface.internal) ips.push(iface.address);

  console.log('\n=== RLCS OVERLAY SERVIDOR v3 ===');
  ips.forEach(ip => console.log('  Panel telefono:  http://' + ip + ':' + PORT + '/'));
  console.log('  OBS overlay:     http://localhost:' + PORT + '/overlay_source_v10.html');
  console.log('================================\n');
});
