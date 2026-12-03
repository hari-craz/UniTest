import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { CommandPaletteProvider } from './components/ui/CommandPalette.jsx';
import PageFallback from './components/ui/PageFallback.jsx';
import ScrollManager from './components/ScrollManager.jsx';
import SessionWatcher from './components/SessionWatcher.jsx';
import AppShell from './components/layout/AppShell.jsx';
import { RedirectIfSignedIn, RequireRole, RequireSplash } from './components/RouteGuards.jsx';

const Splash = lazy(() => import('./pages/Splash.jsx'));
const Landing = lazy(() => import('./pages/Landing.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const StudentLogin = lazy(() => import('./pages/StudentLogin.jsx'));
const StaffLogin = lazy(() => import('./pages/StaffLogin.jsx'));
const AdminLogin = lazy(() => import('./pages/AdminLogin.jsx'));
const PlatformLogin = lazy(() => import('./pages/PlatformLogin.jsx'));
const Signup = lazy(() => import('./pages/Signup.jsx'));
const StudentScope = lazy(() => import('./pages/student/StudentScope.jsx'));
const SubmitPage = lazy(() => import('./pages/student/SubmitPage.jsx'));
const ResultsPage = lazy(() => import('./pages/student/ResultsPage.jsx'));
const MessagesPage = lazy(() => import('./pages/student/MessagesPage.jsx'));
const ProfilePage = lazy(() => import('./pages/student/ProfilePage.jsx'));
const StaffScope = lazy(() => import('./pages/staff/StaffScope.jsx'));
const StaffOverview = lazy(() => import('./pages/staff/OverviewPage.jsx'));
const StaffTracker = lazy(() => import('./pages/staff/TrackerPage.jsx'));
const StaffRecords = lazy(() => import('./pages/staff/RecordsPage.jsx'));
const StaffPpt = lazy(() => import('./pages/staff/PptPage.jsx'));
const StaffMarks = lazy(() => import('./pages/staff/MarksPage.jsx'));
const StaffGrade = lazy(() => import('./pages/staff/GradePage.jsx'));
const AdminScope = lazy(() => import('./pages/admin/AdminScope.jsx'));
const AdminOverview = lazy(() => import('./pages/admin/OverviewPage.jsx'));
const AdminStaff = lazy(() => import('./pages/admin/StaffPage.jsx'));
const AdminAssignments = lazy(() => import('./pages/admin/AssignmentsPage.jsx'));
const AdminPasswords = lazy(() => import('./pages/admin/PasswordsPage.jsx'));
const AdminRoles = lazy(() => import('./pages/admin/RolesPage.jsx'));
const AdminOperations = lazy(() => import('./pages/admin/OperationsPage.jsx'));
const PlatformPage = lazy(() => import('./pages/platform/PlatformPage.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

// Public sign-in pages: splash gate once per tab, and skip straight to the app if a session is still valid.
const gated = (el) => <RequireSplash><RedirectIfSignedIn>{el}</RedirectIfSignedIn></RequireSplash>;

export default function App() {
  return (
    <CommandPaletteProvider>
      <ScrollManager />
      <SessionWatcher />
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<Splash />} />
          <Route path="/landing" element={<Landing />} />
          <Route path="/login" element={gated(<Login />)} />
          <Route path="/login/student" element={gated(<StudentLogin />)} />
          <Route path="/login/staff" element={gated(<StaffLogin />)} />
          <Route path="/login/admin" element={gated(<AdminLogin />)} />
          <Route path="/signup" element={<Signup />} />
          <Route
            path="/platform/login"
            element={<RedirectIfSignedIn roles={['platform']}><PlatformLogin /></RedirectIfSignedIn>}
          />
          <Route path="/student" element={<RequireRole role="student"><AppShell role="student" /></RequireRole>}>
            <Route element={<StudentScope />}>
              <Route index element={<SubmitPage />} />
              <Route path="results" element={<ResultsPage />} />
              <Route path="messages" element={<MessagesPage />} />
              <Route path="profile" element={<ProfilePage />} />
            </Route>
          </Route>
          <Route path="/staff" element={<RequireRole role="staff"><AppShell role="staff" /></RequireRole>}>
            <Route element={<StaffScope />}>
              <Route index element={<StaffOverview />} />
              <Route path="tracker" element={<StaffTracker />} />
              <Route path="records" element={<StaffRecords />} />
              <Route path="ppt" element={<StaffPpt />} />
              <Route path="marks" element={<StaffMarks />} />
              <Route path="grade/:id" element={<StaffGrade />} />
            </Route>
          </Route>
          <Route path="/admin" element={<RequireRole role="admin"><AppShell role="admin" /></RequireRole>}>
            <Route element={<AdminScope />}>
              <Route index element={<AdminOverview />} />
              <Route path="staff" element={<AdminStaff />} />
              <Route path="assignments" element={<AdminAssignments />} />
              <Route path="passwords" element={<AdminPasswords />} />
              <Route path="roles" element={<AdminRoles />} />
              <Route path="operations" element={<AdminOperations />} />
            </Route>
          </Route>
          <Route path="/platform" element={<RequireRole role="platform"><AppShell role="platform" /></RequireRole>}>
            <Route index element={<PlatformPage />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </CommandPaletteProvider>
  );
}
