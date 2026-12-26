import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

// List environment variables across all projects the user can access
router.get('/', async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const [rows] = await pool.execute(
      `SELECT ev.*, p.name project_name, u.name updated_by_name
       FROM project_env_vars ev
       JOIN projects p ON p.id = ev.project_id
       LEFT JOIN users u ON u.id = ev.updated_by
       ${isAdmin ? '' : 'WHERE p.owner_id=?'}
       ORDER BY p.name ASC, ev.environment ASC, ev.var_key ASC
       LIMIT 300`,
      isAdmin ? [] : [req.user.id]
    );
    res.json({ items: rows });
  } catch (e) {
    next(e);
  }
});

export default router;
