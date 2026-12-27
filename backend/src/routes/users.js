import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { body, validationResult } from 'express-validator';
import { pool } from '../config/db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { logActivity } from '../utils.js';

const router = Router();
router.use(requireAuth);

const valid = (req, res, next) => {
  const e = validationResult(req);
  if (!e.isEmpty()) return res.status(422).json({ message: e.array()[0].msg });
  next();
};

// Admin-only: list all workspace users and roles
router.get('/', requireRole('admin'), async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT u.id, u.name, u.email, u.role, u.created_at, u.updated_at,
              (SELECT COUNT(*) FROM projects p WHERE p.owner_id = u.id) AS project_count
       FROM users u
       ORDER BY u.created_at DESC`
    );
    res.json({ items: rows });
  } catch (e) {
    next(e);
  }
});

// Admin-only: update a user's role (prevent removing own admin role)
router.patch(
  '/:id/role',
  requireRole('admin'),
  body('role').isIn(['admin', 'developer']).withMessage('Role must be admin or developer.'),
  valid,
  async (req, res, next) => {
    try {
      const targetId = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(targetId) || targetId < 1) {
        return res.status(400).json({ message: 'Invalid user ID.' });
      }
      if (targetId === req.user.id && req.body.role !== 'admin') {
        return res.status(400).json({ message: 'You cannot demote your own administrator account.' });
      }
      const [r] = await pool.execute('UPDATE users SET role=? WHERE id=?', [req.body.role, targetId]);
      if (!r.affectedRows) return res.status(404).json({ message: 'User not found.' });
      await logActivity(pool, req.user.id, 'User role updated', `User #${targetId} role set to ${req.body.role}`);
      const [rows] = await pool.execute('SELECT id, name, email, role, created_at FROM users WHERE id=?', [targetId]);
      res.json({ user: rows[0], message: 'User role updated.' });
    } catch (e) {
      next(e);
    }
  }
);

router.put(
  '/profile',
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2–100 characters.'),
  valid,
  async (req, res, next) => {
    try {
      await pool.execute('UPDATE users SET name=? WHERE id=?', [req.body.name, req.user.id]);
      await logActivity(pool, req.user.id, 'Profile updated', 'Updated display name');
      res.json({ message: 'Profile updated.', name: req.body.name });
    } catch (e) {
      next(e);
    }
  }
);

router.put(
  '/password',
  body('currentPassword').notEmpty(),
  body('newPassword').isLength({ min: 8 }).withMessage('Password must contain at least 8 characters.'),
  valid,
  async (req, res, next) => {
    try {
      const [rows] = await pool.execute('SELECT password_hash FROM users WHERE id=?', [req.user.id]);
      if (!rows.length || !(await bcrypt.compare(req.body.currentPassword, rows[0].password_hash))) {
        return res.status(400).json({ message: 'Current password is incorrect.' });
      }
      await pool.execute('UPDATE users SET password_hash=? WHERE id=?', [
        await bcrypt.hash(req.body.newPassword, 12),
        req.user.id,
      ]);
      await logActivity(pool, req.user.id, 'Password changed', 'Account password changed');
      res.json({ message: 'Password changed. Sign in again if needed.' });
    } catch (e) {
      next(e);
    }
  }
);

export default router;
