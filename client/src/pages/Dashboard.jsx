import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api';

const COLORS = { approved: '#22c55e', pending: '#f59e0b', rejected: '#ef4444', cancelled: '#94a3b8', completed: '#6366f1' };

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { api('/dashboard/stats').then(setStats).catch((e) => setError(e.message)); }, []);

  if (error) return <div className="alert" role="alert">{error}</div>;
  if (!stats) return <p className="muted" role="status">Loading dashboard…</p>;

  const t = stats.totals;
  return (
    <>
      <h1>Analytics dashboard</h1>
      <div className="kpis">
        {[['Total bookings', t.bookings], ['Pending review', t.pending], ['Active resources', t.resources], ['Active users', t.users], ['Booked hours (30d)', stats.bookedHours30d]].map(([k, v]) => (
          <div className="card kpi" key={k}><div className="muted small">{k}</div><div className="kpi-value">{v}</div></div>
        ))}
      </div>

      <div className="charts">
        <section className="card" aria-label="Bookings per day">
          <h2>Bookings per day (last 14 days)</h2>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={stats.perDay}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="day" tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(d) => d.slice(5)} />
              <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip />
              <Line type="monotone" dataKey="count" stroke="#818cf8" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </section>

        <section className="card" aria-label="Bookings by status">
          <h2>Bookings by status</h2>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={stats.byStatus} dataKey="count" nameKey="status" outerRadius={90} label>
                {stats.byStatus.map((s) => <Cell key={s.status} fill={COLORS[s.status] || '#64748b'} />)}
              </Pie>
              <Legend />
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </section>

        <section className="card" aria-label="Most booked resources">
          <h2>Top 5 resources</h2>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={stats.topResources} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis type="number" allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <YAxis type="category" dataKey="name" width={110} tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#38bdf8" />
            </BarChart>
          </ResponsiveContainer>
        </section>

        <section className="card" aria-label="Bookings by resource type">
          <h2>Usage by resource type</h2>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={stats.byType}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#a78bfa" />
            </BarChart>
          </ResponsiveContainer>
        </section>
      </div>
    </>
  );
}
