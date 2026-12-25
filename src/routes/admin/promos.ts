import { Hono } from 'hono';
import type { AppEnv } from '../../types';
import { ensureAuth, requirePerm } from '../../auth/guard';
import { audit } from '../../db/audit';
import { esc, page } from '../../views/layout';
import { money, intOr } from '../../services/shop';

const r = new Hono<AppEnv>();
r.use('/promos', ensureAuth);
r.use('/promos/*', ensureAuth);

const nn = (v: unknown) => (v === '' || v == null ? null : intOr(v));
const date = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : null);

r.get('/promos', requirePerm('promo.view'), async (c) => {
  const auth = c.get('auth'), can = auth.perms.has('promo.create');
  const rows = (await c.env.DB.prepare('SELECT * FROM promo_codes ORDER BY id DESC').all<any>()).results;
  const list = rows.map((p) => `<tr><td><b>${esc(p.code)}</b></td><td>${p.type === 'percent' ? p.value + '%' + (p.max_discount ? ` (max ${money(p.max_discount)})` : '') : money(p.value)}</td>
    <td>min ${money(p.min_purchase)}</td><td>${esc(p.starts_at || '-')} to ${esc(p.ends_at || '-')}</td>
    <td>${p.used_count}${p.usage_limit != null ? ' / ' + p.usage_limit : ''}</td><td>${p.is_active ? 'Active' : 'Off'}</td>
    <td>${can ? `<form method="post" action="/admin/promos/${p.id}/toggle"><button class="sec">${p.is_active ? 'Turn off' : 'Turn on'}</button></form>` : ''}</td></tr>`).join('');
  return c.html(page('Promo codes', `<table><tr><th>Code</th><th>Discount</th><th>Minimum</th><th>Valid (WIB dates)</th><th>Used</th><th>Status</th><th></th></tr>${list || '<tr><td colspan="7">No promo codes yet.</td></tr>'}</table>
    ${can ? `${c.req.query('e') ? '<p class="err">Could not save: check the code is new and the numbers are valid.</p>' : ''}
    <div class="card"><b>New promo code</b><form method="post" action="/admin/promos">
    <label>Code (letters, numbers, - _)</label><input name="code" required>
    <label>Type</label><select name="type"><option value="percent">Percent</option><option value="fixed">Fixed amount (Rupiah)</option></select>
    <label>Value (percent, or Rupiah)</label><input name="value" type="number" min="1" required>
    <label>Maximum discount in Rupiah (percent codes, optional)</label><input name="max_discount" type="number" min="0">
    <label>Minimum purchase (Rupiah)</label><input name="min_purchase" type="number" min="0" value="0">
    <label>Start date (optional)</label><input name="starts_at" type="date"><label>End date, inclusive (optional)</label><input name="ends_at" type="date">
    <label>Total uses allowed (optional)</label><input name="usage_limit" type="number" min="1">
    <label>Uses per customer (optional)</label><input name="per_customer_limit" type="number" min="1">
    <p><button>Create</button></p></form></div>` : ''}`, auth));
});

r.post('/promos', requirePerm('promo.create'), async (c) => {
  const f = await c.req.parseBody();
  const code = String(f.code || '').trim().toUpperCase(), type = f.type === 'fixed' ? 'fixed' : 'percent', value = intOr(f.value);
  if (!/^[A-Z0-9_-]{3,20}$/.test(code) || value < 1 || (type === 'percent' && value > 100)) return c.redirect('/admin/promos?e=1');
  try {
    const res = await c.env.DB.prepare(`INSERT INTO promo_codes (code,type,value,max_discount,min_purchase,starts_at,ends_at,usage_limit,per_customer_limit,created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?)`).bind(code, type, value, type === 'percent' ? nn(f.max_discount) : null, intOr(f.min_purchase), date(f.starts_at), date(f.ends_at),
      nn(f.usage_limit), nn(f.per_customer_limit), c.get('auth').id).run();
    await audit(c.env.DB, c.get('auth').id, 'promo.create', 'promo', res.meta.last_row_id, { code, type, value });
  } catch { return c.redirect('/admin/promos?e=1'); }
  return c.redirect('/admin/promos');
});

r.post('/promos/:id/toggle', requirePerm('promo.create'), async (c) => {
  const id = Number(c.req.param('id'));
  await c.env.DB.prepare('UPDATE promo_codes SET is_active=1-is_active WHERE id=?').bind(id).run();
  await audit(c.env.DB, c.get('auth').id, 'promo.toggle', 'promo', id);
  return c.redirect('/admin/promos');
});

export default r;
