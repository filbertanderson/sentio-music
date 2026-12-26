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

const BTN = 'display:inline-block;padding:6px 14px;border-radius:999px;background:var(--panel);border:1px solid var(--line);color:var(--tx);margin:2px;font-size:13px';
const shift = (d: string, n: number) => new Date(new Date(d + 'T00:00:00Z').getTime() + n * 86400000).toISOString().slice(0, 10);
const grid = (x: string) => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:12px 0">${x}</div>`;
const kpi = (label: string, val: string, sub = '') =>
  `<div class="card" style="margin:0"><small style="text-transform:uppercase;letter-spacing:0.06em;color:var(--mut)">${label}</small><div style="font-size:24px;font-weight:700;font-family:'Cormorant Garamond',serif;margin:4px 0">${val}</div><small style="color:var(--mut)">${sub}</small></div>`;
const rowsOf = (x: any) => (x.results || []) as any[];

function queue(
  title: string,
  hint: string,
  rows: any[],
  note: (o: any) => string,
  canAction: boolean,
  link: string,
  btnLabel: string,
  mode: 'verify' | 'followup' = 'followup'
) {
  const n = rows[0]?.total_n || 0;
  return `<div class="card"><b>${title}</b> <small>(${n}) · ${hint}</small>${rows.length ? `<table style="box-shadow:none;border:0;margin:8px 0">${rows.map((o) => `<tr>
    <td><a href="/admin/orders/${o.id}">${esc(o.order_number)}</a><br><small>${esc(o.customer_name)}</small></td>
    <td>${money(o.total)}<br><small>${esc(note(o))}</small></td>
    <td style="white-space:nowrap;text-align:right"><a href="${esc(waLink(o))}" target="_blank" rel="noopener" style="${BTN}">WhatsApp</a>
    ${canAction ? (mode === 'verify'
      ? `<form method="post" action="/admin/orders/${o.id}/status" style="display:inline"><input type="hidden" name="to" value="paid"><input type="hidden" name="back" value="dashboard"><button style="padding:6px 12px" onclick="return confirm('Confirm payment received for ${esc(o.order_number)} and move to Pack and ship?')">${btnLabel}</button></form>`
      : `<form method="post" action="/admin/orders/${o.id}/followup" style="display:inline"><input type="hidden" name="back" value="dashboard"><button class="sec" style="padding:6px 12px">${btnLabel}</button></form>`) : ''}</td></tr>`).join('')}</table>` : '<p><small>All clear.</small></p>'}
    ${n > rows.length ? `<a href="${link}">See all ${n}</a>` : ''}</div>`;
}

async function queues(c: any) {
  const db = c.env.DB as D1Database, auth = c.get('auth');
  await expireOrders(db);
  const [v, e, s, l, low] = await db.batch([
    db.prepare(SQL.verify),
    db.prepare(SQL.expiring).bind(new Date(Date.now() + 6 * 3600000).toISOString()),
    db.prepare(SQL.ship),
    db.prepare(SQL.shippedLate),
    db.prepare(SQL.lowStock),
  ]);
  const vRows = rowsOf(v), sRows = rowsOf(s), eRows = rowsOf(e), lRows = rowsOf(l), lowRows = rowsOf(low);
  const vCount = vRows[0]?.total_n || 0, sCount = sRows[0]?.total_n || 0;
  const cn = auth.perms.has('order.note');
  const cv = auth.perms.has('order.verify_payment');

  const summaryBanner = (vCount > 0 || sCount > 0 || lowRows.length > 0)
    ? `<div class="warn" style="margin:0 0 16px"><b>Morning checklist:</b> ${vCount} payment${vCount === 1 ? '' : 's'} to verify · ${sCount} order${sCount === 1 ? '' : 's'} to pack and ship · ${lowRows.length} low-stock item${lowRows.length === 1 ? '' : 's'}.</div>`
    : `<div class="ok" style="margin:0 0 16px"><b>All caught up!</b> No pending payments or unshipped orders right now.</div>`;

  return `<h2>Needs your action</h2>${summaryBanner}
    ${queue('Verify payment', 'customer says they paid; check your bank, then Accept', vRows, (o) => 'waiting since ' + fmtDate(o.updated_at), cv, '/admin/orders?status=awaiting_verification', 'Accept payment', 'verify')}
    ${queue('Pack and ship', 'paid orders, oldest first', sRows, (o) => o.status, cn, '/admin/orders?status=paid', 'Mark followed up', 'followup')}
    ${queue('Payment reminders', 'unpaid orders expiring within 6 hours', eRows, (o) => 'expires ' + fmtDate(o.expires_at), cn, '/admin/orders?status=pending_payment', 'Sent reminder', 'followup')}
    ${queue('Check delivery', 'shipped 3+ days ago; ask if it arrived', lRows, (o) => 'shipped ' + fmtDate(o.updated_at) + (o.tracking_number ? ' · ' + o.tracking_number : ''), cn, '/admin/orders?status=shipped', 'Asked customer', 'followup')}
    ${auth.perms.has('product.view') ? `<div class="card"><b>Low stock</b> <small>3 or fewer left</small>${lowRows.length ? `<table style="box-shadow:none;border:0;margin:8px 0">${lowRows.map((p) => `<tr><td><a href="/admin/products/${p.id}">${esc(p.name)}</a></td><td style="text-align:right"><b>${p.stock} left</b></td></tr>`).join('')}</table>` : '<p><small>All clear.</small></p>'}</div>` : ''}`;
}

