import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, API_URL } from '../api';
import Pagination from '../components/Pagination';

export default function Resources() {
  const [meta, setMeta] = useState({ types: [], amenities: [], departments: [] });
  const [filters, setFilters] = useState({ search: '', type: '', minCapacity: '', start: '', end: '' });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ data: [], totalPages: 1, total: 0 });
  const [state, setState] = useState('loading'); // loading | ready | error

  useEffect(() => { api('/resources/meta').then(setMeta).catch(() => {}); }, []);

  useEffect(() => {
    setState('loading');
    const t = setTimeout(() => {
      const params = { ...filters, page, limit: 9 };
      if (!(filters.start && filters.end)) { delete params.start; delete params.end; }
      else { params.start = new Date(filters.start).toISOString(); params.end = new Date(filters.end).toISOString(); }
      api('/resources', { params })
        .then((d) => { setResult(d); setState('ready'); })
        .catch(() => setState('error'));
    }, 250); // debounce typing
    return () => clearTimeout(t);
  }, [filters, page]);

  const change = (k) => (e) => { setPage(1); setFilters({ ...filters, [k]: e.target.value }); };
  const img = (u) => (u ? (u.startsWith('/') ? `${API_URL}${u}` : u) : null);

  return (
    <>
      <h1>Available resources</h1>
      <form className="card filters" onSubmit={(e) => e.preventDefault()} aria-label="Filter resources">
        <label>Search<input value={filters.search} onChange={change('search')} placeholder="Name or location" /></label>
        <label>Type
          <select value={filters.type} onChange={change('type')}>
            <option value="">All</option>
            {meta.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label>Min capacity<input type="number" min="1" value={filters.minCapacity} onChange={change('minCapacity')} /></label>
        <label>Free from<input type="datetime-local" value={filters.start} onChange={change('start')} /></label>
        <label>Free until<input type="datetime-local" value={filters.end} onChange={change('end')} /></label>
      </form>

      {state === 'loading' && <p className="muted" role="status">Loading resources…</p>}
      {state === 'error' && <div className="alert" role="alert">Could not load resources. Please try again.</div>}
      {state === 'ready' && result.data.length === 0 && <p className="muted">No resources match your filters.</p>}

      <div className="grid">
        {result.data.map((r) => (
          <article key={r.id} className="card resource">
            <div className="thumb" aria-hidden={!img(r.image_url)}>
              {img(r.image_url) ? <img src={img(r.image_url)} alt={r.name} /> : <span>{r.type_name === 'Lab Computer' ? '💻' : r.type_name === 'Lecture Hall' ? '🎓' : '📚'}</span>}
            </div>
            <h2>{r.name}</h2>
            <p className="muted small">{r.type_name} · {r.location || 'Campus'} · 👥 {r.capacity}</p>
            <ul className="chips">{r.amenities.map((a) => <li key={a}>{a}</li>)}</ul>
            <Link className="btn primary" to={`/resources/${r.id}`}>View & book</Link>
          </article>
        ))}
      </div>
      <Pagination page={page} totalPages={result.totalPages} onChange={setPage} />
    </>
  );
}
