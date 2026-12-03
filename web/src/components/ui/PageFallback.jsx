import { Skeleton } from './Skeleton.jsx';

/** Suspense fallback for lazy routes: a calm skeleton, never a spinner. */
export default function PageFallback() {
  return (
    <div className="container" style={{ paddingBlock: 48, display: 'grid', gap: 16 }} role="status" aria-label="Loading page">
      <Skeleton h={36} w="40%" r={10} />
      <Skeleton h={16} w="60%" />
      <Skeleton h={220} r={18} />
    </div>
  );
}
