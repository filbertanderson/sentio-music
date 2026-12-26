// All dashboard queries in one place. Dates are Jakarta (WIB) days: created_at is stored in UTC, so we add 7 hours.
const REV = `('paid','processing','shipped','completed')`;   // statuses that count as sales
const COLS = `id,order_number,customer_name,customer_phone,total,status,expires_at,tracking_number,updated_at,COUNT(*) OVER() AS total_n`;
const WIB = `date(created_at,'+7 hours')`;

export const SQL = {
  kpi: `SELECT COUNT(*) n, COALESCE(SUM(total),0) rev FROM orders WHERE status IN ${REV} AND ${WIB}>=?`,
  pending: `SELECT COUNT(*) n, COALESCE(SUM(total),0) rev FROM orders WHERE status IN ('pending_payment','awaiting_verification')`,
  daily: `SELECT ${WIB} d, COUNT(*) n, SUM(total) rev FROM orders WHERE status IN ${REV} AND ${WIB}>=? GROUP BY d`,
  top: `SELECT MAX(oi.product_name) name, SUM(oi.quantity) q, SUM(oi.unit_price*oi.quantity) rev FROM order_items oi
        JOIN orders o ON o.id=oi.order_id WHERE o.status IN ${REV} AND date(o.created_at,'+7 hours')>=? GROUP BY oi.product_id ORDER BY rev DESC LIMIT 5`,
  views: `SELECT COUNT(*) v, COUNT(DISTINCT visitor_hash) u FROM page_views WHERE ${WIB}>=?`,
  pages: `SELECT path, COUNT(*) n FROM page_views WHERE ${WIB}>=? GROUP BY path ORDER BY n DESC LIMIT 5`,
  refs: `SELECT referrer, COUNT(*) n FROM page_views WHERE ${WIB}>=? AND referrer IS NOT NULL GROUP BY referrer ORDER BY n DESC LIMIT 5`,
  devices: `SELECT COALESCE(device,'?') device, COUNT(*) n FROM page_views WHERE ${WIB}>=? GROUP BY device`,
  prune: `DELETE FROM page_views WHERE created_at < datetime('now','-90 days')`,
  verify: `SELECT ${COLS} FROM orders WHERE status='awaiting_verification' ORDER BY updated_at LIMIT 8`,
  expiring: `SELECT ${COLS} FROM orders WHERE status='pending_payment' AND expires_at IS NOT NULL AND expires_at<? ORDER BY expires_at LIMIT 8`,
  ship: `SELECT ${COLS} FROM orders WHERE status IN ('paid','processing') ORDER BY created_at LIMIT 8`,
  shippedLate: `SELECT ${COLS} FROM orders WHERE status='shipped' AND updated_at<datetime('now','-3 days')
        AND (last_followup_at IS NULL OR last_followup_at<datetime('now','-3 days')) ORDER BY updated_at LIMIT 8`,
  lowStock: `SELECT id,name,stock FROM products WHERE is_active=1 AND stock<=3 ORDER BY stock,name LIMIT 8`,
};
