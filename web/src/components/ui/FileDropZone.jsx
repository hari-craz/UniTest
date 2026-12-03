import { useId, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import './FileDropZone.css';

/** Drag-and-drop + click/keyboard file picker. Calls onFiles(File[]). */
export default function FileDropZone({ onFiles, accept, multiple = true, title = 'Drag and drop files here', hint = 'or click to browse', formats, disabled = false, error }) {
  const inputRef = useRef(null);
  const [over, setOver] = useState(false);
  const errId = useId();

  const take = (list) => {
    const files = [...(list || [])];
    if (files.length) onFiles(files);
  };

  return (
    <div className="dz-wrap">
      <button
        type="button"
        className={`dz${over ? ' over' : ''}${error ? ' bad' : ''}`}
        disabled={disabled}
        aria-describedby={error ? errId : undefined}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}
      >
        <span className="dz-icon"><Icon name="upload" size={22} /></span>
        <strong>{title}</strong>
        <span className="muted">{hint}</span>
        {formats && <span className="dz-formats">{formats}</span>}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        onChange={(e) => { take(e.target.files); e.target.value = ''; }}
      />
      {error && <span id={errId} className="field-error" role="alert">{error}</span>}
    </div>
  );
}
