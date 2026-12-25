import { Hono } from 'hono';
import type { AppEnv } from '../../types';
import { ensureAuth, requirePerm } from '../../auth/guard';
import { audit } from '../../db/audit';
import { esc, page } from '../../views/layout';
import { money, fmtDate, expireOrders, cancelOrder } from '../../services/shop';

const r = new Hono<AppEnv>();
r.use('/orders', ensureAuth);
r.use('/orders/*', ensureAuth);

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
  const actions = can ? NEXT[o.status].map((n) => `<form method="post" action="/admin/orders/${o.id}/status" style="display:inline-block;margin:4px">
    <input type="hidden" name="to" value="${n}">${n === 'shipped' ? '<input name="tracking" placeholder="Tracking number" required> ' : ''}
    <button class="${n === 'cancelled' ? 'sec' : ''}" ${n === 'cancelled' ? `onclick="return confirm('Cancel this order and return the stock?')"` : ''}>${n === 'paid' ? 'Mark payment received' : 'Set ' + LABEL[n].toLowerCase()}</button></form>`).join('') : '';
  return c.html(page(`Order ${o.order_number}`, `<div class="card"><b>${LABEL[o.status]}</b> · placed ${esc(fmtDate(o.created_at))}
    ${o.status === 'pending_payment' ? `<br><small>Expires ${esc(fmtDate(o.expires_at))}</small>` : ''}
    <p><b>Amount to match on the bank statement: ${money(o.total)}</b>${o.unique_code ? ` (includes unique code ${o.unique_code})` : ''}</p>${actions}
    ${o.payment_verified_at ? `<p><small>Payment verified ${esc(fmtDate(o.payment_verified_at))}</small></p>` : ''}</div>
    <div class="card"><b>Customer</b><br>${esc(o.customer_name)} · ${esc(o.customer_phone)}${o.customer_email ? ' · ' + esc(o.customer_email) : ''}
    <br>${esc(o.address)}, ${esc(o.city)}, ${esc(o.province)} ${esc(o.postal_code)}${o.tracking_number ? `<br>Tracking: <b>${esc(o.tracking_number)}</b>` : ''}</div>
    <table><tr><th>Item</th><th>Qty</th><th>Price</th></tr>${items.map((i) => `<tr><td>${esc(i.product_name)}</td><td>${i.quantity}</td><td>${money(i.unit_price * i.quantity)}</td></tr>`).join('')}
    <tr><td colspan="2">Subtotal</td><td>${money(o.subtotal)}</td></tr>${o.discount ? `<tr><td colspan="2">Discount</td><td>- ${money(o.discount)}</td></tr>` : ''}
    <tr><td colspan="2">Shipping</td><td>${money(o.shipping_fee)}</td></tr>${o.unique_code ? `<tr><td colspan="2">Unique code</td><td>${money(o.unique_code)}</td></tr>` : ''}
    <tr><th colspan="2">Total</th><th>${money(o.total)}</th></tr></table><p><a href="/admin/orders">Back to orders</a></p>`, auth));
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

export default r;
