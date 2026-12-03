import EmptyState from '../ui/EmptyState.jsx';
import { useShell } from '../layout/AppShell.jsx';

/** Shows children only when the signed-in admin holds one of `perm` (space separated, any-of). */
export default function Gate({ perm, children }) {
  const { can } = useShell();
  if (can(perm)) return children;
  return (
    <div className="card">
      <EmptyState icon="lock" title="You do not have access to this section">
        Ask an organization owner to grant the permission, or use another section from the menu.
      </EmptyState>
    </div>
  );
}
