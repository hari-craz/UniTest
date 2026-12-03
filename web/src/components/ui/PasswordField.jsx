import { useId, useState } from 'react';
import Icon from './Icon.jsx';
import './PasswordField.css';

/** Labelled password input with a show/hide toggle. Pass `strength` (0-3) to show a meter. */
export default function PasswordField({ label, error, hint, strength, className = '', ...rest }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const levels = ['Weak', 'Fair', 'Good', 'Strong'];
  return (
    <div className={`field ${className}`.trim()}>
      <label htmlFor={id}>{label}</label>
      <div className="pw-wrap">
        <input
          id={id}
          className="input"
          type={shown ? 'text' : 'password'}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
          {...rest}
        />
        <button type="button" className="pw-eye" aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} onClick={() => setShown((s) => !s)}>
          <Icon name={shown ? 'eyeOff' : 'eye'} size={18} />
        </button>
      </div>
      {strength !== undefined && rest.value ? (
        <div className="pw-meter" aria-live="polite">
          <span className="pw-bar"><span className={`pw-fill s${strength}`} style={{ width: `${(strength + 1) * 25}%` }} /></span>
          <span className={`pw-text s${strength}`}>{levels[strength]}</span>
        </div>
      ) : null}
      {hint && !error && <span id={`${id}-hint`} className="field-hint">{hint}</span>}
      {error && <span id={`${id}-err`} className="field-error" role="alert">{error}</span>}
    </div>
  );
}

// Same scoring as the original login page.
export function passwordStrength(v) {
  let s = 0;
  if (v.length >= 6) s++;
  if (v.length >= 10) s++;
  if (/[A-Z]/.test(v) && /[0-9]/.test(v)) s++;
  return Math.min(s, 3);
}
