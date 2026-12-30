import { Hono } from 'hono';
import type { AppEnv } from '../../types';
import { ensureAuth, requirePerm } from '../../auth/guard';
import { audit } from '../../db/audit';
import { esc, page } from '../../views/layout';
import { money, fmtDate, getSettings } from '../../services/shop';

const r = new Hono<AppEnv>();
r.use('/loyalty', ensureAuth);
r.use('/loyalty/*', ensureAuth);

const KIND_BADGE: Record<string, string> = {
  earn: 'background:#eaf4ec;color:#2f7d3b;border:1px solid #c3e2c8',
  bonus: 'background:#fdf6e6;color:#8d672b;border:1px solid #e8d3a2',
  redeem: 'background:#eef3f8;color:#35597a;border:1px solid #c9d9e8',
  refund: 'background:#f0ece6;color:#1f1a17;border:1px solid #d8cbb8',
  adjust: 'background:#f3ede3;color:#6f6459;border:1px solid #e6ddd0',
};

const badge = (k: string) =>
  `<span style="display:inline-block;padding:3px 9px;border-radius:999px;font-size:11.5px;font-weight:600;text-transform:capitalize;${KIND_BADGE[k] || KIND_BADGE.adjust}">${esc(k)}</span>`;

r.get('/loyalty', requirePerm('order.view'), async (c) => {
  const db = c.env.DB;
  const auth = c.get('auth');
  const s = await getSettings(db);
  const kindFilter = c.req.query('kind') || '';
  const msg = c.req.query('msg') || '';
  const err = c.req.query('err') || '';

  const [kpiRes, custRes, campRes, txRes] = await db.batch([
    db.prepare(`SELECT
      (SELECT COALESCE(SUM(points_balance), 0) FROM customers) AS total_available,
      (SELECT COUNT(*) FROM customers WHERE points_balance > 0) AS active_members,
      (SELECT COALESCE(SUM(amount), 0) FROM point_transactions WHERE amount > 0 AND kind IN ('earn','bonus')) AS total_issued,
      (SELECT COALESCE(SUM(ABS(amount)), 0) FROM point_transactions WHERE kind = 'redeem') AS total_redeemed,
      (SELECT COALESCE(SUM(amount), 0) FROM point_transactions WHERE amount > 0 AND kind IN ('earn','bonus') AND created_at >= datetime('now','-30 days')) AS issued_30d,
      (SELECT COALESCE(SUM(ABS(amount)), 0) FROM point_transactions WHERE kind = 'redeem' AND created_at >= datetime('now','-30 days')) AS redeemed_30d
    `),
    db.prepare(`SELECT id, email, name, points_balance, created_at FROM customers ORDER BY points_balance DESC, id DESC LIMIT 50`),
    db.prepare(`SELECT * FROM point_campaigns ORDER BY is_active DESC, id DESC LIMIT 50`),
    db.prepare(`SELECT pt.id, pt.amount, pt.kind, pt.note, pt.created_at, c.email, c.name, o.order_number
      FROM point_transactions pt
      LEFT JOIN customers c ON c.id = pt.customer_id
      LEFT JOIN orders o ON o.id = pt.order_id
      WHERE (?1 = '' OR pt.kind = ?1)
      ORDER BY pt.id DESC LIMIT 60`).bind(kindFilter),
  ]);

  const kpi = ((kpiRes.results || [])[0] || {}) as any;
  const totalAvailable = Number(kpi.total_available || 0);
  const activeMembers = Number(kpi.active_members || 0);
  const totalIssued = Number(kpi.total_issued || 0);
  const totalRedeemed = Number(kpi.total_redeemed || 0);
  const issued30d = Number(kpi.issued_30d || 0);
  const redeemed30d = Number(kpi.redeemed_30d || 0);
  const redemptionRate = totalIssued > 0 ? ((totalRedeemed / totalIssued) * 100).toFixed(1) : '0.0';

  const enabled = (s.loyalty_enabled ?? '1') === '1';
  const earnRatePct = Number(s.loyalty_earn_rate_pct ?? '5');
  const maxRedeemPct = Number(s.loyalty_max_redeem_pct ?? '100');
  const stackable = (s.loyalty_stackable_promo ?? '1') === '1';

  const customers = (custRes.results || []) as any[];
  const campaigns = (campRes.results || []) as any[];
  const txRows = (txRes.results || []) as any[];

  const kpiCard = (label: string, val: string, sub = '', color = 'var(--tx)') =>
    `<div class="card" style="margin:0;padding:16px 18px">
      <small style="text-transform:uppercase;letter-spacing:0.06em;color:var(--mut);font-size:11px">${label}</small>
      <div style="font-size:24px;font-weight:700;font-family:'Cormorant Garamond',serif;color:${color};margin-top:2px">${val}</div>
      ${sub ? `<small style="color:var(--mut);font-size:12px">${sub}</small>` : ''}
    </div>`;

  const alerts = `
    ${msg ? `<div style="background:#eaf4ec;color:#2f7d3b;border:1px solid #c3e2c8;padding:10px 14px;border-radius:10px;margin-bottom:14px">${esc(msg)}</div>` : ''}
    ${err ? `<div style="background:#fdf0ee;color:#b9382c;border:1px solid #f0cbc6;padding:10px 14px;border-radius:10px;margin-bottom:14px">${esc(err)}</div>` : ''}`;

  const kpiGrid = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:20px">
      ${kpiCard('Outstanding liability', money(totalAvailable), `${totalAvailable.toLocaleString('id-ID')} pts available`, 'var(--ac)')}
      ${kpiCard('Total issued', `${totalIssued.toLocaleString('id-ID')} pts`, `+${issued30d.toLocaleString('id-ID')} in last 30d`, '#2f7d3b')}
      ${kpiCard('Total redeemed', `${totalRedeemed.toLocaleString('id-ID')} pts`, `${redeemed30d.toLocaleString('id-ID')} in last 30d`)}
      ${kpiCard('Redemption rate', `${redemptionRate}%`, `${activeMembers} members with balance`)}
      ${kpiCard('Current base rate', `${earnRatePct}%`, enabled ? 'Program active' : 'Program paused', enabled ? '#2f7d3b' : '#b9382c')}
    </div>`;

  const settingsCard = `
    <div class="card" style="margin-bottom:20px">
      <h2 style="margin:0 0 12px;font-size:24px">Point Generation Settings</h2>
      <form method="post" action="/admin/loyalty/settings" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;align-items:end">
        <div>
          <label><small>Program Status</small></label><br>
          <select name="loyalty_enabled" style="width:100%">
            <option value="1" ${enabled ? 'selected' : ''}>Active (earning &amp; redeeming)</option>
            <option value="0" ${!enabled ? 'selected' : ''}>Paused (no new earning)</option>
          </select>
        </div>
        <div>
          <label><small>Base Earning Rate (% of subtotal)</small></label><br>
          <input name="loyalty_earn_rate_pct" type="number" min="0" max="50" step="0.5" value="${esc(earnRatePct)}" required style="width:100%">
        </div>
        <div>
          <label><small>Max Redemption Cap (% of subtotal)</small></label><br>
          <input name="loyalty_max_redeem_pct" type="number" min="1" max="100" step="1" value="${esc(maxRedeemPct)}" required style="width:100%">
        </div>
        <div>
          <label><small>Stackable with Promo Codes</small></label><br>
          <select name="loyalty_stackable_promo" style="width:100%">
            <option value="1" ${stackable ? 'selected' : ''}>Yes — stackable</option>
            <option value="0" ${!stackable ? 'selected' : ''}>No — choose one</option>
          </select>
        </div>
        <div>
          <button type="submit" style="width:100%">Save Settings</button>
        </div>
      </form>
    </div>`;

  const campaignsCard = `
    <div class="card" style="margin-bottom:20px">
      <h2 style="margin:0 0 12px;font-size:24px">Points Campaigns</h2>
      <form method="post" action="/admin/loyalty/campaigns" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;align-items:end;margin-bottom:16px">
        <div>
          <label><small>Campaign Name</small></label><br>
          <input name="name" placeholder="e.g. Double Points Weekend" required style="width:100%">
        </div>
        <div>
          <label><small>Type</small></label><br>
          <select name="kind" style="width:100%">
            <option value="multiplier">Multiplier (e.g. 2x rate)</option>
            <option value="bonus_flat">Flat Bonus Points (+pts)</option>
          </select>
        </div>
        <div>
          <label><small>Value (2 = 2x, or 50000 pts)</small></label><br>
          <input name="value" type="number" step="0.1" min="0.1" required placeholder="2" style="width:100%">
        </div>
        <div>
          <label><small>Min. Subtotal (Rp)</small></label><br>
          <input name="min_subtotal" type="number" min="0" value="0" style="width:100%">
        </div>
        <div>
          <label><small>Start Date</small></label><br>
          <input name="starts_at" type="date" style="width:100%">
        </div>
        <div>
          <label><small>End Date</small></label><br>
          <input name="ends_at" type="date" style="width:100%">
        </div>
        <div>
          <button type="submit" style="width:100%">Create Campaign</button>
        </div>
      </form>

      <table style="box-shadow:none">
        <tr><th>Name</th><th>Effect</th><th>Min. Spend</th><th>Schedule</th><th>Status</th><th style="text-align:right">Action</th></tr>
        ${campaigns.length ? campaigns.map((cp) => {
          const effect = cp.kind === 'multiplier' ? `${cp.value}× base rate (${(earnRatePct * Number(cp.value)).toFixed(1)}%)` : `+${Number(cp.value).toLocaleString('id-ID')} pts bonus`;
          const sched = (cp.starts_at || cp.ends_at) ? `${esc(cp.starts_at || 'Now')} → ${esc(cp.ends_at || 'Open')}` : 'Always on';
          return `<tr>
            <td><b>${esc(cp.name)}</b></td>
            <td>${effect}</td>
            <td>${cp.min_subtotal > 0 ? money(cp.min_subtotal) : 'None'}</td>
            <td><small>${sched}</small></td>
            <td>${cp.is_active ? `<span style="color:#2f7d3b;font-weight:600">Active</span>` : `<span style="color:var(--mut)">Paused</span>`}</td>
            <td style="text-align:right;white-space:nowrap">
              <form method="post" action="/admin/loyalty/campaigns/${cp.id}/toggle" class="inline">
                <button class="sec" style="padding:5px 12px;font-size:12px">${cp.is_active ? 'Pause' : 'Activate'}</button>
              </form>
              <form method="post" action="/admin/loyalty/campaigns/${cp.id}/delete" class="inline" onsubmit="return confirm('Delete campaign ${esc(cp.name)}?')">
                <button class="sec" style="padding:5px 12px;font-size:12px;color:#b9382c">Delete</button>
              </form>
            </td>
          </tr>`;
        }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--mut);padding:16px">No campaigns created yet.</td></tr>'}
      </table>
    </div>`;

  const adjustCard = `
    <div class="card" style="margin-bottom:20px">
      <h2 style="margin:0 0 12px;font-size:24px">Customers &amp; Manual Adjustment</h2>
      <form method="post" action="/admin/loyalty/adjust" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;align-items:end;margin-bottom:16px">
        <div>
          <label><small>Customer Email</small></label><br>
          <input name="email" type="email" required placeholder="customer@example.com" style="width:100%">
        </div>
        <div>
          <label><small>Points Adjustment (+ or -)</small></label><br>
          <input name="amount" type="number" required placeholder="e.g. 50000 or -10000" style="width:100%">
        </div>
        <div>
          <label><small>Reason / Note</small></label><br>
          <input name="note" required maxlength="200" placeholder="e.g. Goodwill bonus" style="width:100%">
        </div>
        <div>
          <button type="submit" style="width:100%">Apply Adjustment</button>
        </div>
      </form>
      <table style="box-shadow:none">
        <tr><th>Customer</th><th>Email</th><th style="text-align:right">Points Balance</th><th style="text-align:right">Rp Value</th></tr>
        ${customers.length ? customers.map((cu) => `<tr>
          <td><b>${esc(cu.name || '-')}</b></td>
          <td>${esc(cu.email)}</td>
          <td style="text-align:right;font-weight:600">${Number(cu.points_balance).toLocaleString('id-ID')} pts</td>
          <td style="text-align:right;color:var(--ac);font-weight:600">${money(cu.points_balance)}</td>
        </tr>`).join('') : '<tr><td colspan="4" style="text-align:center;color:var(--mut);padding:16px">No customers yet.</td></tr>'}
      </table>
    </div>`;

  const filterKinds = ['', 'earn', 'bonus', 'redeem', 'refund', 'adjust'];
  const ledgerTabs = `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
    ${filterKinds.map((k) => {
      const active = kindFilter === k;
      return `<a href="/admin/loyalty${k ? '?kind=' + k : ''}" style="padding:5px 12px;border-radius:999px;font-size:12.5px;text-decoration:none;border:1px solid ${active ? 'var(--tx)' : 'var(--line)'};background:${active ? 'var(--tx)' : 'var(--panel)'};color:${active ? '#fff' : 'var(--tx)'}">${k ? k.charAt(0).toUpperCase() + k.slice(1) : 'All'}</a>`;
    }).join('')}
  </div>`;

  const ledgerCard = `
    <div class="card">
      <h2 style="margin:0 0 12px;font-size:24px">Recent Points Ledger</h2>
      ${ledgerTabs}
      <table style="box-shadow:none">
        <tr><th>Date</th><th>Customer</th><th>Type</th><th>Order</th><th>Note</th><th style="text-align:right">Amount</th></tr>
        ${txRows.length ? txRows.map((tx) => `<tr>
          <td style="white-space:nowrap"><small>${esc(fmtDate(tx.created_at))}</small></td>
          <td>${esc(tx.email || '-')}</td>
          <td>${badge(tx.kind)}</td>
          <td>${tx.order_number ? `<small>${esc(tx.order_number)}</small>` : '-'}</td>
          <td><small>${esc(tx.note || '')}</small></td>
          <td style="text-align:right;font-weight:600;color:${tx.amount >= 0 ? '#2f7d3b' : '#b9382c'}">${tx.amount >= 0 ? '+' : ''}${Number(tx.amount).toLocaleString('id-ID')} pts</td>
        </tr>`).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--mut);padding:16px">No transactions found.</td></tr>'}
      </table>
    </div>`;

  return c.html(page('Loyalty & Points Console', `${alerts}${kpiGrid}${settingsCard}${campaignsCard}${adjustCard}${ledgerCard}`, auth));
});

// Save Settings
r.post('/loyalty/settings', requirePerm('order.verify_payment'), async (c) => {
  const db = c.env.DB, auth = c.get('auth');
  const f = await c.req.parseBody();
  const enabled = f.loyalty_enabled === '0' ? '0' : '1';
  const earnRate = Math.max(0, Math.min(50, Number(f.loyalty_earn_rate_pct) || 0));
  const maxRedeem = Math.max(1, Math.min(100, Number(f.loyalty_max_redeem_pct) || 100));
  const stackable = f.loyalty_stackable_promo === '0' ? '0' : '1';

  await db.batch([
    db.prepare(`INSERT INTO settings (key, value) VALUES ('loyalty_enabled', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`).bind(enabled),
    db.prepare(`INSERT INTO settings (key, value) VALUES ('loyalty_earn_rate_pct', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`).bind(String(earnRate)),
    db.prepare(`INSERT INTO settings (key, value) VALUES ('loyalty_max_redeem_pct', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`).bind(String(maxRedeem)),
    db.prepare(`INSERT INTO settings (key, value) VALUES ('loyalty_stackable_promo', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`).bind(stackable),
  ]);
  await audit(db, auth.id, 'loyalty.settings', 'settings', 0, { enabled, earnRate, maxRedeem, stackable });
  return c.redirect('/admin/loyalty?msg=' + encodeURIComponent('Loyalty settings saved.'));
});

// Create Campaign
r.post('/loyalty/campaigns', requirePerm('order.verify_payment'), async (c) => {
  const db = c.env.DB, auth = c.get('auth');
  const f = await c.req.parseBody();
  const name = String(f.name || '').trim().slice(0, 100);
  const kind = f.kind === 'bonus_flat' ? 'bonus_flat' : 'multiplier';
  const value = Number(f.value || 0);
  const minSub = Math.max(0, Math.floor(Number(f.min_subtotal) || 0));
  const startsAt = String(f.starts_at || '').trim() || null;
  const endsAt = String(f.ends_at || '').trim() || null;

  if (!name || value <= 0) {
    return c.redirect('/admin/loyalty?err=' + encodeURIComponent('Please enter a campaign name and a positive value.'));
  }
  await db.prepare(`INSERT INTO point_campaigns (name, kind, value, min_subtotal, starts_at, ends_at, is_active) VALUES (?,?,?,?,?,?,1)`)
    .bind(name, kind, value, minSub, startsAt, endsAt).run();
  await audit(db, auth.id, 'loyalty.campaign.create', 'campaign', 0, { name, kind, value });
  return c.redirect('/admin/loyalty?msg=' + encodeURIComponent(`Campaign "${name}" created.`));
});

// Toggle Campaign
r.post('/loyalty/campaigns/:id/toggle', requirePerm('order.verify_payment'), async (c) => {
  const db = c.env.DB, id = Number(c.req.param('id'));
  await db.prepare(`UPDATE point_campaigns SET is_active = CASE WHEN is_active=1 THEN 0 ELSE 1 END WHERE id=?`).bind(id).run();
  return c.redirect('/admin/loyalty?msg=' + encodeURIComponent('Campaign status updated.'));
});

// Delete Campaign
r.post('/loyalty/campaigns/:id/delete', requirePerm('order.verify_payment'), async (c) => {
  const db = c.env.DB, id = Number(c.req.param('id'));
  await db.prepare(`DELETE FROM point_campaigns WHERE id=?`).bind(id).run();
  return c.redirect('/admin/loyalty?msg=' + encodeURIComponent('Campaign deleted.'));
});

// Manual Point Adjustment
r.post('/loyalty/adjust', requirePerm('order.verify_payment'), async (c) => {
  const db = c.env.DB, auth = c.get('auth');
  const f = await c.req.parseBody();
  const email = String(f.email || '').trim().toLowerCase();
  const amount = Math.trunc(Number(f.amount || 0));
  const note = String(f.note || '').trim().slice(0, 200);

  if (!email || amount === 0 || !note) {
    return c.redirect('/admin/loyalty?err=' + encodeURIComponent('Please provide email, non-zero amount, and a note.'));
  }
  const cust = await db.prepare('SELECT id, points_balance FROM customers WHERE email=?').bind(email).first<any>();
  if (!cust) {
    return c.redirect('/admin/loyalty?err=' + encodeURIComponent(`Customer "${email}" not found.`));
  }
  if (cust.points_balance + amount < 0) {
    return c.redirect('/admin/loyalty?err=' + encodeURIComponent('Adjustment would make customer balance negative.'));
  }

  await db.batch([
    db.prepare('UPDATE customers SET points_balance = points_balance + ? WHERE id=?').bind(amount, cust.id),
    db.prepare(`INSERT INTO point_transactions (customer_id, order_id, amount, kind, note) VALUES (?, NULL, ?, 'adjust', ?)`).bind(cust.id, amount, note),
  ]);
  await audit(db, auth.id, 'loyalty.adjust', 'customer', cust.id, { amount, note });
  return c.redirect('/admin/loyalty?msg=' + encodeURIComponent(`Adjusted ${email} by ${amount > 0 ? '+' : ''}${amount} pts.`));
});

export default r;
