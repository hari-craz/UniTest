import './Skeleton.css';

export function Skeleton({ w = '100%', h = 16, r = 8, className = '', style }) {
  return <span className={`skeleton ${className}`.trim()} style={{ width: w, height: h, borderRadius: r, ...style }} aria-hidden="true" />;
}

export function SkeletonText({ lines = 3 }) {
  return (
    <div className="skeleton-text" role="status" aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => <Skeleton key={i} h={14} w={i === lines - 1 ? '60%' : '100%'} />)}
    </div>
  );
}

export function SkeletonCard({ lines = 3 }) {
  return (
    <div className="card skeleton-card" role="status" aria-label="Loading">
      <Skeleton h={20} w="40%" r={6} />
      <SkeletonText lines={lines} />
    </div>
  );
}

export function SkeletonRows({ rows = 5, cols = 4 }) {
  return (
    <div className="skeleton-rows" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, r) => (
        <div className="skeleton-row" key={r} style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
          {Array.from({ length: cols }, (_, c) => <Skeleton key={c} h={14} />)}
        </div>
      ))}
    </div>
  );
}

export default Skeleton;
