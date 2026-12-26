import { Hono } from 'hono';
import type { AppEnv } from '../../types';
import { ensureAuth, requirePerm } from '../../auth/guard';
import { audit } from '../../db/audit';
import { esc, page } from '../../views/layout';
import { money, fmtDate, todayWib, expireOrders, waLink } from '../../services/shop';
import { SQL } from '../../services/report-sql';

const r = new Hono<AppEnv>();
r.use('/', ensureAuth);
r.use('/export/*', ensureAuth);

const BTN = 'display:inline-block;padding:5px 12px;border-radius:999px;background:var(--panel);border:1px solid var(--line);color:var(--tx);margin:2px;font-size:13px';
const shift = (d: string, n: number) => new Date(new Date(d + 'T00:00:00Z').getTime() + n * 86400000).toISOString().slice(0, 10);
const grid = (x: string) => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:12px 0">${x}</div>`;
const kpi = (label: string, val: string, sub = '') => `<div class="card" style="margin:0"><small>${label}</small><div style="font-size:22px;font-weight:700">${val}</div><small>${sub}</small></div>`;
const rowsOf = (x: any) => (x.results || []) as any[];

function queue(title: string, hint: string, rows: any[], note: (o: any) => string, canNote: boolean, link: string) {
  const n = rows[0]?.total_n || 0;
  return `<div class="card"><b>${title}</b> <small>(${n}) · ${hint}</small>${rows.length ? `<table style="box-shadow:none;border:0;margin:8px 0">${rows.map((o) => `<tr>
    <td><a href="/admin/orders/${o.id}">${esc(o.order_number)}</a><br><small>${esc(o.customer_name)}</small></td>
    <td>${money(o.total)}<br><small>${esc(note(o))}</small></td>
    <td style="white-space:nowrap"><a href="${esc(waLink(o))}" target="_blank" rel="noopener" style="${BTN}">WhatsApp</a>
    ${canNote ? `<form method="post" action="/admin/orders/${o.id}/followup" style="display:inline"><input type="hidden" name="back" value="dashboard"><button class="sec" style="padding:5px 9px">Done</button></form>` : ''}</td></tr>`).join('')}</table>` : '<p><small>All clear.</small></p>'}
    ${n > rows.length ? `<a href="${link}">See all ${n}</a>` : ''}</div>`;
}

async function queues(c: any) {
  const db = c.env.DB as D1Database, auth = c.get('auth');
  await expireOrders(db);
  const [v, e, s, l, low] = await db.batch([
    db.prepare(SQL.verify), db.prepare(SQL.expiring).bind(new Date(Date.now() + 6 * 3600000).toISOString()),
    db.prepare(SQL.ship), db.prepare(SQL.shippedLate), db.prepare(SQL.lowStock)]);
  const cn = auth.perms.has('order.note');
  return `<h2>Needs your action</h2>
    ${queue('Verify payment', 'customer says they paid; check your bank, then Accept', rowsOf(v), (o) => 'waiting since ' + fmtDate(o.updated_at), cn, '/admin/orders?status=awaiting_verification')}
    ${queue('Pack and ship', 'paid orders, oldest first', rowsOf(s), (o) => o.status, cn, '/admin/orders?status=paid')}
    ${queue('Payment reminders', 'unpaid orders expiring within 6 hours', rowsOf(e), (o) => 'expires ' + fmtDate(o.expires_at), cn, '/admin/orders?status=pending_payment')}
    ${queue('Check delivery', 'shipped 3+ days ago; ask if it arrived', rowsOf(l), (o) => 'shipped ' + fmtDate(o.updated_at) + (o.tracking_number ? ' · ' + o.tracking_number : ''), cn, '/admin/orders?status=shipped')}
    ${auth.perms.has('product.view') ? `<div class="card"><b>Low stock</b> <small>3 or fewer left</small>${rowsOf(low).length ? `<table style="box-shadow:none;border:0;margin:8px 0">${rowsOf(low).map((p) => `<tr><td><a href="/admin/products/${p.id}">${esc(p.name)}</a></td><td>${p.stock} left</td></tr>`).join('')}</table>` : '<p><small>All clear.</small></p>'}</div>` : ''}`;
}

