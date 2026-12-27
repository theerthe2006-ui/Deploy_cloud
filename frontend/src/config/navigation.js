import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Box,
  ChartNoAxesCombined,
  Container,
  Database,
  FileTerminal,
  GitBranch,
  Globe,
  History,
  KeyRound,
  Layers3,
  Lock,
  Network,
  Package,
  ScrollText,
  ServerCog,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';

export const WORKSPACE_INFO = {
  workspace: 'Local Workspace',
  environment: 'Development',
  database: 'MySQL',
};

export const NAV_SECTIONS = [
  {
    id: 'overview',
    title: 'OVERVIEW',
    items: [
      {
        label: 'Dashboard',
        to: '/',
        icon: ChartNoAxesCombined,
        end: true,
        description: 'Unified console summary and KPIs',
      },
      {
        label: 'Projects',
        to: '/projects',
        icon: Layers3,
        description: 'Application catalog and project workspaces',
      },
    ],
  },
  {
    id: 'compute',
    title: 'COMPUTE',
    items: [
      {
        label: 'Containers',
        to: '/containers',
        icon: Box,
        badge: 'Coming Soon',
        description: 'Live Docker runtime inspection (coming soon)',
      },
      {
        label: 'Container Registry',
        to: '/registry',
        icon: Package,
        description: 'Docker image tags referenced by builds & releases',
      },
      {
        label: 'Deployment Environments',
        to: '/environments',
        icon: Globe,
        description: 'Development, staging, and production rollout status',
      },
    ],
  },
  {
    id: 'cicd',
    title: 'CI/CD',
    items: [
      {
        label: 'Pipelines',
        to: '/pipelines',
        icon: GitBranch,
        showRunningBadge: true,
        description: 'Create and track CI/CD pipeline runs',
      },
      {
        label: 'Build History',
        to: '/builds',
        icon: History,
        description: 'Chronological build records, commits, and durations',
      },
      {
        label: 'Deployment History',
        to: '/deployments',
        icon: Container,
        description: 'Release records, endpoints, and health states',
      },
      {
        label: 'Source Repositories',
        to: '/repositories',
        icon: ServerCog,
        description: 'Connected Git repository links across projects',
      },
    ],
  },
  {
    id: 'monitoring',
    title: 'MONITORING',
    items: [
      {
        label: 'Monitoring Overview',
        to: '/monitoring',
        icon: Activity,
        description: 'API connectivity, database health, and operational summary',
      },
      {
        label: 'Application Logs',
        to: '/logs/application',
        icon: ScrollText,
        description: 'Tracked project and workspace event logs',
      },
      {
        label: 'Deployment Logs',
        to: '/logs/deployment',
        icon: FileTerminal,
        description: 'Pipeline and release lifecycle log records',
      },
      {
        label: 'Metrics and Analytics',
        to: '/analytics',
        icon: BarChart3,
        description: 'Success rates, durations, and CSV export',
      },
      {
        label: 'Alerts',
        to: '/alerts',
        icon: AlertTriangle,
        showAlertBadge: true,
        description: 'Failed deployments, failed builds, and paused apps',
      },
    ],
  },
  {
    id: 'configuration',
    title: 'CONFIGURATION',
    items: [
      {
        label: 'Environment Variables',
        to: '/config/env-vars',
        icon: SlidersHorizontal,
        description: 'Manage project key/value config in MySQL',
      },
      {
        label: 'Secrets Management',
        to: '/config/secrets',
        icon: KeyRound,
        badge: 'Coming Soon',
        description: 'Encrypted KMS secret vault integration (coming soon)',
      },
      {
        label: 'Database Connections',
        to: '/config/database',
        icon: Database,
        description: 'MySQL API connectivity and health verification',
      },
      {
        label: 'Network Configuration',
        to: '/config/network',
        icon: Network,
        badge: 'Coming Soon',
        description: 'Ingress, VPC, and port mapping rules (coming soon)',
      },
    ],
  },
  {
    id: 'security',
    title: 'SECURITY',
    items: [
      {
        label: 'Users and Roles',
        to: '/security/users',
        icon: Users,
        roles: ['admin'],
        description: 'Admin-only user directory and role assignment',
      },
      {
        label: 'Access Control',
        to: '/security/access-control',
        icon: Lock,
        description: 'Role-based permissions matrix (Admin vs Developer)',
      },
      {
        label: 'Audit Logs',
        to: '/activity',
        icon: ShieldCheck,
        description: 'Operational and security event trail',
      },
    ],
  },
  {
    id: 'general',
    title: 'GENERAL',
    items: [
      {
        label: 'Documentation',
        to: '/docs',
        icon: BookOpen,
        description: 'Console guides, API reference, and architecture notes',
      },
      {
        label: 'Settings',
        to: '/settings',
        icon: Settings,
        description: 'Profile, password, preferences, and API status',
      },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((section) =>
  section.items.map((item) => ({ ...item, section: section.title }))
);

export const PROJECT_WORKSPACE_TABS = [
  { id: 'overview', label: 'Overview', path: '' },
  { id: 'source', label: 'Source Code', path: 'source' },
  { id: 'builds', label: 'Builds', path: 'builds' },
  { id: 'deployments', label: 'Deployments', path: 'deployments' },
  { id: 'containers', label: 'Containers', path: 'containers' },
  { id: 'logs', label: 'Logs', path: 'logs' },
  { id: 'env', label: 'Environment Variables', path: 'env' },
  { id: 'settings', label: 'Settings', path: 'settings' },
];

export function resolveBreadcrumbs(pathname) {
  const projectMatch = pathname.match(/^\/projects\/(\d+)(?:\/([^/]+))?$/);
  if (projectMatch) {
    const projectId = projectMatch[1];
    const tabSlug = projectMatch[2] || '';
    const tab = PROJECT_WORKSPACE_TABS.find((t) => t.path === tabSlug) || PROJECT_WORKSPACE_TABS[0];
    return [
      { label: 'DeployFlow', to: '/' },
      { label: 'Overview', to: '/' },
      { label: 'Projects', to: '/projects' },
      { label: `Project #${projectId}`, to: `/projects/${projectId}` },
      { label: tab.label, to: pathname },
    ];
  }

  const matched = ALL_NAV_ITEMS.find((item) =>
    item.end ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`)
  );
  if (matched) {
    const sectionLabel =
      matched.section === 'CI/CD'
        ? 'CI/CD'
        : matched.section.charAt(0) + matched.section.slice(1).toLowerCase();
    return [
      { label: 'DeployFlow', to: '/' },
      { label: sectionLabel, to: matched.to },
      { label: matched.label, to: matched.to },
    ];
  }

  return [
    { label: 'DeployFlow', to: '/' },
    { label: 'Console', to: '/' },
  ];
}
