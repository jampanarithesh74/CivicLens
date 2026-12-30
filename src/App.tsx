import React, { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { IssuesProvider } from './context/IssuesContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { RequireAdmin } from './components/auth/RequireAdmin';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { CitizenDashboardPage } from './pages/CitizenDashboardPage';
import { ReportIssuePage } from './pages/ReportIssuePage';
import { ExploreIssuesPage } from './pages/ExploreIssuesPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { IssueDetailPage } from './pages/IssueDetailPage';
import { NotFoundPage } from './pages/NotFoundPage';

const ScrollToTop: React.FC = () => {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, hash]);

  return null;
};

export default function App() {
  return (
    <ErrorBoundary>
      <IssuesProvider>
        <BrowserRouter>
          <ScrollToTop />
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/citizen" element={<CitizenDashboardPage />} />
            <Route path="/citizen/report" element={<ReportIssuePage />} />
            <Route path="/citizen/explore" element={<ExploreIssuesPage />} />
            <Route
              path="/admin"
              element={
                <RequireAdmin>
                  <AdminDashboardPage />
                </RequireAdmin>
              }
            />
            <Route path="/issues/:id" element={<IssueDetailPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </IssuesProvider>
    </ErrorBoundary>
  );
}
