import type { UserProfile } from '../shared/api/auth';

type AppRole = UserProfile['role'];
type PageByRole = {
  student: 'catalog' | 'applications' | 'my-work' | 'stages' | 'notifications' | 'support' | 'settings';
  nauchruk: 'dashboard' | 'applications' | 'students' | 'reports' | 'notifications' | 'help' | 'settings';
  zavkaf: | 'dashboard' | 'applications' | 'application-details'  | 'application-decision' | 'supervisors' | 'topics' | 'reports' | 'docs' | 'help' | 'settings';
  admin: 'settings';
};
type Page = PageByRole[AppRole];

export const APP_ROUTES: { [Role in AppRole]: Record<PageByRole[Role], string> } = {
  student: {
    catalog: '/student/catalog',
    applications: '/student/applications',
    'my-work': '/student/my-work',
    stages: '/student/stages',
    notifications: '/student/notifications',
    support: '/student/support',
    settings: '/student/settings',
  },
  nauchruk: {
    dashboard: '/supervisor/dashboard',
    applications: '/supervisor/applications',
    students: '/supervisor/students',
    reports: '/supervisor/reports',
    notifications: '/supervisor/notifications',
    help: '/supervisor/help',
    settings: '/supervisor/settings',
  },
zavkaf: {
    dashboard: '/department/dashboard',
    applications: '/department/applications',
    'application-details': '/department/applications/details',
    'application-decision': '/department/applications/decision',
    supervisors: '/department/supervisors',
    topics: '/department/topics',
    reports: '/department/reports',
    docs: '/department/docs',
    help: '/department/help',
    settings: '/department/settings',
  },
  admin: {
    settings: '/admin/settings',
  },
};

export const SUPERVISOR_REQUESTS_ROUTE = `${APP_ROUTES.nauchruk.applications}/requests`;

export function getHomeRoute(profile: UserProfile): string {
  switch (profile.role) {
    case 'student':
      return APP_ROUTES.student.catalog;
    case 'nauchruk':
      return APP_ROUTES.nauchruk.dashboard;
    case 'zavkaf':
      return APP_ROUTES.zavkaf.dashboard;
    case 'admin':
      return APP_ROUTES.admin.settings;
  }
}

export function getRoleRoute(role: AppRole, page: string): string | undefined {
  switch (role) {
    case 'student':
      return APP_ROUTES.student[page as PageByRole['student']];
    case 'nauchruk':
      return APP_ROUTES.nauchruk[page as PageByRole['nauchruk']];
    case 'zavkaf':
      return APP_ROUTES.zavkaf[page as PageByRole['zavkaf']];
    case 'admin':
      return APP_ROUTES.admin[page as PageByRole['admin']];
  }
}

export function getPageForPath(role: AppRole, pathname: string): Page | undefined {
  const routes = APP_ROUTES[role] as Record<string, string>;
  const path = pathname.replace(/\/+$/, '');
  if (role === 'nauchruk' && path === SUPERVISOR_REQUESTS_ROUTE) return 'applications';
  return Object.entries(routes).find(([, route]) => route === path)?.[0] as Page | undefined;
}
