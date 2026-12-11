import { useEffect, useState } from 'react';
import { api } from '../api';
import Pagination from '../components/Pagination';

const EMPTY = { name: '', description: '', location: '', capacity: 1, resource_type_id: '', amenity_ids: [] };

export default function AdminResources() {
  const [meta, setMeta] = useState({ types: [], amenities: [] });
  const [result, setResult] = useState({ data: [], totalPages: 1 });
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');

  const load = () => api('/resources', { params: { page, limit: 8 } }).then(setResult).catch((e) => setError(e.message));
  useEffect(() => { api('/resources/meta').then(setMeta); }, []);
  useEffect(() => { load(); }, [page]); // eslint-disable-line

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const fd = new FormData();
    ['name', 'description', 'location', 'capacity', 'resource_type_id'].forEach((k) => fd.append(k, form[k] ?? ''));
    fd.append('amenity_ids', form.amenity_ids.join(','));
    if (file) fd.append('image', file);
    try {
      await api(editing ? `/resources/${editing}` : '/resources', { method: editing ? 'PUT' : 'POST', form: fd });
      setForm(EMPTY); setEditing(null); setFile(null); e.target.reset(); load();
    } catch (err) { setError(err.details?.map((d) => `${d.field}: ${d.message}`).join(', ') || err.message); }
  };

  const edit = (r) => {
    setEditing(r.id);
    setForm({ name: r.name, description: r.description || '', location: r.location || '', capacity: r.capacity, resource_type_id: r.resource_type_id,
      amenity_ids: meta.amenities.filter((a) => r.amenities.includes(a.name)).map((a) => a.id) });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = async (id) => {
    if (!window.confirm('Deactivate this resource?')) return;
    await api(`/resources/${id}`, { method: 'DELETE' });
    load();
  };

  const toggleAmenity = (id) => setForm({ ...form, amenity_ids: form.amenity_ids.includes(id) ? form.amenity_ids.filter((x) => x !== id) : [...form.amenity_ids, id] });

  return (
    <>
      <h1>Manage resources</h1>
      <form className="card" onSubmit={submit}>
        <h2>{editing ? 'Edit resource' : 'Add resource'}</h2>
        {error && <div className="alert" role="alert">{error}</div>}
        <div className="filters">
          <label>Name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label>Type
            <select required value={form.resource_type_id} onChange={(e) => setForm({ ...form, resource_type_id: e.target.value })}>
              <option value="">Select…</option>
              {meta.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <label>Location<input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></label>
          <label>Capacity<input type="number" min="1" required value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></label>
          <label>Image (PNG/JPG, max 3MB)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files[0])} /></label>
        </div>
        <label>Description<input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <fieldset>
          <legend>Amenities</legend>
          <div className="chips-pick">
            {meta.amenities.map((a) => (
              <label key={a.id} className="check"><input type="checkbox" checked={form.amenity_ids.includes(a.id)} onChange={() => toggleAmenity(a.id)} /> {a.name}</label>
            ))}
          </div>
        </fieldset>
        <div className="row">
          <button className="btn primary">{editing ? 'Save changes' : 'Create'}</button>
          {editing && <button type="button" className="btn" onClick={() => { setEditing(null); setForm(EMPTY); }}>Cancel</button>}
        </div>
      </form>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Type</th><th>Location</th><th>Capacity</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {result.data.map((r) => (
              <tr key={r.id}>
                <td>{r.name}</td><td>{r.type_name}</td><td>{r.location}</td><td>{r.capacity}</td>
                <td className="actions"><button className="btn" onClick={() => edit(r)}>Edit</button><button className="btn danger" onClick={() => remove(r.id)}>Deactivate</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} totalPages={result.totalPages} onChange={setPage} />
    </>
  );
}
