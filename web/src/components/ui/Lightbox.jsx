import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import './Lightbox.css';

/** Full-size image viewer. `images` is a list of URLs; `start` is the initially shown index. */
export default function Lightbox({ images, start = 0, onClose }) {
  const [i, setI] = useState(start);
  const count = images.length;

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') setI((n) => (n + 1) % count);
      else if (e.key === 'ArrowLeft') setI((n) => (n - 1 + count) % count);
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [count, onClose]);

  return createPortal(
    <div className="lb" role="dialog" aria-modal="true" aria-label="Image viewer" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <button type="button" className="lb-btn lb-close" aria-label="Close image viewer" onClick={onClose} autoFocus><Icon name="close" /></button>
      {count > 1 && <button type="button" className="lb-btn lb-prev" aria-label="Previous image" onClick={() => setI((n) => (n - 1 + count) % count)}><Icon name="arrowLeft" /></button>}
      <img src={images[i]} alt={`Image ${i + 1} of ${count}`} />
      {count > 1 && <button type="button" className="lb-btn lb-next" aria-label="Next image" onClick={() => setI((n) => (n + 1) % count)}><Icon name="arrowRight" /></button>}
      {count > 1 && <span className="lb-count">{i + 1} / {count}</span>}
    </div>,
    document.body,
  );
}
