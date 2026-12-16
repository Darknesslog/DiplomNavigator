import { Navigate, useLocation, useNavigate, useRoutes } from 'react-router-dom';
import type { Appearance } from '../entities/user/supervisorAccount';
import type { UserProfile } from '../shared/api/auth';
import type { SupervisorNotification } from '../entities/user/supervisorAccount';
import { APP_ROUTES, SUPERVISOR_REQUESTS_ROUTE, getHomeRoute, getPageForPath, getRoleRoute } from './routes';
import { LoginPage } from '../pages/login/LoginPage';
import { StudentApp } from '../pages/student/StudentApp';
import { SupervisorDashboardPage } from '../pages/supervisor/SupervisorDashboardPage';
import { SupervisorStudentsPage } from '../pages/supervisor/SupervisorStudentsPage';
import { SupervisorTopicsPage } from '../pages/supervisor/SupervisorTopicsPage';
import { SupervisorTopicsApplicationsPage } from '../pages/supervisor/SupervisorTopicsApplicationsPage';
import { SupervisorReportsPage } from '../pages/supervisor/SupervisorReportsPage';
import {
  SupervisorHelp,
  SupervisorNotifications,
  SupervisorSettings,
} from '../pages/supervisor/SupervisorExtras';
import { ZavkaDashboardPage } from '../pages/zavkaf/ZavkaDashboardPage';
import { ZavkaSupervisorsPage } from '../pages/zavkaf/ZavkaSupervisorsPage';
import { ZavkaApplicationsPage } from '../pages/zavkaf/ZavkaApplicationsPage';
import { ZavkaApplicationDetailsPage } from '../pages/zavkaf/ZavkaApplicationDetailsPage';
import { ZavkaApplicationDecisionPage } from '../pages/zavkaf/ZavkaApplicationDecisionPage';
import { ZavkaTopicsPage } from '../pages/zavkaf/ZavkaTopicsPage';
import { ZavkaReportsPage } from '../pages/zavkaf/ZavkaReportsPage';
import { ZavkaSectionStubPage } from '../pages/zavkaf/ZavkaSectionStubPage';
import type { DepartmentRequestType } from '../pages/zavkaf/zavkafHelpers';
import { SettingsPage } from '../pages/settings/SettingsPage';
import { Layout } from '../widgets/Layout/Layout';
import { StandPanel, standEnabled } from './Stand';

interface AppRouterProps {
  profile: UserProfile | null;
  isBootstrapping: boolean;
  appearance: Appearance;
  onAppearanceChange: (appearance: Appearance) => void;
  notifications: SupervisorNotification[];
  onNotificationsChange: (notifications: SupervisorNotification[]) => void;
  notificationError: string;
  onLoginSuccess: (profile: UserProfile) => void;
  onLogout: () => void;
}

export function AppRouter(props: AppRouterProps) {
  const { profile, isBootstrapping } = props;
  const homeRoute = profile ? getHomeRoute(profile) : '/login';

  const routes = useRoutes([
    ...(standEnabled ? [{ path: '/stand', element: <StandPanel /> }] : []),
    {
      path: '/login',
      element: profile ? (
        <Navigate to={homeRoute} replace />
      ) : (
        <LoginPage onLoginSuccess={props.onLoginSuccess} />
      ),
    },
    {
      path: '/student/*',
      element:
        profile?.role === 'student' ? (
          <StudentRoutes {...props} />
        ) : (
          <Navigate to={homeRoute} replace />
        ),
    },
    {
      path: '/supervisor/*',
      element:
        profile?.role === 'nauchruk' ? (
          <SupervisorRoutes {...props} profile={profile} />
        ) : (
          <Navigate to={homeRoute} replace />
        ),
    },
    {
      path: '/department/*',
      element:
        profile?.role === 'zavkaf' ? (
          <DepartmentRoutes {...props} profile={profile} />
        ) : (
          <Navigate to={homeRoute} replace />
        ),
    },
    {
      path: '/admin/*',
      element:
        profile?.role === 'admin' ? (
          <AdminRoutes {...props} profile={profile} />
        ) : (
          <Navigate to={homeRoute} replace />
        ),
    },
    { path: '*', element: <Navigate to={homeRoute} replace /> },
  ]);

  if (isBootstrapping) return <div className="loading-screen">Загрузка...</div>;
  return routes;
}

