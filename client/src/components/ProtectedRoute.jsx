import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../AuthContext';

// Route guard: requires login and (optionally) one of the given roles
export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <p className="center muted" role="status">Loading…</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}
