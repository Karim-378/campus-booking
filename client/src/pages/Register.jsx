import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name: '', email: '', password: '' });
  const [touched, setTouched] = useState({});
  const [error, setError] = useState('');

  const errors = {};
  if (form.full_name.trim().length < 2) errors.full_name = 'Enter your full name';
  if (!/^\S+@\S+\.\S+$/.test(form.email)) errors.email = 'Enter a valid email';
  if (form.password.length < 8) errors.password = 'Password must be at least 8 characters';

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const blur = (k) => () => setTouched({ ...touched, [k]: true });

  useEffect(() => { document.title = 'Register · Campus Booking'; }, []);

  const submit = async (e) => {
    e.preventDefault();
    setTouched({ full_name: true, email: true, password: true });
    if (Object.keys(errors).length) return;
    try { await register(form); navigate('/'); } catch (err) { setError(err.message); }
  };

  const field = (k, label, type = 'text') => (
    <label>{label}
      <input type={type} value={form[k]} onChange={set(k)} onBlur={blur(k)} aria-invalid={!!(touched[k] && errors[k])} aria-describedby={`${k}-err`} />
      {touched[k] && errors[k] && <span id={`${k}-err`} className="field-error" role="alert">{errors[k]}</span>}
    </label>
  );

  return (
    <main className="auth-page">
      <form className="card auth-card" onSubmit={submit} noValidate>
        <h1>Create account</h1>
        {error && <div className="alert" role="alert">{error}</div>}
        {field('full_name', 'Full name')}
        {field('email', 'Email', 'email')}
        {field('password', 'Password', 'password')}
        <button className="btn primary">Register</button>
        <p className="small">Already registered? <Link to="/login">Sign in</Link></p>
      </form>
    </main>
  );
}
