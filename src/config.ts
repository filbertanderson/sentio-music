// CUSTOMIZE HERE: most future ideas start as a line in this file.
export const CONFIG = {
  storeName: 'Sentio Music',
  currency: 'IDR',
  storeLang: 'id' as 'id' | 'en',   // customer-facing language; words are in src/store/text.ts
  sessionHours: 8,
  pbkdf2Iterations: 100000,   // Cloudflare Workers caps PBKDF2 at 100,000
  maxFailedLogins: 5,
  lockMinutes: 15,
  minPasswordLength: 10,
  // Admin sidebar. Add a page = add a line (permission null = any logged-in admin).
  adminMenu: [
    { label: 'Dashboard', href: '/admin', permission: '' },
    { label: 'Orders', href: '/admin/orders', permission: 'order.view' },
    { label: 'Products', href: '/admin/products', permission: 'product.view' },
    { label: 'Brands & categories', href: '/admin/catalog', permission: 'product.edit' },
    { label: 'Campaigns', href: '/admin/campaigns', permission: 'campaign.view' },
    { label: 'Promo codes', href: '/admin/promos', permission: 'promo.view' },
    { label: 'Loyalty', href: '/admin/loyalty', permission: 'order.view' },
    { label: 'Admins', href: '/admin/admins', permission: 'admin.manage' },
    { label: 'Roles & permissions', href: '/admin/roles', permission: 'role.manage' },
    { label: 'Settings', href: '/admin/settings', permission: 'settings.manage' },
    // Phase 5+: Reports, Audit log
  ] as { label: string; href: string; permission: string | null }[],
};
