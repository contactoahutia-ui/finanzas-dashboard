const crypto = require('crypto');

function b64url(s) {
  return Buffer.from(s).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function sha256(txt) {
  return crypto.createHash('sha256').update(String(txt || '')).digest('hex');
}

let cachedToken = null;
let cachedExp = 0;

async function getGoogleToken() {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && now < cachedExp - 60) return cachedToken;

  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const privateKey = String(process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
  if (!clientEmail || !privateKey) {
    throw new Error('Faltan credenciales de Google en variables de entorno.');
  }

  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({
    iss: clientEmail,
    scope: 'https://www.googleapis.com/auth/spreadsheets',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now
  }));
  const unsigned = `${header}.${payload}`;
  const sign = crypto.createSign('RSA-SHA256');
  sign.update(unsigned);
  const sig = sign.sign(privateKey, 'base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${unsigned}.${sig}`
  });
  const data = await res.json();
  if (!data.access_token) throw new Error('Error OAuth Google: ' + JSON.stringify(data));
  cachedToken = data.access_token;
  cachedExp = now + 3500;
  return cachedToken;
}

async function sheetsReq(url, method = 'GET', body = null) {
  const tk = await getGoogleToken();
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${tk}`,
      'Content-Type': 'application/json'
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Sheets API ${res.status}: ${JSON.stringify(data)}`);
  return data;
}

function rowsToObjects(values) {
  if (!values || values.length < 2) return [];
  const headers = values[0].map(h => String(h || '').trim());
  const out = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (!row || !row.some(c => c !== '' && c !== null && c !== undefined)) continue;
    const obj = { _rowNumber: i + 1 };
    headers.forEach((h, idx) => { obj[h] = row[idx] !== undefined ? row[idx] : ''; });
    out.push(obj);
  }
  return out;
}

module.exports = { sha256, sheetsReq, rowsToObjects, MASTER_ID: process.env.MASTER_SHEET_ID };
