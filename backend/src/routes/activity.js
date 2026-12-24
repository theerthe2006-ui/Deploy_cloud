import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
const router = Router();
router.use(requireAuth);
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, action, details, created_at FROM activity_logs WHERE user_id=? ORDER BY created_at DESC LIMIT 50',
      [req.user.id]
    );
    res.json({ items: rows });
  } catch (error) { next(error); }
});
export default router;
