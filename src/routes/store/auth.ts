import { Hono } from 'hono';
import type { AppEnv } from '../../types';
import { hashPassword, verifyPassword } from '../../auth/password';
import { createCustomerSession, clearCustomerSession, getCustomer } from '../../auth/customer';
import { shop } from '../../views/store-layout';
import { esc } from '../../views/layout';

const r = new Hono<AppEnv>();

const googleSvg = `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>`;

const authCss = `
<style>
  .auth-card { max-width: 440px; margin: 36px auto; padding: 32px 28px; }
  .auth-field { display: grid; gap: 5px; }
  .auth-label { font-size: 13px; font-weight: 500; color: var(--tx); display: flex; justify-content: space-between; align-items: center; }
  .auth-opt { font-size: 12px; font-weight: 400; color: var(--mut); }
  .auth-req { color: var(--ac); margin-left: 2px; }
  .pw-wrap { position: relative; display: flex; align-items: center; }
  .pw-wrap input { width: 100%; padding-right: 60px; }
  .pw-toggle { position: absolute; right: 10px; background: none !important; border: none !important; color: var(--mut) !important; font-size: 11.5px !important; font-weight: 600 !important; letter-spacing: 0.04em !important; text-transform: uppercase !important; padding: 4px 6px !important; border-radius: 6px !important; box-shadow: none !important; transform: none !important; cursor: pointer; }
  .pw-toggle:hover { color: var(--ac) !important; background: transparent !important; }
  .auth-divider { display: flex; align-items: center; gap: 12px; color: var(--mut); font-size: 11.5px; text-transform: uppercase; letter-spacing: 0.08em; margin: 18px 0; }
  .auth-divider::before, .auth-divider::after { content: ''; flex: 1; height: 1px; background: var(--line); }
  .google-btn { width: 100%; display: flex; align-items: center; justify-content: center; gap: 10px; background: var(--panel); color: var(--tx); border: 1px solid var(--line); border-radius: 999px; padding: 11px 18px; font-size: 14px; font-weight: 500; text-transform: none; letter-spacing: 0; cursor: pointer; transition: all .2s ease; }
  .google-btn:hover { border-color: var(--ac); background: var(--panel-alt); transform: translateY(-1px); box-shadow: var(--shadow-sm); }
  .pw-hint { font-size: 12px; min-height: 16px; }
  .pw-hint.ok { color: #2f7d3b; }
  .pw-hint.bad { color: #b9382c; }
  .auth-card input:-webkit-autofill,
  .auth-card input:-webkit-autofill:hover,
  .auth-card input:-webkit-autofill:focus {
    -webkit-text-fill-color: var(--tx);
    -webkit-box-shadow: 0 0 0 1000px var(--panel) inset;
    transition: background-color 5000s ease-in-out 0s;
  }
</style>
`;

const authJs = `
<script>
(function() {
  document.querySelectorAll('.pw-toggle').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var input = document.getElementById(btn.getAttribute('data-target'));
      if (!input) return;
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Hide' : 'Show';
    });
  });

  var form = document.getElementById('signup-form');
  var pw = document.getElementById('pw-input');
  var pw2 = document.getElementById('pw-confirm');
  var hint = document.getElementById('pw-hint');
  var submitBtn = document.getElementById('auth-submit');

  function checkMatch() {
    if (!pw || !pw2 || !hint) return true;
    if (!pw2.value) { hint.textContent = ''; hint.className = 'pw-hint'; return false; }
    if (pw.value === pw2.value) {
      hint.textContent = 'Passwords match';
      hint.className = 'pw-hint ok';
      return true;
    } else {
      hint.textContent = 'Passwords do not match';
      hint.className = 'pw-hint bad';
      return false;
    }
  }

  if (pw && pw2) {
    pw.addEventListener('input', checkMatch);
    pw2.addEventListener('input', checkMatch);
  }
  if (form) {
    form.addEventListener('submit', function(e) {
      if (pw.value !== pw2.value) {
        e.preventDefault();
        checkMatch();
        pw2.focus();
      }
    });
  }
})();
</script>
`;

