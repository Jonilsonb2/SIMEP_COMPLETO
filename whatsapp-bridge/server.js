import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import makeWASocket, { Browsers, DisconnectReason, useMultiFileAuthState } from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';
import qrcode from 'qrcode-terminal';

const directory = path.dirname(fileURLToPath(import.meta.url));
const authDirectory = path.join(directory, 'auth');
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3001);
const apiKey = process.env.SIMEP_WHATSAPP_API_KEY || '';
const logger = pino({ level: 'silent' });
let socket;
let connected = false;
let qrDataUrl = null;
let reconnectTimer;

const pairingPage = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>Parear WhatsApp | SIMEP</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f3f5f4; color: #17231e; font: 16px system-ui, sans-serif; }
    main { width: min(92vw, 430px); padding: 28px; text-align: center; background: #fff; border: 1px solid #dce4df; border-radius: 8px; }
    h1 { margin: 0 0 8px; font-size: 24px; }
    p { margin: 8px 0; line-height: 1.5; }
    img { display: block; width: min(82vw, 320px); height: auto; margin: 20px auto; image-rendering: pixelated; }
    #status { color: #52635a; }
    .connected { color: #087443 !important; font-weight: 700; }
  </style>
</head>
<body>
  <main>
    <h1>Conectar WhatsApp ao SIMEP</h1>
    <p id="status" role="status">Aguardando QR code...</p>
    <img id="qr" alt="QR code para conectar o WhatsApp" hidden>
    <p id="help">No celular, abra WhatsApp, toque em Aparelhos conectados e depois em Conectar aparelho.</p>
  </main>
  <script>
    const statusText = document.querySelector('#status');
    const qrImage = document.querySelector('#qr');
    const helpText = document.querySelector('#help');
    async function refresh() {
      try {
        const response = await fetch('/qr-status', { cache: 'no-store' });
        const state = await response.json();
        if (state.connected) {
          statusText.textContent = 'WhatsApp conectado ao SIMEP.';
          statusText.classList.add('connected');
          qrImage.hidden = true;
          helpText.hidden = true;
        } else if (state.qr) {
          statusText.textContent = 'Escaneie este QR code com o WhatsApp.';
          qrImage.src = state.qr;
          qrImage.hidden = false;
          helpText.hidden = false;
        } else {
          statusText.textContent = 'Aguardando o bridge gerar um QR code...';
          qrImage.hidden = true;
        }
      } catch {
        statusText.textContent = 'Não foi possível consultar o bridge. Atualize a página.';
      }
    }
    refresh();
    setInterval(refresh, 1500);
  </script>
</body>
</html>`;

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(JSON.stringify(body));
}

function authorized(request) {
  if (!apiKey) return true;
  const provided = request.headers.authorization?.replace(/^Bearer\s+/i, '') || '';
  const expectedBuffer = Buffer.from(apiKey);
  const providedBuffer = Buffer.from(provided);
  return expectedBuffer.length === providedBuffer.length
    && timingSafeEqual(expectedBuffer, providedBuffer);
}

async function readJson(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > 16_384) {
      throw Object.assign(new Error('Payload muito grande'), { statusCode: 413 });
    }
  }
  try {
    return JSON.parse(body);
  } catch {
    throw Object.assign(new Error('JSON inválido'), { statusCode: 400 });
  }
}

function normalizePhone(value) {
  const digits = typeof value === 'string' ? value.replace(/\D/g, '') : '';
  if (!/^\d{10,15}$/.test(digits)) return null;
  return digits;
}

async function handleSend(request, response) {
  if (!authorized(request)) {
    sendJson(response, 401, { error: 'Não autorizado' });
    return;
  }
  if (!connected || !socket) {
    sendJson(response, 503, { error: 'WhatsApp ainda não está conectado' });
    return;
  }

  let payload;
  try {
    payload = await readJson(request);
  } catch (error) {
    sendJson(response, error.statusCode || 400, { error: error.message });
    return;
  }

  const phone = normalizePhone(payload.to);
  if (!phone || typeof payload.text !== 'string' || !payload.text.trim() || payload.text.length > 4096) {
    sendJson(response, 400, { error: 'Informe telefone válido e mensagem de até 4096 caracteres' });
    return;
  }

  try {
    const [contact] = await socket.onWhatsApp(`${phone}@s.whatsapp.net`);
    if (!contact?.exists) {
      sendJson(response, 422, { error: 'O número informado não está disponível no WhatsApp' });
      return;
    }
    await socket.sendMessage(contact.jid, { text: payload.text.trim() });
    sendJson(response, 200, { sent: true });
  } catch {
    sendJson(response, 502, { error: 'Falha ao enviar mensagem pelo WhatsApp' });
  }
}

const server = createServer(async (request, response) => {
  const requestUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  if (request.method === 'GET' && requestUrl.pathname === '/') {
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    });
    response.end(pairingPage);
    return;
  }
  if (request.method === 'GET' && requestUrl.pathname === '/health') {
    sendJson(response, 200, { connected });
    return;
  }
  if (request.method === 'GET' && requestUrl.pathname === '/qr-status') {
    sendJson(response, 200, { connected, qr: connected ? null : qrDataUrl });
    return;
  }
  if (request.method === 'POST' && requestUrl.pathname === '/api/whatsapp/send') {
    await handleSend(request, response);
    return;
  }
  sendJson(response, 404, { error: 'Rota não encontrada' });
});

async function connectWhatsApp() {
  await mkdir(authDirectory, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(authDirectory);
  socket = makeWASocket({
    auth: state,
    browser: Browsers.windows('SIMEP'),
    logger,
    markOnlineOnConnect: false,
    printQRInTerminal: false
  });
  socket.ev.on('creds.update', saveCreds);
  socket.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      qrDataUrl = null;
      QRCode.toDataURL(qr, { width: 320, margin: 2, errorCorrectionLevel: 'H' })
        .then(dataUrl => { qrDataUrl = dataUrl; })
        .catch(error => console.error('Falha ao gerar a imagem do QR:', error.message));
      console.log('Escaneie este QR code pelo WhatsApp > Aparelhos conectados:');
      qrcode.generate(qr, { small: true });
    }
    if (connection === 'open') {
      connected = true;
      qrDataUrl = null;
      console.log('WhatsApp conectado.');
    }
    if (connection === 'close') {
      connected = false;
      socket = undefined;
      const reason = lastDisconnect?.error?.output?.statusCode;
      if (reason !== DisconnectReason.loggedOut && !reconnectTimer) {
        reconnectTimer = setTimeout(() => {
          reconnectTimer = undefined;
          connectWhatsApp().catch(error => console.error('Falha ao reconectar WhatsApp:', error.message));
        }, 3000);
      } else {
        console.error('Sessão WhatsApp encerrada. Reinicie o bridge e faça o pareamento novamente.');
      }
    }
  });
}

await connectWhatsApp();
server.listen(port, host, () => {
  console.log(`Bridge SIMEP disponível em http://${host}:${port}`);
  if (!apiKey) console.warn('SIMEP_WHATSAPP_API_KEY não definida; configure-a no bridge e na API Java.');
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close();
    socket?.end(undefined);
    process.exit(0);
  });
}