async function reports(c: any, today: string) {
  const db = c.env.DB as D1Database;
  const d7 = shift(today, -6), d30 = shift(today, -29), d14 = shift(today, -13);
  await db.prepare(SQL.prune).run();
  const [t0, t7, t30, pend, daily, top, views, pages, refs, dev] = await db.batch([
    db.prepare(SQL.kpi).bind(today), db.prepare(SQL.kpi).bind(d7), db.prepare(SQL.kpi).bind(d30), db.prepare(SQL.pending),
    db.prepare(SQL.daily).bind(d14), db.prepare(SQL.top).bind(d30), db.prepare(SQL.views).bind(d7),
    db.prepare(SQL.pages).bind(d7), db.prepare(SQL.refs).bind(d7), db.prepare(SQL.devices).bind(d7)]);
  const k = (x: any) => rowsOf(x)[0] || { n: 0, rev: 0 };
  const byDay = Object.fromEntries(rowsOf(daily).map((d) => [d.d, d]));
  const days = Array.from({ length: 14 }, (_, i) => shift(today, i - 13));
  const max = Math.max(1, ...days.map((d) => byDay[d]?.rev || 0));
  const aov = k(t30).n ? Math.round(k(t30).rev / k(t30).n) : 0;
  const vw = rowsOf(views)[0] || { v: 0, u: 0 };
  const list = (x: any, key: string, empty: string) => rowsOf(x).map((i) => `<tr><td>${esc(i[key])}</td><td style="text-align:right">${i.n}</td></tr>`).join('') || `<tr><td colspan="2"><small>${empty}</small></td></tr>`;
  return `<h2>Sales</h2><small>Counts orders that are paid or further along, by the day the order was placed (Jakarta time).</small>
    ${grid(kpi('Today', money(k(t0).rev), k(t0).n + ' orders') + kpi('Last 7 days', money(k(t7).rev), k(t7).n + ' orders') + kpi('Last 30 days', money(k(t30).rev), k(t30).n + ' orders · avg ' + money(aov)) + kpi('Waiting for payment', money(k(pend).rev), k(pend).n + ' orders'))}
    <div class="card"><b>Last 14 days</b><table style="box-shadow:none;border:0;margin:8px 0">${days.map((d) => { const x = byDay[d]; return `<tr><td style="width:90px">${d.slice(5)}</td><td><div style="background:var(--ac);height:12px;border-radius:4px;width:${Math.round(((x?.rev || 0) / max) * 100)}%;min-width:${x ? 3 : 0}px"></div></td><td style="width:150px;text-align:right">${money(x?.rev || 0)} <small>(${x?.n || 0})</small></td></tr>`; }).join('')}</table></div>
    <div class="card"><b>Top products, last 30 days</b><table style="box-shadow:none;border:0;margin:8px 0">${rowsOf(top).map((p) => `<tr><td>${esc(p.name)}</td><td>${p.q} sold</td><td style="text-align:right">${money(p.rev)}</td></tr>`).join('') || '<tr><td><small>No sales yet.</small></td></tr>'}</table></div>
    <h2>Traffic, last 7 days</h2>${grid(kpi('Page views', String(vw.v)) + kpi('Unique visitors', String(vw.u), 'counted per day'))}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
    <div class="card"><b>Top pages</b><table style="box-shadow:none;border:0;margin:8px 0">${list(pages, 'path', 'No visits yet.')}</table></div>
    <div class="card"><b>Where visitors come from</b><table style="box-shadow:none;border:0;margin:8px 0">${list(refs, 'referrer', 'No referrers yet.')}</table></div>
    <div class="card"><b>Devices</b><table style="box-shadow:none;border:0;margin:8px 0">${list(dev, 'device', 'No visits yet.')}</table></div></div>`;
}

