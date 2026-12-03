import { useEffect, useState } from 'react';
import Modal from '../ui/Modal.jsx';
import Button from '../ui/Button.jsx';
import PasswordField, { passwordStrength } from '../ui/PasswordField.jsx';

/** Set a password (own account, or a student's). `onSubmit(password)` should throw on failure. */
export default function PasswordModal({ open, title, intro, initial = '', strength = false, minLength = 6, onSubmit, onClose }) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (open) { setValue(initial); setError(''); setBusy(false); } }, [open, initial]);

  const submit = async (e) => {
    e.preventDefault();
    if (value.length < minLength) { setError(`Use at least ${minLength} characters`); return; }
    setBusy(true);
    try {
      await onSubmit(value);
    } catch (err) {
      setError(err.message || 'Failed to update password');
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <form onSubmit={submit} className="stack" noValidate>
        {intro && <p className="muted">{intro}</p>}
        <PasswordField
          label="New password"
          value={value}
          onChange={(e) => { setValue(e.target.value); setError(''); }}
          error={error}
          strength={strength ? passwordStrength(value) : undefined}
          autoComplete="new-password"
          data-autofocus
        />
        <Button type="submit" block loading={busy}>Update password</Button>
      </form>
    </Modal>
  );
}
