import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { pool } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { pageParams, logActivity } from '../utils.js';
import { removeWorkspace } from '../services/workspaceService.js';

const router = Router();
router.use(requireAuth);

const valid = (req, res, next) => {
  const e = validationResult(req);
  if (!e.isEmpty()) return res.status(422).json({ message: e.array()[0].msg, errors: e.array() });
  next();
};

const ENV_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

const isOptionalHttpUrl = (value) => {
  if (value === undefined || value === null || String(value).trim() === '') return true;
  try {
    const parsed = new URL(String(value).trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

router.get('/', async (req, res, next) => {
  try {
    const { page, limit, offset } = pageParams(req.query);
    const q = `%${String(req.query.search || '').slice(0, 100)}%`;
    const status = req.query.status || '';
    const environment = req.query.environment || '';
    const where = [
      "(p.name LIKE ? OR COALESCE(p.description,'') LIKE ? OR COALESCE(p.repository_url,'') LIKE ?)",
    ];
    const args = [q, q, q];

    if (['active', 'paused', 'archived'].includes(status)) {
      where.push('p.status=?');
      args.push(status);
    }
    if (['development', 'staging', 'production'].includes(environment)) {
      where.push('p.environment=?');
      args.push(environment);
    }
    if (req.user.role !== 'admin') {
      where.push('p.owner_id=?');
      args.push(req.user.id);
    }

    const clause = where.join(' AND ');
    const [count] = await pool.execute(`SELECT COUNT(*) total FROM projects p WHERE ${clause}`, args);
    const sort = ['name', 'created_at', 'status', 'environment'].includes(req.query.sort)
      ? req.query.sort
      : 'created_at';
    const direction = req.query.order === 'asc' ? 'ASC' : 'DESC';
    const [rows] = await pool.execute(
      `SELECT p.*, u.name owner_name
       FROM projects p
       JOIN users u ON u.id=p.owner_id
       WHERE ${clause}
       ORDER BY p.${sort} ${direction}
       LIMIT ? OFFSET ?`,
      [...args, limit, offset]
    );
    res.json({
      items: rows,
      pagination: {
        page,
        limit,
        total: count[0].total,
        pages: Math.max(1, Math.ceil(count[0].total / limit)),
      },
    });
  } catch (e) {
    next(e);
  }
});

router.post(
  '/',
  body('name')
    .trim()
    .isLength({ min: 3, max: 140 })
    .withMessage('Project name must be between 3 and 140 characters.'),
  body('repository_url')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 500 })
    .withMessage('Repository URL must be 500 characters or fewer.')
    .custom(isOptionalHttpUrl)
    .withMessage('Repository URL must start with http:// or https://.'),
  body('description')
    .optional({ values: 'falsy' })
    .isString()
    .isLength({ max: 4000 })
    .withMessage('Description must be 4000 characters or fewer.'),
  body('environment')
    .optional()
    .isIn(['development', 'staging', 'production'])
    .withMessage('Environment must be development, staging, or production.'),
  body('status')
    .optional()
    .isIn(['active', 'paused', 'archived'])
    .withMessage('Status must be active, paused, or archived.'),
  valid,
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const {
        name,
        repository_url,
        description,
        environment = 'development',
        status = 'active',
      } = req.body;
      const trimmedName = name.trim();
      const repoUrl = repository_url ? repository_url.trim() : null;
      const desc = description ? description.trim() : null;

      await conn.beginTransaction();

      // Prevent duplicate project names for the same owner (case-insensitive)
      const [dup] = await conn.execute(
        'SELECT id FROM projects WHERE owner_id=? AND LOWER(name)=LOWER(?) LIMIT 1',
        [req.user.id, trimmedName]
      );
      if (dup.length > 0) {
        await conn.rollback();
        return res.status(409).json({
          message: `A project named "${trimmedName}" already exists in your workspace.`,
        });
      }

      const [r] = await conn.execute(
        'INSERT INTO projects(owner_id,name,repository_url,description,environment,status) VALUES(?,?,?,?,?,?)',
        [req.user.id, trimmedName, repoUrl, desc, environment, status]
      );
      await logActivity(conn, req.user.id, 'Project created', `Created project ${trimmedName}`);
      const [rows] = await conn.execute(
        'SELECT p.*, u.name owner_name FROM projects p JOIN users u ON u.id=p.owner_id WHERE p.id=?',
        [r.insertId]
      );

      await conn.commit();
      res.status(201).json({ project: rows[0] });
    } catch (e) {
      await conn.rollback();
      next(e);
    } finally {
      conn.release();
    }
  }
);

