import { Outlet } from 'react-router-dom';
import { StudentProvider } from '../../context/StudentContext.jsx';

/** Mounts the shared student data once for every /student/* page. */
export default function StudentScope() {
  return <StudentProvider><Outlet /></StudentProvider>;
}
