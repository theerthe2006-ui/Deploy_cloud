import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { pool } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { logActivity } from '../utils.js';

const router = Router();
router.use(requireAuth);

const valid = (req, res, next) => {
  const e = validationResult(req);
  if (!e.isEmpty()) return res.status(422).json({ message: e.array()[0].msg });
  next();
};

router.get('/', async (req, res, next) => {
  try {
    const where = ["(?='admin' OR p.owner_id=?)"];
    const args = [req.user.role, req.user.id];
    if (req.query.project_id) {
      const pid = Number.parseInt(req.query.project_id, 10);
      if (Number.isFinite(pid) && pid > 0) {
        where.push('pi.project_id=?');
        args.push(pid);
      }
    }
    const [rows] = await pool.execute(
      `SELECT pi.*, p.name project_name, u.name triggered_by_name
       FROM pipelines pi
       JOIN projects p ON p.id=pi.project_id
       JOIN users u ON u.id=pi.triggered_by
       WHERE ${where.join(' AND ')}
       ORDER BY pi.created_at DESC
       LIMIT 100`,
      args
    );
    res.json({ items: rows });
  } catch (e) {
    next(e);
  }
});

router.post(
  '/',
  body('project_id').isInt({ min: 1 }),
  body('branch_name').optional().trim().isLength({ max: 120 }),
  valid,
  async (req, res, next) => {
    try {
      const [p] = await pool.execute(
        "SELECT id FROM projects WHERE id=? AND (owner_id=? OR ?='admin')",
        [req.body.project_id, req.user.id, req.user.role]
      );
      if (!p.length) return res.status(404).json({ message: 'Project not found or access denied.' });
      const [r] = await pool.execute(
        "INSERT INTO pipelines(project_id,triggered_by,branch_name,commit_hash,image_tag,status,started_at) VALUES(?,?,?,?,?,'running',NOW())",
        [req.body.project_id, req.user.id, req.body.branch_name || 'main', req.body.commit_hash || null, req.body.image_tag || 'latest']
      );
      await logActivity(pool, req.user.id, 'Pipeline started', `Pipeline #${r.insertId} started`);
      const [rows] = await pool.execute('SELECT * FROM pipelines WHERE id=?', [r.insertId]);
      res.status(201).json({ pipeline: rows[0] });
    } catch (e) {
      next(e);
    }
  }
);

router.patch(
  '/:id',
  body('status').isIn(['queued', 'running', 'success', 'failed', 'cancelled']),
  valid,
  async (req, res, next) => {
    try {
      const [r] = await pool.execute(
        `UPDATE pipelines pi
         JOIN projects p ON p.id=pi.project_id
         SET pi.status=?,
             pi.finished_at=IF(? IN ('success','failed','cancelled'),NOW(),NULL),
             pi.duration_seconds=IF(? IN ('success','failed','cancelled'),TIMESTAMPDIFF(SECOND,pi.started_at,NOW()),NULL)
         WHERE pi.id=? AND (p.owner_id=? OR ?='admin')`,
        [req.body.status, req.body.status, req.body.status, req.params.id, req.user.id, req.user.role]
      );
      if (!r.affectedRows) return res.status(404).json({ message: 'Pipeline not found.' });
      await logActivity(pool, req.user.id, 'Pipeline status changed', `Pipeline #${req.params.id}: ${req.body.status}`);
      res.json({ message: 'Pipeline status updated.' });
    } catch (e) {
      next(e);
    }
  }
);

router.delete('/:id', async (req, res, next) => {
  try {
    const [r] = await pool.execute(
      `DELETE pi FROM pipelines pi
       JOIN projects p ON p.id=pi.project_id
       WHERE pi.id=? AND (p.owner_id=? OR ?='admin')`,
      [req.params.id, req.user.id, req.user.role]
    );
    if (!r.affectedRows) return res.status(404).json({ message: 'Pipeline not found.' });
    await logActivity(pool, req.user.id, 'Pipeline deleted', `Deleted pipeline #${req.params.id}`);
    res.json({ message: 'Pipeline deleted.' });
  } catch (e) {
    next(e);
  }
});

export default router;
