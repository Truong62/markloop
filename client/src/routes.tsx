/* eslint-disable react-refresh/only-export-components -- this module's export is the
   router object (not a component), so fast refresh never applies to it anyway. */
import { Loader2 } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { createBrowserRouter, Outlet } from 'react-router'
import App from './App'
import { AdminRoute } from './components/admin-route'
import { AuthRoute } from './components/auth-route'
import { ProtectedRoute } from './components/protected-route'

// Route-level code-splitting: every page is a lazy chunk so the initial bundle
// only ships the router + guards + the page actually visited. The pathless
// SuspenseBoundary route below provides the single fallback for all of them.
const Admin = lazy(() => import('./pages/admin'))
const AdminLogin = lazy(() => import('./pages/admin-login'))
const AuditTab = lazy(() =>
  import('./pages/admin/audit-tab').then((m) => ({ default: m.AuditTab })),
)
const BillingTab = lazy(() =>
  import('./pages/admin/billing-tab').then((m) => ({ default: m.BillingTab })),
)
const DashboardTab = lazy(() =>
  import('./pages/admin/dashboard-tab').then((m) => ({
    default: m.DashboardTab,
  })),
)
const FeatureRequestsTab = lazy(() =>
  import('./pages/admin/feature-requests-tab').then((m) => ({
    default: m.FeatureRequestsTab,
  })),
)
const ProjectsTab = lazy(() =>
  import('./pages/admin/projects-tab').then((m) => ({
    default: m.ProjectsTab,
  })),
)
const TrackingTab = lazy(() =>
  import('./pages/admin/tracking-tab').then((m) => ({
    default: m.TrackingTab,
  })),
)
const UsersTab = lazy(() =>
  import('./pages/admin/users-tab').then((m) => ({ default: m.UsersTab })),
)
const WorkspacesTab = lazy(() =>
  import('./pages/admin/workspaces-tab').then((m) => ({
    default: m.WorkspacesTab,
  })),
)
const AuthError = lazy(() => import('./pages/auth/auth-error'))
const ForgotPassword = lazy(() => import('./pages/auth/forgot-password'))
const Login = lazy(() => import('./pages/auth/login'))
const SignUp = lazy(() => import('./pages/auth/sign-up'))
const FeatureRequest = lazy(() => import('./pages/feature-request'))
const InviteAccept = lazy(() => import('./pages/invite-accept'))
const McpPage = lazy(() => import('./pages/mcp'))
const Notifications = lazy(() => import('./pages/notifications'))
const Pricing = lazy(() => import('./pages/pricing'))
const ProjectDetail = lazy(() => import('./pages/project-detail'))
const Projects = lazy(() => import('./pages/projects'))
const PublicPreview = lazy(() => import('./pages/public-preview'))
const Settings = lazy(() => import('./pages/settings'))
const SubscriptionPage = lazy(() => import('./pages/subscription'))
const Welcome = lazy(() => import('./pages/welcome'))
const WorkspaceDetail = lazy(() => import('./pages/workspace-detail'))
const Workspaces = lazy(() => import('./pages/workspaces'))

// Same lightweight loading UI the pages themselves use while fetching.
function RouteFallback() {
  return (
    <div className="text-muted-foreground flex h-svh items-center justify-center">
      <Loader2 className="size-5 animate-spin" />
    </div>
  )
}

// Pathless layout route: a single Suspense boundary at the route-render level
// so loading a lazy page chunk shows the spinner fallback for that page only.
function SuspenseBoundary() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <Outlet />
    </Suspense>
  )
}

const TARGET = import.meta.env.VITE_BUILD_TARGET ?? 'app'

// Admin build (admin.markloop.tech): only the admin login page + dashboard.
// Does not ship the app's public pages.
const adminRouter = createBrowserRouter([
  {
    Component: SuspenseBoundary,
    children: [
      {
        Component: AuthRoute,
        children: [
          {
            path: '/login',
            Component: AdminLogin,
          },
        ],
      },
      {
        Component: ProtectedRoute,
        children: [
          {
            Component: AdminRoute,
            children: [
              {
                // Admin shell (sidebar + header); each tab is a child route so the
                // URL reflects the active section (bookmarkable, survives refresh).
                path: '/',
                Component: Admin,
                children: [
                  { index: true, Component: DashboardTab },
                  { path: 'users', Component: UsersTab },
                  { path: 'projects', Component: ProjectsTab },
                  { path: 'workspaces', Component: WorkspacesTab },
                  { path: 'billing', Component: BillingTab },
                  { path: 'feature-requests', Component: FeatureRequestsTab },
                  { path: 'tracking', Component: TrackingTab },
                  { path: 'audit', Component: AuditTab },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
])

// App build (app.markloop.tech): the current route tree, with the /admin route removed.
const appRouter = createBrowserRouter([
  {
    Component: SuspenseBoundary,
    children: [
      {
        path: '/p/:slug',
        Component: PublicPreview,
      },
      {
        path: '/pricing',
        Component: Pricing,
      },
      {
        path: '/auth/error',
        Component: AuthError,
      },
      {
        Component: AuthRoute,
        children: [
          {
            path: '/login',
            Component: Login,
          },
          {
            path: '/signup',
            Component: SignUp,
          },
          {
            path: '/forgot-password',
            Component: ForgotPassword,
          },
        ],
      },
      {
        Component: ProtectedRoute,
        children: [
          {
            path: '/invite/:token',
            Component: InviteAccept,
          },
          {
            // Full-screen onboarding wizard — outside the app shell (no sidebar).
            path: '/welcome',
            Component: Welcome,
          },
          {
            path: '/',
            Component: App,
            children: [
              {
                index: true,
                Component: Projects,
              },
              {
                path: 'projects/:slug',
                Component: ProjectDetail,
              },
              {
                path: 'workspaces',
                Component: Workspaces,
              },
              {
                path: 'workspaces/:id',
                Component: WorkspaceDetail,
              },
              {
                path: 'notifications',
                Component: Notifications,
              },
              {
                path: 'mcp',
                Component: McpPage,
              },
              {
                path: 'feature-request',
                Component: FeatureRequest,
              },
              {
                path: 'settings',
                Component: Settings,
              },
              {
                path: 'subscription',
                Component: SubscriptionPage,
              },
            ],
          },
        ],
      },
    ],
  },
])

const router = TARGET === 'admin' ? adminRouter : appRouter

export default router