function StudentRoutes({
  ...props
}: AppRouterProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const page = getPageForPath('student', location.pathname);
  if (!page) return <Navigate to={APP_ROUTES.student.catalog} replace />;

  const goToPage = (nextPage: string) => {
    const route = getRoleRoute('student', nextPage);
    if (route) navigate(route);
  };

  return (
    <StudentApp
      page={page}
      navigate={goToPage}
      appearance={props.appearance}
      onAppearance={props.onAppearanceChange}
      onLogout={props.onLogout}
    />
  );
}

function SupervisorRoutes({
  profile,
  ...props
}: AppRouterProps & { profile: UserProfile }) {
  const location = useLocation();
  const navigate = useNavigate();
  const studentMatch = location.pathname.match(/^\/supervisor\/students\/(\d+)\/?$/);
  const showRequests = location.pathname.replace(/\/+$/, '') === SUPERVISOR_REQUESTS_ROUTE;
  const studentId = studentMatch ? Number(studentMatch[1]) : null;
  const locationState = location.state as { from?: string; topicId?: number } | null;
  const originPath = studentId
    ? locationState?.from ?? APP_ROUTES.nauchruk.students
    : location.pathname;
  const originPage = getPageForPath('nauchruk', originPath);
  const page = studentId ? 'students' : getPageForPath('nauchruk', location.pathname);

  if (!page) return <Navigate to={APP_ROUTES.nauchruk.dashboard} replace />;

  const goToPage = (nextPage: string) => {
    const route = getRoleRoute('nauchruk', nextPage);
    if (route) navigate(route);
  };
  const openStudent = (id: number) => {
    navigate(`/supervisor/students/${id}`, { state: { from: location.pathname } });
  };
  const selectStudent = (id: number | null) => {
    if (id !== null) {
      openStudent(id);
      return;
    }

    if (locationState?.from) {
      navigate(locationState.from, { replace: true });
    } else {
      navigate(APP_ROUTES.nauchruk.students, { replace: true });
    }
  };

  return (
    <Layout
      appearance={props.appearance}
      unreadCount={props.notifications.filter((item) => !item.is_read).length}
      userRole={profile.role}
      activeTab={page}
      onTabChange={(nextPage) => navigate(getRoleRoute('nauchruk', nextPage) ?? APP_ROUTES.nauchruk.dashboard)}
      userName={[profile.last_name, profile.first_name].filter(Boolean).join(' ')}
      onLogout={props.onLogout}
    >
      {(['dashboard', 'applications', 'students', 'reports', 'notifications', 'help', 'settings'] as const).map((section) => {
        const visible = page === section && studentId === null;
        const retained = studentId !== null && originPage === section;
        if (!visible && !retained) return null;

        return (
          <div key={section} hidden={!visible}>
            {section === 'dashboard' && (
              <SupervisorDashboardPage onOpenStudent={openStudent} refreshKey={studentId === null} />
            )}
            {section === 'applications' && (
              <>
                <nav aria-label="Темы и заявки">
                  <button type="button" aria-pressed={!showRequests}
                    onClick={() => navigate(APP_ROUTES.nauchruk.applications)}>Мои темы</button>
                  <button type="button" aria-pressed={showRequests}
                    onClick={() => navigate(SUPERVISOR_REQUESTS_ROUTE)}>Заявки студентов</button>
                </nav>
                {showRequests ? <SupervisorTopicsApplicationsPage /> : (
                  <SupervisorTopicsPage
                    initialTopicId={locationState?.topicId}
                    onOpenStudent={openStudent}
                    refreshKey={studentId === null}
                  />
                )}
              </>
            )}
            {section === 'students' && (
              <SupervisorStudentsPage
                studentId={null}
                onSelect={selectStudent}
                refreshKey={studentId === null}
              />
            )}
            {section === 'reports' && (
              <SupervisorReportsPage onOpenStudent={openStudent} refreshKey={studentId === null} />
            )}
            {section === 'notifications' && (
              <SupervisorNotifications
                items={props.notifications}
                onChange={props.onNotificationsChange}
                onOpenStudent={openStudent}
                loadError={props.notificationError}
              />
            )}
            {section === 'help' && (
              <SupervisorHelp
                onOpenTopic={(id) => navigate(APP_ROUTES.nauchruk.applications, { state: { topicId: id } })}
                onNavigate={goToPage}
                onOpenStudent={openStudent}
              />
            )}
            {section === 'settings' && (
              <SupervisorSettings value={props.appearance} onChange={props.onAppearanceChange} />
            )}
          </div>
        );
      })}
      {studentId !== null && (
        <SupervisorStudentsPage studentId={studentId} onSelect={selectStudent} />
      )}
    </Layout>
  );
}

