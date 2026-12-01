import type { ReactNode } from "react";

interface AccountMenuProps {
  profile: {
    first_name: string;
    last_name: string;
    middle_name: string | null;
    email: string;
  };
  roleLabel: string;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onLogout?: () => void;
  details?: ReactNode;
  actions?: ReactNode;
}

export function AccountMenu({
  profile,
  roleLabel,
  open,
  onToggle,
  onClose,
  onLogout,
  details,
  actions,
}: AccountMenuProps) {
  const initials = `${profile.first_name.charAt(0)}${profile.last_name.charAt(0)}`;
  return (
    <>
      <button
        type="button"
        className="sx-profile-trigger"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span>
          <strong>
            {profile.first_name} {profile.middle_name}
          </strong>
          <small>{roleLabel}</small>
        </span>
        <span className="sup-avatar">{initials}</span>
      </button>
      {open && (
        <>
          <button
            type="button"
            className="sx-dismiss"
            aria-label="Закрыть профиль"
            onClick={onClose}
          />
          <article className="sx-popover">
            <span className="sup-avatar">{initials}</span>
            <h3>
              {profile.last_name} {profile.first_name} {profile.middle_name}
            </h3>
            <p>{roleLabel}</p>
            <dl>
              <dt>Электронная почта</dt>
              <dd>{profile.email}</dd>
              <dt>Роль</dt>
              <dd>{roleLabel}</dd>
              {details}
            </dl>
            {actions}
            {onLogout && (
              <button type="button" onClick={onLogout}>
                Выйти
              </button>
            )}
          </article>
        </>
      )}
    </>
  );
}
