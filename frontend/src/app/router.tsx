import { useEffect, useState } from "react";
import { NotificationsPage } from "../pages/notifications/NotificationsPage";
import {
  fetchNotifications,
  markNotificationRead,
  type Notification,
} from "../shared/api/notifications";
import { SupportPage } from "../pages/student/StudentSupportPage";
import "../pages/student/StudentShared.css";
import {
  Navigate,
  useLocation,
  useNavigate,
  useRoutes,
} from "react-router-dom";
import type { Appearance } from "../entities/user/supervisorAccount";
import type { UserProfile } from "../shared/api/auth";
import type { SupervisorNotification } from "../entities/user/supervisorAccount";
import {
  APP_ROUTES,
  getHomeRoute,
  getPageForPath,
  getRoleRoute,
} from "./routes";
import { LoginPage } from "../pages/login/LoginPage";
import { StudentApp } from "../pages/student/StudentApp";
import { SupervisorDashboardPage } from "../pages/supervisor/SupervisorDashboardPage";
import { SupervisorStudentsPage } from "../pages/supervisor/SupervisorStudentsPage";
import { SupervisorTopicsPage } from "../pages/supervisor/SupervisorTopicsPage";
import { SupervisorReportsPage } from "../pages/supervisor/SupervisorReportsPage";
import {
  SupervisorHelp,
  SupervisorNotifications,
  SupervisorSettings,
} from "../pages/supervisor/SupervisorExtras";
import { ZavkaApplicationsPage } from "../pages/zavkaf/ZavkaApplicationsPage";
import { ZavkaDashboardPage } from "../pages/zavkaf/ZavkaDashboardPage";
import { ZavkaSupervisorsPage } from "../pages/zavkaf/ZavkaSupervisorsPage";
import { ZavkaReportsPage } from "../pages/zavkaf/ZavkaReportsPage";
import { ZavkaDocumentsPage } from "../pages/zavkaf/ZavkaDocumentsPage";
import { ZavkaTopicsPage } from "../pages/zavkaf/ZavkaTopicsPage";
import { SettingsPage } from "../pages/settings/SettingsPage";
import { Layout } from "../widgets/Layout/Layout";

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
  const homeRoute = profile ? getHomeRoute(profile) : "/login";

  const routes = useRoutes([
    {
      path: "/login",
      element: profile ? (
        <Navigate to={homeRoute} replace />
      ) : (
        <LoginPage onLoginSuccess={props.onLoginSuccess} />
      ),
    },
    {
      path: "/student/*",
      element:
        profile?.role === "student" ? (
          <StudentRoutes {...props} />
        ) : (
          <Navigate to={homeRoute} replace />
        ),
    },
    {
      path: "/supervisor/*",
      element:
        profile?.role === "nauchruk" ? (
          <SupervisorRoutes {...props} profile={profile} />
        ) : (
          <Navigate to={homeRoute} replace />
        ),
    },
    {
      path: "/department/*",
      element:
        profile?.role === "zavkaf" ? (
          <DepartmentRoutes {...props} profile={profile} />
        ) : (
          <Navigate to={homeRoute} replace />
        ),
    },
    {
      path: "/admin/*",
      element:
        profile?.role === "admin" ? (
          <AdminRoutes {...props} profile={profile} />
        ) : (
          <Navigate to={homeRoute} replace />
        ),
    },
    { path: "*", element: <Navigate to={homeRoute} replace /> },
  ]);

  if (isBootstrapping) return <div className="loading-screen">Загрузка...</div>;
  return routes;
}

