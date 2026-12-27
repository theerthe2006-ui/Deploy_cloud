import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

import Protected, { RequireRole } from './components/Protected';
import Layout from './components/Layout';

import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import ProjectWorkspace from './pages/ProjectWorkspace';
import Pipelines from './pages/Pipelines';
import Deployments from './pages/Deployments';
import Analytics from './pages/Analytics';
import Activity from './pages/Activity';
import Settings from './pages/Settings';
import { ContainersPage, RegistryPage, EnvironmentsPage } from './pages/ComputePages';
import { BuildHistoryPage, RepositoriesPage } from './pages/CicdPages';
import { MonitoringOverviewPage, LogsPage, AlertsPage } from './pages/MonitoringPages';
import { EnvVarsPage, DatabasePage, PlannedFeaturePage } from './pages/ConfigPages';
import { UsersRolesPage, AccessControlPage } from './pages/SecurityPages';
import DocsPage from './pages/DocsPage';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route element={<Protected />}>
        <Route element={<Layout />}>
          {/* MONITORING */}
          <Route path="/" element={<Dashboard />} />
          <Route path="/monitoring" element={<MonitoringOverviewPage />} />
          <Route path="/logs/application" element={<LogsPage mode="application" />} />
          <Route path="/logs/deployment" element={<LogsPage mode="deployment" />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/alerts" element={<AlertsPage />} />

          {/* COMPUTE */}
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/:id" element={<ProjectWorkspace tab="overview" />} />
          <Route path="/projects/:id/source" element={<ProjectWorkspace tab="source" />} />
          <Route path="/projects/:id/builds" element={<ProjectWorkspace tab="builds" />} />
          <Route path="/projects/:id/deployments" element={<ProjectWorkspace tab="deployments" />} />
          <Route path="/projects/:id/containers" element={<ProjectWorkspace tab="containers" />} />
          <Route path="/projects/:id/logs" element={<ProjectWorkspace tab="logs" />} />
          <Route path="/projects/:id/env" element={<ProjectWorkspace tab="env" />} />
          <Route path="/projects/:id/settings" element={<ProjectWorkspace tab="settings" />} />
          <Route path="/containers" element={<ContainersPage />} />
          <Route path="/registry" element={<RegistryPage />} />
          <Route path="/environments" element={<EnvironmentsPage />} />

          {/* CI/CD */}
          <Route path="/pipelines" element={<Pipelines />} />
          <Route path="/builds" element={<BuildHistoryPage />} />
          <Route path="/deployments" element={<Deployments />} />
          <Route path="/repositories" element={<RepositoriesPage />} />

          {/* CONFIGURATION */}
          <Route path="/config/env-vars" element={<EnvVarsPage />} />
          <Route path="/config/secrets" element={<PlannedFeaturePage kind="secrets" />} />
          <Route path="/config/database" element={<DatabasePage />} />
          <Route path="/config/network" element={<PlannedFeaturePage kind="network" />} />

          {/* SECURITY */}
          <Route
            path="/security/users"
            element={
              <RequireRole roles={['admin']}>
                <UsersRolesPage />
              </RequireRole>
            }
          />
          <Route path="/security/access-control" element={<AccessControlPage />} />
          <Route path="/activity" element={<Activity />} />

          {/* GENERAL */}
          <Route path="/docs" element={<DocsPage />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
