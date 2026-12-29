const crypto = require('crypto');
const { sha256, sheetsReq, rowsToObjects, MASTER_ID } = require('./_sheets');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método no permitido' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const usuario = String(body.usuario || '').trim().toLowerCase();
    const clave = String(body.clave || '').trim();
    if (!usuario || !clave) return res.status(400).json({ ok: false, error: 'Falta usuario o contraseña' });

    const data = await sheetsReq(`https://sheets.googleapis.com/v4/spreadsheets/${MASTER_ID}/values/${encodeURIComponent('Usuarios!A:M')}`);
    const usuarios = rowsToObjects(data.values);
    const hash = sha256(clave);

    const u = usuarios.find(x =>
      String(x.usuario || '').trim().toLowerCase() === usuario &&
      String(x.password_hash || '').trim() === hash &&
      String(x.activo).toLowerCase() !== 'false'
    );
    if (!u) return res.status(401).json({ ok: false, error: 'Usuario o contraseña incorrectos' });

    const token = 'tk_' + crypto.randomBytes(20).toString('hex');
    const expira = new Date(Date.now() + 7 * 86400000).toISOString();

    await sheetsReq(
      `https://sheets.googleapis.com/v4/spreadsheets/${MASTER_ID}/values/${encodeURIComponent('Sesiones!A:D')}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      'POST',
      { values: [[token, u.user_id, u.usuario, expira]] }
    );

    return res.status(200).json({
      ok: true,
      token,
      nombre: u.nombre,
      moneda_base: u.moneda_base || 'USD',
      cuentas_json: u.cuentas_json || '[]'
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};
