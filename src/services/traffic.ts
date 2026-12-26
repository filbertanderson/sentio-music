import type { Context } from 'hono';
import { sha256Hex } from '../auth/password';

let salt: string | null = null;   // random secret kept in the settings table, created on first use
async function getSalt(db: D1Database) {
  if (salt) return salt;
  await db.prepare(`INSERT OR IGNORE INTO settings (key,value) VALUES ('visitor_salt',?)`).bind(crypto.randomUUID()).run();
  salt = (await db.prepare(`SELECT value FROM settings WHERE key='visitor_salt'`).first<{ value: string }>())!.value;
  return salt;
}

export const BOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|monitor|uptime|headless|curl|wget|python|go-http/i;

// Privacy: no IP address is stored. A visitor is a one-way hash that changes every day.
export async function logView(c: Context<any>) {
  try {
    const url = new URL(c.req.url), ua = c.req.header('user-agent') || '';
    if (!ua || BOT.test(ua)) return;
    let ref = '';
    try { const h = new URL(c.req.header('referer') || '').host; if (h !== url.host) ref = h; } catch { /* no referrer */ }
    const day = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    const visitor = (await sha256Hex(`${await getSalt(c.env.DB)}|${c.req.header('cf-connecting-ip') || ''}|${ua}|${day}`)).slice(0, 16);
    const path = url.pathname.startsWith('/order/') ? '/order' : url.pathname.slice(0, 200);   // never log order numbers
    await c.env.DB.prepare('INSERT INTO page_views (path,referrer,country,device,visitor_hash) VALUES (?,?,?,?,?)')
      .bind(path, ref || null, c.req.header('cf-ipcountry') || null, /Mobi|Android|iPhone|iPad/i.test(ua) ? 'mobile' : 'desktop', visitor).run();
  } catch { /* analytics must never break the shop */ }
}
