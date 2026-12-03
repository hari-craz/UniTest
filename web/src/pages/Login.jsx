import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthShell from '../components/layout/AuthShell.jsx';
import FormField from '../components/ui/FormField.jsx';
import PasswordField from '../components/ui/PasswordField.jsx';
import Button from '../components/ui/Button.jsx';
import LoginSwitcher from '../components/auth/LoginSwitcher.jsx';
import ChangePasswordModal from '../components/auth/ChangePasswordModal.jsx';
import { useLogin } from '../hooks/useLogin.js';
import { useToast } from '../components/ui/Toast.jsx';
import { authApi, remember } from '../services/api.js';

/** Unified sign-in: tries student first, then staff/admin (same order as the original). */
export default function Login() {
  const [params] = useSearchParams();
  const toast = useToast();
  const { studentLogin, finishStudent, staffLogin } = useLogin();
  const [org, setOrg] = useState(() => (params.get('org') || remember.get('unitest_org')).toLowerCase());
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null);
  const [selfSignup, setSelfSignup] = useState(false);

  useEffect(() => {
    authApi.orgConfig().then((c) => setSelfSignup(Boolean(c?.selfSignup))).catch(() => {});
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!id.trim()) next.id = 'Enter register number or email';
    if (!pw) next.pw = 'Enter your password';
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    let orgCodeMissing = false;
    try {
      try {
        const res = await studentLogin(id, pw, org.trim().toLowerCase());
        if (res.mustChangePassword) setPending(res.pending);
        return;
      } catch (err) {
        if (err?.code === 'ORG_SUSPENDED') { setErrors({ pw: err.message }); return; }
        // Several organizations exist and no code was given: still try staff,
        // whose email identifies the organization on its own.
        orgCodeMissing = err?.code === 'ORG_REQUIRED';
      }
      await staffLogin(id, pw, 'auto');
    } catch {
      setErrors({
        org: orgCodeMissing ? 'Students: enter your institution code' : undefined,
        pw: 'Invalid credentials',
      });
      toast.error(orgCodeMissing ? 'Check your credentials or institution code' : 'Invalid username or password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Sign in"
      subtitle="Students use their register number. Staff and admins use their email."
      footer={(
        <>
          {selfSignup && <span>New institution? <Link to="/signup">Register it</Link></span>}
          <span><Link to="/landing">What is UniTest?</Link></span>
        </>
      )}
    >
      <LoginSwitcher current="unified" />
      <form onSubmit={submit} className="stack" noValidate>
        <FormField
          label="Institution code"
          value={org}
          onChange={(e) => { setOrg(e.target.value); setErrors((x) => ({ ...x, org: undefined })); }}
          error={errors.org}
          hint="Students only. Ask your institution if you are unsure."
          autoCapitalize="none"
          spellCheck="false"
          autoComplete="organization"
        />
        <FormField
          label="Register number or email"
          value={id}
          onChange={(e) => { setId(e.target.value); setErrors((x) => ({ ...x, id: undefined })); }}
          error={errors.id}
          autoComplete="username"
          autoCapitalize="none"
        />
        <PasswordField
          label="Password"
          value={pw}
          onChange={(e) => { setPw(e.target.value); setErrors((x) => ({ ...x, pw: undefined })); }}
          error={errors.pw}
          autoComplete="current-password"
        />
        <Button type="submit" size="lg" block loading={busy}>Sign in</Button>
      </form>
      {pending && <ChangePasswordModal pending={pending} onDone={finishStudent} />}
    </AuthShell>
  );
}
