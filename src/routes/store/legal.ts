import { Hono } from 'hono';
import type { AppEnv } from '../../types';
import { shop } from '../../views/store-layout';
import { CONFIG } from '../../config';
import { esc } from '../../views/layout';

const r = new Hono<AppEnv>();

r.get('/privacy', (c) => {
  const storeName = esc(CONFIG.storeName);
  const effectiveDate = 'December 30, 2026';

  const body = `
    <div style="max-width:780px;margin:16px auto 48px" class="card">
      <h1 style="margin:0 0 6px;font-size:38px;line-height:1.1">Privacy Policy</h1>
      <p class="mut" style="margin:0 0 28px;font-size:14px">Effective date: ${effectiveDate} · Last updated: ${effectiveDate}</p>

      <div style="display:grid;gap:22px;line-height:1.7;font-size:15px">
        <section>
          <h2 style="margin:0 0 8px;font-size:24px">1. Who We Are</h2>
          <p style="margin:0">
            This Privacy Policy explains how <b>${storeName}</b> ("we", "our", or "us"), operated from Jakarta, Indonesia,
            collects, uses, stores, and protects your personal data when you browse our website, create an account,
            sign in with Google, or place an order. We process personal data in accordance with applicable Indonesian laws,
            including Law No. 27 of 2022 on Personal Data Protection (<b>UU PDP</b>).
          </p>
        </section>

        <section>
          <h2 style="margin:0 0 8px;font-size:24px">2. Information We Collect</h2>
          <ul style="margin:6px 0 0;padding-left:20px;display:grid;gap:8px">
            <li><b>Account Information:</b> If you create an account with email and password, we collect your email address, an optional display name, and a securely hashed password (we never store plain-text passwords).</li>
            <li><b>Google Sign-In Information:</b> If you choose <i>Continue with Google</i>, we receive your basic profile information from Google OAuth—specifically your email address, display name, and Google account ID—used solely to create or sign into your ${storeName} account.</li>
            <li><b>Order &amp; Checkout Details:</b> When you place an order (as a logged-in member or as a guest), we collect the details needed to fulfill it, such as items purchased, order totals, promo codes used, delivery/contact details you provide at checkout, and order status.</li>
            <li><b>Loyalty Points Activity:</b> For logged-in customers, we maintain a record of points earned (5% on completed orders), points redeemed (1 point = Rp 1 discount), and any refunds or adjustments.</li>
            <li><b>Session Cookies:</b> We use strictly necessary, secure, HTTP-only session cookies to keep you signed in and maintain your shopping cart.</li>
            <li><b>Aggregate Page Views:</b> We count basic storefront page views to monitor store performance without storing your IP address.</li>
          </ul>
        </section>

        <section>
          <h2 style="margin:0 0 8px;font-size:24px">3. How We Use Your Information</h2>
          <ul style="margin:6px 0 0;padding-left:20px;display:grid;gap:8px">
            <li>To authenticate your account and keep your session secure.</li>
            <li>To process, confirm, and fulfill your musical instrument and accessory orders (including guest orders).</li>
            <li>To calculate, award, display, and redeem loyalty points on your account.</li>
            <li>To display your order history and points history inside your customer dashboard (<code>/account</code>).</li>
            <li>To detect misuse, prevent unauthorized cross-site requests, and maintain the security of our store.</li>
          </ul>
        </section>

        <section>
          <h2 style="margin:0 0 8px;font-size:24px">4. How We Store and Protect Your Data</h2>
          <p style="margin:0">
            Our storefront runs on <b>Cloudflare Workers</b>, with account, order, and loyalty data stored in <b>Cloudflare D1</b>
            and product media stored in <b>Cloudflare R2</b>. All traffic is encrypted over HTTPS. Passwords are protected using
            salted <b>PBKDF2 (SHA-256)</b> hashing, and login sessions use random tokens stored in HTTP-only, Secure,
            SameSite=Lax cookies. We do not sell, rent, or trade your personal data to third parties.
          </p>
        </section>

        <section>
          <h2 style="margin:0 0 8px;font-size:24px">5. Third-Party Services</h2>
          <p style="margin:0">
            We share only the minimum data necessary with trusted infrastructure and sign-in providers:
          </p>
          <ul style="margin:8px 0 0;padding-left:20px;display:grid;gap:6px">
            <li><b>Google OAuth (Google LLC):</b> Only used when you voluntarily click <i>Continue with Google</i> to authenticate your account.</li>
            <li><b>Cloudflare, Inc.:</b> Hosts our website, database, and media storage infrastructure.</li>
          </ul>
        </section>

        <section>
          <h2 style="margin:0 0 8px;font-size:24px">6. Data Retention</h2>
          <p style="margin:0">
            We keep your account information and loyalty points history for as long as your account remains active.
            Session tokens expire automatically after 30 days or immediately when you click <i>Log out</i>.
            Order records are retained as needed for business, accounting, and legal compliance purposes.
          </p>
        </section>

        <section>
          <h2 style="margin:0 0 8px;font-size:24px">7. Your Privacy Rights</h2>
          <p style="margin:0">
            Under Indonesia's UU PDP, you have the right to request access to, correction of, or deletion of your personal data,
            as well as to withdraw consent for optional data processing. You can view your account details, order history, and
            points balance at any time on your <a href="/account" style="color:var(--ac);font-weight:600">Account</a> page,
            or contact us directly to request account deletion or data corrections.
          </p>
        </section>

        <section>
          <h2 style="margin:0 0 8px;font-size:24px">8. Updates to This Policy</h2>
          <p style="margin:0">
            We may update this Privacy Policy from time to time as we add new features to ${storeName}. Any updates will be
            posted on this page with a revised effective date.
          </p>
        </section>

        <section>
          <h2 style="margin:0 0 8px;font-size:24px">9. Contact Us</h2>
          <p style="margin:0">
            If you have any questions about this Privacy Policy or wish to exercise your data rights, please contact the
            <b>${storeName}</b> team via our official store email or customer support channel.
          </p>
        </section>
      </div>
    </div>
  `;

  return c.html(shop('Privacy Policy', body, { cart: 0 }));
});

export default r;
