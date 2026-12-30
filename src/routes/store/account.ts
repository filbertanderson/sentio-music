import { Hono } from 'hono';
import type { AppEnv } from '../../types';
import { getCustomer } from '../../auth/customer';
import { shop } from '../../views/store-layout';
import { esc } from '../../views/layout';
import { money, fmtDate } from '../../services/shop';

const r = new Hono<AppEnv>();

r.get('/account', async (c) => {
  const user = await getCustomer(c);
  if (!user) return c.redirect('/login');

  const db = c.env.DB;
  const [ordersRes, pointsRes] = await db.batch([
    db.prepare(
      `SELECT id, order_number, total, points_used, points_earned, status, created_at
       FROM orders WHERE customer_id = ? ORDER BY id DESC LIMIT 30`
    ).bind(user.id),
    db.prepare(
      `SELECT amount, kind, note, created_at
       FROM point_transactions WHERE customer_id = ? ORDER BY id DESC LIMIT 50`
    ).bind(user.id),
  ]);

  const orders = (ordersRes.results || []) as any[];
  const pts = (pointsRes.results || []) as any[];

  const body = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:24px">
      <div>
        <h1 style="margin:0;font-size:36px">Hi, ${esc(user.name)}</h1>
        <p class="mut" style="margin:4px 0 0">${esc(user.email)}</p>
      </div>
      <form method="post" action="/logout"><button class="sec" type="submit">Log out</button></form>
    </div>

    <div class="card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px;margin-bottom:28px;border-color:var(--ac)">
      <div>
        <small style="text-transform:uppercase;letter-spacing:0.08em;color:var(--mut)">Available Points Balance</small>
        <div style="font-size:38px;font-weight:700;font-family:'Cormorant Garamond',serif;color:var(--ac)">
          ${money(user.points_balance)} <span style="font-size:16px;font-weight:400;color:var(--mut)">(${new Intl.NumberFormat('id-ID').format(user.points_balance)} pts)</span>
        </div>
        <small class="mut">1 point = Rp 1 discount on your next order. Stackable with promo codes.</small>
      </div>
      <a class="btn" href="/products">Shop &amp; Use Points</a>
    </div>

    <h2 style="font-size:26px;margin:28px 0 12px">Order History</h2>
    ${orders.length ? `
      <table>
        <tr><th>Order</th><th>Date</th><th>Total</th><th>Points</th><th>Status</th></tr>
        ${orders.map((o) => `
          <tr>
            <td><b>${esc(o.order_number)}</b></td>
            <td><small class="mut">${esc(fmtDate(o.created_at))}</small></td>
            <td><b>${money(o.total)}</b></td>
            <td>
              ${o.points_earned ? `<span style="color:#2f7d3b">+${o.points_earned}</span>` : ''}
              ${o.points_used ? `<span style="color:#b9382c">-${o.points_used}</span>` : ''}
              ${!o.points_earned && !o.points_used ? '<span class="mut">—</span>' : ''}
            </td>
            <td style="text-transform:capitalize">${esc(String(o.status).replace(/_/g, ' '))}</td>
          </tr>
        `).join('')}
      </table>
    ` : `<div class="card"><p class="mut" style="margin:0">You haven't placed any orders yet.</p></div>`}

    <h2 style="font-size:26px;margin:32px 0 12px">Points History</h2>
    ${pts.length ? `
      <table>
        <tr><th>Date</th><th>Type</th><th>Note</th><th style="text-align:right">Points</th></tr>
        ${pts.map((p) => `
          <tr>
            <td><small class="mut">${esc(fmtDate(p.created_at))}</small></td>
            <td style="text-transform:capitalize">${esc(p.kind)}</td>
            <td>${esc(p.note || '')}</td>
            <td style="text-align:right;font-weight:700;color:${p.amount >= 0 ? '#2f7d3b' : '#b9382c'}">${p.amount >= 0 ? '+' : ''}${new Intl.NumberFormat('id-ID').format(p.amount)}</td>
          </tr>
        `).join('')}
      </table>
    ` : `<div class="card"><p class="mut" style="margin:0">No points activity yet. Complete an order to earn 5% back!</p></div>`}
  `;

  return c.html(shop('My Account', body, { cart: 0 }));
});

export default r;
