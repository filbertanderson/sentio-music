import { Hono } from 'hono';
import type { AppEnv } from '../../types';
import { ensureAuth, requirePerm } from '../../auth/guard';
import { audit } from '../../db/audit';
import { esc, page } from '../../views/layout';
import { money, fmtDate, expireOrders, cancelOrder, normalizePhone, waLink, waMessage } from '../../services/shop';

const r = new Hono<AppEnv>();
r.use('/orders', ensureAuth);
r.use('/orders/*', ensureAuth);

const BTN = 'display:inline-block;padding:7px 14px;border-radius:999px;background:var(--panel);border:1px solid var(--line);color:var(--tx);margin:2px;font-size:13px';

const LABEL: Record<string, string> = { pending_payment: 'Pending payment', awaiting_verification: 'Awaiting verification', paid: 'Paid',
  processing: 'Processing', shipped: 'Shipped', completed: 'Completed', cancelled: 'Cancelled' };
const NEXT: Record<string, string[]> = { pending_payment: ['paid', 'cancelled'], awaiting_verification: ['paid', 'cancelled'],
  paid: ['processing', 'cancelled'], processing: ['shipped', 'cancelled'], shipped: ['completed'], completed: [], cancelled: [] };

r.get('/orders', requirePerm('order.view'), async (c) => {
  const db = c.env.DB;
  await expireOrders(db);
  const st = c.req.query('status') || '', q = (c.req.query('q') || '').trim();
  const rows = (await db.prepare(`SELECT id,order_number,customer_name,customer_phone,total,status,created_at FROM orders
    WHERE (?1='' OR status=?1) AND (?2='' OR order_number LIKE ?3 OR customer_name LIKE ?3 OR customer_phone LIKE ?3)
    ORDER BY id DESC LIMIT 100`).bind(st, q, `%${q}%`).all<any>()).results;
  return c.html(page('Orders', `<form method="get"><select name="status"><option value="">All statuses</option>
    ${Object.entries(LABEL).map(([k, v]) => `<option value="${k}" ${k === st ? 'selected' : ''}>${v}</option>`).join('')}</select>
    <input name="q" value="${esc(q)}" placeholder="Order no, name or phone"> <button class="sec">Filter</button></form>
    <table><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Placed</th></tr>
    ${rows.map((o) => `<tr><td><a href="/admin/orders/${o.id}">${esc(o.order_number)}</a></td><td>${esc(o.customer_name)}<br><small>${esc(o.customer_phone)}</small></td>
    <td>${money(o.total)}</td><td>${LABEL[o.status]}</td><td>${esc(fmtDate(o.created_at))}</td></tr>`).join('') || '<tr><td colspan="5">No orders yet.</td></tr>'}</table>`, c.get('auth')));
});

