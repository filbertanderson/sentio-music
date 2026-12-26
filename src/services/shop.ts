import { audit } from '../db/audit';
import { CONFIG } from '../config';

export const money = (n: number) => 'Rp ' + new Intl.NumberFormat('id-ID').format(n);
export const intOr = (v: unknown, d = 0) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= 0 ? n : d; };
export const todayWib = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
export const fmtDate = (s?: string | null) => {
  if (!s) return '-';
  const d = new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z');
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(d);
};

export async function getSettings(db: D1Database) {
  const rows = (await db.prepare('SELECT key,value FROM settings').all<{ key: string; value: string }>()).results;
  return Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, string>;
}

export function normalizePhone(raw: string) {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1); else if (d.startsWith('8')) d = '62' + d;
  return /^62\d{8,13}$/.test(d) ? d : null;
}

export type Zone = { id: number; name: string; provinces: string[]; base_fee: number; fee_per_kg: number };
export async function getZones(db: D1Database): Promise<Zone[]> {
  const rows = (await db.prepare('SELECT * FROM shipping_zones ORDER BY id').all<any>()).results;
  return rows.map((r) => ({ ...r, provinces: JSON.parse(r.provinces) }));
}
export const shippingFee = (z: Zone, grams: number) => z.base_fee + z.fee_per_kg * Math.max(1, Math.ceil(grams / 1000));

export async function validatePromo(db: D1Database, code: string, subtotal: number, phone: string | null) {
  const p = await db.prepare('SELECT * FROM promo_codes WHERE code=?').bind(code.trim().toUpperCase()).first<any>();
  if (!p) return { ok: false as const, err: 'promo_unknown' };
  const d = todayWib();
  if (!p.is_active || (p.starts_at && p.starts_at > d) || (p.ends_at && p.ends_at < d)) return { ok: false as const, err: 'promo_inactive' };
  if (subtotal < p.min_purchase) return { ok: false as const, err: 'promo_min' };
  if (p.usage_limit != null && p.used_count >= p.usage_limit) return { ok: false as const, err: 'promo_limit' };
  if (phone && p.per_customer_limit != null) {
    const n = await db.prepare(`SELECT COUNT(*) n FROM orders WHERE promo_code_id=? AND customer_phone=? AND status<>'cancelled'`).bind(p.id, phone).first<any>();
    if (n.n >= p.per_customer_limit) return { ok: false as const, err: 'promo_used' };
  }
  let disc = p.type === 'percent' ? Math.floor((subtotal * p.value) / 100) : p.value;
  if (p.type === 'percent' && p.max_discount) disc = Math.min(disc, p.max_discount);
  return { ok: true as const, promo: p, discount: Math.min(disc, subtotal) };
}

// Cancelling returns the reserved stock and frees the promo use.
export async function cancelOrder(db: D1Database, id: number, adminId: number | null, reason: string) {
  const res = await db.prepare(`UPDATE orders SET status='cancelled',updated_at=datetime('now')
    WHERE id=? AND status IN ('pending_payment','awaiting_verification','paid','processing')`).bind(id).run();
  if (!res.meta.changes) return false;
  const items = (await db.prepare('SELECT product_id,quantity FROM order_items WHERE order_id=?').bind(id).all<any>()).results;
  const o = await db.prepare('SELECT promo_code_id FROM orders WHERE id=?').bind(id).first<any>();
  const stmts = items.map((i) => db.prepare('UPDATE products SET stock=stock+? WHERE id=?').bind(i.quantity, i.product_id));
  if (o?.promo_code_id) stmts.push(db.prepare('UPDATE promo_codes SET used_count=MAX(0,used_count-1) WHERE id=?').bind(o.promo_code_id));
  if (stmts.length) await db.batch(stmts);
  await audit(db, adminId, 'order.cancel', 'order', id, { reason });
  return true;
}

// Unpaid orders past their deadline are cancelled and their stock released. Runs whenever checkout or admin orders load.
export async function expireOrders(db: D1Database) {
  const old = (await db.prepare(`SELECT id FROM orders WHERE status='pending_payment' AND expires_at IS NOT NULL AND expires_at<?`)
    .bind(new Date().toISOString()).all<{ id: number }>()).results;
  for (const o of old) await cancelOrder(db, o.id, null, 'expired');
}

// Ready-to-send WhatsApp message for an order, based on its status (customer-facing, Indonesian).
export function waMessage(o: any) {
  const hi = `Halo ${o.customer_name}, `, no = o.order_number;
  const m: Record<string, string> = {
    pending_payment: `${hi}pesanan ${no} di ${CONFIG.storeName} sebesar ${money(o.total)} menunggu pembayaran hingga ${fmtDate(o.expires_at)}. Mohon transfer sesuai nominal ya. Terima kasih!`,
    awaiting_verification: `${hi}kami sedang memverifikasi pembayaran pesanan ${no}. Jika belum mengirim bukti bayar, mohon kirim di chat ini ya. Terima kasih!`,
    paid: `${hi}pembayaran pesanan ${no} sudah kami terima dan pesanan segera kami siapkan. Terima kasih!`,
    processing: `${hi}pesanan ${no} sedang kami siapkan untuk dikirim. Kami kabari begitu sudah dikirim ya.`,
    shipped: `${hi}pesanan ${no} sudah dikirim${o.tracking_number ? ` dengan nomor resi ${o.tracking_number}` : ''}. Kabari kami jika sudah diterima ya. Terima kasih!`,
    completed: `${hi}terima kasih sudah berbelanja di ${CONFIG.storeName}! Jika ada kendala dengan pesanan ${no}, silakan balas pesan ini.`,
    cancelled: `${hi}pesanan ${no} telah dibatalkan. Jika ada pertanyaan, silakan balas pesan ini.`,
  };
  return m[o.status] || `${hi}terkait pesanan ${no}.`;
}
export const waLink = (o: any) => `https://wa.me/${o.customer_phone}?text=${encodeURIComponent(waMessage(o))}`;
