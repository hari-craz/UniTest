import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { CommandPaletteProvider } from './components/ui/CommandPalette.jsx';
import PageFallback from './components/ui/PageFallback.jsx';
import ScrollManager from './components/ScrollManager.jsx';
import { RedirectIfSignedIn, RequireSplash } from './components/RouteGuards.jsx';

const Splash = lazy(() => import('./pages/Splash.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const StudentLogin = lazy(() => import('./pages/StudentLogin.jsx'));
const StaffLogin = lazy(() => import('./pages/StaffLogin.jsx'));
const AdminLogin = lazy(() => import('./pages/AdminLogin.jsx'));
const PlatformLogin = lazy(() => import('./pages/PlatformLogin.jsx'));
const Signup = lazy(() => import('./pages/Signup.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

// Public sign-in pages: splash gate once per tab, and skip straight to the app if a session is still valid.
const gated = (el) => <RequireSplash><RedirectIfSignedIn>{el}</RedirectIfSignedIn></RequireSplash>;

export default function App() {
  return (
    <CommandPaletteProvider>
      <ScrollManager />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<Splash />} />
          <Route path="/login" element={gated(<Login />)} />
          <Route path="/login/student" element={gated(<StudentLogin />)} />
          <Route path="/login/staff" element={gated(<StaffLogin />)} />
          <Route path="/login/admin" element={gated(<AdminLogin />)} />
          <Route path="/signup" element={<Signup />} />
          <Route
            path="/platform/login"
            element={<RedirectIfSignedIn roles={['platform']}><PlatformLogin /></RedirectIfSignedIn>}
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </CommandPaletteProvider>
  );
}