r.get('/orders/:id', requirePerm('order.view'), async (c) => {
  const db = c.env.DB, auth = c.get('auth');
  const o = await db.prepare('SELECT * FROM orders WHERE id=?').bind(Number(c.req.param('id'))).first<any>();
  if (!o) return c.text('Not found', 404);
  const items = (await db.prepare('SELECT product_name,unit_price,quantity FROM order_items WHERE order_id=?').bind(o.id).all<any>()).results;
  const can = auth.perms.has('order.verify_payment');
  const notes = (await db.prepare(`SELECT n.kind,n.body,n.created_at,a.display_name who FROM order_notes n LEFT JOIN admins a ON a.id=n.admin_id WHERE n.order_id=? ORDER BY n.id DESC LIMIT 30`).bind(o.id).all<any>()).results;
  const canNote = auth.perms.has('order.note'), canEdit = auth.perms.has('order.edit') && o.status !== 'cancelled';
  const inp = (n: string, label: string, v: unknown, x = '') => `<label>${label}</label><input name="${n}" value="${esc(v)}" ${x} style="width:100%">`;
  const extra = `<div class="card"><b>Follow up with customer</b><br><small>${o.last_followup_at ? 'Last follow-up: ' + esc(fmtDate(o.last_followup_at)) : 'No follow-up logged yet'}</small>
    <p style="white-space:pre-line;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:10px 12px">${esc(waMessage(o))}</p>
    <a href="${esc(waLink(o))}" target="_blank" rel="noopener" style="${BTN}">Open WhatsApp with this message</a>
    ${canNote ? `<form method="post" action="/admin/orders/${o.id}/followup" class="inline"><button class="sec">Mark as followed up</button></form>` : ''}</div>
    <div class="card"><b>Internal notes</b> <small>(customers never see these)</small>
    ${notes.length ? `<table style="box-shadow:none;border:0">${notes.map((n) => `<tr><td style="width:150px"><small>${esc(fmtDate(n.created_at))}<br>${esc(n.who || 'System')}</small></td><td>${n.kind === 'followup' ? '<b>Follow-up:</b> ' : ''}${esc(n.body)}</td></tr>`).join('')}</table>` : '<p><small>No notes yet.</small></p>'}
    ${canNote ? `<form method="post" action="/admin/orders/${o.id}/notes"><input name="body" required maxlength="500" placeholder="Add a note" style="width:75%"> <button>Add note</button></form>` : ''}</div>
    ${canEdit ? `<div class="card"><b>Edit delivery details</b><br><small>Changing the province does not recalculate shipping or the total.</small>
    <form method="post" action="/admin/orders/${o.id}/edit">${inp('name', 'Name', o.customer_name, 'required')}${inp('phone', 'Phone / WhatsApp', o.customer_phone, 'required')}${inp('email', 'Email', o.customer_email || '')}
    ${inp('address', 'Address', o.address, 'required')}${inp('city', 'City', o.city, 'required')}${inp('province', 'Province', o.province, 'required')}${inp('postal', 'Postal code', o.postal_code, 'required maxlength="5"')}
    ${['shipped', 'completed'].includes(o.status) ? inp('tracking', 'Tracking number', o.tracking_number || '') : ''}<p><button>Save changes</button></p></form></div>` : ''}`;
  const actions = can ? NEXT[o.status].map((n) => `<form method="post" action="/admin/orders/${o.id}/status" style="display:inline-block;margin:4px">
    <input type="hidden" name="to" value="${n}">${n === 'shipped' ? '<input name="tracking" placeholder="Tracking number" required> ' : ''}
    <button class="${n === 'cancelled' ? 'sec' : ''}" ${n === 'cancelled' ? `onclick="return confirm('Cancel this order and return the stock?')"` : ''}>${n === 'paid' ? 'Accept payment' : 'Set ' + LABEL[n].toLowerCase()}</button></form>`).join('') : '';
  return c.html(page(`Order ${o.order_number}`, `<div class="card"><b>${LABEL[o.status]}</b> · placed ${esc(fmtDate(o.created_at))}
    ${o.status === 'pending_payment' ? `<br><small>Expires ${esc(fmtDate(o.expires_at))}</small>` : ''}
    <p><b>Amount to match on the bank statement: ${money(o.total)}</b>${o.unique_code ? ` (includes unique code ${o.unique_code})` : ''}</p>${actions}
    ${o.payment_verified_at ? `<p><small>Payment verified ${esc(fmtDate(o.payment_verified_at))}</small></p>` : ''}</div>
    <div class="card"><b>Customer</b><br>${esc(o.customer_name)} · ${esc(o.customer_phone)}${o.customer_email ? ' · ' + esc(o.customer_email) : ''}
    <br>${esc(o.address)}, ${esc(o.city)}, ${esc(o.province)} ${esc(o.postal_code)}${o.tracking_number ? `<br>Tracking: <b>${esc(o.tracking_number)}</b>` : ''}</div>
    <table><tr><th>Item</th><th>Qty</th><th>Price</th></tr>${items.map((i) => `<tr><td>${esc(i.product_name)}</td><td>${i.quantity}</td><td>${money(i.unit_price * i.quantity)}</td></tr>`).join('')}
    <tr><td colspan="2">Subtotal</td><td>${money(o.subtotal)}</td></tr>${o.discount ? `<tr><td colspan="2">Discount</td><td>- ${money(o.discount)}</td></tr>` : ''}
    <tr><td colspan="2">Shipping</td><td>${money(o.shipping_fee)}</td></tr>${o.unique_code ? `<tr><td colspan="2">Unique code</td><td>${money(o.unique_code)}</td></tr>` : ''}
    <tr><th colspan="2">Total</th><th>${money(o.total)}</th></tr></table>${extra}<p><a href="/admin/orders">Back to orders</a></p>`, auth));
});