function StudentRoutes({ ...props }: AppRouterProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const page = getPageForPath("student", location.pathname);
  if (!page) return <Navigate to={APP_ROUTES.student.catalog} replace />;

  const goToPage = (nextPage: string) => {
    const route = getRoleRoute("student", nextPage);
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
  const studentMatch = location.pathname.match(
    /^\/supervisor\/students\/(\d+)$/,
  );
  const studentId = studentMatch ? Number(studentMatch[1]) : null;
  const locationState = location.state as {
    from?: string;
    topicId?: number;
  } | null;
  const originPath = studentId
    ? (locationState?.from ?? APP_ROUTES.nauchruk.students)
    : location.pathname;
  const originPage = getPageForPath("nauchruk", originPath);
  const page = studentId
    ? "students"
    : getPageForPath("nauchruk", location.pathname);

  if (!page) return <Navigate to={APP_ROUTES.nauchruk.dashboard} replace />;

  const goToPage = (nextPage: string) => {
    const route = getRoleRoute("nauchruk", nextPage);
    if (route) navigate(route);
  };
  const openStudent = (id: number) => {
    navigate(`/supervisor/students/${id}`, {
      state: { from: location.pathname },
    });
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
      onTabChange={(nextPage) =>
        navigate(
          getRoleRoute("nauchruk", nextPage) ?? APP_ROUTES.nauchruk.dashboard,
        )
      }
      userName={[profile.last_name, profile.first_name]
        .filter(Boolean)
        .join(" ")}
      onLogout={props.onLogout}
    >
      {(
        [
          "dashboard",
          "applications",
          "students",
          "reports",
          "notifications",
          "help",
          "settings",
        ] as const
      ).map((section) => {
        const visible = page === section && studentId === null;
        const retained = studentId !== null && originPage === section;
        if (!visible && !retained) return null;

        return (
          <div key={section} hidden={!visible}>
            {section === "dashboard" && (
              <SupervisorDashboardPage
                onOpenStudent={openStudent}
                refreshKey={studentId === null}
              />
            )}
            {section === "applications" && (
              <SupervisorTopicsPage
                initialTopicId={locationState?.topicId}
                onOpenStudent={openStudent}
                refreshKey={studentId === null}
              />
            )}
            {section === "students" && (
              <SupervisorStudentsPage
                studentId={null}
                onSelect={selectStudent}
                refreshKey={studentId === null}
              />
            )}
            {section === "reports" && (
              <SupervisorReportsPage
                onOpenStudent={openStudent}
                refreshKey={studentId === null}
              />
            )}
            {section === "notifications" && (
              <SupervisorNotifications
                items={props.notifications}
                onChange={props.onNotificationsChange}
                onOpenStudent={openStudent}
                loadError={props.notificationError}
              />
            )}
            {section === "help" && (
              <SupervisorHelp
                onOpenTopic={(id) =>
                  navigate(APP_ROUTES.nauchruk.applications, {
                    state: { topicId: id },
                  })
                }
                onNavigate={goToPage}
                onOpenStudent={openStudent}
              />
            )}
            {section === "settings" && (
              <SupervisorSettings
                value={props.appearance}
                onChange={props.onAppearanceChange}
              />
            )}
          </div>
        );
      })}
      {studentId !== null && (
        <SupervisorStudentsPage
          studentId={studentId}
          onSelect={selectStudent}
        />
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
  const page = getPageForPath("zavkaf", location.pathname);
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    fetchNotifications("zavkaf")
      .then((value) => {
        if (active) setItems(value);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Не удалось загрузить уведомления",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile.id]);
  if (!page) return <Navigate to={APP_ROUTES.zavkaf.dashboard} replace />;

  return (
    <Layout
      appearance={props.appearance}
      profile={profile}
      unreadCount={items.filter((item) => !item.is_read).length}
      userRole={profile.role}
      activeTab={page}
      onTabChange={(nextPage) =>
        navigate(
          getRoleRoute("zavkaf", nextPage) ?? APP_ROUTES.zavkaf.dashboard,
        )
      }
      userName={[profile.last_name, profile.first_name]
        .filter(Boolean)
        .join(" ")}
      onLogout={props.onLogout}
    >
      {page === "dashboard" && <ZavkaDashboardPage />}
      {page === "applications" && <ZavkaApplicationsPage />}
      {page === "supervisors" && <ZavkaSupervisorsPage />}
      {page === "reports" && <ZavkaReportsPage />}
      {page === "settings" && (
        <SupervisorSettings
          value={props.appearance}
          onChange={props.onAppearanceChange}
        />
      )}
      {page === "notifications" && (
        <NotificationsPage
          items={items}
          loading={loading}
          loadError={error}
          onMarkRead={async (id) =>
            setItems(await markNotificationRead("zavkaf", id))
          }
        />
      )}
      {page === "help" && (
        <div className="st-page">
          <SupportPage />
        </div>
      )}
      {page === "topics" && <ZavkaTopicsPage />}
      {page === "documents" && <ZavkaDocumentsPage />}
    </Layout>
  );
}

function AdminRoutes({
  profile,
  ...props
}: AppRouterProps & { profile: UserProfile }) {
  const location = useLocation();
  const page = getPageForPath("admin", location.pathname);
  if (!page) return <Navigate to={APP_ROUTES.admin.settings} replace />;

  return (
    <Layout
      appearance={props.appearance}
      userRole={profile.role}
      activeTab={page}
      userName={[profile.last_name, profile.first_name]
        .filter(Boolean)
        .join(" ")}
      onLogout={props.onLogout}
    >
      <SettingsPage onLogout={props.onLogout} />
    </Layout>
  );
}
