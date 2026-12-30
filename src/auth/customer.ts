import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Context } from 'hono';
import type { AppEnv } from '../types';

export const CUST_COOKIE = 'sentio_cust';

export async function getCustomer(c: Context<AppEnv>) {
  const token = getCookie(c, CUST_COOKIE);
  if (!token) return null;
  const row = await c.env.DB.prepare(
    `SELECT cu.id, cu.email, cu.name, cu.points_balance
     FROM customer_sessions s
     JOIN customers cu ON cu.id = s.customer_id
     WHERE s.token = ? AND s.expires_at > datetime('now')`
  ).bind(token).first<{ id: number; email: string; name: string; points_balance: number }>();
  return row || null;
}

export async function createCustomerSession(c: Context<AppEnv>, customerId: number) {
  const token = crypto.randomUUID() + '-' + crypto.randomUUID();
  const expires = new Date(Date.now() + 30 * 86400000).toISOString();
  await c.env.DB.prepare(
    `INSERT INTO customer_sessions (token, customer_id, expires_at) VALUES (?, ?, ?)`
  ).bind(token, customerId, expires).run();
  setCookie(c, CUST_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: 30 * 86400,
  });
}

export async function clearCustomerSession(c: Context<AppEnv>) {
  const token = getCookie(c, CUST_COOKIE);
  if (token) {
    await c.env.DB.prepare(`DELETE FROM customer_sessions WHERE token = ?`).bind(token).run();
  }
  deleteCookie(c, CUST_COOKIE, { path: '/' });
}