router.get('/:id', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id < 1) {
      return res.status(400).json({ message: 'Invalid project ID.' });
    }
    const [rows] = await pool.execute(
      `SELECT p.*, u.name owner_name, u.email owner_email
       FROM projects p
       JOIN users u ON u.id=p.owner_id
       WHERE p.id=? AND (p.owner_id=? OR ?='admin')`,
      [id, req.user.id, req.user.role]
    );
    if (!rows.length) return res.status(404).json({ message: 'Project not found.' });
    res.json({ project: rows[0] });
  } catch (e) {
    next(e);
  }
});

router.put(
  '/:id',
  body('name')
    .optional()
    .trim()
    .isLength({ min: 3, max: 140 })
    .withMessage('Project name must be between 3 and 140 characters.'),
  body('repository_url')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 500 })
    .withMessage('Repository URL must be 500 characters or fewer.')
    .custom(isOptionalHttpUrl)
    .withMessage('Repository URL must start with http:// or https://.'),
  body('description')
    .optional({ values: 'falsy' })
    .isString()
    .isLength({ max: 4000 }),
  body('environment').optional().isIn(['development', 'staging', 'production']),
  body('status').optional().isIn(['active', 'paused', 'archived']),
  valid,
  async (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id) || id < 1) {
        return res.status(400).json({ message: 'Invalid project ID.' });
      }

      // Check ownership and existence first
      const [existingRows] = await pool.execute(
        "SELECT id, owner_id, name FROM projects WHERE id=? AND (owner_id=? OR ?='admin')",
        [id, req.user.id, req.user.role]
      );
      if (!existingRows.length) return res.status(404).json({ message: 'Project not found.' });
      const existing = existingRows[0];

      // Prevent renaming to a duplicate name owned by the same user
      if (req.body.name !== undefined) {
        const trimmedName = req.body.name.trim();
        const [dup] = await pool.execute(
          'SELECT id FROM projects WHERE owner_id=? AND LOWER(name)=LOWER(?) AND id<>? LIMIT 1',
          [existing.owner_id, trimmedName, id]
        );
        if (dup.length > 0) {
          return res.status(409).json({
            message: `Another project named "${trimmedName}" already exists.`,
          });
        }
      }

      const fields = ['name', 'repository_url', 'description', 'environment', 'status'];
      const nullable = new Set(['repository_url', 'description']);
      const sets = [];
      const vals = [];
      for (const f of fields) {
        if (req.body[f] !== undefined) {
          const val = typeof req.body[f] === 'string' ? req.body[f].trim() : req.body[f];
          sets.push(`${f}=?`);
          vals.push(nullable.has(f) ? val || null : val);
        }
      }
      if (!sets.length) return res.status(400).json({ message: 'No valid fields supplied.' });
      vals.push(id);
      let owner = '';
      if (req.user.role !== 'admin') {
        owner = ' AND owner_id=?';
        vals.push(req.user.id);
      }
      await pool.execute(`UPDATE projects SET ${sets.join(',')} WHERE id=?${owner}`, vals);
      await logActivity(pool, req.user.id, 'Project updated', `Updated project #${id}`);
      const [rows] = await pool.execute(
        'SELECT p.*, u.name owner_name FROM projects p JOIN users u ON u.id=p.owner_id WHERE p.id=?',
        [id]
      );
      res.json({ project: rows[0] });
    } catch (e) {
      next(e);
    }
  }
);

router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id < 1) {
      return res.status(400).json({ message: 'Invalid project ID.' });
    }
    const [existing] = await pool.execute(
      `SELECT id, workspace_rel_path FROM projects WHERE id=?${req.user.role === 'admin' ? '' : ' AND owner_id=?'}`,
      req.user.role === 'admin' ? [id] : [id, req.user.id]
    );
    if (!existing.length) return res.status(404).json({ message: 'Project not found.' });

    const [r] = await pool.execute(
      `DELETE FROM projects WHERE id=?${req.user.role === 'admin' ? '' : ' AND owner_id=?'}`,
      req.user.role === 'admin' ? [id] : [id, req.user.id]
    );
    if (!r.affectedRows) return res.status(404).json({ message: 'Project not found.' });

    if (existing[0].workspace_rel_path) {
      await removeWorkspace(existing[0].workspace_rel_path);
    }

    await logActivity(pool, req.user.id, 'Project deleted', `Deleted project #${id}`);
    res.json({ message: 'Project deleted.' });
  } catch (e) {
    next(e);
  }
});