// ---------- Login / Sign Up Page ----------
r.get('/login', async (c) => {
  const existing = await getCustomer(c);
  if (existing) return c.redirect('/account');
  const err = c.req.query('err') || '';
  const mode = c.req.query('mode') === 'signup' ? 'signup' : 'login';

  const body = `
    ${authCss}
    <div class="card auth-card">
      <h1 style="margin:0 0 6px;font-size:34px;line-height:1.1">${mode === 'signup' ? 'Create Account' : 'Welcome Back'}</h1>
      <p class="mut" style="margin:0 0 22px;font-size:14.5px;line-height:1.5">
        ${mode === 'signup'
          ? 'Earn 5% points on every completed order — 1 point = Rp 1 off your next purchase.'
          : 'Sign in to check your points balance, order history, and rewards.'}
      </p>

      ${err ? `<div style="background:#fdf0ee;color:#b9382c;border:1px solid #f0cbc6;padding:10px 14px;border-radius:10px;margin-bottom:16px;font-size:13.5px">${esc(err)}</div>` : ''}

      <a href="/auth/google" class="google-btn">
        ${googleSvg}
        <span>Continue with Google</span>
      </a>

      <div class="auth-divider">or with email</div>

      <form id="${mode === 'signup' ? 'signup-form' : 'login-form'}" method="post" action="${mode === 'signup' ? '/signup' : '/login'}" style="display:grid;gap:14px">
        <div class="auth-field">
          <label class="auth-label" for="email-input">Email address <span class="auth-req">*</span></label>
          <input id="email-input" name="email" type="email" required autocomplete="email" placeholder="you@example.com">
        </div>

        <div class="auth-field">
          <label class="auth-label" for="pw-input">Password <span class="auth-req">*</span></label>
          <div class="pw-wrap">
            <input id="pw-input" name="password" type="password" required minlength="6" autocomplete="${mode === 'signup' ? 'new-password' : 'current-password'}" placeholder="${mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}">
            <button type="button" class="pw-toggle" data-target="pw-input">Show</button>
          </div>
        </div>

        ${mode === 'signup' ? `
        <div class="auth-field">
          <label class="auth-label" for="pw-confirm">Confirm password <span class="auth-req">*</span></label>
          <div class="pw-wrap">
            <input id="pw-confirm" name="password_confirm" type="password" required minlength="6" autocomplete="new-password" placeholder="Re-enter your password">
            <button type="button" class="pw-toggle" data-target="pw-confirm">Show</button>
          </div>
          <div id="pw-hint" class="pw-hint"></div>
        </div>

        <div class="auth-field">
          <label class="auth-label" for="name-input">Full name <span class="auth-opt">Optional</span></label>
          <input id="name-input" name="name" type="text" autocomplete="name" maxlength="80" placeholder="How should we greet you?">
        </div>
        ` : ''}

        <button id="auth-submit" type="submit" style="width:100%;margin-top:6px;padding:12px 22px;font-size:13.5px">
          ${mode === 'signup' ? 'Create Account' : 'Sign In'}
        </button>
      </form>

      <p style="text-align:center;margin:20px 0 0;font-size:13.5px" class="mut">
        ${mode === 'signup'
          ? `Already have an account? <a href="/login" style="color:var(--ac);font-weight:600">Sign in</a>`
          : `New to Sentio Music? <a href="/login?mode=signup" style="color:var(--ac);font-weight:600">Create an account</a>`}
      </p>
      <p style="text-align:center;margin:10px 0 0;font-size:12px" class="mut">
        Just browsing? You can still check out as a guest without points.
      </p>
    </div>
    ${authJs}
  `;
  return c.html(shop(mode === 'signup' ? 'Create Account' : 'Sign In', body, { cart: 0 }));
});

