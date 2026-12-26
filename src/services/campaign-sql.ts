// A campaign is live when: switched on, inside its dates (Jakarta, inclusive), and has the content its mode needs.
export const CSQL = {
  live: `SELECT * FROM campaigns WHERE is_active=1 AND (starts_at IS NULL OR starts_at<=?1) AND (ends_at IS NULL OR ends_at>=?1)
    AND ((mode='text' AND COALESCE(title,'')<>'') OR (mode='image' AND COALESCE(image_url,'')<>'')) ORDER BY priority DESC, id DESC LIMIT 6`,
  list: `SELECT * FROM campaigns ORDER BY is_active DESC, priority DESC, id DESC LIMIT 200`,
};