r.get('/dashboard', (c) => c.redirect('/admin'));
r.get('/', async (c) => {
  const auth = c.get('auth'), today = todayWib();
  let html = '';
  // One broken section must not blank the whole page; IT admins see the technical reason.
  const section = async (name: string, fn: () => Promise<string>) => {
    try { return await fn(); } catch (e: any) {
      console.error(`dashboard: ${name} failed`, e);
      return `<div class="card"><b>Could not load ${name}.</b><p class="err">${auth.perms.has('admin.manage') ? esc(e?.message || e) : 'Please tell your IT admin.'}</p>
        <small>If you just installed an update, run <code>npm run db:remote</code> from the computer you deploy from, then reload this page.</small></div>`;
    }
  };
  if (auth.perms.has('order.view')) html += await section('the action queues', () => queues(c));
  if (auth.perms.has('report.view')) html += await section('the sales and traffic reports', () => reports(c, today));
  if (auth.perms.has('report.export')) html += `<h2>Download data</h2><form method="get" class="card">From <input type="date" name="from" value="${shift(today, -29)}"> to <input type="date" name="to" value="${today}">
    <button class="sec" formaction="/admin/export/orders.csv">Orders</button><button class="sec" formaction="/admin/export/items.csv">Order items</button><button class="sec" formaction="/admin/export/products.csv">Products</button>
    <br><small>CSV files open in Excel and Google Sheets. Every download is recorded in the audit log.</small></form>`;
  return c.html(page('Dashboard', html || '<p>Use the menu on the left to start working.</p>', auth));
});

// ---------- CSV export ----------
const cell = (v: any) => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const wib = `datetime(o.created_at,'+7 hours')`;
const EXPORTS: Record<string, { sql: string; dated: boolean }> = {
  'orders.csv': { dated: true, sql: `SELECT o.order_number,${wib} placed_wib,o.status,o.customer_name,o.customer_phone,o.customer_email,o.address,o.city,o.province,o.postal_code,
    o.subtotal,o.discount,o.shipping_fee,o.unique_code,o.total,pc.code promo_code,o.tracking_number,o.payment_verified_at FROM orders o LEFT JOIN promo_codes pc ON pc.id=o.promo_code_id
    WHERE date(o.created_at,'+7 hours') BETWEEN ? AND ? ORDER BY o.id LIMIT 20000` },
  'items.csv': { dated: true, sql: `SELECT o.order_number,${wib} placed_wib,o.status,i.product_name,p.sku,i.unit_price,i.quantity,i.unit_price*i.quantity line_total
    FROM order_items i JOIN orders o ON o.id=i.order_id LEFT JOIN products p ON p.id=i.product_id WHERE date(o.created_at,'+7 hours') BETWEEN ? AND ? ORDER BY o.id LIMIT 50000` },
  'products.csv': { dated: false, sql: `SELECT p.sku,p.name,b.name brand,c.name category,p.price,p.stock,p.weight_grams,p.is_active FROM products p
    LEFT JOIN brands b ON b.id=p.brand_id LEFT JOIN categories c ON c.id=p.category_id ORDER BY p.id` },
};

r.get('/export/:file', requirePerm('report.export'), async (c) => {
  const file = c.req.param('file'), ex = EXPORTS[file];
  if (!ex) return c.text('Not found', 404);
  const ok = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
  const to = ok(c.req.query('to')) || todayWib(), from = ok(c.req.query('from')) || shift(to, -29);
  const rows = (await (ex.dated ? c.env.DB.prepare(ex.sql).bind(from, to) : c.env.DB.prepare(ex.sql)).all<any>()).results;
  const head = rows.length ? Object.keys(rows[0]) : [];
  await audit(c.env.DB, c.get('auth').id, 'report.export', 'export', file, { from, to, rows: rows.length });
  const body = '\uFEFF' + [head.join(','), ...rows.map((x) => head.map((h) => cell(x[h])).join(','))].join('\r\n');
  return new Response(body, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="sentio-${file.replace('.csv', '')}-${from}_${to}.csv"` } });
});

export default r;
