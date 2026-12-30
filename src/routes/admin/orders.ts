import { Hono } from 'hono';
import type { AppEnv } from '../../types';
import { ensureAuth, requirePerm } from '../../auth/guard';
import { audit } from '../../db/audit';
import { esc, page } from '../../views/layout';
import { money, fmtDate, expireOrders, cancelOrder, normalizePhone, waLink, waMessage } from '../../services/shop';

const r = new Hono<AppEnv>();
r.use('/orders', ensureAuth);
r.use('/orders/*', ensureAuth);

const BTN = 'display:inline-block;padding:6px 12px;border-radius:999px;background:var(--panel);border:1px solid var(--line);color:var(--tx);margin:2px;font-size:12.5px;text-decoration:none';

const LABEL: Record<string, string> = {
  pending_payment: 'Pending payment',
  awaiting_verification: 'Awaiting verification',
  paid: 'Paid',
  processing: 'Processing',
  shipped: 'Shipped',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const BADGE_STYLE: Record<string, string> = {
  pending_payment: 'background:#f3ede3;color:#6f6459;border:1px solid #e6ddd0',
  awaiting_verification: 'background:#fdf6e6;color:#8d672b;border:1px solid #e8d3a2',
  paid: 'background:#eef3f0;color:#2f5d46;border:1px solid #c6dacd',
  processing: 'background:#f0ece6;color:#1f1a17;border:1px solid #d8cbb8',
  shipped: 'background:#eef3f8;color:#35597a;border:1px solid #c9d9e8',
  completed: 'background:#eaf4ec;color:#2f7d3b;border:1px solid #c3e2c8',
  cancelled: 'background:#fdf0ee;color:#b9382c;border:1px solid #f0cbc6',
};

const badge = (st: string) =>
  `<span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap;${BADGE_STYLE[st] || BADGE_STYLE.pending_payment}">${esc(LABEL[st] || st)}</span>`;

const NEXT: Record<string, string[]> = {
  pending_payment: ['paid', 'cancelled'],
  awaiting_verification: ['paid', 'cancelled'],
  paid: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['completed'],
  completed: [],
  cancelled: [],
};

const back = (f: any, id: number) =>
  f.back === 'dashboard' ? '/admin' : f.back === 'list' ? '/admin/orders' : `/admin/orders/${id}`;

r.get('/orders', requirePerm('order.view'), async (c) => {
  const db = c.env.DB;
  const auth = c.get('auth');
  const canVerify = auth.perms.has('order.verify_payment');
  await expireOrders(db);

  const st = c.req.query('status') || '';
  const q = (c.req.query('q') || '').trim();
  const range = c.req.query('range') || 'all';
  const sort = c.req.query('sort') || 'newest';

  const dateCond =
    range === 'today' ? "AND date(o.created_at,'+7 hours') = date('now','+7 hours')"
    : range === '7d' ? "AND o.created_at >= datetime('now','-7 days')"
    : range === '30d' ? "AND o.created_at >= datetime('now','-30 days')"
    : '';

  const orderBy =
    sort === 'oldest' ? 'o.id ASC'
    : sort === 'highest' ? 'o.total DESC'
    : 'o.id DESC';

  const [countRes, rowsRes] = await db.batch([
    db.prepare(`SELECT status, COUNT(*) cnt FROM orders GROUP BY status`),
    db.prepare(`SELECT o.id,o.order_number,o.customer_name,o.customer_phone,o.total,o.status,o.created_at,
      (SELECT COALESCE(SUM(quantity),0) FROM order_items WHERE order_id=o.id) item_count,
      (SELECT product_name FROM order_items WHERE order_id=o.id ORDER BY id ASC LIMIT 1) first_item
      FROM orders o
      WHERE (?1='' OR o.status=?1)
        AND (?2='' OR o.order_number LIKE ?3 OR o.customer_name LIKE ?3 OR o.customer_phone LIKE ?3)
        ${dateCond}
      ORDER BY ${orderBy}
      LIMIT 100`).bind(st, q, `%${q}%`),
  ]);

  const counts: Record<string, number> = {};
  let totalAll = 0;
  for (const row of (countRes.results || []) as any[]) {
    counts[row.status] = row.cnt;
    totalAll += row.cnt;
  }

  const rows = (rowsRes.results || []) as any[];
  const shownTotal = rows.reduce((acc, o) => acc + (Number(o.total) || 0), 0);

  const tabLink = (key: string, label: string, count: number) => {
    const active = st === key;
    const params = new URLSearchParams();
    if (key) params.set('status', key);
    if (q) params.set('q', q);
    if (range !== 'all') params.set('range', range);
    if (sort !== 'newest') params.set('sort', sort);
    const href = '/admin/orders' + (params.toString() ? '?' + params.toString() : '');
    return `<a href="${href}" style="display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:999px;font-size:13px;font-weight:${active ? '600' : '500'};text-decoration:none;border:1px solid ${active ? 'var(--tx)' : 'var(--line)'};background:${active ? 'var(--tx)' : 'var(--panel)'};color:${active ? '#fff' : 'var(--tx)'}">
      ${esc(label)} <span style="opacity:${active ? '0.85' : '0.6'};font-size:12px">(${count})</span>
    </a>`;
  };

  const tabs = `
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 18px">
      ${tabLink('', 'All', totalAll)}
      ${Object.entries(LABEL).map(([k, v]) => tabLink(k, v, counts[k] || 0)).join('')}
    </div>`;

  const kpiCard = (label: string, val: string, color = 'var(--tx)') =>
    `<div class="card" style="margin:0;padding:14px 18px">
      <small style="text-transform:uppercase;letter-spacing:0.06em;color:var(--mut);font-size:11px">${label}</small>
      <div style="font-size:22px;font-weight:700;font-family:'Cormorant Garamond',serif;color:${color};margin-top:2px">${val}</div>
    </div>`;

  const summary = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-bottom:14px">
      ${kpiCard('Orders shown', String(rows.length))}
      ${kpiCard('Filtered value', money(shownTotal))}
      ${kpiCard('Awaiting verification', String(counts['awaiting_verification'] || 0), 'var(--ac)')}
      ${kpiCard('Ready to ship', String(counts['paid'] || 0), '#2f7d3b')}
    </div>`;

  const filterBar = `
    <form method="get" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px">
      ${st ? `<input type="hidden" name="status" value="${esc(st)}">` : ''}
      <input name="q" value="${esc(q)}" placeholder="Search order no, name, or phone..." style="flex:1;min-width:220px">
      <select name="range">
        <option value="all" ${range === 'all' ? 'selected' : ''}>All time</option>
        <option value="today" ${range === 'today' ? 'selected' : ''}>Today</option>
        <option value="7d" ${range === '7d' ? 'selected' : ''}>Last 7 days</option>
        <option value="30d" ${range === '30d' ? 'selected' : ''}>Last 30 days</option>
      </select>
      <select name="sort">
        <option value="newest" ${sort === 'newest' ? 'selected' : ''}>Newest first</option>
        <option value="oldest" ${sort === 'oldest' ? 'selected' : ''}>Oldest first</option>
        <option value="highest" ${sort === 'highest' ? 'selected' : ''}>Highest total</option>
      </select>
      <button type="submit">Apply</button>
      ${(q || st || range !== 'all' || sort !== 'newest') ? `<a href="/admin/orders" class="sec" style="${BTN}">Reset</a>` : ''}
    </form>`;

  const tableRows = rows.map((o) => {
    const itemSummary = o.first_item
      ? `${esc(o.first_item)}${o.item_count > 1 ? ` + ${o.item_count - 1} more` : ''}`
      : `${o.item_count || 0} items`;

    const quickBtn = canVerify
      ? (o.status === 'awaiting_verification' || o.status === 'pending_payment'
          ? `<form method="post" action="/admin/orders/${o.id}/status" class="inline">
               <input type="hidden" name="to" value="paid"><input type="hidden" name="back" value="list">
               <button style="padding:5px 12px;font-size:12px" onclick="return confirm('Accept payment for ${esc(o.order_number)}?')">Accept</button>
             </form>`
          : o.status === 'paid'
          ? `<form method="post" action="/admin/orders/${o.id}/status" class="inline">
               <input type="hidden" name="to" value="processing"><input type="hidden" name="back" value="list">
               <button class="sec" style="padding:5px 12px;font-size:12px">Process</button>
             </form>`
          : '')
      : '';

    return `<tr>
      <td>
        <a href="/admin/orders/${o.id}" style="font-weight:600">${esc(o.order_number)}</a><br>
        <small style="color:var(--mut)">${itemSummary}</small>
      </td>
      <td>
        ${esc(o.customer_name)}<br>
        <small style="color:var(--mut)">${esc(o.customer_phone)}</small>
      </td>
      <td style="font-weight:600;white-space:nowrap">${money(o.total)}</td>
      <td>${badge(o.status)}</td>
      <td style="white-space:nowrap"><small style="color:var(--mut)">${esc(fmtDate(o.created_at))}</small></td>
      <td style="white-space:nowrap;text-align:right">
        ${quickBtn}
        <a href="${esc(waLink(o))}" target="_blank" rel="noopener" style="${BTN}">WhatsApp</a>
        <a href="/admin/orders/${o.id}" style="${BTN}">Open</a>
      </td>
    </tr>`;
  }).join('');

  return c.html(page('Orders', `${summary}${tabs}${filterBar}
    <table>
      <tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Placed</th><th style="text-align:right">Actions</th></tr>
      ${tableRows || '<tr><td colspan="6" style="text-align:center;color:var(--mut);padding:24px">No orders match this filter.</td></tr>'}
    </table>`, auth));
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

  const steps = ['pending_payment', 'paid', 'processing', 'shipped', 'completed'];
  const curIdx = o.status === 'awaiting_verification' ? 0 : steps.indexOf(o.status);
  const timeline = o.status === 'cancelled' ? '' : `
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin:12px 0 6px" class="no-print">
      ${steps.map((s, idx) => {
        const done = idx <= curIdx;
        return `<span style="padding:4px 10px;border-radius:999px;font-size:11.5px;font-weight:600;background:${done ? 'var(--tx)' : '#f3ede3'};color:${done ? '#fff' : 'var(--mut)'}">${idx + 1}. ${esc(LABEL[s])}</span>`;
      }).join('')}
    </div>`;

  const extra = `<div class="card no-print"><b>Follow up with customer</b><br><small>${o.last_followup_at ? 'Last follow-up: ' + esc(fmtDate(o.last_followup_at)) : 'No follow-up logged yet'}</small>
    <p style="white-space:pre-line;background:var(--bg);border:1px solid var(--line);border-radius:10px;padding:10px 12px">${esc(waMessage(o))}</p>
    <a href="${esc(waLink(o))}" target="_blank" rel="noopener" style="${BTN}">Open WhatsApp with this message</a>
    ${canNote ? `<form method="post" action="/admin/orders/${o.id}/followup" class="inline"><button class="sec">Mark as followed up</button></form>` : ''}</div>
    <div class="card no-print"><b>Internal notes</b> <small>(customers never see these)</small>
    ${notes.length ? `<table style="box-shadow:none;border:0">${notes.map((n) => `<tr><td style="width:150px"><small>${esc(fmtDate(n.created_at))}<br>${esc(n.who || 'System')}</small></td><td>${n.kind === 'followup' ? '<b>Follow-up:</b> ' : ''}${esc(n.body)}</td></tr>`).join('')}</table>` : '<p><small>No notes yet.</small></p>'}
    ${canNote ? `<form method="post" action="/admin/orders/${o.id}/notes"><input name="body" required maxlength="500" placeholder="Add a note" style="width:75%"> <button>Add note</button></form>` : ''}</div>
    ${canEdit ? `<div class="card no-print"><b>Edit delivery details</b><br><small>Changing the province does not recalculate shipping or the total.</small>
    <form method="post" action="/admin/orders/${o.id}/edit">${inp('name', 'Name', o.customer_name, 'required')}${inp('phone', 'Phone / WhatsApp', o.customer_phone, 'required')}${inp('email', 'Email', o.customer_email || '')}
    ${inp('address', 'Address', o.address, 'required')}${inp('city', 'City', o.city, 'required')}${inp('province', 'Province', o.province, 'required')}${inp('postal', 'Postal code', o.postal_code, 'required maxlength="5"')}
    ${['shipped', 'completed'].includes(o.status) ? inp('tracking', 'Tracking number', o.tracking_number || '') : ''}<p><button>Save changes</button></p></form></div>` : ''}`;

  const actions = can ? NEXT[o.status].map((n) => `<form method="post" action="/admin/orders/${o.id}/status" style="display:inline-block;margin:4px" class="no-print">
    <input type="hidden" name="to" value="${n}">${n === 'shipped' ? '<input name="tracking" placeholder="Tracking number" required> ' : ''}
    <button class="${n === 'cancelled' ? 'sec' : ''}" ${n === 'cancelled' ? `onclick="return confirm('Cancel this order and return the stock?')"` : ''}>${n === 'paid' ? 'Accept payment' : 'Set ' + LABEL[n].toLowerCase()}</button></form>`).join('') : '';

  return c.html(page(`Order ${o.order_number}`, `<div class="card">${badge(o.status)} <span style="margin-left:8px;color:var(--mut);font-size:13px">placed ${esc(fmtDate(o.created_at))}</span>
    ${timeline}
    ${o.status === 'pending_payment' ? `<br><small>Expires ${esc(fmtDate(o.expires_at))}</small>` : ''}
    <p><b>Amount to match on the bank statement: ${money(o.total)}</b>${o.unique_code ? ` (includes unique code ${o.unique_code})` : ''}</p>${actions}
    ${o.payment_verified_at ? `<p><small>Payment verified ${esc(fmtDate(o.payment_verified_at))}</small></p>` : ''}
    ${o.points_earned > 0 ? `<p><small style="color:#2f7d3b">Points awarded: +${Number(o.points_earned).toLocaleString('id-ID')} pts${o.points_awarded_at ? ' (' + esc(fmtDate(o.points_awarded_at)) + ')' : ''}</small></p>` : ''}</div>
    <div class="card"><b>Customer</b><br>${esc(o.customer_name)} · ${esc(o.customer_phone)}${o.customer_email ? ' · ' + esc(o.customer_email) : ''}
    <br>${esc(o.address)}, ${esc(o.city)}, ${esc(o.province)} ${esc(o.postal_code)}${o.tracking_number ? `<br>Tracking: <b>${esc(o.tracking_number)}</b>` : ''}</div>
    <table><tr><th>Item</th><th>Qty</th><th>Price</th></tr>${items.map((i) => `<tr><td>${esc(i.product_name)}</td><td>${i.quantity}</td><td>${money(i.unit_price * i.quantity)}</td></tr>`).join('')}
    <tr><td colspan="2">Subtotal</td><td>${money(o.subtotal)}</td></tr>${o.discount ? `<tr><td colspan="2">Discount</td><td>- ${money(o.discount)}</td></tr>` : ''}
    ${o.points_used ? `<tr><td colspan="2">Points redeemed</td><td style="color:#2f7d3b">- ${money(o.points_used)}</td></tr>` : ''}
    <tr><td colspan="2">Shipping</td><td>${money(o.shipping_fee)}</td></tr>${o.unique_code ? `<tr><td colspan="2">Unique code</td><td>${money(o.unique_code)}</td></tr>` : ''}
    <tr><th colspan="2">Total</th><th>${money(o.total)}</th></tr></table>${extra}
    <p class="no-print" style="display:flex;gap:12px;align-items:center;margin-top:18px">
      <button type="button" class="sec" onclick="window.print()">Print packing slip</button>
      <a href="/admin/orders">Back to orders</a>
    </p>`, auth));
});

r.post('/orders/:id/status', requirePerm('order.verify_payment'), async (c) => {
  const db = c.env.DB, auth = c.get('auth'), id = Number(c.req.param('id'));
  const f = await c.req.parseBody(), to = String(f.to || '');
  const o = await db.prepare('SELECT id,order_number,status,customer_id,subtotal,points_used,points_awarded_at FROM orders WHERE id=?').bind(id).first<any>();
  if (!o || !NEXT[o.status]?.includes(to)) return c.text('That status change is not allowed.', 400);
  if (to === 'cancelled') {
    await cancelOrder(db, id, auth.id, 'admin');
    // Refund any redeemed points back to the customer
    if (o.customer_id && Number(o.points_used) > 0) {
      await db.batch([
        db.prepare('UPDATE customers SET points_balance=points_balance+? WHERE id=?').bind(Number(o.points_used), o.customer_id),
        db.prepare(`INSERT INTO point_transactions (customer_id,order_id,amount,kind,note) VALUES (?,?,?,'refund',?)`)
          .bind(o.customer_id, id, Number(o.points_used), `Refunded from cancelled order ${o.order_number}`),
      ]);
    }
  } else {
    const tracking = String(f.tracking || '').trim().slice(0, 60);
    if (to === 'shipped' && !tracking) return c.text('Tracking number required', 400);
    await db.prepare(`UPDATE orders SET status=?1,updated_at=datetime('now'),
      payment_verified_by=CASE WHEN ?1='paid' THEN ?2 ELSE payment_verified_by END,
      payment_verified_at=CASE WHEN ?1='paid' THEN datetime('now') ELSE payment_verified_at END,
      tracking_number=CASE WHEN ?1='shipped' THEN ?3 ELSE tracking_number END WHERE id=?4`).bind(to, auth.id, tracking, id).run();

    // Award 5% loyalty points when order is marked Completed (once only)
    if (to === 'completed' && o.customer_id && !o.points_awarded_at) {
      const earned = Math.floor(Number(o.subtotal) * 0.05);
      if (earned > 0) {
        await db.batch([
          db.prepare('UPDATE customers SET points_balance=points_balance+? WHERE id=?').bind(earned, o.customer_id),
          db.prepare(`UPDATE orders SET points_earned=?,points_awarded_at=datetime('now') WHERE id=?`).bind(earned, id),
          db.prepare(`INSERT INTO point_transactions (customer_id,order_id,amount,kind,note) VALUES (?,?,?,'earn',?)`)
            .bind(o.customer_id, id, earned, `5% earned on order ${o.order_number}`),
        ]);
      }
    }

    await audit(db, auth.id, `order.${to}`, 'order', id, { from: o.status });
  }
  return c.redirect(back(f, id));
});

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
  const next: Record<string, any> = {
    customer_name: g('name'),
    customer_phone: phone,
    customer_email: g('email') || null,
    address: g('address', 300),
    city: g('city'),
    province: g('province'),
    postal_code: g('postal'),
  };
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
