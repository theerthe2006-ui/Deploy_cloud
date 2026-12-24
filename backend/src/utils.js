export function pageParams(query) {
  const page = Math.max(1, Number.parseInt(query.page || '1', 10) || 1);
  const limit = Math.min(50, Math.max(5, Number.parseInt(query.limit || '10', 10) || 10));
  return { page, limit, offset: (page - 1) * limit };
}
export async function logActivity(db, userId, action, details) {
  await db.execute('INSERT INTO activity_logs (user_id, action, details) VALUES (?,?,?)', [userId, action, details]);
}
