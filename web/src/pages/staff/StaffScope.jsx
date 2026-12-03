import { Outlet } from 'react-router-dom';
import { StaffProvider } from '../../context/StaffContext.jsx';

/** Mounts the shared staff data once for every /staff/* page. */
export default function StaffScope() {
  return <StaffProvider><Outlet /></StaffProvider>;
}
