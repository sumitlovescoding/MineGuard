import React, { useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bell,
  Building2,
  ClipboardCheck,
  FileBarChart2,
  FileCheck2,
  History,
  KanbanSquare,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  Plus,
  ScanText,
  Settings,
  ShieldAlert,
  Users,
  Wifi,
  WifiOff,
  Wind,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ROLE_META, type UserRole } from '../types/models';
import { cn, formatDateTime } from '../utils/format';
import { BrandLogo } from './BrandLogo';
import { DemoControlPanel } from './DemoControlPanel';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  roles?: UserRole[];
}

export function AppShell({
  children,
  onOpenReportModal,
}: {
  children: React.ReactNode;
  onOpenReportModal?: () => void;
}) {
  const { state, currentUser, isOnlineEffective, cloud, linkStatus, syncError, metrics, logout, switchRole } =
    useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const role = currentUser?.role || 'corporate_admin';

  const unreadCount = useMemo(
    () =>
      state.notifications.filter((n) => !n.read && (!currentUser || n.targetRoles.includes(currentUser.role)))
        .length,
    [state.notifications, currentUser],
  );

  const navGroups = useMemo(() => {
    const primary: NavItem[] = (
      [
        { to: '/command', label: 'Command Centre', icon: LayoutDashboard, roles: ['corporate_admin'] },
        { to: '/manager', label: 'Site Dashboard', icon: LayoutDashboard, roles: ['mine_manager'] },
        { to: '/safety', label: 'Field Safety Hub', icon: ShieldAlert, roles: ['safety_officer'] },
        { to: '/regulator', label: 'Audit Oversight', icon: FileCheck2, roles: ['regulator'] },
        { to: '/mines', label: 'Mine Network', icon: Building2 },
        { to: '/gis', label: 'GIS Risk Map', icon: Map },
      ] as NavItem[]
    ).filter((i) => !i.roles || i.roles.includes(role));

    const ops: NavItem[] = [
      {
        to: '/incidents',
        label: 'Incidents',
        icon: AlertTriangle,
        badge: metrics.activeIncidents || undefined,
      },
      {
        to: '/actions',
        label: 'Corrective Actions',
        icon: KanbanSquare,
        badge: metrics.overdueActions || undefined,
      },
      {
        to: '/approvals',
        label: 'Approvals',
        icon: ShieldAlert,
        badge: metrics.pendingApprovals || undefined,
      },
      { to: '/inspections', label: 'Field Inspections', icon: ClipboardCheck },
      { to: '/risk', label: 'Risk Intelligence', icon: Activity, badge: metrics.unackAlerts || undefined },
    ];

    const gov: NavItem[] = [
      { to: '/compliance', label: 'Compliance Registry', icon: FileCheck2 },
      { to: '/environment', label: 'Environmental', icon: Wind },
      { to: '/contractors', label: 'Workforce', icon: Users },
      { to: '/ocr', label: 'OCR Doc Scanner', icon: ScanText },
      { to: '/reports', label: 'Reports', icon: FileBarChart2 },
      { to: '/audit', label: 'Audit Trail', icon: History },
    ];

    const sys: NavItem[] = [
      { to: '/notifications', label: 'Notifications', icon: Bell, badge: unreadCount || undefined },
      { to: '/settings', label: 'Settings', icon: Settings },
    ];

    return [
      { heading: 'Command', items: primary },
      { heading: 'Safety Lifecycle', items: ops },
      { heading: 'Governance', items: gov.filter((i) => role !== 'regulator' || i.to !== '/ocr') },
      { heading: 'System', items: sys },
    ];
  }, [role, metrics, unreadCount]);

  const handleRoleQuickSwitch = (newRole: UserRole) => {
    switchRole(newRole);
    navigate(ROLE_META[newRole].homePath);
  };

  const renderSidebarContent = (onNavigate?: () => void) => (
    <div className="flex flex-col h-full bg-carbon text-paper">
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
        <button
          onClick={() => {
            navigate(ROLE_META[role].homePath);
            onNavigate?.();
          }}
          className="text-left"
        >
          <BrandLogo variant="light" />
        </button>
        {onNavigate && (
          <button
            onClick={onNavigate}
            className="lg:hidden p-1.5 text-limestone-400 hover:text-paper"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Role indicator & quick selector */}
      <div className="px-4 py-3 border-b border-white/10 bg-carbon-900/60">
        <div className="flex items-center justify-between mb-1.5">
          <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-limestone-400">
            {cloud ? 'Firebase access' : 'Switch demo role'}
          </span>
          <span className="font-mono text-[9px] px-1.5 py-0.5 bg-ember/20 text-ember border border-ember/40">
            {ROLE_META[role].badge}
          </span>
        </div>
        {cloud ? (
          <div className="text-xs text-paper font-medium">
            {ROLE_META[role].label} · {linkStatus}
          </div>
        ) : (
          <select
            value={role}
            onChange={(e) => {
              handleRoleQuickSwitch(e.target.value as UserRole);
              onNavigate?.();
            }}
            aria-label="Switch demo role"
            className="w-full bg-carbon-800 border border-white/15 px-2.5 py-1.5 text-xs font-medium text-paper focus:outline-none focus:border-ember"
          >
            {(Object.keys(ROLE_META) as UserRole[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_META[r].label}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Nav links */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
        {navGroups.map((group) => (
          <div key={group.heading}>
            <div className="px-2.5 mb-1.5 font-mono text-[9px] uppercase tracking-[0.2em] text-limestone-500">
              {group.heading}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center justify-between gap-2 px-2.5 py-2 text-[13px] font-medium transition-colors border-l-2',
                        isActive
                          ? 'bg-white/[0.08] text-paper border-ember'
                          : 'text-limestone-300 border-transparent hover:bg-white/[0.04] hover:text-paper',
                      )
                    }
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon className="w-4 h-4 shrink-0 opacity-85" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="font-mono text-[10px] px-1.5 py-0.5 bg-ember text-paper font-semibold leading-none">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* User footer */}
      <div className="p-4 border-t border-white/10 bg-carbon-950/60 lg:mb-14">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-ember text-paper font-display font-bold text-base flex items-center justify-center shrink-0">
            {currentUser?.avatarInitials || 'MG'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-paper truncate">{currentUser?.name}</div>
            <div className="font-mono text-[10px] text-limestone-400 truncate">
              {currentUser?.badgeNumber} · {ROLE_META[role].shortLabel}
            </div>
          </div>
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="p-1.5 text-limestone-400 hover:text-ember transition-colors"
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-limestone text-carbon flex">
      {/* Desktop persistent carbon rail */}
      <aside className="hidden lg:block w-[252px] shrink-0 fixed inset-y-0 left-0 z-40 no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[1000] lg:hidden flex no-print">
          <div className="fixed inset-0 bg-carbon/60" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-[272px] max-w-[82vw] h-full shadow-drawer">
            {renderSidebarContent(() => setMobileMenuOpen(false))}
          </div>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 lg:pl-[252px] flex flex-col min-w-0">
        {/* Top editorial telemetry header */}
        <header className="sticky top-0 z-30 h-14 bg-paper hairline-b px-4 sm:px-6 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-carbon hover:bg-limestone-200 transition-colors"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-limestone-600 truncate">
              <span className="text-carbon font-semibold">{ROLE_META[role].label}</span>
              <span className="text-limestone-400">/</span>
              <span className="tabular-nums">{formatDateTime(state.currentTimeIso)}</span>
              <span className="text-limestone-400 hidden xl:inline">/</span>
              <span className="hidden xl:inline text-limestone-500">
                {location.pathname.slice(1)} · {cloud ? 'cloud' : 'local practice'}
              </span>
            </div>
            <div className="hidden min-[370px]:block sm:hidden">
              <BrandLogo compact />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="lg:hidden">
              <DemoControlPanel mobile />
            </div>
            <div
              className={cn(
                'flex items-center gap-1.5 px-1 sm:px-2.5 py-1 border font-mono text-[10px] uppercase tracking-[0.12em]',
                isOnlineEffective
                  ? 'bg-forest-light text-forest-dark border-forest/25'
                  : 'bg-critical-light text-critical-dark border-critical/35',
              )}
            >
              {isOnlineEffective ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              <span className="hidden md:inline">
                {isOnlineEffective ? (cloud ? linkStatus : 'Online') : 'Offline Queue'}
              </span>
              {state.offlineQueue.length > 0 && (
                <span className="ml-1 px-1 bg-carbon text-paper">{state.offlineQueue.length}</span>
              )}
            </div>

            <button
              onClick={() => navigate('/notifications')}
              className="relative p-2 border border-carbon/15 bg-limestone-50 hover:bg-limestone-200 transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4 text-carbon" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-ember text-paper font-mono text-[9px] font-bold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {onOpenReportModal && (
              <button
                onClick={onOpenReportModal}
                className="flex items-center gap-1.5 bg-ember text-paper px-3 sm:px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] hover:bg-ember-hover transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Report Incident</span>
                <span className="sm:hidden">Report</span>
              </button>
            )}
          </div>
        </header>
        {cloud && syncError && (
          <div role="alert" className="bg-critical text-white text-sm p-3">
            {syncError}
          </div>
        )}

        {/* Page canvas */}
        <main className="min-w-0 flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24">
          {children}
        </main>
      </div>

      {/* Persistent Demo Control Drawer */}
      <DemoControlPanel />
    </div>
  );
}
