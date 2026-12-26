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
        where.push('d.project_id=?');
        args.push(pid);
      }
    }
    const [rows] = await pool.execute(
      `SELECT d.*, p.name project_name, u.name deployed_by_name
       FROM deployments d
       JOIN projects p ON p.id=d.project_id
       JOIN users u ON u.id=d.deployed_by
       WHERE ${where.join(' AND ')}
       ORDER BY d.created_at DESC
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
  body('environment').isIn(['development', 'staging', 'production']),
  body('image_tag').trim().isLength({ min: 1, max: 160 }),
  valid,
  async (req, res, next) => {
    try {
      const [p] = await pool.execute(
        "SELECT id FROM projects WHERE id=? AND (owner_id=? OR ?='admin')",
        [req.body.project_id, req.user.id, req.user.role]
      );
      if (!p.length) return res.status(404).json({ message: 'Project not found or access denied.' });
      const [r] = await pool.execute(
        "INSERT INTO deployments(project_id,pipeline_id,deployed_by,environment,image_tag,status,endpoint_url,notes) VALUES(?,?,?,?,?,'pending',?,?)",
        [
          req.body.project_id,
          req.body.pipeline_id || null,
          req.user.id,
          req.body.environment,
          req.body.image_tag,
          req.body.endpoint_url || null,
          req.body.notes || null,
        ]
      );
      await logActivity(pool, req.user.id, 'Deployment created', `Deployment #${r.insertId} queued`);
      const [rows] = await pool.execute('SELECT * FROM deployments WHERE id=?', [r.insertId]);
      res.status(201).json({ deployment: rows[0] });
    } catch (e) {
      next(e);
    }
  }
);

router.patch(
  '/:id',
  body('status').isIn(['pending', 'deploying', 'healthy', 'failed', 'rolled_back']),
  valid,
  async (req, res, next) => {
    try {
      const [r] = await pool.execute(
        `UPDATE deployments d
         JOIN projects p ON p.id=d.project_id
         SET d.status=?, d.deployed_at=IF(?='healthy',NOW(),d.deployed_at)
         WHERE d.id=? AND (p.owner_id=? OR ?='admin')`,
        [req.body.status, req.body.status, req.params.id, req.user.id, req.user.role]
      );
      if (!r.affectedRows) return res.status(404).json({ message: 'Deployment not found.' });
      await logActivity(pool, req.user.id, 'Deployment status changed', `Deployment #${req.params.id}: ${req.body.status}`);
      res.json({ message: 'Deployment status updated.' });
    } catch (e) {
      next(e);
    }
  }
);

router.delete('/:id', async (req, res, next) => {
  try {
    const [r] = await pool.execute(
      `DELETE d FROM deployments d
       JOIN projects p ON p.id=d.project_id
       WHERE d.id=? AND (p.owner_id=? OR ?='admin')`,
      [req.params.id, req.user.id, req.user.role]
    );
    if (!r.affectedRows) return res.status(404).json({ message: 'Deployment not found.' });
    await logActivity(pool, req.user.id, 'Deployment deleted', `Deleted deployment #${req.params.id}`);
    res.json({ message: 'Deployment deleted.' });
  } catch (e) {
    next(e);
  }
});

export default router;
