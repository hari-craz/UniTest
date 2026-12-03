import { useState } from 'react';
import AuthShell from '../components/layout/AuthShell.jsx';
import FormField from '../components/ui/FormField.jsx';
import PasswordField from '../components/ui/PasswordField.jsx';
import Button from '../components/ui/Button.jsx';
import LoginSwitcher from '../components/auth/LoginSwitcher.jsx';
import ChangePasswordModal from '../components/auth/ChangePasswordModal.jsx';
import { useLogin } from '../hooks/useLogin.js';
import { useToast } from '../components/ui/Toast.jsx';
import { remember } from '../services/api.js';

export default function StudentLogin() {
  const toast = useToast();
  const { studentLogin, finishStudent } = useLogin();
  const [org, setOrg] = useState(() => remember.get('unitest_org').toLowerCase());
  const [reg, setReg] = useState('');
  const [pw, setPw] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!reg.trim()) next.reg = 'Enter your register number';
    if (!pw) next.pw = 'Enter your password';
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await studentLogin(reg, pw, org.trim().toLowerCase());
      if (res.mustChangePassword) setPending(res.pending);
    } catch (err) {
      const message = err?.code === 'ORG_REQUIRED' ? 'Enter your institution code' : (err?.message || 'Invalid credentials');
      setErrors({ pw: message });
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Student sign in" subtitle="Use the register number your institution gave you.">
      <LoginSwitcher current="student" />
      <form onSubmit={submit} className="stack" noValidate>
        <FormField label="Institution code" value={org} onChange={(e) => setOrg(e.target.value)} autoCapitalize="none" spellCheck="false" hint="Leave blank if your institution is the only one on this server." />
        <FormField label="Register number" value={reg} onChange={(e) => { setReg(e.target.value); setErrors((x) => ({ ...x, reg: undefined })); }} error={errors.reg} autoComplete="username" autoCapitalize="characters" />
        <PasswordField label="Password" value={pw} onChange={(e) => { setPw(e.target.value); setErrors((x) => ({ ...x, pw: undefined })); }} error={errors.pw} autoComplete="current-password" />
        <Button type="submit" size="lg" block loading={busy}>Sign in</Button>
      </form>
      {pending && <ChangePasswordModal pending={pending} onDone={finishStudent} />}
    </AuthShell>
  );
}
