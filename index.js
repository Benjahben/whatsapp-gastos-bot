// Bot de WhatsApp para registrar gastos en Google Sheets
// -------------------------------------------------------
// Flujo: WhatsApp Cloud API (Meta) -> este servidor (webhook) -> Google Sheets

const express = require('express');
const { google } = require('googleapis');

const app = express();
app.use(express.json());

const SHEET_NAME = 'Gastos';
const HEADERS = ['Fecha', 'Hora', 'Quién', 'Monto', 'Categoría', 'Descripción', 'Mensaje original'];

const CATEGORY_KEYWORDS = {
  Comida: ['supermercado', 'feria', 'almuerzo', 'comida', 'pan', 'completo', 'restaurant', 'restaurante',
    'delivery', 'rappi', 'pedidosya', 'uber eats', 'cafe', 'café', 'colacion', 'colación', 'super', 'jumbo',
    'lider', 'líder', 'unimarc', 'panaderia', 'panadería'],
  Transporte: ['bencina', 'combustible', 'uber', 'taxi', 'metro', 'micro', 'bip', 'estacionamiento', 'peaje',
    'transporte', 'didi', 'cabify'],
  Hogar: ['arriendo', 'luz', 'agua', 'gas', 'internet', 'gastos comunes', 'netflix', 'cuenta', 'wifi'],
  Salud: ['farmacia', 'doctor', 'medico', 'médico', 'remedios', 'clinica', 'clínica', 'isapre', 'dentista'],
  Entretenimiento: ['cine', 'salida', 'bar', 'entretenimiento', 'juego', 'streaming', 'spotify'],
};

const HELP_TEXT = [
  '🧾 *Cómo registrar un gasto*',
  'Envía el monto y una descripción, por ejemplo:',
  '  8990 pan y leche',
  '  15000 bencina',
  '  25.000 arriendo internet',
  '',
  'Si quieres forzar una categoría, agrégala con #:',
  '  5000 taxi #transporte',
  '',
  '📊 Escribe *resumen* para ver el total del mes.',
  'ℹ️ Escribe *ayuda* para ver este mensaje de nuevo.',
].join('\n');

// ---------- Utilidades ----------

function normalizeAmount(raw) {
  let s = raw.trim();
  const lastSep = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  const tail = lastSep === -1 ? '' : s.slice(lastSep + 1);
  if (lastSep !== -1 && tail.length >= 1 && tail.length <= 2 && !/[.,]/.test(tail)) {
    // El último separador parece decimal (ej: 8990,50)
    const intPart = s.slice(0, lastSep).replace(/[.,]/g, '');
    s = `${intPart}.${tail}`;
  } else {
    // Los separadores son de miles (ej: 15.000 o 1,234,567)
    s = s.replace(/[.,]/g, '');
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

function guessCategory(text) {
  const t = text.toLowerCase();
  for (const [cat, words] of Object.entries(CATEGORY_KEYWORDS)) {
    if (words.some((w) => t.includes(w))) return cat;
  }
  return 'Otros';
}

function parseExpense(text) {
  const match = text.match(/\d[\d.,]*/);
  if (!match) return null;

  let amountRaw = match[0].replace(/[.,]+$/, ''); // saca puntuación colgante al final
  const amount = normalizeAmount(amountRaw);
  if (amount === null || amount <= 0) return null;

  let rest = (text.slice(0, match.index) + ' ' + text.slice(match.index + match[0].length)).trim();
  rest = rest.replace(/\$|clp|pesos/gi, '').trim();

  let category = null;
  const tagMatch = rest.match(/#(\w+)/);
  if (tagMatch) {
    category = tagMatch[1].charAt(0).toUpperCase() + tagMatch[1].slice(1).toLowerCase();
    rest = rest.replace(tagMatch[0], '').trim();
  } else {
    category = guessCategory(rest);
  }

  const description = rest.replace(/\s+/g, ' ').trim() || 'Sin descripción';
  return { amount, category, description };
}

// ---------- Google Sheets ----------

function getAuth() {
  const key = (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  return new google.auth.JWT(
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    null,
    key,
    ['https://www.googleapis.com/auth/spreadsheets']
  );
}

async function getSheetsClient() {
  const auth = getAuth();
  await auth.authorize();
  return google.sheets({ version: 'v4', auth });
}

async function ensureHeaders(sheets) {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.GOOGLE_SHEET_ID,
    range: `${SHEET_NAME}!A1:G1`,
  });
  if (!res.data.values || res.data.values.length === 0) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: process.env.GOOGLE_SHEET_ID,
      range: `${SHEET_NAME}!A1:G1`,
      valueInputOption: 'RAW',
      requestBody: { values: [HEADERS] },
    });
  }
}

