import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { Button, Logo, Spinner } from '../../components/ui';
import { IconAlert, IconEye, IconEyeOff, IconLock } from '../../components/Icons';

export default function LoginPage() {
  const { session, checking, login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (checking) return <div className="full-center"><Spinner /></div>;
  if (session) return <Navigate to={loc.state?.from || '/admin'} replace />;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) { setError('Enter your email and password.'); return; }
    setLoading(true);
    setError(null);
    try {
      await login(email.trim(), password, remember);
      nav(loc.state?.from || '/admin', { replace: true });
    } catch (err) {
      setError((err as Error).message || 'Sign-in failed.');
      setPassword('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <aside className="login-brand">
        <Logo inverted size={26} />
        <div className="login-brand-copy">
          <h2>Every team gets better, every time they meet.</h2>
          <p>Review feedback from the Alight pilot — responses, question-level analytics and form performance, in one private workspace.</p>
        </div>
        <span className="login-brand-foot">© {new Date().getFullYear()} Instill</span>
      </aside>
      <main className="login-main">
        <form className="login-card" onSubmit={onSubmit} noValidate>
          <div className="login-mobile-logo"><Logo inverted /></div>
          <span className="eyebrow"><IconLock size={13} /> Admin access</span>
          <h1>Sign in</h1>
          <p className="muted">Alight Pilot Experience Survey dashboard</p>

          <label className="field">
            <span className="field-label">Email</span>
            <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@company.com" autoFocus />
          </label>
          <label className="field">
            <span className="field-label">Password</span>
            <span className="input-with-btn">
              <input className="input" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••••••" />
              <button type="button" className="icon-btn" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <IconEyeOff /> : <IconEye />}</button>
            </span>
          </label>
          <label className="check-row">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            <span>Keep me signed in for 7 days on this device</span>
          </label>

          {error && <div className="form-error" role="alert"><IconAlert size={16} /> {error}</div>}

          <Button variant="primary" size="lg" type="submit" loading={loading} className="btn-block">{loading ? 'Signing in…' : 'Sign in'}</Button>
          <p className="login-foot">Access is restricted to the configured survey administrator. There is no self-registration.</p>
        </form>
      </main>
    </div>
  );
}
