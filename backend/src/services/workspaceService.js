import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import AdmZip from 'adm-zip';

const DEFAULT_WORKSPACES_ROOT = path.resolve(process.cwd(), 'workspaces');
export const WORKSPACES_ROOT = path.resolve(
  process.env.WORKSPACES_ROOT || DEFAULT_WORKSPACES_ROOT
);

export const MAX_UPLOAD_MB = Math.max(1, Number(process.env.MAX_UPLOAD_SIZE_MB || 100));
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
export const MAX_SINGLE_FILE_BYTES =
  Math.max(1, Number(process.env.MAX_SINGLE_FILE_MB || 25)) * 1024 * 1024;
export const MAX_UPLOAD_FILES = Math.max(10, Number(process.env.MAX_UPLOAD_FILES || 5000));

const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.git',
  '.svn',
  '.hg',
  '.next',
  '.nuxt',
  '__pycache__',
  '.venv',
  'venv',
  'env',
  'target',
  '.gradle',
  '.idea',
  '.vscode',
  '.cache',
  'coverage',
  '.pytest_cache',
  'dist',
  'build',
]);

const EXCLUDED_FILES = new Set(['.ds_store', 'thumbs.db', 'desktop.ini']);

/**
 * Ensures the workspaces root and temp directory exist.
 */
export async function ensureWorkspaceRoots() {
  await fs.mkdir(WORKSPACES_ROOT, { recursive: true });
  const tmpDir = path.join(WORKSPACES_ROOT, '_tmp');
  await fs.mkdir(tmpDir, { recursive: true });
  return { root: WORKSPACES_ROOT, tmpDir };
}

/**
 * Validates and normalizes a relative archive/folder path.
 * Rejects traversal, absolute paths, drive letters, and null bytes.
 */
export function sanitizeRelativePath(rawPath) {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    throw new Error('Empty file path encountered.');
  }
  if (rawPath.includes('\0')) {
    throw new Error('Invalid null byte in file path.');
  }

  const slashNormalized = rawPath.replace(/\\/g, '/').trim();
  if (slashNormalized.startsWith('/') || /^[A-Za-z]:/.test(slashNormalized)) {
    throw new Error(`Absolute paths are not allowed: ${rawPath}`);
  }

  const segments = slashNormalized.split('/').filter((s) => s.length > 0 && s !== '.');
  if (segments.length === 0) {
    throw new Error(`Invalid file path: ${rawPath}`);
  }

  for (const seg of segments) {
    if (seg === '..') {
      throw new Error(`Path traversal detected in entry: ${rawPath}`);
    }
    if (/[<>:"|?*]/.test(seg)) {
      throw new Error(`Illegal characters in file path: ${rawPath}`);
    }
  }

  return segments.join('/');
}

/**
 * Returns true if the relative path should be excluded (e.g. node_modules, .git).
 */
export function shouldExcludeRelativePath(relPath) {
  const parts = relPath.split('/');
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (EXCLUDED_DIRS.has(parts[i].toLowerCase())) {
      return true;
    }
  }
  const fileName = parts[parts.length - 1].toLowerCase();
  if (EXCLUDED_FILES.has(fileName)) return true;
  if (fileName.endsWith('.pyc') || fileName.endsWith('.pyo')) return true;
  return false;
}

/**
 * Strips a common single top-level directory wrapper if all paths share it.
 * Example: ["my-app/package.json", "my-app/src/App.jsx"] -> ["package.json", "src/App.jsx"]
 */
function detectCommonRootPrefix(relPaths) {
  if (relPaths.length === 0) return '';
  const firstSlash = relPaths[0].indexOf('/');
  if (firstSlash <= 0) return '';
  const candidate = relPaths[0].slice(0, firstSlash + 1);
  const allMatch = relPaths.every((p) => p.startsWith(candidate));
  return allMatch ? candidate : '';
}

/**
 * Resolves a path strictly inside targetRoot, throwing if it escapes.
 */
export function resolveInsideRoot(targetRoot, relPath) {
  const rootResolved = path.resolve(targetRoot);
  const target = path.resolve(rootResolved, relPath);
  if (target !== rootResolved && !target.startsWith(rootResolved + path.sep)) {
    throw new Error(`Security violation: path escapes workspace (${relPath})`);
  }
  return target;
}