async function appendExpense(row) {
  const sheets = await getSheetsClient();
  await ensureHeaders(sheets);
  await sheets.spreadsheets.values.append({
    spreadsheetId: process.env.GOOGLE_SHEET_ID,
    range: `${SHEET_NAME}!A:G`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [row] },
  });
}

async function getMonthSummary() {
  const sheets = await getSheetsClient();
  await ensureHeaders(sheets);
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: process.env.GOOGLE_SHEET_ID,
    range: `${SHEET_NAME}!A2:D`,
  });
  const rows = res.data.values || [];
  const ym = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' }).slice(0, 7);

  let total = 0;
  const byPerson = {};
  for (const r of rows) {
    const [fecha, , quien, montoStr] = r;
    if (!fecha || !fecha.startsWith(ym)) continue;
    const monto = parseFloat(montoStr) || 0;
    total += monto;
    byPerson[quien] = (byPerson[quien] || 0) + monto;
  }

  if (total === 0) return 'Todavía no hay gastos registrados este mes.';

  const lines = [`📊 *Resumen de ${ym}*`, `Total: $${total.toLocaleString('es-CL')}`, ''];
  for (const [persona, monto] of Object.entries(byPerson)) {
    lines.push(`• ${persona}: $${monto.toLocaleString('es-CL')}`);
  }
  return lines.join('\n');
}

// ---------- WhatsApp ----------

async function sendWhatsAppMessage(to, body) {
  const url = `https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body },
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    console.error('Error enviando mensaje de WhatsApp:', res.status, errText);
  }
}

// ---------- Rutas ----------

app.get('/', (req, res) => {
  res.send('Bot de gastos funcionando ✅');
});

// Verificación del webhook (Meta hace un GET la primera vez que lo configuras)
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

// Mensajes entrantes
app.post('/webhook', async (req, res) => {
  res.sendStatus(200); // Hay que responder rápido; el procesamiento sigue en segundo plano

  try {
    const value = req.body?.entry?.[0]?.changes?.[0]?.value;
    const message = value?.messages?.[0];
    if (!message) return; // puede ser un webhook de "status" (entregado/leído), lo ignoramos

    const from = message.from;
    const profileName = value.contacts?.[0]?.profile?.name || from;

    if (message.type !== 'text') {
      await sendWhatsAppMessage(from, 'Por ahora solo puedo leer mensajes de texto. Envía algo como: 8990 pan');
      return;
    }

    const text = message.text.body.trim();
    const lower = text.toLowerCase();

    if (['ayuda', 'help', '?'].includes(lower)) {
      await sendWhatsAppMessage(from, HELP_TEXT);
      return;
    }

    if (['resumen', 'total', 'resumen mes'].includes(lower)) {
      const summary = await getMonthSummary();
      await sendWhatsAppMessage(from, summary);
      return;
    }

    const parsed = parseExpense(text);
    if (!parsed) {
      await sendWhatsAppMessage(
        from,
        'No entendí el monto 🤔. Escribe por ejemplo: "8990 pan"\nEscribe *ayuda* para ver más ejemplos.'
      );
      return;
    }

    const now = new Date();
    const fecha = now.toLocaleDateString('en-CA', { timeZone: 'America/Santiago' }); // YYYY-MM-DD
    const hora = now.toLocaleTimeString('es-CL', {
      timeZone: 'America/Santiago',
      hour: '2-digit',
      minute: '2-digit',
    });

    await appendExpense([fecha, hora, profileName, parsed.amount, parsed.category, parsed.description, text]);

    await sendWhatsAppMessage(
      from,
      `Listo ✅ Registré $${parsed.amount.toLocaleString('es-CL')} en *${parsed.category}* (${parsed.description}).`
    );
  } catch (err) {
    console.error('Error procesando mensaje entrante:', err);
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor escuchando en el puerto ${PORT}`);
});
