import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { pool } from '../config/db.js';
import { logActivity } from '../utils.js';
import { validateDockerfileContent } from './projectDetector.js';
import { resolveInsideRoot } from './workspaceService.js';

const jobs = new Map();

function appendJobLog(job, line, stream = 'stdout') {
  const entry = {
    ts: new Date().toISOString(),
    stream,
    line: String(line).replace(/\r/g, ''),
  };
  job.logs.push(entry);
  if (job.logs.length > 4000) {
    job.logs.shift();
  }
}

export function getJob(jobId, userId, userRole) {
  const job = jobs.get(jobId);
  if (!job) return null;
  if (userRole !== 'admin' && job.userId !== userId) return null;
  return job;
}

function runDockerCmd(args, { cwd, timeoutMs = 15000, onLine } = {}) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let finished = false;
    let proc;

    try {
      proc = spawn('docker', args, {
        cwd: cwd || undefined,
        shell: false,
        windowsHide: true,
      });
    } catch (err) {
      resolve({
        code: -1,
        stdout: '',
        stderr: err.message || 'Failed to spawn docker CLI.',
        spawnError: err,
      });
      return;
    }

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            if (!finished) {
              finished = true;
              try {
                proc.kill('SIGKILL');
              } catch {
                // ignore
              }
              resolve({
                code: -1,
                stdout,
                stderr: `${stderr}\nCommand timed out after ${Math.round(timeoutMs / 1000)}s.`,
              });
            }
          }, timeoutMs)
        : null;

    const emitLines = (chunk, streamName) => {
      const text = chunk.toString('utf8');
      if (streamName === 'stdout') stdout += text;
      else stderr += text;
      if (onLine) {
        for (const rawLine of text.split(/\r?\n/)) {
          if (rawLine.trim().length > 0) {
            onLine(rawLine, streamName);
          }
        }
      }
    };

    proc.stdout?.on('data', (chunk) => emitLines(chunk, 'stdout'));
    proc.stderr?.on('data', (chunk) => emitLines(chunk, 'stderr'));

    proc.on('error', (err) => {
      if (finished) return;
      finished = true;
      if (timer) clearTimeout(timer);
      resolve({
        code: -1,
        stdout,
        stderr: err.code === 'ENOENT'
          ? 'Docker CLI ("docker") is not installed or not in system PATH.'
          : err.message,
        spawnError: err,
      });
    });

    proc.on('close', (code) => {
      if (finished) return;
      finished = true;
      if (timer) clearTimeout(timer);
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

/**
 * Checks whether the Docker CLI and daemon are available on the host.
 */
export async function checkDockerStatus() {
  const res = await runDockerCmd(['info', '--format', '{{.ServerVersion}}'], {
    timeoutMs: 6000,
  });
  if (res.code === 0 && res.stdout.trim()) {
    return {
      available: true,
      version: res.stdout.trim(),
      error: null,
    };
  }
  const errText = (res.stderr || res.stdout || 'Docker daemon is not reachable.').trim();
  return {
    available: false,
    version: null,
    error: errText,
  };
}

function checkPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.on('error', () => resolve(false));
    server.listen(port, '127.0.0.1', () => {
      server.close(() => resolve(true));
    });
  });
}

export async function findAvailableHostPort(preferredPort = null) {
  if (preferredPort && preferredPort >= 1024 && preferredPort <= 65535) {
    if (await checkPortFree(preferredPort)) return preferredPort;
  }
  for (let p = 10000; p <= 10500; p += 1) {
    // eslint-disable-next-line no-await-in-loop
    if (await checkPortFree(p)) return p;
  }
  throw new Error('No free host port available in range 10000-10500.');
}

