import { Hono } from 'hono';
import type { AppEnv } from '../../types';
import { requireAuth, requirePerm } from '../../auth/guard';
import { audit } from '../../db/audit';
import { esc, page } from '../../views/layout';

const r = new Hono<AppEnv>();

// Works whether or not the login middleware already ran for this request.
const ensure = async (c: any, next: any) => (c.get('auth') ? next() : requireAuth()(c, next));
r.use('/products', ensure);
r.use('/products/*', ensure);
r.use('/catalog', ensure);

const money = (n: number) => 'Rp ' + new Intl.NumberFormat('id-ID').format(n);
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const intOr = (v: unknown, d: number) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 0 ? n : d; };
const okUrl = (u: string) => u.length <= 500 && /^(https:\/\/[^\s"'<>]+|\/[^\/\s"'<>][^\s"'<>]*)$/.test(u);
const parseSpecs = (t: string) => {
  const o: Record<string, string> = {};
  for (const line of t.split('\n')) { const i = line.indexOf(':'); if (i > 0) o[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  return JSON.stringify(o);
};
const specsText = (j: string | null) => {
  try { return Object.entries(JSON.parse(j || '{}')).map(([k, v]) => `${k}: ${v}`).join('\n'); } catch { return ''; }
};
const opts = (rows: any[], sel: unknown) =>
  `<option value="">-</option>` + rows.map((x) => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');

// ---------- Product list ----------
r.get('/products', requirePerm('product.view'), async (c) => {
  const auth = c.get('auth');
  const canEdit = auth.perms.has('product.edit');
  const q = (c.req.query('q') || '').trim();
  const pg = Math.max(1, intOr(c.req.query('page'), 1));
  const per = 25;
  const rows = (await c.env.DB.prepare(
    `SELECT p.id,p.sku,p.name,p.price,p.stock,p.is_active,b.name brand,c.name category
     FROM products p LEFT JOIN brands b ON b.id=p.brand_id LEFT JOIN categories c ON c.id=p.category_id
     WHERE (?1='' OR p.name LIKE ?2 OR p.sku LIKE ?2) ORDER BY p.id DESC LIMIT ?3 OFFSET ?4`)
    .bind(q, `%${q}%`, per + 1, (pg - 1) * per).all<any>()).results;
  const more = rows.length > per;

  const body = rows.slice(0, per).map((p) => `<tr>
    ${canEdit ? `<td style="width:36px"><input type="checkbox" class="row-chk" name="ids" value="${p.id}"></td>` : ''}
    <td><a href="/admin/products/${p.id}">${esc(p.name)}</a><br><small>${esc(p.sku)}</small></td>
    <td>${esc(p.brand || '-')}<br><small>${esc(p.category || '-')}</small></td>
    <td>${money(p.price)}</td>
    <td>${p.stock}</td>
    <td>${p.is_active ? 'Active' : 'Hidden'}</td>
  </tr>`).join('');

  const nav = `${pg > 1 ? `<a href="?q=${encodeURIComponent(q)}&page=${pg - 1}">Previous</a> ` : ''}${more ? `<a href="?q=${encodeURIComponent(q)}&page=${pg + 1}">Next</a>` : ''}`;

  const bulkBar = canEdit
    ? `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:14px 0 6px">
         <small id="sel-count" style="color:var(--mut);margin-right:6px">0 selected</small>
         <button type="submit" name="action" value="activate" class="sec">Set Active</button>
         <button type="submit" name="action" value="hide" class="sec">Set Hidden</button>
         <button type="submit" name="action" value="delete" class="sec" style="color:var(--danger);border-color:#f0cbc6" onclick="return confirm('Delete all selected products? This cannot be undone.')">Delete Selected</button>
       </div>`
    : '';

  const bulkScript = canEdit
    ? `<script>(function(){
        var all=document.getElementById('sel-all');
        var chks=function(){return document.querySelectorAll('.row-chk')};
        var lbl=document.getElementById('sel-count');
        function upd(){
          var list=chks(), n=0;
          list.forEach(function(cb){if(cb.checked)n++});
          if(lbl) lbl.textContent=n+' selected';
          if(all) all.checked=list.length>0 && n===list.length;
        }
        if(all){all.addEventListener('change',function(){chks().forEach(function(cb){cb.checked=all.checked});upd()})}
        document.addEventListener('change',function(e){if(e.target&&e.target.classList&&e.target.classList.contains('row-chk'))upd()});
        var f=document.getElementById('bulk-form');
        if(f){f.addEventListener('submit',function(e){
          var n=0; chks().forEach(function(cb){if(cb.checked)n++});
          if(n===0){e.preventDefault();alert('Please select at least one product first.')}
        })}
      })();</script>`
    : '';

  const tableHtml = `<table>
    <tr>
      ${canEdit ? '<th style="width:36px"><input type="checkbox" id="sel-all" title="Select all"></th>' : ''}
      <th>Product</th><th>Brand / category</th><th>Price</th><th>Stock</th><th>Status</th>
    </tr>
    ${body || `<tr><td colspan="${canEdit ? 6 : 5}">No products found.</td></tr>`}
  </table>`;

  return c.html(page('Products', `<form method="get"><input name="q" value="${esc(q)}" placeholder="Search name or SKU">
    <button class="sec">Search</button> ${canEdit && auth.perms.has('product.edit_price') ? '<a href="/admin/products/new"><button type="button">New product</button></a>' : ''}</form>
    ${canEdit ? `<form id="bulk-form" method="post" action="/admin/products/bulk">${bulkBar}${tableHtml}</form>${bulkScript}` : tableHtml}
    ${nav}`, auth));
});

// ---------- Bulk actions (activate / hide / delete) ----------
r.post('/products/bulk', requirePerm('product.edit'), async (c) => {
  const auth = c.get('auth');
  const form = await c.req.formData();
  const action = String(form.get('action') || '');
  const ids = form.getAll('ids').map((v) => Number(v)).filter((n) => Number.isFinite(n) && n > 0);

  if (!ids.length) return c.redirect('/admin/products');

  const placeholders = ids.map(() => '?').join(',');

  if (action === 'activate') {
    await c.env.DB.prepare(`UPDATE products SET is_active=1, updated_at=datetime('now') WHERE id IN (${placeholders})`)
      .bind(...ids).run();
    await audit(c.env.DB, auth.id, 'product.bulk_activate', 'product', ids.join(','), { count: ids.length });
  } else if (action === 'hide') {
    await c.env.DB.prepare(`UPDATE products SET is_active=0, updated_at=datetime('now') WHERE id IN (${placeholders})`)
      .bind(...ids).run();
    await audit(c.env.DB, auth.id, 'product.bulk_hide', 'product', ids.join(','), { count: ids.length });
  } else if (action === 'delete') {
    await c.env.DB.prepare(`DELETE FROM product_images WHERE product_id IN (${placeholders})`).bind(...ids).run();
    await c.env.DB.prepare(`DELETE FROM products WHERE id IN (${placeholders})`).bind(...ids).run();
    await audit(c.env.DB, auth.id, 'product.bulk_delete', 'product', ids.join(','), { count: ids.length, ids });
  }

  return c.redirect('/admin/products');
});

// ---------- Shared form ----------
async function formPage(c: any, p: any, err = '') {
  const auth = c.get('auth');
  const db = c.env.DB as D1Database;
  const brands = (await db.prepare('SELECT id,name FROM brands ORDER BY name').all<any>()).results;
  const cats = (await db.prepare('SELECT id,name FROM categories ORDER BY name').all<any>()).results;
  const isNew = !p.id;
  const e = auth.perms.has('product.edit') ? '' : 'disabled';
  const pr = auth.perms.has('product.edit_price') ? '' : 'disabled';
  let images = '';
  if (!isNew) {
    const imgs = (await db.prepare('SELECT id,url FROM product_images WHERE product_id=? ORDER BY sort_order,id').bind(p.id).all<any>()).results;
    const canImg = auth.perms.has('product.edit_images');
    images = `<div class="card"><b>Images</b><p><small>Upload an image file from your computer or paste an image link.</small></p>
      ${imgs.map((i) => `<div style="display:inline-block;margin:6px;text-align:center"><img src="${esc(i.url)}" style="width:90px;height:90px;object-fit:cover;border-radius:10px;background:#f3ede3;border:1px solid #e6ddd0"><br>
      ${canImg ? `<form method="post" action="/admin/products/${p.id}/images/${i.id}/delete" style="margin-top:4px"><button class="sec">Remove</button></form>` : ''}</div>`).join('') || '<p>No images yet.</p>'}
      ${canImg ? `
      <form method="post" action="/admin/products/${p.id}/images/upload" enctype="multipart/form-data" style="margin-top:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <input type="file" name="file" accept="image/*" required>
        <button type="submit">Upload image</button>
      </form>
      <form method="post" action="/admin/products/${p.id}/images" style="margin-top:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <input name="url" placeholder="https://... or /placeholder.svg" style="flex:1;min-width:220px">
        <button class="sec" type="submit">Add link</button>
      </form>` : ''}</div>`;
  }
  return page(isNew ? 'New product' : 'Edit product', `${err ? `<p class="err">${esc(err)}</p>` : ''}
    <form method="post" action="${isNew ? '/admin/products' : `/admin/products/${p.id}`}"><div class="card">
    <label>Name</label><input name="name" value="${esc(p.name)}" ${e} required style="width:100%">
    <label>SKU</label><input name="sku" value="${esc(p.sku)}" ${e} required>
    <label>URL slug (optional)</label><input name="slug" value="${esc(p.slug)}" ${e}>
    <label>Brand</label><select name="brand_id" ${e}>${opts(brands, p.brand_id)}</select>
    <label>Category</label><select name="category_id" ${e}>${opts(cats, p.category_id)}</select>
    <label>Price (Rupiah, whole number)</label><input name="price" type="number" min="0" value="${esc(p.price ?? 0)}" ${pr}>
    <label>Stock</label><input name="stock" type="number" min="0" value="${esc(p.stock ?? 0)}" ${e}>
    <label>Weight in grams (used for shipping)</label><input name="weight_grams" type="number" min="0" value="${esc(p.weight_grams ?? 1000)}" ${e}>
    <label>Description</label><textarea name="description" rows="4" ${e} style="width:100%">${esc(p.description)}</textarea>
    <label>Specs (one per line, as Name: Value)</label><textarea name="specs" rows="4" ${e} style="width:100%">${esc(specsText(p.specs))}</textarea>
    <label><input type="checkbox" name="is_active" value="1" ${p.is_active === 0 ? '' : 'checked'} ${e}> Visible in the store</label>
    <p><button>Save</button> <a href="/admin/products">Back</a></p></div></form>${images}`, auth);
}

r.get('/products/new', requirePerm('product.edit'), requirePerm('product.edit_price'), async (c) =>
  c.html(await formPage(c, { name: '', sku: '', slug: '', price: 0, stock: 0, weight_grams: 1000, is_active: 1 })));

r.get('/products/:id', requirePerm('product.view'), async (c) => {
  const p = await c.env.DB.prepare('SELECT * FROM products WHERE id=?').bind(Number(c.req.param('id'))).first<any>();
  return p ? c.html(await formPage(c, p)) : c.text('Not found', 404);
});

// ---------- Create ----------
r.post('/products', requirePerm('product.edit'), requirePerm('product.edit_price'), async (c) => {
  const f = await c.req.parseBody();
  const name = String(f.name || '').trim(), sku = String(f.sku || '').trim();
  if (!name || !sku) return c.html(await formPage(c, f, 'Name and SKU are required.'));
  try {
    const res = await c.env.DB.prepare(`INSERT INTO products (sku,name,slug,description,specs,brand_id,category_id,price,stock,weight_grams,is_active)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).bind(sku, name, slugify(String(f.slug || name)) || slugify(sku), String(f.description || ''),
      parseSpecs(String(f.specs || '')), f.brand_id ? Number(f.brand_id) : null, f.category_id ? Number(f.category_id) : null,
      intOr(f.price, 0), intOr(f.stock, 0), intOr(f.weight_grams, 1000), f.is_active ? 1 : 0).run();
    await audit(c.env.DB, c.get('auth').id, 'product.create', 'product', res.meta.last_row_id, { sku, name });
    return c.redirect(`/admin/products/${res.meta.last_row_id}`);
  } catch { return c.html(await formPage(c, f, 'SKU or URL slug already exists.')); }
});

// ---------- Update (server decides which fields this admin may change) ----------
r.post('/products/:id', requirePerm('product.view'), async (c) => {
  const auth = c.get('auth');
  const id = Number(c.req.param('id'));
  const old = await c.env.DB.prepare('SELECT * FROM products WHERE id=?').bind(id).first<any>();
  if (!old) return c.text('Not found', 404);
  const f = await c.req.parseBody();
  const next: Record<string, any> = {};
  if (auth.perms.has('product.edit')) {
    const name = String(f.name || '').trim(), sku = String(f.sku || '').trim();
    if (!name || !sku) return c.html(await formPage(c, { ...old, ...f, id }, 'Name and SKU are required.'));
    Object.assign(next, { name, sku, slug: slugify(String(f.slug || name)) || slugify(sku), description: String(f.description || ''),
      specs: parseSpecs(String(f.specs || '')), brand_id: f.brand_id ? Number(f.brand_id) : null,
      category_id: f.category_id ? Number(f.category_id) : null, stock: intOr(f.stock, old.stock),
      weight_grams: intOr(f.weight_grams, old.weight_grams), is_active: f.is_active ? 1 : 0 });
  }
  if (auth.perms.has('product.edit_price')) next.price = intOr(f.price, old.price);
  const keys = Object.keys(next).filter((k) => next[k] !== old[k]);
  if (!Object.keys(next).length) return c.text('You can only view this product.', 403);
  if (keys.length) {
    try {
      await c.env.DB.prepare(`UPDATE products SET ${keys.map((k) => `${k}=?`).join(',')},updated_at=datetime('now') WHERE id=?`)
        .bind(...keys.map((k) => next[k]), id).run();
    } catch { return c.html(await formPage(c, { ...old, ...f, id }, 'SKU or URL slug already exists.')); }
    if (keys.includes('price')) await audit(c.env.DB, auth.id, 'product.update_price', 'product', id, { from: old.price, to: next.price });
    const other = keys.filter((k) => k !== 'price');
    if (other.length) await audit(c.env.DB, auth.id, 'product.update', 'product', id, Object.fromEntries(other.map((k) => [k, { from: old[k], to: next[k] }])));
  }
  return c.redirect(`/admin/products/${id}`);
});

// ---------- Images ----------
r.post('/products/:id/images/upload', requirePerm('product.edit_images'), async (c) => {
  const id = Number(c.req.param('id'));
  const bucket = c.env.IMAGES;
  if (!bucket) return c.text('R2 storage is not configured', 500);

  const form = await c.req.formData();
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) {
    return c.redirect(`/admin/products/${id}`);
  }

  const ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '');
  const key = `p${id}-${Date.now()}.${ext}`;

  await bucket.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type || 'application/octet-stream' },
  });

  const url = `/media/${key}`;
  const m = await c.env.DB.prepare('SELECT COALESCE(MAX(sort_order),-1)+1 n FROM product_images WHERE product_id=?').bind(id).first<{ n: number }>();
  await c.env.DB.prepare('INSERT INTO product_images (product_id,url,sort_order) VALUES (?,?,?)').bind(id, url, m?.n ?? 0).run();
  await audit(c.env.DB, c.get('auth').id, 'product.add_image', 'product', id, { url });
  return c.redirect(`/admin/products/${id}`);
});

r.post('/products/:id/images', requirePerm('product.edit_images'), async (c) => {
  const id = Number(c.req.param('id'));
  const url = String((await c.req.parseBody()).url || '').trim();
  if (!okUrl(url)) return c.text('Use a link starting with https:// or a path starting with /', 400);
  const m = await c.env.DB.prepare('SELECT COALESCE(MAX(sort_order),-1)+1 n FROM product_images WHERE product_id=?').bind(id).first<any>();
  await c.env.DB.prepare('INSERT INTO product_images (product_id,url,sort_order) VALUES (?,?,?)').bind(id, url, m.n).run();
  await audit(c.env.DB, c.get('auth').id, 'product.add_image', 'product', id, { url });
  return c.redirect(`/admin/products/${id}`);
});

r.post('/products/:id/images/:imgId/delete', requirePerm('product.edit_images'), async (c) => {
  const id = Number(c.req.param('id'));
  await c.env.DB.prepare('DELETE FROM product_images WHERE id=? AND product_id=?').bind(Number(c.req.param('imgId')), id).run();
  await audit(c.env.DB, c.get('auth').id, 'product.remove_image', 'product', id);
  return c.redirect(`/admin/products/${id}`);
});

// ---------- Brands & categories ----------
r.get('/catalog', requirePerm('product.edit'), async (c) => {
  const db = c.env.DB;
  const brands = (await db.prepare('SELECT b.name,(SELECT COUNT(*) FROM products WHERE brand_id=b.id) n FROM brands b ORDER BY b.name').all<any>()).results;
  const cats = (await db.prepare('SELECT c.name,(SELECT COUNT(*) FROM products WHERE category_id=c.id) n FROM categories c ORDER BY c.name').all<any>()).results;
  const list = (x: any[]) => `<table>${x.map((i) => `<tr><td>${esc(i.name)}</td><td>${i.n} products</td></tr>`).join('') || '<tr><td>None yet</td></tr>'}</table>`;
  const add = (kind: string) => `<form method="post" action="/admin/catalog/${kind}"><input name="name" placeholder="New ${kind.slice(0, -1)} name" required> <button>Add</button></form>`;
  return c.html(page('Brands & categories', `<div class="card"><b>Brands</b>${list(brands)}${add('brands')}</div>
    <div class="card"><b>Categories</b>${list(cats)}${add('categories')}</div>${c.req.query('e') ? '<p class="err">That name already exists.</p>' : ''}`, c.get('auth')));
});

for (const [kind, table] of [['brands', 'brands'], ['categories', 'categories']] as const) {
  r.post(`/catalog/${kind}`, requirePerm('product.edit'), async (c) => {
    const name = String((await c.req.parseBody()).name || '').trim();
    if (!name) return c.redirect('/admin/catalog');
    try {
      await c.env.DB.prepare(`INSERT INTO ${table} (name,slug) VALUES (?,?)`).bind(name, slugify(name)).run();
      await audit(c.env.DB, c.get('auth').id, `catalog.add_${kind}`, kind, name);
    } catch { return c.redirect('/admin/catalog?e=1'); }
    return c.redirect('/admin/catalog');
  });
}

export default r;