import { useState } from 'react';
import Modal from '../ui/Modal.jsx';
import Button from '../ui/Button.jsx';
import PasswordField, { passwordStrength } from '../ui/PasswordField.jsx';
import { authApi } from '../../services/api.js';

/** Forced first-login password change for students. Cannot be dismissed. */
export default function ChangePasswordModal({ pending, onDone }) {
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!next || next.length < 6) errs.next = 'Use at least 6 characters';
    else if (next === pending.regNo) errs.next = 'Choose a different password';
    if (next !== confirm) errs.confirm = 'Passwords do not match';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await authApi.studentChangePassword(next, pending.token);
      onDone(pending);
    } catch {
      setErrors({ next: 'Failed to update password' });
      setBusy(false);
    }
  };

  return (
    <Modal open title="Set a new password" size="sm" dismissible={false}>
      <form onSubmit={submit} className="stack" noValidate>
        <p className="muted">This is your first sign-in. Choose a password only you know.</p>
        <PasswordField label="New password" value={next} onChange={(e) => setNext(e.target.value)} error={errors.next} strength={passwordStrength(next)} autoComplete="new-password" data-autofocus />
        <PasswordField label="Confirm password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} autoComplete="new-password" />
        <Button type="submit" block loading={busy}>Save and continue</Button>
      </form>
    </Modal>
  );
}