/**
 * Resolves a stored workspaceRelPath (e.g. "user_1/project_4") to an absolute path
 * strictly within WORKSPACES_ROOT.
 */
export function resolveWorkspaceAbsPath(workspaceRelPath) {
  if (!workspaceRelPath || typeof workspaceRelPath !== 'string') {
    throw new Error('Workspace path is missing.');
  }
  const cleanRel = sanitizeRelativePath(workspaceRelPath);
  return resolveInsideRoot(WORKSPACES_ROOT, cleanRel);
}

/**
 * Creates a staging workspace directory for an authenticated user.
 */
export async function createStagingWorkspace(userId) {
  await ensureWorkspaceRoots();
  const uploadId = crypto.randomBytes(8).toString('hex');
  const workspaceRelPath = `user_${Number(userId)}/staging_${uploadId}`;
  const workspaceAbsPath = resolveWorkspaceAbsPath(workspaceRelPath);
  await fs.mkdir(workspaceAbsPath, { recursive: true });
  return { uploadId, workspaceRelPath, workspaceAbsPath };
}

/**
 * Moves or promotes a staging workspace to a permanent project workspace.
 */
export async function bindWorkspaceToProject(userId, stagingRelPath, projectId) {
  const stagingAbs = resolveWorkspaceAbsPath(stagingRelPath);
  const targetRelPath = `user_${Number(userId)}/project_${Number(projectId)}`;
  const targetAbs = resolveWorkspaceAbsPath(targetRelPath);

  await fs.mkdir(path.dirname(targetAbs), { recursive: true });
  await fs.rm(targetAbs, { recursive: true, force: true });
  await fs.rename(stagingAbs, targetAbs);

  return { workspaceRelPath: targetRelPath, workspaceAbsPath: targetAbs };
}

/**
 * Deletes a workspace directory safely.
 */
export async function removeWorkspace(workspaceRelPath) {
  if (!workspaceRelPath) return;
  try {
    const abs = resolveWorkspaceAbsPath(workspaceRelPath);
    await fs.rm(abs, { recursive: true, force: true });
  } catch {
    // Ignore invalid/already-deleted paths during cleanup
  }
}

/**
 * Safely extracts an uploaded ZIP archive into targetWorkspaceAbs.
 * Never executes uploaded code; rejects traversal, symlinks, and oversized payloads.
 */
export async function extractZipSafely(zipFilePath, targetWorkspaceAbs) {
  const zip = new AdmZip(zipFilePath);
  const entries = zip.getEntries();

  const validFiles = [];
  let totalBytes = 0;

  for (const entry of entries) {
    // Reject symlinks (POSIX mode 0120000 in upper 16 bits of external attr)
    const unixMode = (entry.header.attr >>> 16) & 0o170000;
    if (unixMode === 0o120000) {
      throw new Error(`Symbolic links are not permitted in uploaded archives (${entry.entryName}).`);
    }

    if (entry.isDirectory) {
      // Still validate directory entry name against traversal
      sanitizeRelativePath(entry.entryName.replace(/\/+$/, '') || '.');
      continue;
    }

    const cleanRel = sanitizeRelativePath(entry.entryName);
    if (shouldExcludeRelativePath(cleanRel)) {
      continue;
    }

    const uncompressedSize = Number(entry.header.size || 0);
    if (uncompressedSize > MAX_SINGLE_FILE_BYTES) {
      throw new Error(
        `File "${cleanRel}" exceeds the ${Math.round(MAX_SINGLE_FILE_BYTES / (1024 * 1024))} MB single-file limit.`
      );
    }

    totalBytes += uncompressedSize;
    if (totalBytes > MAX_UPLOAD_BYTES) {
      throw new Error(`Extracted archive exceeds maximum allowed workspace size (${MAX_UPLOAD_MB} MB).`);
    }

    validFiles.push({ entry, cleanRel, size: uncompressedSize });
    if (validFiles.length > MAX_UPLOAD_FILES) {
      throw new Error(`Archive contains more than the maximum ${MAX_UPLOAD_FILES} allowed files.`);
    }
  }

  if (validFiles.length === 0) {
    throw new Error('The uploaded ZIP archive contains no valid project files after filtering.');
  }

  const prefix = detectCommonRootPrefix(validFiles.map((f) => f.cleanRel));
  const writtenFiles = [];
  let actualTotalBytes = 0;

  for (const item of validFiles) {
    const finalRel = prefix ? item.cleanRel.slice(prefix.length) : item.cleanRel;
    if (!finalRel) continue;

    const destPath = resolveInsideRoot(targetWorkspaceAbs, finalRel);
    await fs.mkdir(path.dirname(destPath), { recursive: true });
    const data = item.entry.getData();
    if (data.length > MAX_SINGLE_FILE_BYTES) {
      throw new Error(`File "${finalRel}" exceeds maximum single-file size.`);
    }
    actualTotalBytes += data.length;
    if (actualTotalBytes > MAX_UPLOAD_BYTES) {
      throw new Error(`Extracted archive exceeds maximum allowed workspace size (${MAX_UPLOAD_MB} MB).`);
    }
    await fs.writeFile(destPath, data);
    writtenFiles.push(finalRel);
  }

  return {
    fileCount: writtenFiles.length,
    totalBytes: actualTotalBytes,
    excludedFiltered: entries.length - validFiles.length,
    files: writtenFiles,
  };
}