function DepartmentRoutes({
  profile,
  ...props
}: AppRouterProps & { profile: UserProfile }) {
  const location = useLocation();
  const navigate = useNavigate();
  const page = getPageForPath('zavkaf', location.pathname);

  if (!page) return <Navigate to={APP_ROUTES.zavkaf.dashboard} replace />;

  const goToPage = (nextPage: string) => {
    navigate(getRoleRoute('zavkaf', nextPage) ?? APP_ROUTES.zavkaf.dashboard);
  };

  const handleOpenDetails = (type: DepartmentRequestType, id: number) => {
    navigate(
      `${APP_ROUTES.zavkaf['application-details']}?type=${encodeURIComponent(type)}&id=${id}`,
    );
  };

  const handleBackToApplications = (type?: DepartmentRequestType) => {
    const query = type ? `?type=${encodeURIComponent(type)}` : '';
    navigate(`${APP_ROUTES.zavkaf.applications}${query}`);
  };

  const handleOpenDecision = (type: DepartmentRequestType, id: number) => {
    navigate(
      `${APP_ROUTES.zavkaf['application-decision']}?type=${encodeURIComponent(type)}&id=${id}`,
    );
  };

  const handleBackToDetails = (type: DepartmentRequestType, id: number) => {
    navigate(
      `${APP_ROUTES.zavkaf['application-details']}?type=${encodeURIComponent(type)}&id=${id}`,
    );
  };

  const handleDecisionCompleted = (type: DepartmentRequestType, id: number) => {
    navigate(
      `${APP_ROUTES.zavkaf['application-details']}?type=${encodeURIComponent(type)}&id=${id}`,
      { replace: true },
    );
  };

  const sidebarActiveTab =
    page === 'application-details' || page === 'application-decision'
      ? 'applications'
      : page;

  return (
    <Layout
      appearance={props.appearance}
      userRole={profile.role}
      activeTab={sidebarActiveTab}
      onTabChange={goToPage}
      userName={[profile.last_name, profile.first_name].filter(Boolean).join(' ')}
      onLogout={props.onLogout}
    >
      {page === 'dashboard' && (
        <ZavkaDashboardPage
          onNavigate={goToPage}
          onOpenRequest={handleOpenDetails}
        />
      )}
      {page === 'applications' && (
        <ZavkaApplicationsPage
          onOpenDetails={handleOpenDetails}
          onNavigate={goToPage}
        />
      )}
      {page === 'application-details' && (
        <ZavkaApplicationDetailsPage
          onBackToApplications={handleBackToApplications}
          onProceedToDecision={handleOpenDecision}
        />
      )}
      {page === 'application-decision' && (
        <ZavkaApplicationDecisionPage
          onBackToDetails={handleBackToDetails}
          onDecisionCompleted={handleDecisionCompleted}
        />
      )}
      {page === 'supervisors' && <ZavkaSupervisorsPage />}
      {page === 'topics' && <ZavkaTopicsPage />}
      {page === 'reports' && <ZavkaReportsPage onNavigate={goToPage} />}
      {/* Временные заглушки разделов docs и help до реализации бизнес-логики */}
      {page === 'docs' && (
        <ZavkaSectionStubPage section="docs" onNavigate={goToPage} />
      )}
      {page === 'help' && (
        <ZavkaSectionStubPage section="help" onNavigate={goToPage} />
      )}
      {page === 'settings' && <SettingsPage onLogout={props.onLogout} />}
    </Layout>
  );
}

function AdminRoutes({
  profile,
  ...props
}: AppRouterProps & { profile: UserProfile }) {
  const location = useLocation();
  const page = getPageForPath('admin', location.pathname);
  if (!page) return <Navigate to={APP_ROUTES.admin.settings} replace />;

  return (
    <Layout
      appearance={props.appearance}
      userRole={profile.role}
      activeTab={page}
      userName={[profile.last_name, profile.first_name].filter(Boolean).join(' ')}
      onLogout={props.onLogout}
    >
      <SettingsPage onLogout={props.onLogout} />
    </Layout>
  );
}