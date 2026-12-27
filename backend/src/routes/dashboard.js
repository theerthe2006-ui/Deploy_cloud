import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/stats', async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const args = isAdmin ? [] : [req.user.id];

    const [projects] = await pool.execute(
      `SELECT COUNT(*) total,
              COALESCE(SUM(status='active'), 0) active,
              COALESCE(SUM(status='paused'), 0) paused
       FROM projects${isAdmin ? '' : ' WHERE owner_id=?'}`,
      args
    );
    const [pipelines] = await pool.execute(
      `SELECT COUNT(*) total,
              COALESCE(SUM(pi.status='success'), 0) successful,
              COALESCE(SUM(pi.status='failed'), 0) failed,
              COALESCE(SUM(pi.status IN ('queued','running')), 0) running
       FROM pipelines pi
       JOIN projects p ON p.id = pi.project_id${isAdmin ? '' : ' WHERE p.owner_id=?'}`,
      args
    );
    const [deployments] = await pool.execute(
      `SELECT COUNT(*) total,
              COALESCE(SUM(d.status='healthy'), 0) healthy,
              COALESCE(SUM(d.status='failed'), 0) failed
       FROM deployments d
       JOIN projects p ON p.id = d.project_id${isAdmin ? '' : ' WHERE p.owner_id=?'}`,
      args
    );
    const [recent] = await pool.execute(
      `SELECT a.action, a.details, a.created_at, u.name user_name
       FROM activity_logs a
       LEFT JOIN users u ON u.id = a.user_id
       ${isAdmin ? '' : 'WHERE a.user_id=?'}
       ORDER BY a.created_at DESC
       LIMIT 8`,
      isAdmin ? [] : [req.user.id]
    );

    res.json({
      projects: projects[0],
      pipelines: pipelines[0],
      deployments: deployments[0],
      recentActivity: recent,
      workspace: 'Local Workspace',
      environment: process.env.NODE_ENV || 'development',
    });
  } catch (e) {
    next(e);
  }
});

router.get('/activity', async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'admin';
    const [rows] = await pool.execute(
      `SELECT id, action, details, created_at
       FROM activity_logs
       ${isAdmin ? '' : 'WHERE user_id=?'}
       ORDER BY created_at DESC
       LIMIT 50`,
      isAdmin ? [] : [req.user.id]
    );
    res.json({ items: rows });
  } catch (e) {
    next(e);
  }
});

export default router;
