import { Hono } from 'hono';
import type { AppEnv } from '../../types';
import { okUrl } from '../../services/campaigns';
import { BOT } from '../../services/traffic';

const r = new Hono<AppEnv>();

// Banner button: count the click, then send the visitor on.
r.get('/c/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const row = await c.env.DB.prepare('SELECT link_url FROM campaigns WHERE id=?').bind(id).first<{ link_url: string | null }>();
  c.header('cache-control', 'no-store');
  if (!row?.link_url || !okUrl(row.link_url)) return c.redirect('/');
  const ua = c.req.header('user-agent') || '';
  if (ua && !BOT.test(ua)) c.executionCtx.waitUntil(c.env.DB.prepare('UPDATE campaigns SET clicks=clicks+1 WHERE id=?').bind(id).run().catch(() => {}));
  return c.redirect(row.link_url, 302);
});

export default r;
