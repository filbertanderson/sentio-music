import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import type { AppEnv } from '../../types';
import { esc } from '../../views/layout';
import { shop } from '../../views/store-layout';
import { t } from '../../store/text';
import { campaignCarousel } from '../../services/campaigns';

const r = new Hono<AppEnv>();

const money = (n: number) => 'Rp ' + new Intl.NumberFormat('id-ID').format(n);
const intOr = (v: unknown, d = 0) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 0 ? n : d; };
const IMG = `(SELECT url FROM product_images WHERE product_id=p.id ORDER BY sort_order,id LIMIT 1)`;

// ----- Cart lives in a cookie as "productId:qty,productId:qty" (no customer accounts needed) -----
const CART = 'sm_cart';
type Cart = Record<number, number>;
export const readCart = (c: any): Cart => {
  const out: Cart = {};
  for (const part of (getCookie(c, CART) || '').split(',')) {
    const [i, q] = part.split(':').map(Number);
    if (i > 0 && q > 0 && Number.isFinite(i) && Number.isFinite(q)) out[i] = Math.min(Math.floor(q), 99);
  }
  return out;
};
export const writeCart = (c: any, cart: Cart) =>
  setCookie(c, CART, Object.entries(cart).map(([i, q]) => `${i}:${q}`).join(','),
    { httpOnly: true, secure: new URL(c.req.url).protocol === 'https:', sameSite: 'Lax', path: '/', maxAge: 2592000 });
export const count = (cart: Cart) => Object.values(cart).reduce((a, b) => a + b, 0);

const card = (p: any) => `<a class="pc" href="/p/${esc(p.slug)}"><img src="${esc(p.img || '/placeholder.svg')}" alt="${esc(p.name)}" loading="lazy">
  <div><small>${esc(p.brand || '')}</small><h3>${esc(p.name)}</h3><b>${money(p.price)}</b>${p.stock > 0 ? '' : `<br><small class="err">${t('outOfStock')}</small>`}</div></a>`;

// ----- Home -----
r.get('/', async (c) => {
  const db = c.env.DB;
  const items = (await db.prepare(`SELECT p.slug,p.name,p.price,p.stock,b.name brand,${IMG} img FROM products p
    LEFT JOIN brands b ON b.id=p.brand_id WHERE p.is_active=1 ORDER BY p.id DESC LIMIT 8`).all<any>()).results;
  const cats = (await db.prepare(`SELECT ca.name,ca.slug FROM categories ca
    WHERE EXISTS (SELECT 1 FROM products p WHERE p.category_id=ca.id AND p.is_active=1) ORDER BY ca.name`).all<any>()).results;
  const banner = await campaignCarousel(c);
  return c.html(shop(t('shopNow'), `${banner}<div class="hero"${banner ? ' hidden' : ''}><h1>${t('heroSub')}</h1><p><a class="btn" href="/products">${t('shopNow')}</a></p></div>
    <h2>${t('categories')}</h2><p>${cats.map((x) => `<a class="btn" style="margin:4px;background:var(--panel);color:var(--tx);border-color:var(--line)" href="/products?category=${esc(x.slug)}">${esc(x.name)}</a>`).join('')}</p>
    <h2>${t('newArrivals')}</h2><div class="grid">${items.map(card).join('')}</div>
    <p><a href="/products">${t('viewAll')} →</a></p>`, { cart: count(readCart(c)) }));
});

