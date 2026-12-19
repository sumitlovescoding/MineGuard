import { SessionGate } from './components/SessionGate';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Routes, Route, useLocation, NavLink } from 'react-router-dom';
import { Home, ClipboardCheck, Camera, KanbanSquare, Map } from 'lucide-react';
import '@fontsource-variable/manrope/index.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import './index.css';
import { useApp } from './context/AppContext';
import { UiProvider, useUi } from './context/UiContext';
import { ROLE_META } from './types/models';
import { AppShell } from './components/AppShell';
import { IncidentReportModal } from './components/IncidentReportModal';
import { LoginPage } from './pages/LoginPage';
import { CorporateCommandPage } from './pages/CorporateCommandPage';
import { MineManagerPage } from './pages/MineManagerPage';
import { SafetyOfficerPage } from './pages/SafetyOfficerPage';
import { RegulatorDashboardPage } from './pages/RegulatorDashboardPage';
import { Incidents, Actions, Inspections } from './pages/Operations';
import { Mines, Geo, Risk, Environment } from './pages/Monitoring';
import { Registry, Scanner, Workforce } from './pages/Governance';
import { Reports, Audit, Notifications, Settings } from './pages/Records';

function Workspace() {
  const { currentUser: user, state } = useApp();
  const { notify } = useUi();
  const { pathname } = useLocation();
  const [report, setReport] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
    setReport(false);
  }, [pathname]);
  useEffect(() => {
    const fail = () =>
      notify('Local save failed', 'Browser storage may be full. Export records before leaving.', 'error');
    window.addEventListener('storage-error', fail);
    return () => window.removeEventListener('storage-error', fail);
  }, [notify]);
  if (!user) return pathname === '/login' ? <LoginPage /> : <Navigate to="/login" replace />;
  const home = ROLE_META[user.role].homePath;
  const open = () => setReport(true);
  const dashboard = {
    corporate_admin: <CorporateCommandPage onOpenReportModal={open} />,
    mine_manager: <MineManagerPage onOpenReportModal={open} />,
    safety_officer: <SafetyOfficerPage onOpenReportModal={open} />,
    regulator: <RegulatorDashboardPage />,
  };
  const pages: Record<string, React.ReactNode> = {
    [home]: dashboard[user.role],
    '/mines': <Mines />,
    '/gis': <Geo />,
    '/incidents': <Incidents />,
    '/actions': <Actions />,
    '/approvals': <Actions approvals />,
    '/inspections': <Inspections />,
    '/risk': <Risk />,
    '/environment': <Environment />,
    '/compliance': <Registry />,
    '/ocr': user.role === 'regulator' ? <Navigate to={home} replace /> : <Scanner />,
    '/contractors': <Workforce />,
    '/reports': <Reports />,
    '/audit': <Audit />,
    '/notifications': <Notifications />,
    '/settings': <Settings />,
  };
  const field = user.role === 'safety_officer';
  return (
    <AppShell onOpenReportModal={user.role === 'regulator' ? undefined : open}>
      <div key={pathname} className="screen">
        <Routes>
          {Object.entries(pages).map(([path, element]) => (
            <Route key={path} path={path} element={element} />
          ))}
          <Route path="*" element={<Navigate to={home} replace />} />
        </Routes>
      </div>
      {field && (
        <nav className="fieldnav lg:hidden no-print">
          <NavLink to={home}>
            <Home />
            Field
          </NavLink>
          <NavLink to="/inspections">
            <ClipboardCheck />
            Inspect
          </NavLink>
          <button onClick={open}>
            <Camera />
            Report
          </button>
          <NavLink to="/actions?mineOnly=1">
            <KanbanSquare />
            My tasks
          </NavLink>
          <NavLink to="/gis">
            <Map />
            Map
          </NavLink>
        </nav>
      )}
      {report && <IncidentReportModal open onClose={() => setReport(false)} />}
    </AppShell>
  );
}
document.body.classList.toggle('dense', localStorage.getItem('mg-compact') === 'yes');
const root = createRoot(document.getElementById('root')!);
root.render(
  <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <UiProvider>
      <SessionGate>
        <Workspace />
      </SessionGate>
    </UiProvider>
  </BrowserRouter>,
);
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(console.warn);
