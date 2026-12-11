import { useEffect, useState } from 'react';
import { api } from '../api';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';
import { fmtDateTime } from '../utils';

export default function Review() {
  const [filters, setFilters] = useState({ status: 'pending', search: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ data: [], totalPages: 1 });
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');

  const load = () => {
    setState('loading');
    const params = { ...filters, page, limit: 8 };
    if (params.from) params.from = new Date(params.from).toISOString();
    if (params.to) params.to = new Date(params.to + 'T23:59:59').toISOString();
    api('/bookings', { params }).then((d) => { setResult(d); setState('ready'); }).catch(() => setState('error'));
  };
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [filters, page]); // eslint-disable-line

  const decide = async (id, decision) => {
    const note = decision === 'rejected' ? window.prompt('Reason for rejection (optional)') : '';
    if (note === null) return;
    setError('');
    try { await api(`/bookings/${id}/review`, { method: 'PATCH', body: { decision, note: note || undefined } }); load(); }
    catch (e) { setError(e.message); }
  };

  const set = (k) => (e) => { setPage(1); setFilters({ ...filters, [k]: e.target.value }); };

  return (
    <>
      <h1>Review booking requests</h1>
      <form className="card filters" onSubmit={(e) => e.preventDefault()}>
        <label>Status
          <select value={filters.status} onChange={set('status')}>
            <option value="">All</option>
            {['pending', 'approved', 'rejected', 'cancelled', 'completed'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label>Search<input value={filters.search} onChange={set('search')} placeholder="User or resource" /></label>
        <label>From<input type="date" value={filters.from} onChange={set('from')} /></label>
        <label>To<input type="date" value={filters.to} onChange={set('to')} /></label>
      </form>
      {error && <div className="alert" role="alert">{error}</div>}
      {state === 'loading' && <p className="muted" role="status">Loading…</p>}
      {state === 'error' && <div className="alert" role="alert">Failed to load.</div>}
      {state === 'ready' && result.data.length === 0 && <p className="muted">Nothing to show.</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>User</th><th>Resource</th><th>When</th><th>Purpose</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {result.data.map((b) => (
              <tr key={b.id}>
                <td>{b.user_name}<div className="muted small">{b.user_email}</div></td>
                <td>{b.resource_name}</td>
                <td>{fmtDateTime(b.start_time)}<div className="muted small">→ {fmtDateTime(b.end_time)}</div></td>
                <td>{b.purpose || '—'}</td>
                <td><StatusBadge status={b.status} /></td>
                <td className="actions">
                  {b.status === 'pending' && (
                    <>
                      <button className="btn primary" onClick={() => decide(b.id, 'approved')}>Approve</button>
                      <button className="btn danger" onClick={() => decide(b.id, 'rejected')}>Reject</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} totalPages={result.totalPages} onChange={setPage} />
    </>
  );
}