// ----- Catalog with filters and search -----
r.get('/products', async (c) => {
  const db = c.env.DB;
  const qs = c.req.query();
  const q = (qs.q || '').trim().slice(0, 80), cat = qs.category || '', br = qs.brand || '';
  const min = intOr(qs.min), max = intOr(qs.max), sort = qs.sort || 'new', pg = Math.max(1, intOr(qs.page, 1)), per = 12;
  const where = ['p.is_active=1']; const args: any[] = [];
  if (q) { where.push('(p.name LIKE ? OR p.sku LIKE ? OR b.name LIKE ?)'); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (cat) { where.push('ca.slug=?'); args.push(cat); }
  if (br) { where.push('b.slug=?'); args.push(br); }
  if (min) { where.push('p.price>=?'); args.push(min); }
  if (max) { where.push('p.price<=?'); args.push(max); }
  const orders: Record<string, string> = { new: 'p.id DESC', price_asc: 'p.price ASC', price_desc: 'p.price DESC' };
  const rows = (await db.prepare(`SELECT p.slug,p.name,p.price,p.stock,b.name brand,${IMG} img FROM products p
    LEFT JOIN brands b ON b.id=p.brand_id LEFT JOIN categories ca ON ca.id=p.category_id
    WHERE ${where.join(' AND ')} ORDER BY ${orders[sort] || orders.new} LIMIT ? OFFSET ?`)
    .bind(...args, per + 1, (pg - 1) * per).all<any>()).results;
  const brands = (await db.prepare('SELECT name,slug FROM brands ORDER BY name').all<any>()).results;
  const cats = (await db.prepare('SELECT name,slug FROM categories ORDER BY name').all<any>()).results;
  const sel = (rows: any[], cur: string) => `<option value="">${t('all')}</option>` + rows.map((x) => `<option value="${esc(x.slug)}" ${x.slug === cur ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  const link = (p: number) => { const u = new URLSearchParams(qs); u.set('page', String(p)); return `/products?${esc(u.toString())}`; };
  return c.html(shop(t('products'), `<form class="filters" method="get"><input type="hidden" name="q" value="${esc(q)}">
    <select name="category">${sel(cats, cat)}</select><select name="brand">${sel(brands, br)}</select>
    <input name="min" type="number" min="0" placeholder="${t('minPrice')}" value="${min || ''}" style="width:130px">
    <input name="max" type="number" min="0" placeholder="${t('maxPrice')}" value="${max || ''}" style="width:130px">
    <select name="sort"><option value="new">${t('newest')}</option><option value="price_asc" ${sort === 'price_asc' ? 'selected' : ''}>${t('priceLow')}</option>
    <option value="price_desc" ${sort === 'price_desc' ? 'selected' : ''}>${t('priceHigh')}</option></select><button>${t('apply')}</button></form>
    ${rows.length ? `<div class="grid">${rows.slice(0, per).map(card).join('')}</div>` : `<p class="mut">${t('noResults')}</p>`}
    <div class="pager">${pg > 1 ? `<a href="${link(pg - 1)}">← ${t('prev')}</a>` : ''}${rows.length > per ? `<a href="${link(pg + 1)}">${t('next')} →</a>` : ''}</div>`,
    { cart: count(readCart(c)), q }));
});

// ----- Product page -----
r.get('/p/:slug', async (c) => {
  const db = c.env.DB;
  const p = await db.prepare(`SELECT p.*,b.name brand,ca.name category FROM products p LEFT JOIN brands b ON b.id=p.brand_id
    LEFT JOIN categories ca ON ca.id=p.category_id WHERE p.slug=? AND p.is_active=1`).bind(c.req.param('slug')).first<any>();
  if (!p) return c.html(shop(t('notFound'), `<p>${t('notFound')}</p>`, { cart: count(readCart(c)) }), 404);
  const imgs = (await db.prepare('SELECT url FROM product_images WHERE product_id=? ORDER BY sort_order,id').bind(p.id).all<any>()).results;
  let specs: [string, unknown][] = [];
  try { specs = Object.entries(JSON.parse(p.specs || '{}')); } catch { /* ignore bad specs */ }
  const main = imgs[0]?.url || '/placeholder.svg';
  return c.html(shop(p.name, `<div class="two"><div><img src="${esc(main)}" alt="${esc(p.name)}" style="width:100%;border-radius:12px;background:#222833">
    <div class="thumbs">${imgs.slice(1).map((i) => `<img src="${esc(i.url)}" alt="">`).join('')}</div></div>
    <div><small>${esc([p.brand, p.category].filter(Boolean).join(' · '))}</small><h1 style="margin:6px 0">${esc(p.name)}</h1>
    <h2 style="color:var(--ac);margin:0 0 12px">${money(p.price)}</h2>
    <p class="${p.stock > 0 ? 'mut' : 'err'}">${p.stock > 0 ? `${t('inStock')}${p.stock <= 5 ? ` · ${t('stockLeft')}: ${p.stock}` : ''}` : t('outOfStock')}</p>
    <form method="post" action="/cart/add"><input type="hidden" name="product_id" value="${p.id}">
    <input name="qty" type="number" min="1" max="${Math.min(p.stock, 99)}" value="1" style="width:80px" ${p.stock > 0 ? '' : 'disabled'}>
    <button ${p.stock > 0 ? '' : 'disabled'}>${t('addToCart')}</button></form>
    ${p.description ? `<h3>${t('description')}</h3><p style="white-space:pre-line">${esc(p.description)}</p>` : ''}
    ${specs.length ? `<h3>${t('specs')}</h3><table>${specs.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>` : ''}</div></div>`,
    { cart: count(readCart(c)), desc: p.description || p.name }));
});

// ----- Cart -----
r.post('/cart/add', async (c) => {
  const f = await c.req.parseBody();
  const id = intOr(f.product_id), cart = readCart(c);
  const p = await c.env.DB.prepare('SELECT stock FROM products WHERE id=? AND is_active=1').bind(id).first<any>();
  if (p && p.stock > 0) { cart[id] = Math.min((cart[id] || 0) + Math.max(1, intOr(f.qty, 1)), p.stock, 99); writeCart(c, cart); }
  return c.redirect('/cart');
});

r.post('/cart/update', async (c) => {
  const f = await c.req.parseBody();
  const id = intOr(f.product_id), cart = readCart(c), q = intOr(f.qty);
  if (cart[id]) { if (q > 0) cart[id] = Math.min(q, 99); else delete cart[id]; writeCart(c, cart); }
  return c.redirect('/cart');
});

r.post('/cart/remove', async (c) => {
  const cart = readCart(c);
  delete cart[intOr((await c.req.parseBody()).product_id)];
  writeCart(c, cart);
  return c.redirect('/cart');
});

r.get('/cart', async (c) => {
  const cart = readCart(c), ids = Object.keys(cart).map(Number);
  let rows: any[] = [];
  if (ids.length) rows = (await c.env.DB.prepare(`SELECT p.id,p.slug,p.name,p.price,p.stock,${IMG} img FROM products p
    WHERE p.is_active=1 AND p.id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all<any>()).results;
  let adjusted = false, subtotal = 0, n = 0;
  const lines = rows.filter((p) => p.stock > 0).map((p) => {
    const q = Math.min(cart[p.id], p.stock); if (q < cart[p.id]) adjusted = true;
    subtotal += q * p.price; n += q;
    return `<tr><td><img src="${esc(p.img || '/placeholder.svg')}" alt="" style="width:56px;height:56px;object-fit:cover;border-radius:8px"></td>
      <td><a href="/p/${esc(p.slug)}">${esc(p.name)}</a><br><small>${money(p.price)}</small></td>
      <td><form method="post" action="/cart/update" style="display:flex;gap:6px"><input type="hidden" name="product_id" value="${p.id}">
      <input name="qty" type="number" min="0" max="${Math.min(p.stock, 99)}" value="${q}" style="width:70px"><button>${t('update')}</button></form></td>
      <td>${money(q * p.price)}</td><td><form method="post" action="/cart/remove"><input type="hidden" name="product_id" value="${p.id}"><button style="background:transparent;color:var(--mut);border-color:var(--line)">${t('remove')}</button></form></td></tr>`;
  });
  return c.html(shop(t('cart'), lines.length ? `${adjusted ? `<p class="err">${t('stockAdjusted')}</p>` : ''}
    <table>${lines.join('')}</table><h2>${t('subtotal')}: ${money(subtotal)}</h2><p class="mut">${t('shippingNote')}</p>
    <a class="btn" href="/checkout">${t('checkout')}</a>` : `<p class="mut">${t('cartEmpty')}</p><a class="btn" href="/products">${t('shopNow')}</a>`,
    { cart: n }));
});

export default r;
