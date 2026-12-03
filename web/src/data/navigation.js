// Navigation per role. `perm` (space separated, any-of) hides an item unless the
// signed-in admin/staff user holds one of those permissions (same rule the old
// data-perm attribute used). `tabs` are the bottom-bar items on phones; the rest
// go into the "More" sheet.
export const NAV = {
  student: {
    items: [
      { to: '/student', label: 'Submit', icon: 'upload', end: true },
      { to: '/student/results', label: 'Results', icon: 'award' },
      { to: '/student/messages', label: 'Messages', icon: 'message' },
      { to: '/student/profile', label: 'Profile', icon: 'user' },
    ],
    tabs: ['/student', '/student/results', '/student/messages', '/student/profile'],
  },
  staff: {
    items: [
      { to: '/staff', label: 'Overview', icon: 'grid', end: true },
      { to: '/staff/tracker', label: 'Tracker', icon: 'clipboard' },
      { to: '/staff/records', label: 'Records', icon: 'table' },
      { to: '/staff/ppt', label: 'Presentations', icon: 'layers' },
      { to: '/staff/marks', label: 'Marks entry', icon: 'edit' },
    ],
    tabs: ['/staff', '/staff/tracker', '/staff/records'],
  },
  admin: {
    items: [
      { to: '/admin', label: 'Overview', icon: 'chart', end: true },
      { to: '/admin/staff', label: 'Staff & imports', icon: 'users', perm: 'staff.manage students.manage' },
      { to: '/admin/assignments', label: 'Assignments', icon: 'book', perm: 'assignments.manage subjects.manage' },
      { to: '/admin/passwords', label: 'Passwords', icon: 'key' }, // everyone can change their own password
      { to: '/admin/roles', label: 'Roles', icon: 'shield', perm: 'roles.manage' },
      { to: '/admin/operations', label: 'Operations', icon: 'server', perm: 'analytics.view sessions.manage subjects.manage audit.view database.backup org.manage' },
    ],
    tabs: ['/admin', '/admin/staff', '/admin/assignments'],
  },
  platform: {
    items: [
      { to: '/platform', label: 'Organizations', icon: 'building', end: true },
    ],
    tabs: ['/platform'],
  },
};

export const ROLE_LABEL = { student: 'Student', staff: 'Staff', admin: 'Admin', platform: 'Platform operator' };