async function reports(c: any, today: string) {
  const db = c.env.DB as D1Database;
  const d7 = shift(today, -6), d30 = shift(today, -29), d14 = shift(today, -13);
  await db.prepare(SQL.prune).run();
  const [t0, t7, t30, pend, daily, top, views, pages, refs, dev] = await db.batch([
    db.prepare(SQL.kpi).bind(today),
    db.prepare(SQL.kpi).bind(d7),
    db.prepare(SQL.kpi).bind(d30),
    db.prepare(SQL.pending),
    db.prepare(SQL.daily).bind(d14),
    db.prepare(SQL.top).bind(d30),
    db.prepare(SQL.views).bind(d7),
    db.prepare(SQL.pages).bind(d7),
    db.prepare(SQL.refs).bind(d7),
    db.prepare(SQL.devices).bind(d7),
  ]);
  const k = (x: any) => rowsOf(x)[0] || { n: 0, rev: 0 };
  const byDay = Object.fromEntries(rowsOf(daily).map((d) => [d.d, d]));
  const days = Array.from({ length: 14 }, (_, i) => shift(today, i - 13));
  const dailyLabels = days.map((d) => d.slice(5));
  const dailyRev = days.map((d) => byDay[d]?.rev || 0);
  const topRows = rowsOf(top);
  const devRows = rowsOf(dev);
  const aov = k(t30).n ? Math.round(k(t30).rev / k(t30).n) : 0;
  const vw = rowsOf(views)[0] || { v: 0, u: 0 };
  const list = (x: any, key: string, empty: string) =>
    rowsOf(x).map((i) => `<tr><td>${esc(i[key])}</td><td style="text-align:right">${i.n}</td></tr>`).join('') || `<tr><td colspan="2"><small>${empty}</small></td></tr>`;

  return `
    <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"></script>
    <h2>Financial &amp; Performance Monitoring</h2>
    <small>Counts orders that are paid or further along, by the day the order was placed (Jakarta time).</small>
    ${grid(
      kpi('Today', money(k(t0).rev), k(t0).n + ' orders') +
      kpi('Last 7 days', money(k(t7).rev), k(t7).n + ' orders') +
      kpi('Last 30 days', money(k(t30).rev), k(t30).n + ' orders · avg ' + money(aov)) +
      kpi('Waiting for payment', money(k(pend).rev), k(pend).n + ' orders')
    )}

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;margin:14px 0">
      <div class="card" style="margin:0">
        <b>Revenue Trend (Last 14 Days)</b>
        <div style="position:relative;height:220px;margin-top:10px"><canvas id="revChart"></canvas></div>
      </div>
      <div class="card" style="margin:0">
        <b>Top Products (Last 30 Days)</b>
        <div style="position:relative;height:220px;margin-top:10px"><canvas id="topChart"></canvas></div>
      </div>
    </div>

    <h2>Traffic, last 7 days</h2>
    ${grid(kpi('Page views', String(vw.v)) + kpi('Unique visitors', String(vw.u), 'counted per day'))}
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
      <div class="card"><b>Top pages</b><table style="box-shadow:none;border:0;margin:8px 0">${list(pages, 'path', 'No visits yet.')}</table></div>
      <div class="card"><b>Where visitors come from</b><table style="box-shadow:none;border:0;margin:8px 0">${list(refs, 'referrer', 'No referrers yet.')}</table></div>
      <div class="card"><b>Devices</b><div style="position:relative;height:190px;margin-top:8px"><canvas id="devChart"></canvas></div></div>
    </div>

    <script>
    (function(){
      var brass='#a67c37', espresso='#1f1a17', sand='#d8cbb8', clay='#8c6d53', sage='#5c7c66';
      var rc=document.getElementById('revChart');
      if(rc){
        new Chart(rc,{
          type:'line',
          data:{labels:${JSON.stringify(dailyLabels)},datasets:[{label:'Revenue (Rp)',data:${JSON.stringify(dailyRev)},borderColor:brass,backgroundColor:'rgba(166,124,55,0.14)',borderWidth:2.5,fill:true,tension:0.32,pointRadius:3}]},
          options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true}}}
        });
      }
      var tc=document.getElementById('topChart');
      if(tc){
        new Chart(tc,{
          type:'bar',
          data:{labels:${JSON.stringify(topRows.map((p) => p.name))},datasets:[{label:'Revenue (Rp)',data:${JSON.stringify(topRows.map((p) => p.rev))},backgroundColor:espresso,borderRadius:6}]},
          options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{beginAtZero:true}}}
        });
      }
      var dc=document.getElementById('devChart');
      if(dc){
        new Chart(dc,{
          type:'doughnut',
          data:{labels:${JSON.stringify(devRows.map((d) => d.device))},datasets:[{data:${JSON.stringify(devRows.map((d) => d.n))},backgroundColor:[brass,espresso,sand,clay,sage],borderWidth:1,borderColor:'#ffffff'}]},
          options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom'}}}
        });
      }
    })();
    </script>
  `;
}

r.get('/dashboard', (c) => c.redirect('/admin'));
r.get('/', async (c) => {
  const auth = c.get('auth'), today = todayWib();
  const quickActions = `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 18px" class="no-print">
    ${auth.perms.has('order.view') ? `<a href="/admin/orders?status=awaiting_verification" style="${BTN}">Verify payments</a><a href="/admin/orders?status=paid" style="${BTN}">Pack &amp; ship</a>` : ''}
    ${auth.perms.has('product.edit') && auth.perms.has('product.edit_price') ? `<a href="/admin/products/new" style="${BTN}">+ New product</a>` : ''}
    ${auth.perms.has('promo.create') ? `<a href="/admin/promos" style="${BTN}">Promo codes</a>` : ''}
  </div>`;

  let html = quickActions;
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