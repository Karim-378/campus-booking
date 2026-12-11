import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import NotificationBell from './NotificationBell';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  const isStaff = user.role === 'staff' || user.role === 'admin';

  const link = (to, label) => (
    <NavLink to={to} end onClick={() => setMenu(false)} className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
      {label}
    </NavLink>
  );

  return (
    <div className="app">
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="topbar">
        <div className="brand">🏫 Campus Booking</div>
        <button className="btn menu-btn" aria-label="Toggle menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>☰</button>
        <nav className={menu ? 'nav open' : 'nav'} aria-label="Main">
          {link('/', 'Resources')}
          {link('/my-bookings', 'My bookings')}
          {isStaff && link('/review', 'Review requests')}
          {isStaff && link('/dashboard', 'Dashboard')}
          {user.role === 'admin' && link('/admin/resources', 'Manage resources')}
          {user.role === 'admin' && link('/admin/users', 'Users')}
        </nav>
        <div className="userbox">
          <NotificationBell />
          <span className="muted small hide-sm">{user.full_name} · <em>{user.role}</em></span>
          <button className="btn" onClick={async () => { await logout(); navigate('/login'); }}>Logout</button>
        </div>
      </header>
      <main id="main" className="container"><Outlet /></main>
    </div>
  );
}
