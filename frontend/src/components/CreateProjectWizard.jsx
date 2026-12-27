import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Container,
  Cpu,
  ExternalLink,
  FileArchive,
  FileCode2,
  FolderUp,
  GitBranch,
  Github,
  Layers3,
  LoaderCircle,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Terminal,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import api, { messageOf } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Modal, Notice, Status } from './UI';

const WIZARD_STEPS = [
  { num: 1, label: 'Select Source' },
  { num: 2, label: 'Upload Project' },
  { num: 3, label: 'Detect Framework' },
  { num: 4, label: 'Configure Docker' },
  { num: 5, label: 'Build Image' },
  { num: 6, label: 'Deploy' },
  { num: 7, label: 'Summary' },
];

const CLIENT_EXCLUDED_SEGMENTS = new Set([
  'node_modules',
  '.git',
  '.next',
  '.nuxt',
  'dist',
  'build',
  '__pycache__',
  '.venv',
  'venv',
  'target',
  '.idea',
  '.vscode',
]);

function shouldSkipClientFile(relPath) {
  const parts = String(relPath || '').replace(/\\/g, '/').split('/');
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (CLIENT_EXCLUDED_SEGMENTS.has(parts[i].toLowerCase())) return true;
  }
  const base = parts[parts.length - 1]?.toLowerCase() || '';
  return base === '.ds_store' || base === 'thumbs.db';
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export default function CreateProjectWizard({ onClose, onCreated }) {
  const toast = useToast();
  const folderInputRef = useRef(null);
  const zipInputRef = useRef(null);
  const logEndRef = useRef(null);

  const [step, setStep] = useState(1);
  const [sourceChoice, setSourceChoice] = useState('local'); // 'local' | 'github' | 'git'

  // GitHub / Git repository form (Options B & C)
  const [gitForm, setGitForm] = useState({
    name: '',
    repository_url: '',
    description: '',
    environment: 'development',
    status: 'active',
  });
  const [gitSaving, setGitSaving] = useState(false);
  const [gitError, setGitError] = useState('');

  // Docker engine preflight
  const [dockerStatus, setDockerStatus] = useState(null);

  // Step 2: Upload state
  const [uploadMethod, setUploadMethod] = useState('folder'); // 'folder' | 'zip'
  const [selectedName, setSelectedName] = useState('');
  const [selectedFileCount, setSelectedFileCount] = useState(0);
  const [skippedFileCount, setSkippedFileCount] = useState(0);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState('idle'); // idle | uploading | validating | uploaded | error
  const [validationStatus, setValidationStatus] = useState('pending'); // pending | valid | invalid
  const [uploadError, setUploadError] = useState('');
  const [uploadResult, setUploadResult] = useState(null);

  // Step 4: Docker config
  const [config, setConfig] = useState({
    name: '',
    description: '',
    environment: 'development',
    buildContext: '.',
    dockerfilePath: 'Dockerfile',
    buildCommand: '',
    appPort: 3000,
    hostPort: '',
    memoryLimit: '512m',
    cpuLimit: '1',
    dockerfileContent: '',
    writeDockerfile: true,
    useCompose: false,
  });
  const [envVars, setEnvVars] = useState([]);
  const [newEnvKey, setNewEnvKey] = useState('');
  const [newEnvVal, setNewEnvVal] = useState('');
  const [savingProject, setSavingProject] = useState(false);
  const [configError, setConfigError] = useState('');

  // Created project & build/deploy job state (Steps 5–7)
  const [createdProject, setCreatedProject] = useState(null);
  const [buildJob, setBuildJob] = useState({
    jobId: null,
    pipelineId: null,
    imageTag: '',
    status: 'idle',
    logs: [],
    error: '',
  });
  const [deployJob, setDeployJob] = useState({
    jobId: null,
    deploymentId: null,
    status: 'idle',
    logs: [],
    result: null,
    error: '',
  });

  useEffect(() => {
    api
      .get('/local-deploy/docker-status')
      .then((res) => setDockerStatus(res.data))
      .catch(() => setDockerStatus({ available: false, error: 'Unable to query Docker status.' }));
  }, []);

  useEffect(() => {
    if (logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [buildJob.logs.length, deployJob.logs.length]);

  async function handleGitSubmit(e) {
    e.preventDefault();
    setGitError('');
    const name = gitForm.name.trim();
    const repo = gitForm.repository_url.trim();
    if (name.length < 3) {
      setGitError('Project name must be at least 3 characters.');
      return;
    }
    if (!repo || !/^https?:\/\//i.test(repo)) {
      setGitError('Enter a valid repository URL starting with https:// or http://.');
      return;
    }
    setGitSaving(true);
    try {
      await api.post('/projects', {
        name,
        repository_url: repo,
        description: gitForm.description.trim(),
        environment: gitForm.environment,
        status: gitForm.status,
      });
      toast.success(`Project "${name}" created.`);
      onCreated?.();
      onClose();
    } catch (err) {
      setGitError(messageOf(err));
    } finally {
      setGitSaving(false);
    }
  }

  async function handleFolderSelect(e) {
    const rawFiles = Array.from(e.target.files || []);
    if (!rawFiles.length) return;

    const firstRel = rawFiles[0].webkitRelativePath || rawFiles[0].name;
    const folderName = firstRel.includes('/') ? firstRel.split('/')[0] : 'local-project';

    const kept = [];
    const relPaths = [];
    let skipped = 0;

    for (const file of rawFiles) {
      const rel = file.webkitRelativePath || file.name;
      if (shouldSkipClientFile(rel)) {
        skipped += 1;
        continue;
      }
      kept.push(file);
      relPaths.push(rel);
    }

    setSelectedName(folderName);
    setSelectedFileCount(kept.length);
    setSkippedFileCount(skipped);
    setUploadError('');
    setUploadProgress(0);

    if (kept.length === 0) {
      setUploadStatus('error');
      setValidationStatus('invalid');
      setUploadError('No valid source files remained after excluding node_modules/.git/build caches.');
      return;
    }

    const formData = new FormData();
    for (const file of kept) {
      formData.append('files', file);
    }
    formData.append('relativePaths', JSON.stringify(relPaths));

    setUploadStatus('uploading');
    setValidationStatus('pending');
    try {
      const { data } = await api.post('/local-deploy/upload-folder', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
            setUploadProgress(pct);
            if (pct >= 99) setUploadStatus('validating');
          }
        },
      });
      setUploadProgress(100);
      setUploadStatus('uploaded');
      setValidationStatus('valid');
      applyUploadDetection(data);
    } catch (err) {
      setUploadStatus('error');
      setValidationStatus('invalid');
      setUploadError(messageOf(err));
    }
  }

  async function handleZipSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedName(file.name);
    setSelectedFileCount(1);
    setSkippedFileCount(0);
    setUploadError('');
    setUploadProgress(0);

    if (!file.name.toLowerCase().endsWith('.zip')) {
      setUploadStatus('error');
      setValidationStatus('invalid');
      setUploadError('Please select a valid .zip archive file.');
      return;
    }

    const formData = new FormData();
    formData.append('archive', file);

    setUploadStatus('uploading');
    setValidationStatus('pending');
    try {
      const { data } = await api.post('/local-deploy/upload-zip', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
            setUploadProgress(pct);
            if (pct >= 99) setUploadStatus('validating');
          }
        },
      });
      setUploadProgress(100);
      setUploadStatus('uploaded');
      setValidationStatus('valid');
      setSelectedFileCount(data.fileCount || 1);
      setSkippedFileCount(data.excludedFiltered || 0);
      applyUploadDetection(data);
    } catch (err) {
      setUploadStatus('error');
      setValidationStatus('invalid');
      setUploadError(messageOf(err));
    }
  }

  function applyUploadDetection(data) {
    setUploadResult(data);
    const det = data.detection || {};
    setConfig((prev) => ({
      ...prev,
      name: data.projectNameGuess || prev.name || 'local-app',
      buildContext: det.buildContext || '.',
      dockerfilePath: det.dockerfilePath || 'Dockerfile',
      buildCommand: det.buildCommand || '',
      appPort: det.appPort || 3000,
      dockerfileContent: det.dockerfileContent || '',
      writeDockerfile: !det.hasExistingDockerfile,
      useCompose: det.framework === 'docker-compose' && Boolean(det.composeFile),
    }));
  }

  function addEnvRow() {
    const key = newEnvKey.trim().toUpperCase();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      setConfigError('Env key must start with a letter or underscore (A-Z, 0-9, _).');
      return;
    }
    setConfigError('');
    setEnvVars((prev) => [
      ...prev.filter((item) => item.var_key !== key),
      { var_key: key, var_value: newEnvVal, is_masked: false },
    ]);
    setNewEnvKey('');
    setNewEnvVal('');
  }

  async function pollJobUntilDone(jobId, onUpdate) {
    let since = 0;
    let done = false;
    while (!done) {
      const { data } = await api.get(`/local-deploy/jobs/${jobId}`, { params: { since } });
      if (data.logs?.length) {
        since = data.totalLogs;
      }
      onUpdate(data);
      if (data.status !== 'running') {
        done = true;
        return data;
      }
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, 900));
    }
    return null;
  }

  async function handleSaveAndBuild() {
    setConfigError('');
    const trimmedName = config.name.trim();
    if (trimmedName.length < 3) {
      setConfigError('Project name must be at least 3 characters.');
      return;
    }
    if (!uploadResult?.uploadId) {
      setConfigError('Please upload a project folder or ZIP archive first.');
      return;
    }

    setSavingProject(true);
    try {
      let project = createdProject;
      if (!project) {
        const { data } = await api.post('/local-deploy/projects', {
          uploadId: uploadResult.uploadId,
          name: trimmedName,
          sourceType: uploadResult.sourceType,
          environment: config.environment,
          buildContext: config.buildContext.trim() || '.',
          dockerfilePath: config.dockerfilePath.trim() || 'Dockerfile',
          buildCommand: config.buildCommand.trim(),
          appPort: Number(config.appPort) || 3000,
          detectedFramework: uploadResult.detection?.framework || 'custom',
          description: config.description.trim(),
          dockerfileContent: config.dockerfileContent,
          writeDockerfile: config.writeDockerfile,
          fileCount: uploadResult.fileCount,
          totalBytes: uploadResult.totalBytes,
          envVars,
        });
        project = data.project;
        setCreatedProject(project);
        onCreated?.();
      }

      setStep(5);
      setBuildJob({
        jobId: null,
        pipelineId: null,
        imageTag: '',
        status: 'running',
        logs: [{ ts: new Date().toISOString(), stream: 'stdout', line: 'Starting Docker image build…' }],
        error: '',
      });

      const { data: buildStart } = await api.post(`/local-deploy/projects/${project.id}/build`, {
        buildContext: config.buildContext.trim() || '.',
        dockerfilePath: config.dockerfilePath.trim() || 'Dockerfile',
        dockerfileContent: config.dockerfileContent,
        writeDockerfile: config.writeDockerfile,
        appPort: Number(config.appPort) || 3000,
      });

      setBuildJob((prev) => ({
        ...prev,
        jobId: buildStart.jobId,
        pipelineId: buildStart.pipelineId,
        imageTag: buildStart.imageTag,
      }));

      const finalBuild = await pollJobUntilDone(buildStart.jobId, (jobData) => {
        setBuildJob((prev) => ({
          ...prev,
          status: jobData.status,
          logs: jobData.logs?.length ? [...prev.logs, ...jobData.logs] : prev.logs,
          error: jobData.error || '',
        }));
      });

      if (finalBuild?.status === 'success') {
        await runDeployStep(project.id, buildStart.imageTag, buildStart.pipelineId);
      }
    } catch (err) {
      const msg = messageOf(err);
      setConfigError(msg);
      setBuildJob((prev) => ({ ...prev, status: 'failed', error: msg }));
    } finally {
      setSavingProject(false);
    }
  }

  async function runDeployStep(projectId, imageTag, pipelineId) {
    setStep(6);
    setDeployJob({
      jobId: null,
      deploymentId: null,
      status: 'running',
      logs: [{ ts: new Date().toISOString(), stream: 'stdout', line: 'Creating and starting Docker container…' }],
      result: null,
      error: '',
    });

    try {
      const { data: depStart } = await api.post(`/local-deploy/projects/${projectId}/deploy`, {
        imageTag,
        pipelineId,
        environment: config.environment,
        appPort: Number(config.appPort) || 3000,
        hostPort: config.hostPort ? Number(config.hostPort) : undefined,
        memoryLimit: config.memoryLimit,
        cpuLimit: config.cpuLimit,
        composeFile: uploadResult?.detection?.composeFile || undefined,
        useCompose: config.useCompose,
      });

      setDeployJob((prev) => ({
        ...prev,
        jobId: depStart.jobId,
        deploymentId: depStart.deploymentId,
      }));

      const finalDeploy = await pollJobUntilDone(depStart.jobId, (jobData) => {
        setDeployJob((prev) => ({
          ...prev,
          status: jobData.status,
          logs: jobData.logs?.length ? [...prev.logs, ...jobData.logs] : prev.logs,
          result: jobData.result || prev.result,
          error: jobData.error || '',
        }));
      });

      onCreated?.();
      if (finalDeploy?.status === 'healthy') {
        setStep(7);
        toast.success('Container deployed and passed health check!');
      }
    } catch (err) {
      setDeployJob((prev) => ({
        ...prev,
        status: 'failed',
        error: messageOf(err),
      }));
    }
  }

  const modalTitle =
    sourceChoice === 'local'
      ? 'Create Project — Local Docker Deployment'
      : sourceChoice === 'github'
      ? 'Connect GitHub Repository'
      : 'Clone Git Repository';

  return (
    <Modal title={modalTitle} onClose={onClose} size="xl">
      {sourceChoice === 'local' && (
        <div className="wizard-stepper" aria-label="Deployment workflow steps">
          {WIZARD_STEPS.map((s) => {
            const state =
              step > s.num ? 'done' : step === s.num ? 'active' : 'pending';
            return (
              <div key={s.num} className={`wizard-step ${state}`}>
                <span className="wizard-step-num">
                  {state === 'done' ? <CheckCircle2 size={14} /> : s.num}
                </span>
                <span className="wizard-step-label">{s.label}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* STEP 1: SELECT SOURCE */}
      {step === 1 && (
        <div className="wizard-body">
          <div className="wizard-intro">
            <h3>Select Project Source</h3>
            <p>Choose how you want to bring your application into DeployFlow.</p>
          </div>

          <div className="source-grid">
            <button
              type="button"
              className={`source-card ${sourceChoice === 'local' ? 'selected' : ''}`}
              onClick={() => setSourceChoice('local')}
            >
              <div className="source-card-badge">Recommended</div>
              <div className="source-card-icon">
                <FolderUp size={24} />
              </div>
              <h4>Upload Local Project</h4>
              <p>
                Select a project folder from your Windows computer or upload a .zip archive to
                detect, build, and deploy with Docker.
              </p>
            </button>

            <button
              type="button"
              className={`source-card ${sourceChoice === 'github' ? 'selected' : ''}`}
              onClick={() => setSourceChoice('github')}
            >
              <div className="source-card-icon">
                <Github size={24} />
              </div>
              <h4>Connect GitHub Repository</h4>
              <p>
                Link an existing GitHub repository to track pipelines, builds, and environment
                releases.
              </p>
            </button>

            <button
              type="button"
              className={`source-card ${sourceChoice === 'git' ? 'selected' : ''}`}
              onClick={() => setSourceChoice('git')}
            >
              <div className="source-card-icon">
                <GitBranch size={24} />
              </div>
              <h4>Clone Git Repository</h4>
              <p>
                Register any external Git repository URL (GitLab, Bitbucket, self-hosted) in your
                catalog.
              </p>
            </button>
          </div>

          {sourceChoice === 'local' ? (
            <div className="wizard-footer">
              <button type="button" className="secondary-btn" onClick={onClose}>
                Cancel
              </button>
              <button type="button" className="primary-btn" onClick={() => setStep(2)}>
                <span>Continue to Upload</span>
                <ArrowRight size={15} />
              </button>
            </div>
          ) : (
            <form className="form-grid" onSubmit={handleGitSubmit} style={{ marginTop: 18 }}>
              {gitError && (
                <div className="span-2">
                  <Notice type="error">{gitError}</Notice>
                </div>
              )}
              <div className="field span-2">
                <label htmlFor="git-proj-name">Project name</label>
                <input
                  id="git-proj-name"
                  value={gitForm.name}
                  onChange={(e) => setGitForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Customer Portal API"
                  required
                />
              </div>
              <div className="field span-2">
                <label htmlFor="git-proj-url">
                  {sourceChoice === 'github' ? 'GitHub Repository URL' : 'Git Clone URL'}
                </label>
                <input
                  id="git-proj-url"
                  type="url"
                  value={gitForm.repository_url}
                  onChange={(e) => setGitForm((p) => ({ ...p, repository_url: e.target.value }))}
                  placeholder={
                    sourceChoice === 'github'
                      ? 'https://github.com/organization/repository'
                      : 'https://git.company.com/team/service.git'
                  }
                  required
                />
              </div>
              <div className="field span-2">
                <label htmlFor="git-proj-desc">Description (optional)</label>
                <textarea
                  id="git-proj-desc"
                  rows={2}
                  value={gitForm.description}
                  onChange={(e) => setGitForm((p) => ({ ...p, description: e.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="git-proj-env">Environment</label>
                <select
                  id="git-proj-env"
                  value={gitForm.environment}
                  onChange={(e) => setGitForm((p) => ({ ...p, environment: e.target.value }))}
                >
                  <option value="development">Development</option>
                  <option value="staging">Staging</option>
                  <option value="production">Production</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="git-proj-status">Status</label>
                <select
                  id="git-proj-status"
                  value={gitForm.status}
                  onChange={(e) => setGitForm((p) => ({ ...p, status: e.target.value }))}
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div className="form-actions span-2">
                <button type="button" className="secondary-btn" onClick={onClose}>
                  Cancel
                </button>
                <button type="submit" className="primary-btn" disabled={gitSaving}>
                  {gitSaving && <LoaderCircle size={15} className="spin" />}
                  <span>{gitSaving ? 'Creating…' : 'Create Project'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* STEP 2: UPLOAD PROJECT */}
      {step === 2 && (
        <div className="wizard-body">
          {dockerStatus && !dockerStatus.available && (
            <Notice type="warning">
              <strong>Docker Engine not detected on backend host:</strong> {dockerStatus.error}. You
              can still upload, validate, and detect your project, and configure Dockerfiles, but
              building/running containers requires Docker Desktop running on the host.
            </Notice>
          )}

          <div className="upload-method-tabs">
            <button
              type="button"
              className={`upload-tab ${uploadMethod === 'folder' ? 'active' : ''}`}
              onClick={() => setUploadMethod('folder')}
            >
              <FolderUp size={16} />
              <span>Select Project Folder</span>
            </button>
            <button
              type="button"
              className={`upload-tab ${uploadMethod === 'zip' ? 'active' : ''}`}
              onClick={() => setUploadMethod('zip')}
            >
              <FileArchive size={16} />
              <span>Upload ZIP Archive</span>
            </button>
          </div>

          <input
            ref={folderInputRef}
            type="file"
            webkitdirectory=""
            directory=""
            multiple
            style={{ display: 'none' }}
            onChange={handleFolderSelect}
          />
          <input
            ref={zipInputRef}
            type="file"
            accept=".zip"
            style={{ display: 'none' }}
            onChange={handleZipSelect}
          />

          <div
            className="upload-dropzone"
            onClick={() =>
              uploadMethod === 'folder'
                ? folderInputRef.current?.click()
                : zipInputRef.current?.click()
            }
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                uploadMethod === 'folder'
                  ? folderInputRef.current?.click()
                  : zipInputRef.current?.click();
              }
            }}
          >
            <UploadCloud size={34} className="upload-icon" />
            <h4>
              {uploadMethod === 'folder'
                ? 'Click to select a local project folder'
                : 'Click to select a .zip project archive'}
            </h4>
            <p>
              {uploadMethod === 'folder'
                ? 'Uses browser directory picker (webkitdirectory). Excludes node_modules, .git, dist, and caches automatically.'
                : `Accepts .zip archives up to ${dockerStatus?.maxUploadMb || 100} MB. Path traversal & symlinks are blocked.`}
            </p>
          </div>

          {(selectedName || uploadStatus !== 'idle') && (
            <div className="upload-status-card">
              <div className="upload-meta-grid">
                <div>
                  <span className="meta-label">Selected Project</span>
                  <strong>{selectedName || '—'}</strong>
                </div>
                <div>
                  <span className="meta-label">File Count</span>
                  <strong>
                    {selectedFileCount} files
                    {skippedFileCount > 0 ? ` (${skippedFileCount} excluded)` : ''}
                  </strong>
                </div>
                <div>
                  <span className="meta-label">Upload Status</span>
                  <Status value={uploadStatus === 'uploaded' ? 'success' : uploadStatus === 'error' ? 'failed' : uploadStatus} />
                </div>
                <div>
                  <span className="meta-label">Validation Status</span>
                  <Status
                    value={
                      validationStatus === 'valid'
                        ? 'healthy'
                        : validationStatus === 'invalid'
                        ? 'failed'
                        : 'pending'
                    }
                  />
                </div>
              </div>

              <div className="progress-track" aria-label="Upload progress">
                <div className="progress-fill" style={{ width: `${uploadProgress}%` }} />
              </div>
              <div className="progress-caption">
                <span>{uploadProgress}% uploaded</span>
                {uploadResult && <span>{formatBytes(uploadResult.totalBytes)} stored in workspace</span>}
              </div>
            </div>
          )}

          {uploadError && <Notice type="error">{uploadError}</Notice>}

          <div className="wizard-footer">
            <button type="button" className="secondary-btn" onClick={() => setStep(1)}>
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>
            <button
              type="button"
              className="primary-btn"
              disabled={!uploadResult || uploadStatus !== 'uploaded'}
              onClick={() => setStep(3)}
            >
              <span>Inspect Detected Framework</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: DETECT FRAMEWORK */}
      {step === 3 && uploadResult && (
        <div className="wizard-body">
          <div className="detection-banner">
            <div className="detection-icon">
              <Cpu size={22} />
            </div>
            <div>
              <div className="eyebrow">AUTOMATIC PROJECT DETECTION</div>
              <h3>{uploadResult.detection?.label || 'Custom Project'}</h3>
              <p>
                {uploadResult.detection?.hasExistingDockerfile
                  ? `Existing Dockerfile found at "${uploadResult.detection.dockerfilePath}" and validated.`
                  : 'No Dockerfile found. A production Dockerfile has been generated for review.'}
              </p>
            </div>
          </div>

          <div className="detection-grid">
            <div className="detail-card">
              <h4>Detected Configuration Files</h4>
              {uploadResult.detection?.detectedFiles?.length ? (
                <div className="chip-list">
                  {uploadResult.detection.detectedFiles.map((f) => (
                    <span key={f} className="code-chip">
                      {f}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="muted-copy">No standard framework manifest found in root.</p>
              )}

              <div className="kv-list" style={{ marginTop: 14 }}>
                <div>
                  <span>Framework ID</span>
                  <code>{uploadResult.detection?.framework}</code>
                </div>
                <div>
                  <span>Build Context</span>
                  <code>{uploadResult.detection?.buildContext}</code>
                </div>
                <div>
                  <span>Default App Port</span>
                  <code>{uploadResult.detection?.appPort}</code>
                </div>
              </div>
            </div>

            <div className="detail-card">
              <h4>Workspace Files Preview ({uploadResult.fileCount} total)</h4>
              <div className="file-preview-list">
                {(uploadResult.filesPreview || []).map((f) => (
                  <div key={f} className="file-preview-item">
                    <FileCode2 size={13} />
                    <span>{f}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="wizard-footer">
            <button type="button" className="secondary-btn" onClick={() => setStep(2)}>
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>
            <button type="button" className="primary-btn" onClick={() => setStep(4)}>
              <span>Configure Docker Build</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: CONFIGURE DOCKER */}
      {step === 4 && (
        <div className="wizard-body">
          {configError && <Notice type="error">{configError}</Notice>}

          <div className="form-grid">
            <div className="field">
              <label htmlFor="cfg-name">Project Name</label>
              <input
                id="cfg-name"
                value={config.name}
                onChange={(e) => setConfig((p) => ({ ...p, name: e.target.value }))}
              />
            </div>

            <div className="field">
              <label htmlFor="cfg-env">Environment</label>
              <select
                id="cfg-env"
                value={config.environment}
                onChange={(e) => setConfig((p) => ({ ...p, environment: e.target.value }))}
              >
                <option value="development">Development</option>
                <option value="staging">Staging</option>
                <option value="production">Production</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="cfg-context">Build Context</label>
              <input
                id="cfg-context"
                value={config.buildContext}
                onChange={(e) => setConfig((p) => ({ ...p, buildContext: e.target.value }))}
              />
            </div>

            <div className="field">
              <label htmlFor="cfg-dockerfile">Dockerfile Path</label>
              <input
                id="cfg-dockerfile"
                value={config.dockerfilePath}
                onChange={(e) => setConfig((p) => ({ ...p, dockerfilePath: e.target.value }))}
              />
            </div>

            <div className="field">
              <label htmlFor="cfg-port">Application Port (Container)</label>
              <input
                id="cfg-port"
                type="number"
                min={1}
                max={65535}
                value={config.appPort}
                onChange={(e) => setConfig((p) => ({ ...p, appPort: e.target.value }))}
              />
            </div>

            <div className="field">
              <label htmlFor="cfg-build-cmd">Build Command (Optional)</label>
              <input
                id="cfg-build-cmd"
                value={config.buildCommand}
                onChange={(e) => setConfig((p) => ({ ...p, buildCommand: e.target.value }))}
                placeholder="e.g. npm run build"
              />
            </div>

            <div className="field">
              <label htmlFor="cfg-mem">Container Memory Limit</label>
              <select
                id="cfg-mem"
                value={config.memoryLimit}
                onChange={(e) => setConfig((p) => ({ ...p, memoryLimit: e.target.value }))}
              >
                <option value="256m">256 MB</option>
                <option value="512m">512 MB (Recommended)</option>
                <option value="1g">1 GB</option>
                <option value="2g">2 GB</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="cfg-cpu">Container CPU Limit</label>
              <select
                id="cfg-cpu"
                value={config.cpuLimit}
                onChange={(e) => setConfig((p) => ({ ...p, cpuLimit: e.target.value }))}
              >
                <option value="0.5">0.5 vCPU</option>
                <option value="1">1.0 vCPU (Recommended)</option>
                <option value="2">2.0 vCPU</option>
              </select>
            </div>

            <div className="field span-2">
              <div className="label-row">
                <label htmlFor="cfg-dockerfile-content">
                  Dockerfile ({uploadResult?.detection?.hasExistingDockerfile ? 'Existing' : 'Generated'})
                </label>
                <label className="checkbox-inline">
                  <input
                    type="checkbox"
                    checked={config.writeDockerfile}
                    onChange={(e) => setConfig((p) => ({ ...p, writeDockerfile: e.target.checked }))}
                  />
                  <span>Write/update Dockerfile in workspace</span>
                </label>
              </div>
              <textarea
                id="cfg-dockerfile-content"
                className="mono-textarea"
                rows={8}
                value={config.dockerfileContent}
                onChange={(e) =>
                  setConfig((p) => ({
                    ...p,
                    dockerfileContent: e.target.value,
                    writeDockerfile: true,
                  }))
                }
              />
            </div>

            <div className="field span-2">
              <label>Environment Variables (Injected at Container Runtime)</label>
              <div className="env-inline-add">
                <input
                  placeholder="KEY (e.g. NODE_ENV)"
                  value={newEnvKey}
                  onChange={(e) => setNewEnvKey(e.target.value)}
                />
                <input
                  placeholder="Value"
                  value={newEnvVal}
                  onChange={(e) => setNewEnvVal(e.target.value)}
                />
                <button type="button" className="secondary-btn btn-sm" onClick={addEnvRow}>
                  <Plus size={14} />
                  <span>Add</span>
                </button>
              </div>
              {envVars.length > 0 && (
                <div className="env-chip-list">
                  {envVars.map((ev) => (
                    <div key={ev.var_key} className="env-chip">
                      <code>{ev.var_key}={ev.var_value}</code>
                      <button
                        type="button"
                        onClick={() =>
                          setEnvVars((prev) => prev.filter((item) => item.var_key !== ev.var_key))
                        }
                        aria-label={`Remove ${ev.var_key}`}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="wizard-footer">
            <button type="button" className="secondary-btn" onClick={() => setStep(3)}>
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>
            <button
              type="button"
              className="primary-btn"
              disabled={savingProject}
              onClick={handleSaveAndBuild}
            >
              {savingProject ? (
                <LoaderCircle size={15} className="spin" />
              ) : (
                <Rocket size={15} />
              )}
              <span>{savingProject ? 'Starting Build…' : 'Save & Build Docker Image'}</span>
            </button>
          </div>
        </div>
      )}

      {/* STEP 5 & STEP 6: BUILD IMAGE & DEPLOY CONTAINER */}
      {(step === 5 || step === 6) && (
        <div className="wizard-body">
          <div className="pipeline-live-head">
            <div>
              <div className="eyebrow">
                {step === 5 ? 'STEP 5 · DOCKER IMAGE BUILD' : 'STEP 6 · CONTAINER DEPLOYMENT & HEALTH CHECK'}
              </div>
              <h3>
                {step === 5
                  ? buildJob.imageTag || 'Building Docker Image…'
                  : `Deploying ${createdProject?.name || config.name}`}
              </h3>
            </div>
            <Status value={step === 5 ? buildJob.status : deployJob.status} />
          </div>

          <div className="terminal-box" role="log" aria-live="polite">
            <div className="terminal-bar">
              <Terminal size={14} />
              <span>{step === 5 ? 'docker build output' : 'docker run & healthcheck output'}</span>
            </div>
            <pre className="terminal-pre">
              {(step === 5 ? buildJob.logs : deployJob.logs).map((entry, idx) => (
                <div
                  key={idx}
                  className={entry.stream === 'stderr' ? 'log-line-err' : 'log-line'}
                >
                  <span className="log-ts">{entry.ts.slice(11, 19)}</span>
                  <span>{entry.line}</span>
                </div>
              ))}
              <div ref={logEndRef} />
            </pre>
          </div>

          {(step === 5 ? buildJob.error : deployJob.error) && (
            <Notice type="error">{step === 5 ? buildJob.error : deployJob.error}</Notice>
          )}

          <div className="wizard-footer">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setStep(4)}
              disabled={(step === 5 ? buildJob.status : deployJob.status) === 'running'}
            >
              <ArrowLeft size={15} />
              <span>Edit Configuration</span>
            </button>
            {step === 5 && buildJob.status === 'failed' && (
              <button type="button" className="primary-btn" onClick={handleSaveAndBuild}>
                <RefreshCw size={15} />
                <span>Retry Build</span>
              </button>
            )}
            {step === 6 && deployJob.status === 'failed' && (
              <button
                type="button"
                className="primary-btn"
                onClick={() =>
                  runDeployStep(createdProject.id, buildJob.imageTag, buildJob.pipelineId)
                }
              >
                <RefreshCw size={15} />
                <span>Retry Deploy</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* STEP 7: DEPLOYMENT SUMMARY */}
      {step === 7 && (
        <div className="wizard-body">
          <div className="summary-success-banner">
            <CheckCircle2 size={28} />
            <div>
              <h3>Application Deployed Successfully</h3>
              <p>
                Your Docker image was built, container started with resource isolation, and health
                check passed.
              </p>
            </div>
          </div>

          <div className="detail-grid" style={{ marginTop: 14 }}>
            <div className="detail-item">
              <span>Project</span>
              <strong>{createdProject?.name || config.name}</strong>
            </div>
            <div className="detail-item">
              <span>Image Tag</span>
              <code>{buildJob.imageTag}</code>
            </div>
            <div className="detail-item">
              <span>Container Name</span>
              <code>{deployJob.result?.containerName || '—'}</code>
            </div>
            <div className="detail-item">
              <span>Health Check</span>
              <Status value="healthy" />
            </div>
            {deployJob.result?.endpointUrl && (
              <div className="detail-item span-2">
                <span>Live Endpoint URL</span>
                <a
                  href={deployJob.result.endpointUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="entity-link"
                >
                  <strong>{deployJob.result.endpointUrl}</strong>
                  <ExternalLink size={14} style={{ marginLeft: 6 }} />
                </a>
              </div>
            )}
          </div>

          <div className="wizard-footer">
            <button type="button" className="secondary-btn" onClick={onClose}>
              Close
            </button>
            {createdProject && (
              <Link
                to={`/projects/${createdProject.id}`}
                className="primary-btn"
                onClick={onClose}
              >
                <Layers3 size={15} />
                <span>Open Project Workspace</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
