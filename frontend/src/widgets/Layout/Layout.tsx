import { ProfileMenu } from "../StudentLayout/StudentProfileMenu";
import {
  fetchDepartmentProfile,
  updateDepartmentProfile,
} from "../../shared/api/departmentProfile";
import type { UserProfile } from "../../shared/api/auth";
import type { ReactNode } from "react";
import {
  ChartLine,
  Users,
  BookOpen,
  FileText,
  Bell,
  CircleHelp,
  Settings,
  List,
  Briefcase,
  Headphones,
  Folder,
} from "lucide-react";
import "./Layout.css";
import "../../pages/supervisor/SupervisorExtras.css";
import { SupervisorProfileMenu } from "./SupervisorProfile";
import { Sidebar, useSidebar, type SidebarItem } from "./Sidebar";
import type { Appearance } from "../../entities/user/supervisorAccount";

interface LayoutProps {
  children: ReactNode;
  appearance?: Appearance;
  unreadCount?: number;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  userRole: "student" | "nauchruk" | "zavkaf" | "admin";
  userName: string;
  profile?: UserProfile;
  onLogout?: () => void;
}

const settings = { key: "settings", label: "Настройки", Icon: Settings };
const itemsByRole: Record<LayoutProps["userRole"], SidebarItem[]> = {
  nauchruk: [
    { key: "dashboard", label: "Главная", Icon: ChartLine },
    { key: "students", label: "Мои студенты", Icon: Users },
    { key: "applications", label: "Мои темы", Icon: BookOpen },
    { key: "reports", label: "Отчёты", Icon: FileText },
    { key: "notifications", label: "Уведомления", Icon: Bell },
    { key: "help", label: "Помощь", Icon: CircleHelp },
    settings,
  ],
  zavkaf: [
    { key: "dashboard", label: "Главная", Icon: ChartLine },
    { key: "applications", label: "Заявки", Icon: FileText },
    { key: "supervisors", label: "Руководители и студенты", Icon: Users },
    { key: "topics", label: "Темы кафедры", Icon: BookOpen },
    { key: "reports", label: "Отчёты", Icon: FileText },
    { key: "documents", label: "Документы", Icon: Folder },
    { key: "notifications", label: "Уведомления", Icon: Bell },
    { key: "help", label: "Поддержка", Icon: Headphones },
    settings,
  ],
  student: [
    { key: "catalog", label: "Каталог тем", Icon: List },
    { key: "my-work", label: "Моя работа", Icon: Briefcase },
    settings,
  ],
  admin: [settings],
};

const roleLabels = {
  student: "Студент",
  nauchruk: "Научный руководитель",
  zavkaf: "Заведующий кафедрой",
  admin: "Администратор",
};

export function Layout({
  children,
  appearance,
  unreadCount,
  activeTab,
  onTabChange,
  userRole,
  userName,
  profile,
  onLogout,
}: LayoutProps) {
  const sidebar = useSidebar();
  return (
    <div
      data-theme={appearance?.theme}
      data-font={appearance?.font}
      className={`sup-shell shared-shell ${userRole === "zavkaf" ? "department-shell" : ""} ${sidebar.expanded ? "" : "sup-collapsed"}`}
    >
      <Sidebar
        {...sidebar}
        items={itemsByRole[userRole]}
        active={activeTab}
        navigate={onTabChange}
        unreadCount={unreadCount}
      />
      <div className="sup-main">
        <header className="sup-header">
          {userRole === "nauchruk" ? (
            <SupervisorProfileMenu onLogout={onLogout} />
          ) : userRole === "zavkaf" && profile ? (
            <ProfileMenu
              key={profile.id}
              roleLabel={roleLabels[userRole]}
              onLogout={onLogout}
              load={fetchDepartmentProfile}
              update={updateDepartmentProfile}
            />
          ) : (
            <>
              <div className="profile-info">
                <span>{userName}</span>
                <small>{roleLabels[userRole]}</small>
              </div>
              <button className="nav-btn" onClick={onLogout}>
                Выйти
              </button>
            </>
          )}
        </header>
        <main className="sup-content">{children}</main>
      </div>
    </div>
  );
}
