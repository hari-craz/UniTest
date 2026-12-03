import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthShell from '../components/layout/AuthShell.jsx';
import FormField from '../components/ui/FormField.jsx';
import PasswordField, { passwordStrength } from '../components/ui/PasswordField.jsx';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import { authApi, remember } from '../services/api.js';

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

export default function Signup() {
  const navigate = useNavigate();
  const toast = useToast();
  const [enabled, setEnabled] = useState(null); // null = checking
  const [f, setF] = useState({ name: '', slug: '', ownerName: '', ownerEmail: '', ownerPassword: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF((v) => ({ ...v, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };

  useEffect(() => {
    authApi.orgConfig().then((c) => setEnabled(Boolean(c?.selfSignup))).catch(() => setEnabled(false));
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    const slug = f.slug.trim().toLowerCase();
    const next = {};
    if (!f.name.trim()) next.name = 'Enter the institution name';
    if (!SLUG_RE.test(slug)) next.slug = 'Use 3–40 lowercase letters, digits or hyphens';
    if (!f.ownerName.trim()) next.ownerName = 'Enter your name';
    if (!/^\S+@\S+\.\S+$/.test(f.ownerEmail.trim())) next.ownerEmail = 'Enter a valid email';
    if (f.ownerPassword.length < 8) next.ownerPassword = 'Use at least 8 characters';
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    try {
      const body = await authApi.orgSignup({
        name: f.name.trim(), slug, ownerName: f.ownerName.trim(), ownerEmail: f.ownerEmail.trim(), ownerPassword: f.ownerPassword,
      });
      remember.set('unitest_org', body.org.slug);
      toast.success('Organization created. Sign in to continue.');
      navigate('/login', { replace: true });
    } catch (err) {
      setErrors({ form: err.message || 'Could not create the organization' });
      setBusy(false);
    }
  };

  if (enabled === null) {
    return <AuthShell title="Register your institution"><Skeleton h={44} /><Skeleton h={44} /><Skeleton h={44} /></AuthShell>;
  }
  if (!enabled) {
    return (
      <AuthShell title="Registration is closed">
        <EmptyState icon="lock" title="Self-service sign-up is off" compact action={<Button to="/login" variant="secondary">Back to sign in</Button>}>
          Ask the platform operator to create an organization for you.
        </EmptyState>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      wide
      title="Register your institution"
      subtitle="Start on the Free plan. You become the organization owner and can invite staff and students afterwards."
      footer={<Link to="/login">Back to sign in</Link>}
    >
      <form onSubmit={submit} className="stack" noValidate>
        <FormField label="Institution name" value={f.name} onChange={set('name')} error={errors.name} autoComplete="organization" />
        <FormField label="Institution code" value={f.slug} onChange={set('slug')} error={errors.slug} placeholder="my-college" autoCapitalize="none" spellCheck="false" hint="Students use this code to sign in. Lowercase letters, digits and hyphens." />
        <div className="form-grid">
          <FormField label="Your name" value={f.ownerName} onChange={set('ownerName')} error={errors.ownerName} autoComplete="name" />
          <FormField label="Your email" type="email" value={f.ownerEmail} onChange={set('ownerEmail')} error={errors.ownerEmail} autoComplete="email" />
        </div>
        <PasswordField label="Password (min 8 characters)" value={f.ownerPassword} onChange={set('ownerPassword')} error={errors.ownerPassword} strength={passwordStrength(f.ownerPassword)} autoComplete="new-password" />
        {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
        <Button type="submit" size="lg" block loading={busy}>Create organization</Button>
      </form>
    </AuthShell>
  );
}
