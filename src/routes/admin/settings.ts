import { Hono } from 'hono';
import type { AppEnv } from '../../types';
import { ensureAuth, requirePerm } from '../../auth/guard';
import { audit } from '../../db/audit';
import { esc, page } from '../../views/layout';
import { getSettings, getZones, intOr } from '../../services/shop';

const r = new Hono<AppEnv>();
r.use('/settings', ensureAuth);
r.use('/settings/*', ensureAuth);

r.get('/settings', requirePerm('settings.manage'), async (c) => {
  const s = await getSettings(c.env.DB), zones = await getZones(c.env.DB);
  const area = (k: string, label: string, rows = 3) => `<label>${label}</label><textarea name="${k}" rows="${rows}" style="width:100%;background:#0f1115;color:inherit;border:1px solid #333b49;border-radius:6px;padding:8px">${esc(s[k] || '')}</textarea>`;
  return c.html(page('Settings', `${c.req.query('saved') ? '<p style="color:#2f7d3b">Saved.</p>' : ''}<form method="post" action="/admin/settings"><div class="card"><b>Payment and orders</b>
    ${area('bank_info', 'Bank transfer details shown at checkout')}
    <label>QRIS image link (https://... or /file.svg)</label><input name="qris_image_url" value="${esc(s.qris_image_url || '')}" style="width:100%">
    <label>WhatsApp number for payment proof (digits with country code, e.g. 6281234567890; empty hides the button)</label><input name="whatsapp_number" value="${esc(s.whatsapp_number || '')}">
    <label>Hours before an unpaid order expires</label><input name="order_expiry_hours" type="number" min="1" max="168" value="${esc(s.order_expiry_hours || '24')}">
    <label>Add a unique 3-digit code to each total (helps match transfers)</label><select name="unique_code_enabled"><option value="1" ${s.unique_code_enabled === '1' ? 'selected' : ''}>Yes</option><option value="0" ${s.unique_code_enabled !== '1' ? 'selected' : ''}>No</option></select>
    <p><button>Save</button></p></div></form>
    <div class="card"><b>Shipping zones</b><p><small>Fee = base fee + fee per kg × kilograms (rounded up). These are DUMMY rates until you change them.</small></p>
    ${zones.map((z) => `<form method="post" action="/admin/settings/zones/${z.id}" style="margin-bottom:12px"><b>${esc(z.name)}</b> <small>${esc(z.provinces.join(', '))}</small><br>
    Base fee <input name="base_fee" type="number" min="0" value="${z.base_fee}" style="width:110px"> Per kg <input name="fee_per_kg" type="number" min="0" value="${z.fee_per_kg}" style="width:110px"> <button class="sec">Save</button></form>`).join('')}</div>`, c.get('auth')));
});

r.post('/settings', requirePerm('settings.manage'), async (c) => {
  const f = await c.req.parseBody(), db = c.env.DB;
  const url = String(f.qris_image_url || '').trim();
  const v: Record<string, string> = {
    bank_info: String(f.bank_info || '').slice(0, 600),
    qris_image_url: /^(https:\/\/[^\s"'<>]+|\/[^\/\s"'<>][^\s"'<>]*)$/.test(url) && url.length <= 500 ? url : '/qris-dummy.svg',
    whatsapp_number: String(f.whatsapp_number || '').replace(/\D/g, '').slice(0, 15),
    order_expiry_hours: String(Math.min(168, Math.max(1, intOr(f.order_expiry_hours, 24)))),
    unique_code_enabled: f.unique_code_enabled === '1' ? '1' : '0',
  };
  await db.batch(Object.entries(v).map(([k, val]) => db.prepare('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').bind(k, val)));
  await audit(db, c.get('auth').id, 'settings.update', 'settings', 'payment', Object.keys(v));
  return c.redirect('/admin/settings?saved=1');
});

r.post('/settings/zones/:id', requirePerm('settings.manage'), async (c) => {
  const f = await c.req.parseBody(), id = Number(c.req.param('id'));
  await c.env.DB.prepare('UPDATE shipping_zones SET base_fee=?,fee_per_kg=? WHERE id=?').bind(intOr(f.base_fee), intOr(f.fee_per_kg), id).run();
  await audit(c.env.DB, c.get('auth').id, 'shipping.update_zone', 'zone', id, { base_fee: intOr(f.base_fee), fee_per_kg: intOr(f.fee_per_kg) });
  return c.redirect('/admin/settings?saved=1');
});

export default r;
