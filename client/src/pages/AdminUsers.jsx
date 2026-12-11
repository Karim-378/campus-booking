import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import Pagination from '../components/Pagination';

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [filters, setFilters] = useState({ search: '', role: '' });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ data: [], totalPages: 1 });
  const [form, setForm] = useState({ full_name: '', email: '', password: '', role: 'staff' });
  const [error, setError] = useState('');

  const load = () => api('/users', { params: { ...filters, page, limit: 8 } }).then(setResult).catch((e) => setError(e.message));
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [filters, page]); // eslint-disable-line

  const update = async (id, patch) => {
    setError('');
    try { await api(`/users/${id}`, { method: 'PATCH', body: patch }); load(); } catch (e) { setError(e.message); }
  };

  const create = async (e) => {
    e.preventDefault(); setError('');
    try { await api('/users', { method: 'POST', body: form }); setForm({ full_name: '', email: '', password: '', role: 'staff' }); load(); }
    catch (err) { setError(err.details?.map((d) => d.message).join(', ') || err.message); }
  };

  return (
    <>
      <h1>Users</h1>
      {error && <div className="alert" role="alert">{error}</div>}
      <form className="card filters" onSubmit={create}>
        <label>Full name<input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></label>
        <label>Email<input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label>Password<input type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
        <label>Role
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option>student</option><option>staff</option><option>admin</option>
          </select>
        </label>
        <button className="btn primary">Add user</button>
      </form>

      <div className="card filters">
        <label>Search<input value={filters.search} onChange={(e) => { setPage(1); setFilters({ ...filters, search: e.target.value }); }} /></label>
        <label>Role
          <select value={filters.role} onChange={(e) => { setPage(1); setFilters({ ...filters, role: e.target.value }); }}>
            <option value="">All</option><option>student</option><option>staff</option><option>admin</option>
          </select>
        </label>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Department</th><th>Role</th><th>Active</th></tr></thead>
          <tbody>
            {result.data.map((u) => (
              <tr key={u.id}>
                <td>{u.full_name}</td><td>{u.email}</td><td>{u.department_name || '—'}</td>
                <td>
                  <select aria-label={`Role for ${u.full_name}`} value={u.role} disabled={u.id === me.id} onChange={(e) => update(u.id, { role: e.target.value })}>
                    <option>student</option><option>staff</option><option>admin</option>
                  </select>
                </td>
                <td><input type="checkbox" aria-label={`Active: ${u.full_name}`} checked={u.is_active} disabled={u.id === me.id} onChange={(e) => update(u.id, { is_active: e.target.checked })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} totalPages={result.totalPages} onChange={setPage} />
    </>
  );
}
