const { sheetsReq, rowsToObjects, MASTER_ID } = require('./_sheets');

function aNumero(v) {
  if (typeof v === 'number') return v;
  let s = String(v || '').trim().replace(/[^0-9.,\-]/g, '');
  if (!s) return 0;
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c > -1 && p > -1) s = c > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (c > -1) s = s.replace(',', '.');
  return parseFloat(s) || 0;
}

function fechaISO(v) {
  const s = String(v || '').trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return s.slice(0, 10);
  return '';
}

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'Método no permitido' });
  try {
    const token = String(req.query?.token || (req.headers.authorization || '').replace(/^Bearer\s+/i, '')).trim();
    if (!token) return res.status(401).json({ ok: false, error: 'Sesión inválida o expirada' });

    const master = await sheetsReq(
      `https://sheets.googleapis.com/v4/spreadsheets/${MASTER_ID}/values:batchGet?ranges=${encodeURIComponent('Sesiones!A:D')}&ranges=${encodeURIComponent('Usuarios!A:M')}`
    );
    const sesiones = rowsToObjects(master.valueRanges?.[0]?.values);
    const usuarios = rowsToObjects(master.valueRanges?.[1]?.values);

    const ses = sesiones.find(s => String(s.token || '').trim() === token && new Date(s.expira_en).getTime() > Date.now());
    if (!ses) return res.status(401).json({ ok: false, error: 'Sesión inválida o expirada' });

    const u = usuarios.find(x => x.user_id === ses.user_id && String(x.activo).toLowerCase() !== 'false');
    if (!u) return res.status(401).json({ ok: false, error: 'Usuario inactivo' });

    const movRes = await sheetsReq(
      `https://sheets.googleapis.com/v4/spreadsheets/${u.sheet_id}/values/${encodeURIComponent('Movimientos!A:M')}`
    );
    const movObjs = rowsToObjects(movRes.values);
    const filas = [];
    for (const j of movObjs) {
      const f = fechaISO(j['Fecha']);
      if (!f) continue;
      filas.push([
        f,
        String(j['Cuenta'] || '').trim(),
        String(j['Categoria'] || '').trim(),
        String(j['Descripcion'] || '').trim(),
        aNumero(j['Monto Orig']),
        String(j['Moneda'] || '').trim(),
        aNumero(j['Tasa']),
        aNumero(j['USD Final']),
        j['Compartido'] === true || String(j['Compartido']).toLowerCase() === 'true',
        String(j['Tipo'] || '').trim(),
        String(j['Persona'] || '').trim(),
        String(j['Hora'] || '').trim()
      ]);
    }

    return res.status(200).json({
      ok: true,
      usuario: {
        nombre: u.nombre,
        moneda_base: u.moneda_base || 'USD',
        cuentas_json: u.cuentas_json || '[]',
        categorias_gasto_json: u.categorias_gasto_json || '[]',
        categorias_ingreso_json: u.categorias_ingreso_json || '[]'
      },
      actualizado: new Date().toISOString(),
      filas
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};
