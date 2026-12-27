import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const wantOwnOnly = req.query.scope === 'mine';
    const limit = Math.min(200, Math.max(10, Number.parseInt(req.query.limit || '100', 10) || 100));

    let rows;
    if (isAdmin && !wantOwnOnly) {
      [rows] = await pool.execute(
        `SELECT a.id, a.user_id, a.action, a.details, a.created_at, u.name user_name, u.email user_email, u.role user_role
         FROM activity_logs a
         LEFT JOIN users u ON u.id = a.user_id
         ORDER BY a.created_at DESC
         LIMIT ?`,
        [limit]
      );
    } else {
      [rows] = await pool.execute(
        `SELECT a.id, a.user_id, a.action, a.details, a.created_at, u.name user_name, u.email user_email, u.role user_role
         FROM activity_logs a
         LEFT JOIN users u ON u.id = a.user_id
         WHERE a.user_id=?
         ORDER BY a.created_at DESC
         LIMIT ?`,
        [req.user.id, limit]
      );
    }
    res.json({ items: rows, scope: isAdmin && !wantOwnOnly ? 'all' : 'mine' });
  } catch (error) {
    next(error);
  }
});

export default router;
