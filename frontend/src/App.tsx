import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './lib/auth';
import SurveyPage from './pages/SurveyPage';
import { Spinner } from './components/ui';
import { ErrorBoundary } from './components/ErrorBoundary';

// Admin code is split out so public respondents never download the dashboard bundle.
const LoginPage = lazy(() => import('./pages/admin/LoginPage'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const RequireAdmin = lazy(() => import('./pages/admin/AdminLayout').then((m) => ({ default: m.RequireAdmin })));
const OverviewPage = lazy(() => import('./pages/admin/OverviewPage'));
const ResponsesPage = lazy(() => import('./pages/admin/ResponsesPage'));
const SummaryPage = lazy(() => import('./pages/admin/SummaryPage'));
const PerformancePage = lazy(() => import('./pages/admin/PerformancePage'));
const SettingsPage = lazy(() => import('./pages/admin/SettingsPage'));

const Loading = () => <div className="full-center"><Spinner /></div>;

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<SurveyPage />} />
        <Route path="/admin/*" element={
          <AuthProvider>
            <ErrorBoundary>
            <Suspense fallback={<Loading />}>
              <Routes>
                <Route path="login" element={<LoginPage />} />
                <Route element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
                  <Route index element={<OverviewPage />} />
                  <Route path="responses" element={<ResponsesPage />} />
                  <Route path="summary" element={<SummaryPage />} />
                  <Route path="performance" element={<PerformancePage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="*" element={<Navigate to="/admin" replace />} />
                </Route>
              </Routes>
            </Suspense>
            </ErrorBoundary>
          </AuthProvider>
        } />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
