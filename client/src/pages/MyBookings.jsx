import { useEffect, useState } from 'react';
import { api } from '../api';
import Pagination from '../components/Pagination';
import StatusBadge from '../components/StatusBadge';
import { fmtDateTime } from '../utils';

export default function MyBookings() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ data: [], totalPages: 1 });
  const [state, setState] = useState('loading');

  const load = () => {
    setState('loading');
    api('/bookings/mine', { params: { status, page, limit: 8 } })
      .then((d) => { setResult(d); setState('ready'); })
      .catch(() => setState('error'));
  };
  useEffect(load, [status, page]); // eslint-disable-line

  const cancel = async (id) => {
    if (!window.confirm('Cancel this booking?')) return;
    await api(`/bookings/${id}/cancel`, { method: 'PATCH' });
    load();
  };

  return (
    <>
      <h1>My bookings</h1>
      <div className="card row">
        <label>Status
          <select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }}>
            <option value="">All</option>
            {['pending', 'approved', 'rejected', 'cancelled', 'completed'].map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
      </div>
      {state === 'loading' && <p className="muted" role="status">Loading…</p>}
      {state === 'error' && <div className="alert" role="alert">Failed to load bookings.</div>}
      {state === 'ready' && result.data.length === 0 && <p className="muted">No bookings found.</p>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Resource</th><th>From</th><th>To</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {result.data.map((b) => (
              <tr key={b.id}>
                <td>{b.resource_name}<div className="muted small">{b.location}</div></td>
                <td>{fmtDateTime(b.start_time)}</td>
                <td>{fmtDateTime(b.end_time)}</td>
                <td><StatusBadge status={b.status} />{b.review_note && <div className="muted small">{b.review_note}</div>}</td>
                <td>{['pending', 'approved'].includes(b.status) && <button className="btn danger" onClick={() => cancel(b.id)}>Cancel</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} totalPages={result.totalPages} onChange={setPage} />
    </>
  );
}