r.post('/orders/:id/status', requirePerm('order.verify_payment'), async (c) => {
  const db = c.env.DB, auth = c.get('auth'), id = Number(c.req.param('id'));
  const f = await c.req.parseBody(), to = String(f.to || '');
  const o = await db.prepare('SELECT status FROM orders WHERE id=?').bind(id).first<any>();
  if (!o || !NEXT[o.status]?.includes(to)) return c.text('That status change is not allowed.', 400);
  if (to === 'cancelled') await cancelOrder(db, id, auth.id, 'admin');
  else {
    const tracking = String(f.tracking || '').trim().slice(0, 60);
    if (to === 'shipped' && !tracking) return c.text('Tracking number required', 400);
    await db.prepare(`UPDATE orders SET status=?1,updated_at=datetime('now'),
      payment_verified_by=CASE WHEN ?1='paid' THEN ?2 ELSE payment_verified_by END,
      payment_verified_at=CASE WHEN ?1='paid' THEN datetime('now') ELSE payment_verified_at END,
      tracking_number=CASE WHEN ?1='shipped' THEN ?3 ELSE tracking_number END WHERE id=?4`).bind(to, auth.id, tracking, id).run();
    await audit(db, auth.id, `order.${to}`, 'order', id, { from: o.status });
  }
  return c.redirect(`/admin/orders/${id}`);
});

const back = (f: any, id: number) => (f.back === 'dashboard' ? '/admin' : `/admin/orders/${id}`);

r.post('/orders/:id/followup', requirePerm('order.note'), async (c) => {
  const db = c.env.DB, id = Number(c.req.param('id')), f = await c.req.parseBody();
  await db.batch([
    db.prepare(`UPDATE orders SET last_followup_at=datetime('now') WHERE id=?`).bind(id),
    db.prepare(`INSERT INTO order_notes (order_id,admin_id,kind,body) VALUES (?,?, 'followup','Followed up with customer')`).bind(id, c.get('auth').id),
  ]);
  await audit(db, c.get('auth').id, 'order.followup', 'order', id);
  return c.redirect(back(f, id));
});

r.post('/orders/:id/notes', requirePerm('order.note'), async (c) => {
  const db = c.env.DB, id = Number(c.req.param('id')), body = String((await c.req.parseBody()).body || '').trim().slice(0, 500);
  if (body) {
    await db.prepare(`INSERT INTO order_notes (order_id,admin_id,kind,body) VALUES (?,?, 'note',?)`).bind(id, c.get('auth').id, body).run();
    await audit(db, c.get('auth').id, 'order.note', 'order', id);
  }
  return c.redirect(`/admin/orders/${id}`);
});

r.post('/orders/:id/edit', requirePerm('order.edit'), async (c) => {
  const db = c.env.DB, auth = c.get('auth'), id = Number(c.req.param('id'));
  const o = await db.prepare('SELECT * FROM orders WHERE id=?').bind(id).first<any>();
  if (!o || o.status === 'cancelled') return c.text('This order cannot be edited.', 400);
  const f = await c.req.parseBody(), g = (k: string, n = 200) => String(f[k] || '').trim().slice(0, n);
  const phone = normalizePhone(g('phone'));
  if (!g('name') || g('address').length < 10 || !g('city') || !g('province') || !phone || !/^\d{5}$/.test(g('postal')))
    return c.text('Please check name, phone, address, city, province and the 5-digit postal code.', 400);
  const next: Record<string, any> = { customer_name: g('name'), customer_phone: phone, customer_email: g('email') || null,
    address: g('address', 300), city: g('city'), province: g('province'), postal_code: g('postal') };
  if (['shipped', 'completed'].includes(o.status) && g('tracking')) next.tracking_number = g('tracking', 60);
  const keys = Object.keys(next).filter((k) => next[k] !== o[k]);
  if (keys.length) {
    await db.batch([
      db.prepare(`UPDATE orders SET ${keys.map((k) => k + '=?').join(',')},updated_at=datetime('now') WHERE id=?`).bind(...keys.map((k) => next[k]), id),
      db.prepare(`INSERT INTO order_notes (order_id,admin_id,kind,body) VALUES (?,?, 'note',?)`).bind(id, auth.id, 'Edited: ' + keys.join(', ')),
    ]);
    await audit(db, auth.id, 'order.edit', 'order', id, Object.fromEntries(keys.map((k) => [k, { from: o[k], to: next[k] }])));
  }
  return c.redirect(`/admin/orders/${id}`);
});

export default r;
