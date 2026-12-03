import { forwardRef, useId } from 'react';

/** Label + control + error wiring in one place. `as` = 'input' | 'select' | 'textarea'. */
const FormField = forwardRef(function FormField({ label, error, hint, as: Tag = 'input', className = '', children, ...rest }, ref) {
  const id = useId();
  const cls = Tag === 'select' ? 'select' : Tag === 'textarea' ? 'textarea' : 'input';
  return (
    <div className={`field ${className}`.trim()}>
      <label htmlFor={id}>{label}</label>
      <Tag
        id={id}
        ref={ref}
        className={cls}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
        {...rest}
      >
        {children}
      </Tag>
      {hint && !error && <span id={`${id}-hint`} className="field-hint">{hint}</span>}
      {error && <span id={`${id}-err`} className="field-error" role="alert">{error}</span>}
    </div>
  );
});

export default FormField;
