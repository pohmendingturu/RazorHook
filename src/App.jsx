import { useEffect, useState } from 'react';
import AuthPage from './pages/AuthPage';
import VaultPage from './pages/VaultPage';
import {
  clearAuthSession,
  fetchCurrentAdmin,
  getAuthToken,
  saveAuthSession
} from './lib/api';

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const token = getAuthToken();
      if (!token) return null;
      const saved = JSON.parse(sessionStorage.getItem('razorhook_session') || 'null');
      return saved?.role === 'admin' ? saved : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;

    fetchCurrentAdmin()
      .then(adminUser => {
        if (adminUser?.role === 'admin') {
          setUser(adminUser);
          saveAuthSession(token, adminUser);
        }
      })
      .catch(() => {
        if (!getAuthToken()) {
          setUser(null);
        }
      });
  }, []);

  const handleAuthSuccess = authPayload => {
    const adminUser = authPayload?.user || authPayload;
    const token = authPayload?.token || '';
    if (adminUser?.role !== 'admin' || !token) return;

    saveAuthSession(token, adminUser);
    setUser(adminUser);
  };

  const handleLogout = () => {
    clearAuthSession();
    setUser(null);
  };

  if (!user) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />;
  }

  return <VaultPage user={user} onLogout={handleLogout} />;
}