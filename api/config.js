const { sheetsReq, rowsToObjects, MASTER_ID } = require('./_sheets');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método no permitido' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const token = String(body.token || '').trim();
    const moneda = String(body.moneda_base || 'USD').trim().toUpperCase();
    const cuentas = Array.isArray(body.cuentas) ? body.cuentas.map(x => String(x).trim()).filter(Boolean) : [];
    const catG = Array.isArray(body.categorias_gasto) ? body.categorias_gasto.map(x => String(x).trim()).filter(Boolean) : [];
    const catI = Array.isArray(body.categorias_ingreso) ? body.categorias_ingreso.map(x => String(x).trim()).filter(Boolean) : [];

    if (!token || !cuentas.length) return res.status(400).json({ ok: false, error: 'Datos incompletos' });

    const master = await sheetsReq(
      `https://sheets.googleapis.com/v4/spreadsheets/${MASTER_ID}/values:batchGet?ranges=${encodeURIComponent('Sesiones!A:D')}&ranges=${encodeURIComponent('Usuarios!A:M')}`
    );
    const sesiones = rowsToObjects(master.valueRanges?.[0]?.values);
    const usuarios = rowsToObjects(master.valueRanges?.[1]?.values);

    const ses = sesiones.find(s => String(s.token || '').trim() === token && new Date(s.expira_en).getTime() > Date.now());
    if (!ses) return res.status(401).json({ ok: false, error: 'Sesión inválida o expirada' });

    const u = usuarios.find(x => x.user_id === ses.user_id);
    if (!u) return res.status(404).json({ ok: false, error: 'Usuario no encontrado' });

    const rowNum = u._rowNumber;
    const cgVal = catG.length ? JSON.stringify(catG) : (u.categorias_gasto_json || '');
    const ciVal = catI.length ? JSON.stringify(catI) : (u.categorias_ingreso_json || '');

    await sheetsReq(
      `https://sheets.googleapis.com/v4/spreadsheets/${MASTER_ID}/values/${encodeURIComponent(`Usuarios!G${rowNum}:H${rowNum}`)}?valueInputOption=USER_ENTERED`,
      'PUT',
      { values: [[moneda, JSON.stringify(cuentas)]] }
    );
    await sheetsReq(
      `https://sheets.googleapis.com/v4/spreadsheets/${MASTER_ID}/values/${encodeURIComponent(`Usuarios!L${rowNum}:M${rowNum}`)}?valueInputOption=USER_ENTERED`,
      'PUT',
      { values: [[cgVal, ciVal]] }
    );

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};