// Project Environment Variables (non-secret configuration records in MySQL)
router.get('/:id/env', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id < 1) return res.status(400).json({ message: 'Invalid project ID.' });
    const [proj] = await pool.execute(
      "SELECT id FROM projects WHERE id=? AND (owner_id=? OR ?='admin')",
      [id, req.user.id, req.user.role]
    );
    if (!proj.length) return res.status(404).json({ message: 'Project not found.' });

    const [rows] = await pool.execute(
      `SELECT ev.*, u.name updated_by_name
       FROM project_env_vars ev
       LEFT JOIN users u ON u.id = ev.updated_by
       WHERE ev.project_id=?
       ORDER BY ev.environment ASC, ev.var_key ASC`,
      [id]
    );
    res.json({ items: rows });
  } catch (e) {
    next(e);
  }
});

router.post(
  '/:id/env',
  body('var_key')
    .trim()
    .matches(ENV_KEY_PATTERN)
    .withMessage('Key must contain only letters, numbers, and underscores, and start with a letter or underscore.'),
  body('var_value').isString().isLength({ max: 2000 }),
  body('environment').optional().isIn(['development', 'staging', 'production']),
  body('is_masked').optional().isBoolean(),
  body('description').optional().isString().isLength({ max: 255 }),
  valid,
  async (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id) || id < 1) return res.status(400).json({ message: 'Invalid project ID.' });
      const [proj] = await pool.execute(
        "SELECT id, name FROM projects WHERE id=? AND (owner_id=? OR ?='admin')",
        [id, req.user.id, req.user.role]
      );
      if (!proj.length) return res.status(404).json({ message: 'Project not found.' });

      const env = req.body.environment || 'development';
      const key = req.body.var_key.trim().toUpperCase();
      const val = req.body.var_value ?? '';
      const masked = req.body.is_masked ? 1 : 0;
      const desc = req.body.description?.trim() || null;

      const [r] = await pool.execute(
        `INSERT INTO project_env_vars (project_id, environment, var_key, var_value, is_masked, description, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, env, key, val, masked, desc, req.user.id]
      );
      await logActivity(pool, req.user.id, 'Env variable added', `Added ${key} (${env}) to ${proj[0].name}`);
      const [rows] = await pool.execute('SELECT * FROM project_env_vars WHERE id=?', [r.insertId]);
      res.status(201).json({ envVar: rows[0] });
    } catch (e) {
      if (e?.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          message: 'A variable with this key already exists for the selected environment.',
        });
      }
      next(e);
    }
  }
);

router.put(
  '/:id/env/:envId',
  body('var_value').optional().isString().isLength({ max: 2000 }),
  body('is_masked').optional().isBoolean(),
  body('description').optional().isString().isLength({ max: 255 }),
  valid,
  async (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      const envId = Number.parseInt(req.params.envId, 10);
      if (!Number.isFinite(id) || !Number.isFinite(envId)) {
        return res.status(400).json({ message: 'Invalid ID.' });
      }
      const [r] = await pool.execute(
        `UPDATE project_env_vars ev
         JOIN projects p ON p.id = ev.project_id
         SET ev.var_value = COALESCE(?, ev.var_value),
             ev.is_masked = COALESCE(?, ev.is_masked),
             ev.description = COALESCE(?, ev.description),
             ev.updated_by = ?
         WHERE ev.id = ? AND ev.project_id = ? AND (p.owner_id = ? OR ? = 'admin')`,
        [
          req.body.var_value ?? null,
          req.body.is_masked === undefined ? null : req.body.is_masked ? 1 : 0,
          req.body.description === undefined ? null : req.body.description.trim() || null,
          req.user.id,
          envId,
          id,
          req.user.id,
          req.user.role,
        ]
      );
      if (!r.affectedRows) return res.status(404).json({ message: 'Environment variable not found.' });
      await logActivity(pool, req.user.id, 'Env variable updated', `Updated env var #${envId} on project #${id}`);
      const [rows] = await pool.execute('SELECT * FROM project_env_vars WHERE id=?', [envId]);
      res.json({ envVar: rows[0] });
    } catch (e) {
      next(e);
    }
  }
);

router.delete('/:id/env/:envId', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    const envId = Number.parseInt(req.params.envId, 10);
    const [r] = await pool.execute(
      `DELETE ev FROM project_env_vars ev
       JOIN projects p ON p.id = ev.project_id
       WHERE ev.id = ? AND ev.project_id = ? AND (p.owner_id = ? OR ? = 'admin')`,
      [envId, id, req.user.id, req.user.role]
    );
    if (!r.affectedRows) return res.status(404).json({ message: 'Environment variable not found.' });
    await logActivity(pool, req.user.id, 'Env variable deleted', `Deleted env var #${envId} on project #${id}`);
    res.json({ message: 'Environment variable deleted.' });
  } catch (e) {
    next(e);
  }
});

export default router;
