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
      `SELECT COUNT(*) total, SUM(status='active') active, SUM(status='paused') paused
       FROM projects${isAdmin ? '' : ' WHERE owner_id=?'}`,
      args
    );
    const [pipelines] = await pool.execute(
      `SELECT COUNT(*) total, SUM(pi.status='success') successful, SUM(pi.status='failed') failed, SUM(pi.status IN ('queued','running')) running
       FROM pipelines pi
       JOIN projects p ON p.id = pi.project_id${isAdmin ? '' : ' WHERE p.owner_id=?'}`,
      args
    );
    const [deployments] = await pool.execute(
      `SELECT COUNT(*) total, SUM(d.status='healthy') healthy, SUM(d.status='failed') failed
       FROM deployments d
       JOIN projects p ON p.id = d.project_id${isAdmin ? '' : ' WHERE p.owner_id=?'}`,
      args
    );
    const [recent] = await pool.execute(
      `SELECT action, details, created_at
       FROM activity_logs
       WHERE user_id=?
       ORDER BY created_at DESC
       LIMIT 6`,
      [req.user.id]
    );

    res.json({
      projects: projects[0],
      pipelines: pipelines[0],
      deployments: deployments[0],
      recentActivity: recent,
    });
  } catch (e) {
    next(e);
  }
});

router.get('/activity', async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, action, details, created_at FROM activity_logs WHERE user_id=? ORDER BY created_at DESC LIMIT 50',
      [req.user.id]
    );
    res.json({ items: rows });
  } catch (e) {
    next(e);
  }
});

export default router;
