import { useMemo } from 'react';
import { startOfWeek } from '../utils';

const HOURS = Array.from({ length: 12 }, (_, i) => i + 8); // 08:00 - 19:00

// Weekly availability calendar. Click a free slot to pre-fill the booking form.
export default function WeekCalendar({ weekStart, bookings, onPrev, onNext, onPick }) {
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => { const d = new Date(startOfWeek(weekStart)); d.setDate(d.getDate() + i); return d; }),
    [weekStart]
  );

  const slotBooking = (day, hour) => {
    const s = new Date(day); s.setHours(hour, 0, 0, 0);
    const e = new Date(s.getTime() + 36e5);
    return bookings.find((b) => new Date(b.start_time) < e && new Date(b.end_time) > s);
  };

  return (
    <section aria-label="Weekly availability calendar" className="card">
      <div className="row between">
        <button className="btn" onClick={onPrev} aria-label="Previous week">◀</button>
        <strong>{days[0].toLocaleDateString([], { month: 'short', day: 'numeric' })} – {days[6].toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</strong>
        <button className="btn" onClick={onNext} aria-label="Next week">▶</button>
      </div>
      <div className="table-wrap">
        <table className="calendar">
          <thead>
            <tr>
              <th scope="col">Time</th>
              {days.map((d) => <th scope="col" key={d.toISOString()}>{d.toLocaleDateString([], { weekday: 'short', day: 'numeric' })}</th>)}
            </tr>
          </thead>
          <tbody>
            {HOURS.map((h) => (
              <tr key={h}>
                <th scope="row">{String(h).padStart(2, '0')}:00</th>
                {days.map((d) => {
                  const b = slotBooking(d, h);
                  const slot = new Date(d); slot.setHours(h, 0, 0, 0);
                  const past = slot < new Date();
                  if (b) {
                    return <td key={d.toISOString()} className={`slot ${b.status}`} title={`${b.status}`}><span className="sr-only">Booked ({b.status})</span>●</td>;
                  }
                  return (
                    <td key={d.toISOString()} className="slot free">
                      <button disabled={past} className="slot-btn" onClick={() => onPick(slot)} aria-label={`Book ${d.toDateString()} ${h}:00`}>+</button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">● Green = approved · Amber = pending · “+” = free slot</p>
    </section>
  );
}
