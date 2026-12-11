import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import Resources from './pages/Resources';
import ResourceDetail from './pages/ResourceDetail';
import MyBookings from './pages/MyBookings';
import Review from './pages/Review';
import Dashboard from './pages/Dashboard';
import AdminResources from './pages/AdminResources';
import AdminUsers from './pages/AdminUsers';

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route path="/" element={<Resources />} />
        <Route path="/resources/:id" element={<ResourceDetail />} />
        <Route path="/my-bookings" element={<MyBookings />} />
        <Route path="/review" element={<ProtectedRoute roles={['staff', 'admin']}><Review /></ProtectedRoute>} />
        <Route path="/dashboard" element={<ProtectedRoute roles={['staff', 'admin']}><Dashboard /></ProtectedRoute>} />
        <Route path="/admin/resources" element={<ProtectedRoute roles={['admin']}><AdminResources /></ProtectedRoute>} />
        <Route path="/admin/users" element={<ProtectedRoute roles={['admin']}><AdminUsers /></ProtectedRoute>} />
      </Route>
      <Route path="*" element={<p className="center">Page not found.</p>} />
    </Routes>
  );
}
