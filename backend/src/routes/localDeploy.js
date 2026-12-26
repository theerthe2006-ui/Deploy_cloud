import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import multer from 'multer';
import { pool } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { logActivity } from '../utils.js';
import {
  bindWorkspaceToProject,
  createStagingWorkspace,
  ensureWorkspaceRoots,
  extractZipSafely,
  ingestUploadedFolderFiles,
  listWorkspaceFiles,
  MAX_SINGLE_FILE_BYTES,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_FILES,
  MAX_UPLOAD_MB,
  removeWorkspace,
  resolveInsideRoot,
  resolveWorkspaceAbsPath,
  sanitizeRelativePath,
} from '../services/workspaceService.js';
import {
  detectProjectStructure,
  validateDockerfileContent,
} from '../services/projectDetector.js';
import {
  checkDockerStatus,
  getJob,
  startDockerBuildJob,
  startDockerDeployJob,
} from '../services/dockerService.js';

const router = Router();
router.use(requireAuth);

const valid = (req, res, next) => {
  const e = validationResult(req);
  if (!e.isEmpty()) return res.status(422).json({ message: e.array()[0].msg, errors: e.array() });
  next();
};

const { tmpDir } = await ensureWorkspaceRoots();

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, tmpDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').slice(0, 12);
      cb(null, `${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: MAX_UPLOAD_FILES,
  },
});

async function cleanupTempFiles(files) {
  if (!Array.isArray(files)) return;
  for (const f of files) {
    if (f?.path) {
      await fs.rm(f.path, { force: true }).catch(() => {});
    }
  }
}

router.get('/docker-status', async (_req, res) => {
  const status = await checkDockerStatus();
  res.json({
    ...status,
    maxUploadMb: MAX_UPLOAD_MB,
    maxSingleFileMb: Math.round(MAX_SINGLE_FILE_BYTES / (1024 * 1024)),
    maxFiles: MAX_UPLOAD_FILES,
  });
});

router.post('/upload-zip', upload.single('archive'), async (req, res, next) => {
  const uploadedFile = req.file;
  if (!uploadedFile) {
    return res.status(400).json({ message: 'Please select a .zip archive to upload.' });
  }

  const ext = path.extname(uploadedFile.originalname || '').toLowerCase();
  if (ext !== '.zip') {
    await cleanupTempFiles([uploadedFile]);
    return res.status(400).json({ message: 'Only .zip archives are supported for archive upload.' });
  }

  let staging = null;
  try {
    staging = await createStagingWorkspace(req.user.id);
    const stats = await extractZipSafely(uploadedFile.path, staging.workspaceAbsPath);
    const detection = await detectProjectStructure(staging.workspaceAbsPath);
    const projectNameGuess = path
      .basename(uploadedFile.originalname || 'local-project', '.zip')
      .replace(/[^A-Za-z0-9 _-]+/g, '-')
      .slice(0, 100);

    await logActivity(
      pool,
      req.user.id,
      'Local ZIP uploaded',
      `Uploaded ${uploadedFile.originalname} (${stats.fileCount} files)`
    );

    res.status(201).json({
      uploadId: staging.uploadId,
      sourceType: 'local_zip',
      projectNameGuess,
      fileCount: stats.fileCount,
      totalBytes: stats.totalBytes,
      excludedFiltered: stats.excludedFiltered,
      filesPreview: stats.files.slice(0, 100),
      detection,
    });
  } catch (err) {
    if (staging?.workspaceRelPath) {
      await removeWorkspace(staging.workspaceRelPath);
    }
    if (err.message?.includes('Path traversal') || err.message?.includes('Symbolic links')) {
      return res.status(400).json({ message: err.message });
    }
    if (err.message?.includes('exceeds') || err.message?.includes('no valid project files')) {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  } finally {
    await cleanupTempFiles([uploadedFile]);
  }
});

router.post('/upload-folder', upload.array('files', MAX_UPLOAD_FILES), async (req, res, next) => {
  const files = req.files || [];
  if (!files.length) {
    return res.status(400).json({ message: 'No project folder files were received.' });
  }

  let relativePaths = [];
  if (req.body.relativePaths) {
    try {
      const parsed = JSON.parse(req.body.relativePaths);
      if (Array.isArray(parsed)) relativePaths = parsed;
    } catch {
      await cleanupTempFiles(files);
      return res.status(400).json({ message: 'Invalid relativePaths metadata.' });
    }
  }

  let staging = null;
  try {
    staging = await createStagingWorkspace(req.user.id);
    const stats = await ingestUploadedFolderFiles(
      files,
      relativePaths,
      staging.workspaceAbsPath
    );
    const detection = await detectProjectStructure(staging.workspaceAbsPath);

    const firstRel = String(relativePaths[0] || files[0]?.originalname || 'local-project').replace(
      /\\/g,
      '/'
    );
    const topFolder = firstRel.includes('/') ? firstRel.split('/')[0] : 'local-project';
    const projectNameGuess = topFolder.replace(/[^A-Za-z0-9 _-]+/g, '-').slice(0, 100);

    await logActivity(
      pool,
      req.user.id,
      'Local folder uploaded',
      `Uploaded folder "${projectNameGuess}" (${stats.fileCount} files)`
    );

    res.status(201).json({
      uploadId: staging.uploadId,
      sourceType: 'local_folder',
      projectNameGuess,
      fileCount: stats.fileCount,
      totalBytes: stats.totalBytes,
      excludedFiltered: stats.excludedFiltered,
      filesPreview: stats.files.slice(0, 100),
      detection,
    });
  } catch (err) {
    if (staging?.workspaceRelPath) {
      await removeWorkspace(staging.workspaceRelPath);
    }
    if (
      err.message?.includes('Path traversal') ||
      err.message?.includes('exceeds') ||
      err.message?.includes('No valid project files') ||
      err.message?.includes('Illegal characters')
    ) {
      return res.status(400).json({ message: err.message });
    }
    next(err);
  } finally {
    await cleanupTempFiles(files);
  }
});

router.post(
  '/projects',
  body('uploadId')
    .trim()
    .matches(/^[a-f0-9]{16}$/)
    .withMessage('Invalid uploadId.'),
  body('name')
    .trim()
    .isLength({ min: 3, max: 140 })
    .withMessage('Project name must be between 3 and 140 characters.'),
  body('sourceType').isIn(['local_folder', 'local_zip']),
  body('environment').optional().isIn(['development', 'staging', 'production']),
  body('buildContext').optional().trim().isLength({ min: 1, max: 255 }),
  body('dockerfilePath').optional().trim().isLength({ min: 1, max: 255 }),
  body('buildCommand').optional({ values: 'falsy' }).trim().isLength({ max: 255 }),
  body('appPort').optional().isInt({ min: 1, max: 65535 }),
  body('detectedFramework').optional().trim().isLength({ max: 80 }),
  body('description').optional({ values: 'falsy' }).isString().isLength({ max: 4000 }),
  valid,
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const {
        uploadId,
        name,
        sourceType,
        environment = 'development',
        buildContext = '.',
        dockerfilePath = 'Dockerfile',
        buildCommand = '',
        appPort = 3000,
        detectedFramework = 'custom',
        description = '',
        dockerfileContent = null,
        writeDockerfile = false,
        fileCount = 0,
        totalBytes = 0,
        envVars = [],
      } = req.body;

      const cleanContext = buildContext === '.' ? '.' : sanitizeRelativePath(buildContext);
      const cleanDockerfile = sanitizeRelativePath(dockerfilePath);

      const stagingRelPath = `user_${Number(req.user.id)}/staging_${uploadId}`;
      const stagingAbs = resolveWorkspaceAbsPath(stagingRelPath);
      try {
        await fs.access(stagingAbs);
      } catch {
        return res.status(404).json({
          message: 'Uploaded workspace not found or expired. Please upload the project again.',
        });
      }

      if (writeDockerfile && dockerfileContent !== null) {
        const validation = validateDockerfileContent(dockerfileContent);
        if (!validation.valid) {
          return res.status(422).json({ message: validation.reason });
        }
        const dfAbs = resolveInsideRoot(stagingAbs, cleanDockerfile);
        await fs.mkdir(path.dirname(dfAbs), { recursive: true });
        await fs.writeFile(dfAbs, dockerfileContent, 'utf8');
      }

      const trimmedName = name.trim();
      await conn.beginTransaction();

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

      const [ins] = await conn.execute(
        `INSERT INTO projects
         (owner_id, name, repository_url, description, environment, status,
          source_type, detected_framework, build_context, dockerfile_path,
          build_command, app_port, source_file_count, source_size_bytes)
         VALUES (?, ?, NULL, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          req.user.id,
          trimmedName,
          description?.trim() || `Local ${sourceType === 'local_zip' ? 'ZIP' : 'folder'} deployment (${detectedFramework})`,
          environment,
          sourceType,
          detectedFramework,
          cleanContext,
          cleanDockerfile,
          buildCommand?.trim() || null,
          Number(appPort) || 3000,
          Number(fileCount) || 0,
          Number(totalBytes) || 0,
        ]
      );
      const projectId = ins.insertId;

      const bound = await bindWorkspaceToProject(req.user.id, stagingRelPath, projectId);
      await conn.execute('UPDATE projects SET workspace_rel_path=? WHERE id=?', [
        bound.workspaceRelPath,
        projectId,
      ]);

      if (Array.isArray(envVars)) {
        for (const item of envVars) {
          const key = String(item?.var_key || '').trim().toUpperCase();
          if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
          const val = String(item?.var_value ?? '').slice(0, 2000);
          await conn.execute(
            `INSERT INTO project_env_vars (project_id, environment, var_key, var_value, is_masked, updated_by)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE var_value=VALUES(var_value), updated_by=VALUES(updated_by)`,
            [projectId, environment, key, val, item?.is_masked ? 1 : 0, req.user.id]
          );
        }
      }

      await logActivity(
        conn,
        req.user.id,
        'Local project created',
        `Created local project "${trimmedName}" (${detectedFramework})`
      );

      const [rows] = await conn.execute(
        'SELECT p.*, u.name owner_name FROM projects p JOIN users u ON u.id=p.owner_id WHERE p.id=?',
        [projectId]
      );
      await conn.commit();
      res.status(201).json({ project: rows[0] });
    } catch (err) {
      await conn.rollback();
      next(err);
    } finally {
      conn.release();
    }
  }
);

