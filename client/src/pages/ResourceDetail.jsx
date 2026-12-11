import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api';
import WeekCalendar from '../components/WeekCalendar';
import { startOfWeek, toLocalInput, validateBooking } from '../utils';

export default function ResourceDetail() {
  const { id } = useParams();
  const [resource, setResource] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [weekStart, setWeekStart] = useState(startOfWeek(new Date()));
  const [form, setForm] = useState({ start: '', end: '', purpose: '' });
  const [msg, setMsg] = useState(null);
  const [loadError, setLoadError] = useState('');

  const loadBookings = useCallback(() => {
    const to = new Date(weekStart); to.setDate(to.getDate() + 7);
    return api(`/resources/${id}/bookings`, { params: { from: weekStart.toISOString(), to: to.toISOString() } }).then(setBookings);
  }, [id, weekStart]);

  useEffect(() => { api(`/resources/${id}`).then(setResource).catch((e) => setLoadError(e.message)); }, [id]);
  useEffect(() => { loadBookings().catch(() => {}); }, [loadBookings]);

  const errors = validateBooking(form);
  const touched = form.start || form.end;

  const pick = (slot) => {
    const end = new Date(slot.getTime() + 36e5);
    setForm({ ...form, start: toLocalInput(slot), end: toLocalInput(end) });
  };

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    if (Object.keys(errors).length) return;
    try {
      await api('/bookings', {
        method: 'POST',
        body: { resource_id: id, start_time: new Date(form.start).toISOString(), end_time: new Date(form.end).toISOString(), purpose: form.purpose },
      });
      setMsg({ type: 'ok', text: 'Booking request sent! You will be notified once it is reviewed.' });
      setForm({ start: '', end: '', purpose: '' });
      loadBookings();
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  };

  if (loadError) return <div className="alert" role="alert">{loadError}</div>;
  if (!resource) return <p className="muted" role="status">Loading…</p>;

  return (
    <>
      <h1>{resource.name}</h1>
      <p className="muted">{resource.type_name} · {resource.location} · capacity {resource.capacity}</p>
      {resource.description && <p>{resource.description}</p>}
      <ul className="chips">{resource.amenities.map((a) => <li key={a}>{a}</li>)}</ul>

      <div className="two-col">
        <WeekCalendar
          weekStart={weekStart}
          bookings={bookings}
          onPrev={() => { const d = new Date(weekStart); d.setDate(d.getDate() - 7); setWeekStart(d); }}
          onNext={() => { const d = new Date(weekStart); d.setDate(d.getDate() + 7); setWeekStart(d); }}
          onPick={pick}
        />
        <form className="card" onSubmit={submit} noValidate>
          <h2>Request a booking</h2>
          {msg && <div className={msg.type === 'ok' ? 'success' : 'alert'} role="alert">{msg.text}</div>}
          <label>Start
            <input type="datetime-local" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} aria-invalid={!!(touched && errors.start)} />
            {touched && errors.start && <span className="field-error">{errors.start}</span>}
          </label>
          <label>End
            <input type="datetime-local" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} aria-invalid={!!(touched && errors.end)} />
            {touched && errors.end && <span className="field-error">{errors.end}</span>}
          </label>
          <label>Purpose
            <input value={form.purpose} maxLength={255} onChange={(e) => setForm({ ...form, purpose: e.target.value })} placeholder="e.g. Group project meeting" />
          </label>
          <button className="btn primary" disabled={!touched || Object.keys(errors).length > 0}>Submit request</button>
        </form>
      </div>
    </>
  );
}
