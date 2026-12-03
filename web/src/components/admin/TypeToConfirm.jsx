import { useEffect, useState } from 'react';
import Modal from '../ui/Modal.jsx';
import Button from '../ui/Button.jsx';
import FormField from '../ui/FormField.jsx';

/** Destructive confirmation that requires typing an exact phrase. */
export default function TypeToConfirm({ open, title, message, phrase, confirmLabel = 'Delete', loading, onConfirm, onCancel }) {
  const [value, setValue] = useState('');
  useEffect(() => { if (open) setValue(''); }, [open]);
  const match = value === phrase;
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={(
        <>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button variant="danger" disabled={!match} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
        </>
      )}
    >
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (match) onConfirm(); }}>
        <p className="muted">{message}</p>
        <FormField label={`Type ${phrase} to confirm`} value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" data-autofocus />
      </form>
    </Modal>
  );
}
