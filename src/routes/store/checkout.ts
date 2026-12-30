import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import type { AppEnv } from '../../types';
import { esc } from '../../views/layout';
import { shop } from '../../views/store-layout';
import { t } from '../../store/text';
import { readCart, writeCart, count } from './home';
import { getCustomer } from '../../auth/customer';
import { money, fmtDate, getSettings, normalizePhone, getZones, shippingFee, validatePromo, expireOrders, todayWib } from '../../services/shop';

const r = new Hono<AppEnv>();
const FIELDS = ['name', 'phone', 'email', 'address', 'city', 'province', 'postal', 'promo', 'points_use'];
const T = (k: string) => t(k as any);

// ---------- Price calculation shared by the quote and the real order ----------
async function build(c: any, v: Record<string, string>) {
  const db = c.env.DB as D1Database;
  const customer = await getCustomer(c);
  const cart = readCart(c), ids = Object.keys(cart).map(Number);
  let rows: any[] = [];
  if (ids.length) rows = (await db.prepare(`SELECT id,name,price,stock,weight_grams FROM products
    WHERE is_active=1 AND stock>0 AND id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all<any>()).results;
  const lines = rows.map((p) => ({ ...p, qty: Math.min(cart[p.id], p.stock) }));
  const subtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const grams = lines.reduce((a, l) => a + l.weight_grams * l.qty, 0);
  const zones = await getZones(db);
  const zone = zones.find((z) => z.provinces.includes(v.province));
  const shipping = zone ? shippingFee(zone, grams) : null;
  let discount = 0, promo: any = null, promoErr = '';
  if (v.promo) {
    const pr = await validatePromo(db, v.promo, subtotal, normalizePhone(v.phone || ''));
    if (pr.ok) { discount = pr.discount; promo = pr.promo; } else promoErr = pr.err;
  }

  // Loyalty points redemption (1 pt = Rp 1, stackable with promo codes)
  const maxRedeemable = customer
    ? Math.max(0, Math.min(customer.points_balance, subtotal - discount))
    : 0;
  let pointsUsed = 0;
  if (customer && v.points_use) {
    const raw = Math.floor(Number(String(v.points_use).replace(/[^\d]/g, '')) || 0);
    pointsUsed = Math.max(0, Math.min(raw, maxRedeemable));
  }
  const pointsEarnEstimate = customer ? Math.floor(subtotal * 0.05) : 0;

  return {
    db, customer, lines, subtotal, zones, zone, shipping,
    discount, promo, promoErr, maxRedeemable, pointsUsed, pointsEarnEstimate,
  };
}

async function render(c: any, v: Record<string, string>, err = '', code = 200) {
  await expireOrders(c.env.DB);
  const q = await build(c, v);
  if (!q.lines.length) return c.redirect('/cart');
  // Pre-fill email/name for logged-in customers when the form is first opened
  if (q.customer) {
    if (!v.email && q.customer.email) v.email = q.customer.email;
    if (!v.name && q.customer.name) v.name = q.customer.name;
  }
  const val = (k: string) => esc(v[k] || '');
  const field = (label: string, name: string, extra = '') =>
    `<p><small>${label}</small><br><input name="${name}" value="${val(name)}" style="width:100%" ${extra}></p>`;
  const provs = q.zones.flatMap((z) => z.provinces).sort();
  const total = Math.max(0, q.subtotal - q.discount - q.pointsUsed) + (q.shipping ?? 0);
  const promoNote = v.promo ? (q.promo ? `<small style="color:#2f7d3b">${T('promoApplied')}</small>` : `<small class="err">${T(q.promoErr)}</small>`) : '';

  const pointsBox = q.customer
    ? `<div class="card" style="padding:14px 16px;margin:12px 0;background:var(--panel-alt)">
        <small style="text-transform:uppercase;letter-spacing:0.06em;color:var(--mut)">Loyalty Points</small>
        <div style="margin:4px 0 8px;font-size:14px">
          Available balance: <b style="color:var(--ac)">${money(q.customer.points_balance)}</b> (${q.customer.points_balance.toLocaleString('id-ID')} pts)
        </div>
        ${q.maxRedeemable > 0
          ? `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
               <input name="points_use" type="number" min="0" max="${q.maxRedeemable}" step="1"
                 value="${q.pointsUsed > 0 ? q.pointsUsed : ''}" placeholder="Points to redeem (max ${q.maxRedeemable})"
                 style="flex:1;min-width:160px">
               <button name="action" value="quote" class="sec" style="padding:8px 14px;font-size:12px">Apply Points</button>
             </div>
             <small class="mut" style="display:block;margin-top:6px">1 point = Rp 1 discount. Stackable with promo codes.</small>`
          : `<small class="mut">Complete this order to earn <b>+${q.pointsEarnEstimate.toLocaleString('id-ID')} pts</b> (5% of subtotal).</small>`}
      </div>`
    : `<div class="card" style="padding:12px 16px;margin:12px 0;background:var(--panel-alt);font-size:13.5px">
        <a href="/login" style="color:var(--ac);font-weight:600;text-decoration:underline">Sign in</a> to earn <b>5% points</b> on this order or redeem your balance. Or continue below as a guest.
      </div>`;

  return c.html(shop(T('checkoutTitle'), `${err ? `<p class="err">${esc(err)}</p>` : ''}
    <form method="post" action="/checkout"><div class="two"><div><h2>${T('recipient')}</h2>
    ${field(T('fullName'), 'name', 'required')}${field(T('phone'), 'phone', 'required inputmode="tel"')}${field(T('email'), 'email', 'type="email"')}
    ${field(T('addressLabel'), 'address', 'required')}${field(T('city'), 'city', 'required')}
    <p><small>${T('province')}</small><br><select name="province" style="width:100%" required><option value="">${T('choose')}</option>
    ${provs.map((p) => `<option ${p === v.province ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></p>
    ${field(T('postal'), 'postal', 'required inputmode="numeric" maxlength="5"')}
    <p><small>${T('promoCode')}</small><br><input name="promo" value="${val('promo')}" style="width:60%"> <button name="action" value="quote">${T('applyPromo')}</button><br>${promoNote}</p>
    ${pointsBox}
    <p><label><input type="checkbox" name="consent" value="1" ${v.consent ? 'checked' : ''}> ${T('consent')}</label></p></div>
    <div class="pc" style="padding:16px"><h2 style="margin-top:0">${T('orderSummary')}</h2>
    <table>${q.lines.map((l) => `<tr><td>${esc(l.name)} × ${l.qty}</td><td style="text-align:right">${money(l.price * l.qty)}</td></tr>`).join('')}
    <tr><td>${T('subtotal')}</td><td style="text-align:right">${money(q.subtotal)}</td></tr>
    ${q.discount ? `<tr><td>${T('discount')}</td><td style="text-align:right">- ${money(q.discount)}</td></tr>` : ''}
    ${q.pointsUsed ? `<tr><td>Points redeemed</td><td style="text-align:right;color:#2f7d3b">- ${money(q.pointsUsed)}</td></tr>` : ''}
    <tr><td>${T('shipping')}</td><td style="text-align:right">${q.shipping == null ? `<small class="mut">${T('pickProvince')}</small>` : money(q.shipping)}</td></tr>
    <tr><th>${T('total')}</th><th style="text-align:right">${money(total)}</th></tr></table>
    ${q.customer && q.pointsEarnEstimate > 0 ? `<p style="margin:10px 0 0;font-size:13px;color:#2f7d3b">You'll earn <b>+${q.pointsEarnEstimate.toLocaleString('id-ID')} pts</b> when this order is completed.</p>` : ''}
    <p><small class="mut">${T('uniqueNote')}</small></p>
    <p><button name="action" value="quote" style="background:transparent;color:var(--tx);border-color:var(--line)">${T('recalc')}</button></p>
    <button name="action" value="place" style="width:100%">${T('placeOrder')}</button></div></div></form>`, { cart: count(readCart(c)) }), code);
}

r.get('/checkout', (c) => render(c, {}));

r.post('/checkout', async (c) => {
  const f = await c.req.parseBody();
  const v: Record<string, string> = {};
  for (const k of FIELDS) v[k] = String(f[k] || '').trim().slice(0, 300);
  if (f.consent) v.consent = '1';
  if (f.action !== 'place') return render(c, v);   // Enter key or Apply = recalculate only, never an accidental order

  const q = await build(c, v);
  if (!q.lines.length) return c.redirect('/cart');
  const phone = normalizePhone(v.phone);
  const key = !v.name || v.name.length < 2 || v.address.length < 10 || !v.city ? 'err_required'
    : !phone ? 'err_phone' : v.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email) ? 'err_email'
    : !/^\d{5}$/.test(v.postal) ? 'err_postal' : !q.zone ? 'err_province' : !v.consent ? 'err_consent' : '';
  if (key) return render(c, v, T(key), 400);
  if (v.promo && !q.promo) return render(c, v, T(q.promoErr), 400);

  const s = await getSettings(q.db);
  const unique = s.unique_code_enabled === '1' ? 100 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900) : 0;
  const total = Math.max(0, q.subtotal - q.discount - q.pointsUsed) + (q.shipping as number) + unique;
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const no = `SM-${todayWib().replace(/-/g, '')}-${[...crypto.getRandomValues(new Uint8Array(4))].map((n) => abc[n % abc.length]).join('')}`;
  const expires = new Date(Date.now() + (Number(s.order_expiry_hours) || 24) * 3600000).toISOString();
  const db = q.db;
  try {
    // One atomic batch: if any product lacks stock or customer lacks points, NOTHING is saved.
    await db.batch([
      db.prepare(`INSERT INTO orders (order_number,customer_id,customer_name,customer_phone,customer_email,address,city,province,postal_code,
        subtotal,discount,points_used,shipping_fee,unique_code,total,promo_code_id,status,consent_privacy,expires_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending_payment',1,?)`)
        .bind(no, q.customer?.id ?? null, v.name, phone, v.email || null, v.address, v.city, v.province, v.postal,
          q.subtotal, q.discount, q.pointsUsed, q.shipping, unique, total, q.promo?.id ?? null, expires),
      ...q.lines.map((l) => db.prepare(`INSERT INTO order_items (order_id,product_id,product_name,unit_price,quantity)
        VALUES ((SELECT id FROM orders WHERE order_number=?),?,?,?,?)`).bind(no, l.id, l.name, l.price, l.qty)),
      ...q.lines.map((l) => db.prepare('UPDATE products SET stock=stock-? WHERE id=?').bind(l.qty, l.id)),
      ...(q.promo ? [db.prepare('UPDATE promo_codes SET used_count=used_count+1 WHERE id=?').bind(q.promo.id)] : []),
      ...(q.customer && q.pointsUsed > 0 ? [
        db.prepare('UPDATE customers SET points_balance=points_balance-? WHERE id=? AND points_balance>=?').bind(q.pointsUsed, q.customer.id, q.pointsUsed),
        db.prepare(`INSERT INTO point_transactions (customer_id,order_id,amount,kind,note)
          VALUES (?,(SELECT id FROM orders WHERE order_number=?),?,'redeem',?)`)
          .bind(q.customer.id, no, -q.pointsUsed, `Redeemed on order ${no}`),
      ] : []),
    ]);
  } catch { return render(c, v, T('err_stock'), 409); }
  remember(c, no);
  writeCart(c, {});
  return c.redirect(`/order/${no}`);
});

// ---------- Orders (private: a customer sees an order only from the browser that placed it, or if logged in as its owner, or after entering number + phone) ----------
const MY = 'sm_orders';
const mine = (c: any) => (getCookie(c, MY) || '').split(',').filter(Boolean);
const remember = (c: any, no: string) => setCookie(c, MY, [no, ...mine(c).filter((x) => x !== no)].slice(0, 10).join(','),
  { httpOnly: true, secure: new URL(c.req.url).protocol === 'https:', sameSite: 'Lax', path: '/', maxAge: 5184000 });

const lookupForm = (err = '') => `${err ? `<p class="err">${err}</p>` : ''}<p class="mut">${T('lookupHelp')}</p>
  <form method="post" action="/order/lookup"><p><input name="order_number" placeholder="SM-20261222-ABCD" required style="width:100%"></p>
  <p><input name="phone" placeholder="${T('phone')}" required style="width:100%" inputmode="tel"></p><button>${T('findOrder')}</button></form>`;

r.get('/order', async (c) => {
  const list = mine(c);
  return c.html(shop(T('trackOrder'), `${list.length ? `<h3>${T('myOrders')}</h3><p>${list.map((n) => `<a class="btn" style="margin:4px" href="/order/${esc(n)}">${esc(n)}</a>`).join('')}</p>` : ''}${lookupForm()}`, { cart: count(readCart(c)) }));
});

r.post('/order/lookup', async (c) => {
  const f = await c.req.parseBody();
  const no = String(f.order_number || '').trim().toUpperCase(), phone = normalizePhone(String(f.phone || ''));
  const o = phone ? await c.env.DB.prepare('SELECT order_number FROM orders WHERE order_number=? AND customer_phone=?').bind(no, phone).first<any>() : null;
  if (!o) return c.html(shop(T('trackOrder'), lookupForm(T('orderNotFound')), { cart: count(readCart(c)) }), 404);
  remember(c, o.order_number);
  return c.redirect(`/order/${o.order_number}`);
});

r.post('/order/:no/paid', async (c) => {
  const no = c.req.param('no');
  const customer = await getCustomer(c);
  if (mine(c).includes(no)) {
    await c.env.DB.prepare(`UPDATE orders SET status='awaiting_verification',updated_at=datetime('now') WHERE order_number=? AND status='pending_payment'`).bind(no).run();
  } else if (customer) {
    await c.env.DB.prepare(`UPDATE orders SET status='awaiting_verification',updated_at=datetime('now') WHERE order_number=? AND customer_id=? AND status='pending_payment'`).bind(no, customer.id).run();
  }
  return c.redirect(`/order/${no}`);
});

r.get('/order/:no', async (c) => {
  const no = c.req.param('no'), db = c.env.DB;
  const cartN = count(readCart(c));
  const customer = await getCustomer(c);
  await expireOrders(db);
  const o = await db.prepare('SELECT * FROM orders WHERE order_number=?').bind(no).first<any>();
  const allowed = o && (mine(c).includes(no) || (customer && o.customer_id === customer.id));
  if (!allowed) return c.html(shop(T('trackOrder'), lookupForm(o ? '' : T('orderNotFound')), { cart: cartN }), o ? 200 : 404);

  const items = (await db.prepare('SELECT product_name,unit_price,quantity FROM order_items WHERE order_id=?').bind(o.id).all<any>()).results;
  const s = await getSettings(db);
  const colors: Record<string, string> = { cancelled: '#b9382c', completed: '#2f7d3b', shipped: '#2f7d3b', paid: '#2f7d3b' };
  const wa = s.whatsapp_number ? `https://wa.me/${encodeURIComponent(s.whatsapp_number)}?text=${encodeURIComponent(`Halo, saya sudah bayar pesanan ${no} sebesar ${money(o.total)}`)}` : '';
  const pay = o.status === 'pending_payment' ? `<div class="pc" style="padding:16px;margin:16px 0"><h2 style="margin-top:0">${T('payTitle')}</h2>
    <p>${T('payExactly')} <b style="font-size:22px;color:var(--ac)">${money(o.total)}</b>${o.unique_code ? ` <small class="mut">(+${o.unique_code})</small>` : ''}</p>
    <p class="mut">${T('payBefore')}: <b>${esc(fmtDate(o.expires_at))}</b></p><p>${T('payHow')}</p>
    <img src="${esc(s.qris_image_url || '/qris-dummy.svg')}" alt="QRIS" style="width:240px;max-width:100%;background:#fff;border-radius:8px">
    <p style="white-space:pre-line">${esc(s.bank_info || '')}</p>
    <form method="post" action="/order/${esc(no)}/paid" style="display:inline"><button>${T('iHavePaid')}</button></form>
    ${wa ? ` <a class="btn" style="background:transparent;color:var(--tx);border-color:var(--line)" href="${esc(wa)}" target="_blank" rel="noopener">${T('sendProof')}</a>` : ''}</div>`
    : o.status === 'awaiting_verification' ? `<p style="color:var(--ac)">${T('paidReported')}</p>${wa ? `<p><a class="btn" href="${esc(wa)}" target="_blank" rel="noopener">${T('sendProof')}</a></p>` : ''}`
    : o.status === 'cancelled' ? `<p class="err">${T('cancelledNote')}</p>` : '';
  return c.html(shop(`${T('orderNumber')} ${no}`, `<p><b style="color:${colors[o.status] || 'var(--ac)'}">${T('st_' + o.status)}</b>
    <small class="mut"> · ${esc(fmtDate(o.created_at))}</small></p>${pay}
    ${o.tracking_number ? `<p>${T('trackingNo')}: <b>${esc(o.tracking_number)}</b></p>` : ''}
    ${o.points_earned > 0 ? `<p style="color:#2f7d3b">Points earned: <b>+${Number(o.points_earned).toLocaleString('id-ID')} pts</b></p>` : ''}
    <h3>${T('items')}</h3><table>${items.map((i) => `<tr><td>${esc(i.product_name)} × ${i.quantity}</td><td style="text-align:right">${money(i.unit_price * i.quantity)}</td></tr>`).join('')}
    <tr><td>${T('subtotal')}</td><td style="text-align:right">${money(o.subtotal)}</td></tr>
    ${o.discount ? `<tr><td>${T('discount')}</td><td style="text-align:right">- ${money(o.discount)}</td></tr>` : ''}
    ${o.points_used ? `<tr><td>Points redeemed</td><td style="text-align:right;color:#2f7d3b">- ${money(o.points_used)}</td></tr>` : ''}
    <tr><td>${T('shipping')}</td><td style="text-align:right">${money(o.shipping_fee)}</td></tr>
    ${o.unique_code ? `<tr><td>Kode unik</td><td style="text-align:right">${money(o.unique_code)}</td></tr>` : ''}
    <tr><th>${T('total')}</th><th style="text-align:right">${money(o.total)}</th></tr></table>
    <h3>${T('shipTo')}</h3><p>${esc(o.customer_name)}<br>${esc(o.address)}, ${esc(o.city)}, ${esc(o.province)} ${esc(o.postal_code)}</p>`, { cart: cartN }));
});

export default r;
