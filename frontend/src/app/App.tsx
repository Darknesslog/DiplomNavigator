import { useEffect, useState } from 'react';
import { clearSession, getMe } from '../shared/api/auth';
import type { UserProfile } from '../shared/api/auth';
import { readAppearance, saveAppearance } from '../shared/api/supervisorAppearance';
import { fetchSupervisorNotifications } from '../shared/api/supervisorAccount';
import type { SupervisorNotification } from '../entities/user/supervisorAccount';
import { AppRouter } from './router';
import { StandMonitor, standEnabled } from './Stand';

export const App = () => {
  const [appearance, setAppearance] = useState(readAppearance);
  const [notificationError, setNotificationError] = useState('');
  const [notifications, setNotifications] = useState<SupervisorNotification[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(
    () => Boolean(localStorage.getItem('access_token')),
  );
  const userRole = profile?.role;

  useEffect(() => {
    if (!localStorage.getItem('access_token')) return;

    getMe()
      .then(setProfile)
      .catch(() => clearSession())
      .finally(() => setIsBootstrapping(false));
  }, []);

  useEffect(() => {
    if (userRole !== 'nauchruk') return;

    let active = true;
    fetchSupervisorNotifications()
      .then((items) => {
        if (active) {
          setNotifications(items);
          setNotificationError('');
        }
      })
      .catch(() => {
        if (active) setNotificationError('Не удалось загрузить уведомления');
      });

    return () => {
      active = false;
    };
  }, [userRole]);

  useEffect(() => {
    saveAppearance(appearance);
  }, [appearance]);

  const handleLogin = (currentProfile: UserProfile) => {
    setProfile(currentProfile);
  };

  const handleLogout = () => {
    clearSession();
    setProfile(null);
    setNotifications([]);
    setNotificationError('');
  };

  return <>
    {standEnabled && <StandMonitor profile={profile} />}
    <AppRouter
      profile={profile}
      isBootstrapping={isBootstrapping}
      appearance={appearance}
      onAppearanceChange={setAppearance}
      notifications={notifications}
      onNotificationsChange={setNotifications}
      notificationError={notificationError}
      onLoginSuccess={handleLogin}
      onLogout={handleLogout}
    />
  </>;
};