router.post(
  '/projects/:id/build',
  body('buildContext').optional().trim().isLength({ min: 1, max: 255 }),
  body('dockerfilePath').optional().trim().isLength({ min: 1, max: 255 }),
  body('appPort').optional().isInt({ min: 1, max: 65535 }),
  valid,
  async (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id) || id < 1) {
        return res.status(400).json({ message: 'Invalid project ID.' });
      }
      const [rows] = await pool.execute(
        "SELECT * FROM projects WHERE id=? AND (owner_id=? OR ?='admin')",
        [id, req.user.id, req.user.role]
      );
      if (!rows.length) return res.status(404).json({ message: 'Project not found.' });
      const project = rows[0];

      if (!project.workspace_rel_path) {
        return res.status(400).json({
          message: 'This project does not have a local uploaded workspace.',
        });
      }

      const workspaceAbs = resolveWorkspaceAbsPath(project.workspace_rel_path);
      const buildContext =
        req.body.buildContext === '.'
          ? '.'
          : req.body.buildContext
          ? sanitizeRelativePath(req.body.buildContext)
          : project.build_context || '.';
      const dockerfilePath = req.body.dockerfilePath
        ? sanitizeRelativePath(req.body.dockerfilePath)
        : project.dockerfile_path || 'Dockerfile';
      const appPort = Number(req.body.appPort || project.app_port || 3000);

      await pool.execute(
        'UPDATE projects SET build_context=?, dockerfile_path=?, app_port=? WHERE id=?',
        [buildContext, dockerfilePath, appPort, id]
      );

      const slug = project.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32) || `proj-${id}`;
      const imageTag = `deployflow-${slug}:v${Date.now().toString().slice(-6)}`;

      const [pipeIns] = await pool.execute(
        `INSERT INTO pipelines (project_id, triggered_by, branch_name, image_tag, status, started_at)
         VALUES (?, ?, 'local', ?, 'running', NOW())`,
        [id, req.user.id, imageTag]
      );

      const job = await startDockerBuildJob({
        projectId: id,
        pipelineId: pipeIns.insertId,
        userId: req.user.id,
        workspaceAbs,
        buildContext,
        dockerfilePath,
        dockerfileContent: req.body.dockerfileContent ?? null,
        writeDockerfile: Boolean(req.body.writeDockerfile),
        imageTag,
      });

      res.status(202).json({
        jobId: job.id,
        pipelineId: pipeIns.insertId,
        imageTag,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/projects/:id/deploy',
  body('imageTag').trim().isLength({ min: 1, max: 160 }),
  body('appPort').optional().isInt({ min: 1, max: 65535 }),
  body('hostPort').optional({ values: 'falsy' }).isInt({ min: 1024, max: 65535 }),
  body('pipelineId').optional({ values: 'falsy' }).isInt({ min: 1 }),
  valid,
  async (req, res, next) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id) || id < 1) {
        return res.status(400).json({ message: 'Invalid project ID.' });
      }
      const [rows] = await pool.execute(
        "SELECT * FROM projects WHERE id=? AND (owner_id=? OR ?='admin')",
        [id, req.user.id, req.user.role]
      );
      if (!rows.length) return res.status(404).json({ message: 'Project not found.' });
      const project = rows[0];

      const environment = req.body.environment || project.environment || 'development';
      const appPort = Number(req.body.appPort || project.app_port || 3000);
      const preferredHostPort = req.body.hostPort ? Number(req.body.hostPort) : null;
      const imageTag = req.body.imageTag.trim();
      const pipelineId = req.body.pipelineId ? Number(req.body.pipelineId) : null;

      const [envRows] = await pool.execute(
        'SELECT var_key, var_value FROM project_env_vars WHERE project_id=? AND environment=?',
        [id, environment]
      );

      const [depIns] = await pool.execute(
        `INSERT INTO deployments (project_id, pipeline_id, deployed_by, environment, image_tag, status, app_port, notes)
         VALUES (?, ?, ?, ?, ?, 'deploying', ?, ?)`,
        [
          id,
          pipelineId,
          req.user.id,
          environment,
          imageTag,
          appPort,
          `Local Docker deployment (${project.detected_framework || 'container'})`,
        ]
      );

      const workspaceAbs = project.workspace_rel_path
        ? resolveWorkspaceAbsPath(project.workspace_rel_path)
        : null;

      const job = await startDockerDeployJob({
        projectId: id,
        deploymentId: depIns.insertId,
        userId: req.user.id,
        imageTag,
        appPort,
        preferredHostPort,
        envVars: envRows,
        memoryLimit: req.body.memoryLimit || '512m',
        cpuLimit: req.body.cpuLimit || '1',
        workspaceAbs,
        composeFile: req.body.composeFile || null,
        useCompose: Boolean(req.body.useCompose),
      });

      res.status(202).json({
        jobId: job.id,
        deploymentId: depIns.insertId,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/jobs/:jobId', (req, res) => {
  const job = getJob(req.params.jobId, req.user.id, req.user.role);
  if (!job) {
    return res.status(404).json({ message: 'Build/deployment job not found.' });
  }
  const since = Math.max(0, Number.parseInt(req.query.since || '0', 10) || 0);
  res.json({
    id: job.id,
    type: job.type,
    status: job.status,
    logs: job.logs.slice(since),
    totalLogs: job.logs.length,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    result: job.result,
    error: job.error,
  });
});

router.get('/projects/:id/files', async (req, res, next) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id < 1) {
      return res.status(400).json({ message: 'Invalid project ID.' });
    }
    const [rows] = await pool.execute(
      "SELECT id, workspace_rel_path, dockerfile_path FROM projects WHERE id=? AND (owner_id=? OR ?='admin')",
      [id, req.user.id, req.user.role]
    );
    if (!rows.length) return res.status(404).json({ message: 'Project not found.' });
    const project = rows[0];
    if (!project.workspace_rel_path) {
      return res.json({ hasLocalWorkspace: false, files: [], dockerfileContent: null });
    }
    const workspaceAbs = resolveWorkspaceAbsPath(project.workspace_rel_path);
    const files = await listWorkspaceFiles(workspaceAbs, 300);
    let dockerfileContent = null;
    try {
      const dfAbs = resolveInsideRoot(workspaceAbs, project.dockerfile_path || 'Dockerfile');
      dockerfileContent = await fs.readFile(dfAbs, 'utf8');
    } catch {
      dockerfileContent = null;
    }
    res.json({
      hasLocalWorkspace: true,
      files,
      dockerfileContent,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
