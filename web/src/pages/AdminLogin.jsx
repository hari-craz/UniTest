import { useState } from 'react';
import AuthShell from '../components/layout/AuthShell.jsx';
import FormField from '../components/ui/FormField.jsx';
import PasswordField from '../components/ui/PasswordField.jsx';
import Button from '../components/ui/Button.jsx';
import Icon from '../components/ui/Icon.jsx';
import LoginSwitcher from '../components/auth/LoginSwitcher.jsx';
import { useLogin } from '../hooks/useLogin.js';
import { useToast } from '../components/ui/Toast.jsx';
import { authApi } from '../services/api.js';

export default function AdminLogin() {
  const toast = useToast();
  const { staffLogin } = useLogin();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [recoverOpen, setRecoverOpen] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !pw) { setError('Enter email and password'); return; }
    setBusy(true);
    try {
      await staffLogin(email, pw, 'admin');
    } catch (err) {
      const msg = err?.code === 'NOT_ADMIN' ? err.message : 'Invalid super admin credentials';
      setError(msg);
      toast.error(err?.code === 'NOT_ADMIN' ? 'Access denied' : 'Login failed');
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Admin sign in" subtitle="For organization owners and administrators.">
      <LoginSwitcher current="admin" />
      <form onSubmit={submit} className="stack" noValidate>
        <FormField label="Email or username" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoCapitalize="none" />
        <PasswordField label="Password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" error={error} />
        <Button type="submit" size="lg" block loading={busy}>Sign in</Button>
      </form>
      <button type="button" className="link-btn" aria-expanded={recoverOpen} onClick={() => setRecoverOpen((o) => !o)}>
        {recoverOpen ? 'Hide password reset' : 'Forgot password?'}
        <Icon name={recoverOpen ? 'chevronDown' : 'chevronRight'} size={16} />
      </button>
      {recoverOpen && <RecoverForm onDone={(newPassword) => { setPw(newPassword); setRecoverOpen(false); }} />}
    </AuthShell>
  );
}

function RecoverForm({ onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ token: '', email: '', newPassword: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((v) => ({ ...v, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const token = f.token.trim();
    const email = f.email.trim().toLowerCase();
    if (!token || !email || !f.newPassword || !f.confirmPassword) { setError('All recovery fields are required'); return; }
    if (f.newPassword.length < 6) { setError('New password must be at least 6 characters'); return; }
    if (f.newPassword !== f.confirmPassword) { setError('New password and confirm password do not match'); return; }
    setBusy(true);
    try {
      await authApi.recoverAdminPassword({ token, email, newPassword: f.newPassword, confirmPassword: f.confirmPassword });
      toast.success('Password reset. Sign in with your new password.');
      onDone(f.newPassword);
    } catch (err) {
      setError(err.message || 'Recovery failed');
      toast.error('Password recovery failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="stack recover" noValidate>
      <h3>Reset admin password</h3>
      <PasswordField label="Resync token" value={f.token} onChange={set('token')} autoComplete="off" hint="The RESYNC_TOKEN configured on the server." />
      <FormField label="Admin username or email" value={f.email} onChange={set('email')} autoCapitalize="none" />
      <PasswordField label="New password" value={f.newPassword} onChange={set('newPassword')} autoComplete="new-password" hint="At least 6 characters." />
      <PasswordField label="Confirm new password" value={f.confirmPassword} onChange={set('confirmPassword')} autoComplete="new-password" error={error} />
      <Button type="submit" variant="secondary" block loading={busy}>Reset password</Button>
    </form>
  );
}