/**
 * Safely copies multer-uploaded folder files (with relativePaths) into targetWorkspaceAbs.
 */
export async function ingestUploadedFolderFiles(uploadedFiles, relativePaths, targetWorkspaceAbs) {
  if (!Array.isArray(uploadedFiles) || uploadedFiles.length === 0) {
    throw new Error('No files were uploaded.');
  }

  const candidates = [];
  let totalBytes = 0;

  for (let i = 0; i < uploadedFiles.length; i += 1) {
    const file = uploadedFiles[i];
    const rawRel =
      Array.isArray(relativePaths) && relativePaths[i]
        ? relativePaths[i]
        : file.originalname;
    const cleanRel = sanitizeRelativePath(rawRel);

    if (shouldExcludeRelativePath(cleanRel)) {
      continue;
    }

    if (file.size > MAX_SINGLE_FILE_BYTES) {
      throw new Error(
        `File "${cleanRel}" exceeds the ${Math.round(MAX_SINGLE_FILE_BYTES / (1024 * 1024))} MB single-file limit.`
      );
    }

    totalBytes += file.size;
    if (totalBytes > MAX_UPLOAD_BYTES) {
      throw new Error(`Uploaded folder exceeds maximum allowed workspace size (${MAX_UPLOAD_MB} MB).`);
    }

    candidates.push({ file, cleanRel });
    if (candidates.length > MAX_UPLOAD_FILES) {
      throw new Error(`Uploaded folder exceeds the maximum ${MAX_UPLOAD_FILES} allowed files.`);
    }
  }

  if (candidates.length === 0) {
    throw new Error('No valid project files remain after excluding build caches and dependencies.');
  }

  const prefix = detectCommonRootPrefix(candidates.map((c) => c.cleanRel));
  const writtenFiles = [];

  for (const item of candidates) {
    const finalRel = prefix ? item.cleanRel.slice(prefix.length) : item.cleanRel;
    if (!finalRel) continue;

    const destPath = resolveInsideRoot(targetWorkspaceAbs, finalRel);
    await fs.mkdir(path.dirname(destPath), { recursive: true });
    await fs.copyFile(item.file.path, destPath);
    writtenFiles.push(finalRel);
  }

  return {
    fileCount: writtenFiles.length,
    totalBytes,
    excludedFiltered: uploadedFiles.length - candidates.length,
    files: writtenFiles,
  };
}

/**
 * Lists relative file paths inside a workspace up to a safe cap for UI inspection.
 */
export async function listWorkspaceFiles(workspaceAbs, maxFiles = 500) {
  const results = [];

  async function walk(currentAbs, relBase) {
    if (results.length >= maxFiles) return;
    const entries = await fs.readdir(currentAbs, { withFileTypes: true });
    for (const entry of entries) {
      if (results.length >= maxFiles) break;
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!EXCLUDED_DIRS.has(entry.name.toLowerCase())) {
          await walk(path.join(currentAbs, entry.name), rel);
        }
      } else if (entry.isFile()) {
        results.push(rel);
      }
    }
  }

  await walk(workspaceAbs, '');
  return results.sort();
}
