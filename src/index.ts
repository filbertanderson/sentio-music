import { Hono } from 'hono';
import type { AppEnv } from './types';
import { hashPassword } from './auth/password';
import customerAuth from './routes/store/auth';
import customerAccount from './routes/store/account';
import legal from './routes/store/legal';
import store from './routes/store/home';
import adminAuth from './routes/admin/auth';
import adminProtected from './routes/admin/protected';
import adminProducts from './routes/admin/products';
import adminOrders from './routes/admin/orders';
import adminPromos from './routes/admin/promos';
import adminSettings from './routes/admin/settings';
import adminDashboard from './routes/admin/dashboard';
import adminLoyalty from './routes/admin/loyalty';
import { logView } from './services/traffic';
import checkout from './routes/store/checkout';
import storeCampaigns from './routes/store/campaigns';
import adminCampaigns from './routes/admin/campaigns';

const app = new Hono<AppEnv>();

// Block cross-site form posts (extra layer on top of SameSite cookies).
app.use('*', async (c, next) => {
  if (c.req.method === 'POST') {
    const o = c.req.header('origin');
    if (o && new URL(o).host !== new URL(c.req.url).host) return c.text('Bad origin', 403);
  }
  await next();
});

// Count storefront page views for the dashboard (HTML pages only; no IP address is stored).
app.use('*', async (c, next) => {
  await next();
  const p = new URL(c.req.url).pathname;
  if (c.req.method === 'GET' && c.res.status === 200 && !p.startsWith('/admin') && !p.startsWith('/__') &&
      (c.res.headers.get('content-type') || '').includes('text/html'))
    c.executionCtx.waitUntil(logView(c));
});

// Phase 0 test: if this returns ok on the free plan, password hashing fits the CPU limit.
app.get('/__hashtest', async (c) => {
  if (c.env.HASH_TEST !== '1') return c.notFound();
  await hashPassword('hash-test');
  return c.json({ ok: true });
});

// Serve uploaded product images from Cloudflare R2.
app.get('/media/:key', async (c) => {
  const bucket = c.env.IMAGES;
  if (!bucket) return c.notFound();
  const obj = await bucket.get(c.req.param('key'));
  if (!obj) return c.notFound();
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('etag', obj.httpEtag);
  return new Response(obj.body, { headers });
});

app.route('/', customerAuth);
app.route('/', customerAccount);
app.route('/', legal);
app.route('/', store);
app.route('/', checkout);
app.route('/', storeCampaigns);   // banner click counter at /c/:id
app.route('/admin', adminAuth);      // /admin/login (public)
app.route('/admin', adminProtected); // everything else requires login
app.route('/admin', adminProducts);  // products, brands, categories
app.route('/admin', adminOrders);
app.route('/admin', adminPromos);
app.route('/admin', adminSettings);
app.route('/admin', adminDashboard); // dashboard at /admin, CSV exports
app.route('/admin', adminCampaigns);  // front-page campaigns
app.route('/admin', adminLoyalty);   // loyalty & points console

export default app;
