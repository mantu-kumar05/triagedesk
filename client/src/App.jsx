import { useCallback, useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';
import Login from './components/Login.jsx';
import Board from './components/Board.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(Boolean(getToken()));
  const [users, setUsers] = useState([]);

  // Restore the session if a token is saved.
  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => setToken(null))
      .finally(() => setChecking(false));
  }, []);

  const loadUsers = useCallback(async () => {
    const d = await api('/users');
    setUsers(d.users);
  }, []);
  useEffect(() => { if (user) loadUsers(); }, [user, loadUsers]);

  const logout = () => { setToken(null); setUser(null); };

  if (checking) return <p className="center">Loading…</p>;
  if (!user) return <Login onLogin={setUser} />;

  return (
    <div className="app">
      <header className="topbar">
        <h1>🎯 TriageDesk</h1>
        <span className="who">{user.name} ({user.role}) <button onClick={logout}>Log out</button></span>
      </header>
      <main><Board user={user} users={users} /></main>
    </div>
  );
}
