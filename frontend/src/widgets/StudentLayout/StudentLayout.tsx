import { StudentProfileMenu } from "./StudentProfileMenu";
import {
  Bell,
  Briefcase,
  FilePenLine,
  Headphones,
  List,
  Settings,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Appearance } from "../../entities/user/supervisorAccount";
import "../../pages/supervisor/SupervisorExtras.css";
import "../Layout/Layout.css";
import { Sidebar, useSidebar, type SidebarItem } from "../Layout/Sidebar";

interface StudentLayoutProps {
  children: ReactNode;
  page: string;
  navigate: (page: string) => void;
  appearance: Appearance;
  onLogout: () => void;
  hasWork: boolean;
}

export function StudentLayout({
  children,
  page,
  navigate,
  appearance,
  onLogout,
  hasWork,
}: StudentLayoutProps) {
  const sidebar = useSidebar();
  const items: SidebarItem[] = [
    { key: "catalog", label: "Каталог тем", Icon: List },
    { key: "my-work", label: "Моя работа", Icon: Briefcase },
    ...(hasWork ? [{ key: "stages", label: "Этапы ВКР", Icon: List }] : []),
    { key: "applications", label: "Мои заявки", Icon: FilePenLine },
    { key: "notifications", label: "Уведомления", Icon: Bell },
    { key: "support", label: "Поддержка", Icon: Headphones },
    { key: "settings", label: "Настройки", Icon: Settings },
  ];
  return (
    <div
      data-theme={appearance.theme}
      data-font={appearance.font}
      className={`sup-shell shared-shell student-shell ${sidebar.expanded ? "" : "sup-collapsed"}`}
    >
      <Sidebar {...sidebar} items={items} active={page} navigate={navigate} />
      <div className="sup-main">
        <header className="sup-header">
          <StudentProfileMenu onLogout={onLogout} />
        </header>
        <main className="sup-content">{children}</main>
      </div>
    </div>
  );
}
