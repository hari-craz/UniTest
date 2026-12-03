import { useState } from 'react';
import AuthShell from '../components/layout/AuthShell.jsx';
import FormField from '../components/ui/FormField.jsx';
import PasswordField from '../components/ui/PasswordField.jsx';
import Button from '../components/ui/Button.jsx';
import LoginSwitcher from '../components/auth/LoginSwitcher.jsx';
import { useLogin } from '../hooks/useLogin.js';
import { useToast } from '../components/ui/Toast.jsx';
import { remember } from '../services/api.js';

const EMAIL_KEY = 'chemtest_staff_email';

export default function StaffLogin() {
  const toast = useToast();
  const { staffLogin } = useLogin();
  const saved = remember.get(EMAIL_KEY);
  const [email, setEmail] = useState(saved);
  const [keep, setKeep] = useState(Boolean(saved));
  const [pw, setPw] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (email.trim().length < 3) next.email = 'Enter your username or email';
    if (!pw) next.pw = 'Enter your password';
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      remember.set(EMAIL_KEY, keep ? email.trim().toLowerCase() : '');
      await staffLogin(email, pw, 'staff');
    } catch {
      setErrors({ pw: 'Incorrect credentials' });
      toast.error('Invalid email or password');
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Staff sign in" subtitle="Grade submissions, manage records and message students.">
      <LoginSwitcher current="staff" />
      <form onSubmit={submit} className="stack" noValidate>
        <FormField label="Email or username" value={email} onChange={(e) => { setEmail(e.target.value); setErrors((x) => ({ ...x, email: undefined })); }} error={errors.email} autoComplete="username" autoCapitalize="none" />
        <PasswordField label="Password" value={pw} onChange={(e) => { setPw(e.target.value); setErrors((x) => ({ ...x, pw: undefined })); }} error={errors.pw} autoComplete="current-password" />
        <label className="check">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          <span>Remember my email on this device</span>
        </label>
        <Button type="submit" size="lg" block loading={busy}>Sign in</Button>
        <p className="field-hint">Forgot your password? Ask an administrator to reset it.</p>
      </form>
    </AuthShell>
  );
}
