import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthShell from '../components/layout/AuthShell.jsx';
import FormField from '../components/ui/FormField.jsx';
import PasswordField from '../components/ui/PasswordField.jsx';
import Button from '../components/ui/Button.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { authApi } from '../services/api.js';

export default function PlatformLogin() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const body = await authApi.platformLogin(email.trim(), pw);
      signIn('platform', { token: body.token, name: body.admin.name, email: body.admin.email });
      navigate('/platform', { replace: true });
    } catch (err) {
      setError(err.status === 429 ? err.message : 'Invalid credentials');
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Platform console" subtitle="Operators only. Manage organizations, plans and usage.">
      <form onSubmit={submit} className="stack" noValidate>
        <FormField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        <PasswordField label="Password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" error={error} required />
        <Button type="submit" size="lg" block loading={busy}>Sign in</Button>
      </form>
    </AuthShell>
  );
}