function probeHttpOrTcp(host, port, timeoutMs = 2000) {
  return new Promise((resolve) => {
    const req = http.get(
      { host, port, path: '/', timeout: timeoutMs },
      (res) => {
        res.resume();
        resolve({ ok: true, statusCode: res.statusCode, mode: 'http' });
      }
    );
    req.on('error', () => {
      // Fallback to raw TCP connect check (for non-HTTP services)
      const sock = net.createConnection({ host, port, timeout: timeoutMs }, () => {
        sock.destroy();
        resolve({ ok: true, statusCode: null, mode: 'tcp' });
      });
      sock.on('error', () => resolve({ ok: false, statusCode: null, mode: 'none' }));
      sock.on('timeout', () => {
        sock.destroy();
        resolve({ ok: false, statusCode: null, mode: 'timeout' });
      });
    });
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, statusCode: null, mode: 'timeout' });
    });
  });
}

async function waitForHealthCheck(port, onLog, maxAttempts = 6, intervalMs = 1500) {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    // eslint-disable-next-line no-await-in-loop
    const result = await probeHttpOrTcp('127.0.0.1', port, 2000);
    if (result.ok) {
      onLog(
        `Health check passed on attempt ${attempt}/${maxAttempts} (${result.mode.toUpperCase()}${
          result.statusCode ? ` HTTP ${result.statusCode}` : ''
        }).`
      );
      return { healthy: true, detail: `${result.mode.toUpperCase()} ${result.statusCode || 'OK'}` };
    }
    onLog(`Health check attempt ${attempt}/${maxAttempts}: waiting for container port ${port}…`);
    if (attempt < maxAttempts) {
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  }
  return { healthy: false, detail: 'Container did not respond on mapped port.' };
}

/**
 * Starts a real background Docker build job and streams logs to memory + MySQL.
 */
export async function startDockerBuildJob({
  projectId,
  pipelineId,
  userId,
  workspaceAbs,
  buildContext = '.',
  dockerfilePath = 'Dockerfile',
  dockerfileContent = null,
  writeDockerfile = false,
  imageTag,
}) {
  const jobId = `build_${crypto.randomBytes(8).toString('hex')}`;
  const job = {
    id: jobId,
    type: 'build',
    projectId,
    pipelineId,
    userId,
    status: 'running',
    logs: [],
    startedAt: new Date().toISOString(),
    finishedAt: null,
    result: null,
    error: null,
  };
  jobs.set(jobId, job);

  (async () => {
    try {
      const contextAbs = resolveInsideRoot(workspaceAbs, buildContext || '.');
      const dockerfileAbs = resolveInsideRoot(workspaceAbs, dockerfilePath || 'Dockerfile');

      if (writeDockerfile && dockerfileContent !== null) {
        const validation = validateDockerfileContent(dockerfileContent);
        if (!validation.valid) {
          throw new Error(validation.reason);
        }
        await fs.mkdir(path.dirname(dockerfileAbs), { recursive: true });
        await fs.writeFile(dockerfileAbs, dockerfileContent, 'utf8');
        appendJobLog(job, `Saved Dockerfile to ${dockerfilePath}`);
      }

      // Verify Dockerfile exists
      try {
        await fs.access(dockerfileAbs);
      } catch {
        throw new Error(`Dockerfile not found at "${dockerfilePath}".`);
      }

      const dockerStatus = await checkDockerStatus();
      if (!dockerStatus.available) {
        throw new Error(`Docker daemon unavailable: ${dockerStatus.error}`);
      }

      appendJobLog(job, `Docker Engine ${dockerStatus.version} connected.`);
      appendJobLog(job, `Building image "${imageTag}" from context "${buildContext}"…`);

      const buildRes = await runDockerCmd(
        ['build', '--progress=plain', '-t', imageTag, '-f', dockerfileAbs, contextAbs],
        {
          cwd: workspaceAbs,
          timeoutMs: 10 * 60 * 1000,
          onLine: (line, stream) => appendJobLog(job, line, stream),
        }
      );

      if (buildRes.code !== 0) {
        throw new Error(`docker build exited with code ${buildRes.code}.`);
      }

      appendJobLog(job, `Image "${imageTag}" built successfully.`);
      job.status = 'success';
      job.finishedAt = new Date().toISOString();
      job.result = { imageTag };

      const fullLogs = job.logs.map((l) => `[${l.ts}] ${l.line}`).join('\n');
      await pool.execute(
        `UPDATE pipelines
         SET status='success', finished_at=NOW(),
             duration_seconds=TIMESTAMPDIFF(SECOND, started_at, NOW()),
             build_logs=?
         WHERE id=?`,
        [fullLogs, pipelineId]
      );
      await logActivity(pool, userId, 'Docker image built', `Built ${imageTag} (pipeline #${pipelineId})`);
    } catch (err) {
      const msg = err.message || 'Docker build failed.';
      appendJobLog(job, `ERROR: ${msg}`, 'stderr');
      job.status = 'failed';
      job.error = msg;
      job.finishedAt = new Date().toISOString();

      const fullLogs = job.logs.map((l) => `[${l.ts}] ${l.line}`).join('\n');
      await pool.execute(
        `UPDATE pipelines
         SET status='failed', finished_at=NOW(),
             duration_seconds=TIMESTAMPDIFF(SECOND, started_at, NOW()),
             build_logs=?
         WHERE id=?`,
        [fullLogs, pipelineId]
      );
      await logActivity(pool, userId, 'Docker build failed', `Pipeline #${pipelineId}: ${msg.slice(0, 350)}`);
    }
  })();

  return job;
}

