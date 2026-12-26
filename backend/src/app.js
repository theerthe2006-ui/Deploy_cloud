import './config/env.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { describeDbError, pool } from './config/db.js';
import authRoutes from './routes/auth.js';
import projectRoutes from './routes/projects.js';
import pipelineRoutes from './routes/pipelines.js';
import deploymentRoutes from './routes/deployments.js';
import dashboardRoutes from './routes/dashboard.js';
import userRoutes from './routes/users.js';
import activityRoutes from './routes/activity.js';
import envVarRoutes from './routes/envVars.js';
import localDeployRoutes from './routes/localDeploy.js';
import { notFound, errorHandler } from './middleware/errors.js';

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));

app.get('/api/health', async (req, res) => {
  const environment = process.env.NODE_ENV || 'development';
  try {
    await pool.query('SELECT 1');
    res.status(200).json({
      status: 'healthy',
      database: 'connected',
      service: 'Project 948 API',
      workspace: 'Local Workspace',
      environment,
    });
  } catch (error) {
    const reason = describeDbError(error);
    console.error(`[health] Database check failed (${error?.code || 'UNKNOWN'}): ${reason}`);
    res.status(503).json({
      status: 'degraded',
      database: 'disconnected',
      service: 'Project 948 API',
      workspace: 'Local Workspace',
      environment,
      error: reason,
    });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/pipelines', pipelineRoutes);
app.use('/api/deployments', deploymentRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/activity', activityRoutes);
app.use('/api/users', userRoutes);
app.use('/api/env-vars', envVarRoutes);
app.use('/api/local-deploy', localDeployRoutes);
app.use(notFound);
app.use(errorHandler);

export default app;
