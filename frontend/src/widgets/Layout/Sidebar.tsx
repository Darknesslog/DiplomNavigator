import { useState } from "react";
import {
  GraduationCap,
  PanelLeftClose,
  PanelLeftOpen,
  type LucideIcon,
} from "lucide-react";
import "./Sidebar.css";

export interface SidebarItem {
  key: string;
  label: string;
  Icon: LucideIcon;
}

const storageKey = "diplomnavigator.sidebar.expanded";

export function useSidebar() {
  const [expanded, setExpanded] = useState(() => {
    try {
      return localStorage.getItem(storageKey) !== "false";
    } catch {
      return true;
    }
  });

  function toggle() {
    const next = !expanded;
    setExpanded(next);
    try {
      localStorage.setItem(storageKey, String(next));
    } catch {
      // The sidebar remains usable when storage is unavailable.
    }
  }

  return { expanded, toggle };
}

interface SidebarProps {
  expanded: boolean;
  toggle: () => void;
  items: SidebarItem[];
  active?: string;
  navigate?: (page: string) => void;
  unreadCount?: number;
}

export function Sidebar({
  expanded,
  toggle,
  items,
  active,
  navigate,
  unreadCount = 0,
}: SidebarProps) {
  const label = expanded ? "Открепить сайдбар" : "Закрепить сайдбар";
  const ToggleIcon = expanded ? PanelLeftClose : PanelLeftOpen;

  return (
    <aside className="sup-sidebar sup-pinned shared-sidebar">
      <div className="sup-brand">
        <span className="sup-brand-icon">
          <GraduationCap size={23} />
        </span>
        {expanded && <strong>ДипломНавигатор</strong>}
        <div className="sup-controls sidebar-toggle">
          <button
            type="button"
            title={label}
            aria-label={label}
            aria-expanded={expanded}
            onClick={toggle}
          >
            <ToggleIcon size={18} />
          </button>
        </div>
      </div>
      <nav aria-label="Основная навигация">
        {items.map(({ key, label: itemLabel, Icon }) => (
          <button
            type="button"
            key={key}
            title={itemLabel}
            aria-label={itemLabel}
            aria-current={active === key ? "page" : undefined}
            className={active === key ? "active" : ""}
            onClick={() => navigate?.(key)}
          >
            <Icon size={23} />
            {expanded && <span className="sidebar-label">{itemLabel}</span>}
            {key === "notifications" && unreadCount > 0 && (
              <span className="sx-count">{unreadCount}</span>
            )}
          </button>
        ))}
      </nav>
    </aside>
  );
}