/**
 * Starts a real background Docker container deployment job with isolation,
 * resource limits, and HTTP/TCP health check.
 */
export async function startDockerDeployJob({
  projectId,
  deploymentId,
  userId,
  imageTag,
  appPort = 3000,
  preferredHostPort = null,
  envVars = [],
  memoryLimit = '512m',
  cpuLimit = '1',
  workspaceAbs = null,
  composeFile = null,
  useCompose = false,
}) {
  const jobId = `deploy_${crypto.randomBytes(8).toString('hex')}`;
  const job = {
    id: jobId,
    type: 'deploy',
    projectId,
    deploymentId,
    userId,
    status: 'running',
    logs: [],
    startedAt: new Date().toISOString(),
    finishedAt: null,
    result: null,
    error: null,
  };
  jobs.set(jobId, job);

  (async () => {
    try {
      const dockerStatus = await checkDockerStatus();
      if (!dockerStatus.available) {
        throw new Error(`Docker daemon unavailable: ${dockerStatus.error}`);
      }

      const containerName = `deployflow-proj-${Number(projectId)}`;
      let hostPort = null;
      let containerId = null;

      if (useCompose && composeFile && workspaceAbs) {
        const composeAbs = resolveInsideRoot(workspaceAbs, composeFile);
        appendJobLog(job, `Deploying with Docker Compose (${composeFile})…`);
        const composeRes = await runDockerCmd(
          ['compose', '-f', composeAbs, '-p', containerName, 'up', '-d', '--build'],
          {
            cwd: path.dirname(composeAbs),
            timeoutMs: 10 * 60 * 1000,
            onLine: (line, stream) => appendJobLog(job, line, stream),
          }
        );
        if (composeRes.code !== 0) {
          throw new Error(`docker compose up failed with code ${composeRes.code}.`);
        }
        const psRes = await runDockerCmd(
          ['compose', '-f', composeAbs, '-p', containerName, 'ps', '-q'],
          { cwd: path.dirname(composeAbs) }
        );
        containerId = psRes.stdout.trim().split(/\r?\n/)[0] || null;
        appendJobLog(job, `Compose stack "${containerName}" started.`);
      } else {
        hostPort = await findAvailableHostPort(preferredHostPort);
        appendJobLog(job, `Allocated host port ${hostPort} -> container port ${appPort}.`);

        // Stop & remove previous container with same project name if present
        appendJobLog(job, `Replacing any existing container named ${containerName}…`);
        await runDockerCmd(['rm', '-f', containerName], { timeoutMs: 15000 });

        const runArgs = [
          'run',
          '-d',
          '--name',
          containerName,
          '-p',
          `${hostPort}:${Number(appPort)}`,
          '--memory',
          String(memoryLimit || '512m'),
          '--cpus',
          String(cpuLimit || '1'),
          '--pids-limit',
          '128',
          '--security-opt',
          'no-new-privileges:true',
          '--restart',
          'unless-stopped',
        ];

        for (const ev of envVars) {
          if (ev?.var_key && /^[A-Za-z_][A-Za-z0-9_]*$/.test(ev.var_key)) {
            runArgs.push('-e', `${ev.var_key}=${ev.var_value ?? ''}`);
          }
        }
        runArgs.push(imageTag);

        appendJobLog(
          job,
          `Starting container ${containerName} (memory=${memoryLimit}, cpus=${cpuLimit}, no-new-privileges)…`
        );
        const runRes = await runDockerCmd(runArgs, {
          timeoutMs: 30000,
          onLine: (line, stream) => appendJobLog(job, line, stream),
        });
        if (runRes.code !== 0) {
          throw new Error(`docker run failed with code ${runRes.code}: ${runRes.stderr}`);
        }
        containerId = runRes.stdout.trim().slice(0, 64);

        const inspectRes = await runDockerCmd(
          ['inspect', '--format', '{{.State.Running}} {{.State.Status}}', containerName],
          { timeoutMs: 10000 }
        );
        const stateText = inspectRes.stdout.trim();
        appendJobLog(job, `Container inspect state: ${stateText || 'unknown'}`);
        if (!stateText.startsWith('true')) {
          const logsRes = await runDockerCmd(['logs', '--tail', '40', containerName], { timeoutMs: 10000 });
          if (logsRes.stdout || logsRes.stderr) {
            appendJobLog(job, logsRes.stdout || logsRes.stderr, 'stderr');
          }
          throw new Error(`Container exited immediately (${stateText || 'not running'}).`);
        }
      }

      let healthDetail = 'running';
      let endpointUrl = hostPort ? `http://localhost:${hostPort}` : null;

      if (hostPort) {
        const health = await waitForHealthCheck(hostPort, (l) => appendJobLog(job, l));
        healthDetail = health.detail;
        if (!health.healthy) {
          const logsRes = await runDockerCmd(['logs', '--tail', '30', containerName], { timeoutMs: 10000 });
          if (logsRes.stdout || logsRes.stderr) {
            appendJobLog(job, logsRes.stdout || logsRes.stderr, 'stderr');
          }
          throw new Error(`Health check failed: ${health.detail}`);
        }
      }

      job.status = 'healthy';
      job.finishedAt = new Date().toISOString();
      job.result = {
        containerId,
        containerName,
        hostPort,
        appPort,
        endpointUrl,
        healthStatus: healthDetail,
      };

      const fullLogs = job.logs.map((l) => `[${l.ts}] ${l.line}`).join('\n');
      await pool.execute(
        `UPDATE deployments
         SET status='healthy', endpoint_url=?, container_id=?, container_name=?,
             host_port=?, app_port=?, health_status=?, deploy_logs=?, deployed_at=NOW()
         WHERE id=?`,
        [
          endpointUrl,
          containerId,
          containerName,
          hostPort,
          appPort,
          healthDetail,
          fullLogs,
          deploymentId,
        ]
      );
      await logActivity(
        pool,
        userId,
        'Container deployed',
        `Deployed ${containerName}${endpointUrl ? ` at ${endpointUrl}` : ''}`
      );
    } catch (err) {
      const msg = err.message || 'Deployment failed.';
      appendJobLog(job, `ERROR: ${msg}`, 'stderr');
      job.status = 'failed';
      job.error = msg;
      job.finishedAt = new Date().toISOString();

      const fullLogs = job.logs.map((l) => `[${l.ts}] ${l.line}`).join('\n');
      await pool.execute(
        `UPDATE deployments
         SET status='failed', health_status=?, deploy_logs=?
         WHERE id=?`,
        [msg.slice(0, 64), fullLogs, deploymentId]
      );
      await logActivity(pool, userId, 'Deployment failed', `Deployment #${deploymentId}: ${msg.slice(0, 350)}`);
    }
  })();

  return job;
}