// ---------- Email Sign Up ----------
r.post('/signup', async (c) => {
  const f = await c.req.parseBody();
  const email = String(f.email || '').trim().toLowerCase();
  const password = String(f.password || '');
  const passwordConfirm = String(f.password_confirm || '');
  const rawName = String(f.name || '').trim().slice(0, 80);
  const name = rawName || email.split('@')[0] || 'Customer';

  if (!email.includes('@') || password.length < 6) {
    return c.redirect('/login?mode=signup&err=' + encodeURIComponent('Please enter a valid email and a password of at least 6 characters.'));
  }
  if (password !== passwordConfirm) {
    return c.redirect('/login?mode=signup&err=' + encodeURIComponent('Passwords do not match. Please try again.'));
  }

  const exists = await c.env.DB.prepare('SELECT id FROM customers WHERE email=?').bind(email).first();
  if (exists) {
    return c.redirect('/login?mode=signup&err=' + encodeURIComponent('That email is already registered. Please sign in instead.'));
  }

  const { hash, salt } = await hashPassword(password);
  const res = await c.env.DB.prepare(
    `INSERT INTO customers (email, name, password_hash) VALUES (?, ?, ?)`
  ).bind(email, name, `${hash}:${salt}`).run();

  await createCustomerSession(c, Number(res.meta.last_row_id));
  return c.redirect('/account');
});

// ---------- Email Login ----------
r.post('/login', async (c) => {
  const f = await c.req.parseBody();
  const email = String(f.email || '').trim().toLowerCase();
  const password = String(f.password || '');

  const user = await c.env.DB.prepare(
    `SELECT id, password_hash FROM customers WHERE email=?`
  ).bind(email).first<{ id: number; password_hash: string | null }>();

  const [storedHash, storedSalt] = (user?.password_hash || '').split(':');
  if (!user || !storedHash || !storedSalt || !(await verifyPassword(password, storedHash, storedSalt))) {
    return c.redirect('/login?err=' + encodeURIComponent('Invalid email or password.'));
  }

  await createCustomerSession(c, user.id);
  return c.redirect('/account');
});

// ---------- Google OAuth Start ----------
r.get('/auth/google', (c) => {
  const clientId = c.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return c.redirect('/login?err=' + encodeURIComponent('Google login is not configured yet.'));
  }
  const origin = new URL(c.req.url).origin;
  const redirectUri = `${origin}/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    prompt: 'select_account',
  });
  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

// ---------- Google OAuth Callback ----------
r.get('/auth/google/callback', async (c) => {
  const code = c.req.query('code');
  const clientId = c.env.GOOGLE_CLIENT_ID;
  const clientSecret = c.env.GOOGLE_CLIENT_SECRET;
  if (!code || !clientId || !clientSecret) {
    return c.redirect('/login?err=' + encodeURIComponent('Google sign-in failed. Please try again.'));
  }

  const origin = new URL(c.req.url).origin;
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: `${origin}/auth/google/callback`,
      grant_type: 'authorization_code',
    }),
  });
  const tokenData = await tokenRes.json<any>();
  if (!tokenData.access_token) {
    return c.redirect('/login?err=' + encodeURIComponent('Could not verify your Google account.'));
  }

  const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { authorization: `Bearer ${tokenData.access_token}` },
  });
  const profile = await profileRes.json<any>();
  if (!profile.email) {
    return c.redirect('/login?err=' + encodeURIComponent('Google did not share an email address.'));
  }

  const email = String(profile.email).toLowerCase();
  const name = String(profile.name || email.split('@')[0]).slice(0, 80);
  const googleId = String(profile.id);

  let user = await c.env.DB.prepare(
    `SELECT id FROM customers WHERE google_id=? OR email=?`
  ).bind(googleId, email).first<{ id: number }>();

  if (user) {
    await c.env.DB.prepare(`UPDATE customers SET google_id=? WHERE id=?`).bind(googleId, user.id).run();
  } else {
    const ins = await c.env.DB.prepare(
      `INSERT INTO customers (email, name, google_id) VALUES (?, ?, ?)`
    ).bind(email, name, googleId).run();
    user = { id: Number(ins.meta.last_row_id) };
  }

  await createCustomerSession(c, user.id);
  return c.redirect('/account');
});

// ---------- Logout ----------
r.post('/logout', async (c) => {
  await clearCustomerSession(c);
  return c.redirect('/');
});

export default r;