import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  ClipboardCheck,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  ScrollText,
  Settings,
  ShieldCheck,
  TrendingUp,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider, useData } from './context/DataContext';
import { AuthLandingPage } from './pages/AuthLandingPage';
import { VerifyReportPage } from './pages/VerifyReportPage';
import { DashboardPage } from './pages/DashboardPage';
import { GeographyPage } from './pages/GeographyPage';
import { SchoolsPage } from './pages/SchoolsPage';
import { AcademicCalendarPage } from './pages/AcademicCalendarPage';
import { ClassesSubjectsPage } from './pages/ClassesSubjectsPage';
import { TeachersPage } from './pages/TeachersPage';
import { StudentsPage } from './pages/StudentsPage';
import { MarksEntryPage } from './pages/MarksEntryPage';
import { AttendancePage } from './pages/AttendancePage';
import { ReportCardsPage } from './pages/ReportCardsPage';
import { PromotionsPage } from './pages/PromotionsPage';
import { AnalyticsReportsPage } from './pages/AnalyticsReportsPage';
import { ParentStudentPortalPage } from './pages/ParentStudentPortalPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { UserManagementPage } from './pages/UserManagementPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ROLE_LABELS, UserRole } from './types/gnsapms';

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const ALL_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['super_admin', 'minister', 'ges_hq', 'regional_director', 'district_director', 'headteacher', 'class_teacher', 'subject_teacher'] },
  { id: 'portal', label: 'My Portal', icon: GraduationCap, roles: ['parent', 'student'] },
  { id: 'schools', label: 'Schools', icon: Building2, roles: ['super_admin', 'minister', 'ges_hq', 'regional_director', 'district_director'] },
  { id: 'geography', label: 'Regions & Districts', icon: MapPin, roles: ['super_admin', 'minister', 'ges_hq', 'regional_director'] },
  { id: 'calendar', label: 'Academic Calendar', icon: CalendarDays, roles: ['super_admin', 'ges_hq', 'headteacher'] },
  { id: 'classes', label: 'Classes & Subjects', icon: BookOpen, roles: ['super_admin', 'headteacher', 'class_teacher', 'subject_teacher'] },
  { id: 'teachers', label: 'Teachers', icon: UserCog, roles: ['super_admin', 'minister', 'ges_hq', 'regional_director', 'district_director', 'headteacher'] },
  { id: 'students', label: 'Students', icon: Users, roles: ['super_admin', 'minister', 'ges_hq', 'regional_director', 'district_director', 'headteacher', 'class_teacher', 'subject_teacher'] },
  { id: 'marks', label: 'Marks & Ranking', icon: ClipboardCheck, roles: ['super_admin', 'headteacher', 'class_teacher', 'subject_teacher'] },
  { id: 'attendance', label: 'Attendance', icon: CalendarDays, roles: ['super_admin', 'regional_director', 'district_director', 'headteacher', 'class_teacher'] },
  { id: 'reports', label: 'Report Cards', icon: FileText, roles: ['super_admin', 'minister', 'ges_hq', 'regional_director', 'district_director', 'headteacher', 'class_teacher'] },
  { id: 'promotions', label: 'Promotions', icon: TrendingUp, roles: ['super_admin', 'headteacher', 'class_teacher'] },
  { id: 'analytics', label: 'Analytics & Exports', icon: BarChart3, roles: ['super_admin', 'minister', 'ges_hq', 'regional_director', 'district_director', 'headteacher'] },
  { id: 'notifications', label: 'Notifications', icon: Bell, roles: ['super_admin', 'minister', 'ges_hq', 'regional_director', 'district_director', 'headteacher', 'class_teacher', 'subject_teacher', 'parent', 'student'] },
  { id: 'users', label: 'User Management', icon: ShieldCheck, roles: ['super_admin', 'headteacher'] },
  { id: 'audit', label: 'Audit Logs', icon: ScrollText, roles: ['super_admin', 'minister', 'ges_hq'] },
  { id: 'settings', label: 'Settings', icon: Settings, roles: ['super_admin', 'headteacher'] },
];

const AppShell: React.FC = () => {
  const { authReady, firebaseUser, profile, effectiveRole, isSuperAdmin, previewScope, setPreviewScope, logout } = useAuth();
  const { settings, regions, schools, error: dataError } = useData();

  const initialVerify = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('verify') || '';
  }, []);

  const [verifyMode, setVerifyMode] = useState<{ open: boolean; code: string }>({
    open: Boolean(initialVerify),
    code: initialVerify,
  });
  const [activePage, setActivePage] = useState<string>('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);

  if (verifyMode.open) {
    return (
      <VerifyReportPage
        initialCode={verifyMode.code}
        onBack={() => {
          setVerifyMode({ open: false, code: '' });
          if (window.location.search.includes('verify=')) {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-[#0b1e3d] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm font-medium text-[#0b1e3d]">Loading GNSAPMS...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return <AuthLandingPage onOpenVerify={(code) => setVerifyMode({ open: true, code: code || '' })} />;
  }

  if (profile.role === 'pending_user' || profile.status === 'suspended') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <div className="ghana-tricolor-bar" />
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 p-8 text-center">
            <ShieldCheck className="w-10 h-10 text-[#9a6b00] mx-auto mb-3" />
            <h1 className="text-xl font-bold text-[#0b1e3d]">
              {profile.status === 'suspended' ? 'Account Suspended' : 'Awaiting Role Verification'}
            </h1>
            <p className="text-sm text-slate-600 mt-2">
              {profile.status === 'suspended'
                ? 'Your account access has been suspended. Contact the Super Administrator for review.'
                : `Signed in as ${profile.email}. For security and child data protection under Act 843, an authorized Super Administrator must assign your role and school/regional scope before granting dashboard access.`}
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <button
                onClick={() => setVerifyMode({ open: true, code: '' })}
                className="px-4 py-2 text-xs font-semibold border border-slate-300 text-[#0b1e3d] bg-white"
              >
                Verify Report Card
              </button>
              <button
                onClick={logout}
                className="px-4 py-2 text-xs font-semibold bg-[#0b1e3d] text-white"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const navItems = ALL_NAV.filter((n) => n.roles.includes(effectiveRole));
  const currentNavId = navItems.some((n) => n.id === activePage)
    ? activePage
    : ['parent', 'student'].includes(effectiveRole)
      ? 'portal'
      : 'dashboard';

  const handleNav = (id: string) => {
    setActivePage(id);
    setMobileOpen(false);
  };

  const renderPage = () => {
    switch (currentNavId) {
      case 'dashboard':
        return <DashboardPage onNavigate={handleNav} />;
      case 'portal':
        return <ParentStudentPortalPage />;
      case 'geography':
        return <GeographyPage />;
      case 'schools':
        return <SchoolsPage />;
      case 'calendar':
        return <AcademicCalendarPage />;
      case 'classes':
        return <ClassesSubjectsPage />;
      case 'teachers':
        return <TeachersPage />;
      case 'students':
        return <StudentsPage />;
      case 'marks':
        return <MarksEntryPage />;
      case 'attendance':
        return <AttendancePage />;
      case 'reports':
        return <ReportCardsPage />;
      case 'promotions':
        return <PromotionsPage />;
      case 'analytics':
        return <AnalyticsReportsPage />;
      case 'notifications':
        return <NotificationsPage />;
      case 'users':
        return <UserManagementPage />;
      case 'audit':
        return <AuditLogsPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage onNavigate={handleNav} />;
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0b1e3d] text-white">
      <div className="ghana-tricolor-bar shrink-0" />
      <div className="px-5 py-4 border-b border-white/10">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <GraduationCap className="w-5 h-5 text-[#fcd116] shrink-0" />
            <span className="font-display font-bold text-base tracking-tight truncate">
              {settings.shortName || 'GNSAPMS'}
            </span>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-slate-300 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-[11px] text-slate-300 mt-1 truncate">{ROLE_LABELS[effectiveRole]}</p>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = currentNavId === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleNav(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'bg-[#006b3f] text-white'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Verify & Sign Out */}
      <div className="p-3 border-t border-white/10 space-y-1.5">
        <button
          onClick={() => setVerifyMode({ open: true, code: '' })}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-200 hover:bg-white/10"
        >
          <ShieldCheck className="w-4 h-4 text-[#fcd116]" />
          <span>Verify Report Code</span>
        </button>
        <div className="px-3 py-1.5 text-[11px] text-slate-400 truncate">
          {profile.email}
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-slate-200 hover:bg-red-900/40"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div className="flex-1 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="no-print bg-white border-b border-slate-200 px-4 lg:px-8 h-14 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 text-[#0b1e3d] hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold text-[#0b1e3d] truncate">
              {navItems.find((n) => n.id === currentNavId)?.label || 'Dashboard'}
            </span>
            {settings.demoLabelEnabled && (
              <span className="hidden sm:inline text-[11px] font-semibold text-[#9a6b00] tracking-wide uppercase">
                · Demonstration System
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isSuperAdmin && (
              <select
                aria-label="Preview Role View"
                value={previewScope?.role || 'super_admin'}
                onChange={(e) => {
                  const next = e.target.value as UserRole;
                  if (next === 'super_admin') {
                    setPreviewScope(null);
                  } else if (next === 'regional_director') {
                    setPreviewScope({ role: next, regionId: regions.find((r) => r.id === 'ashanti')?.id || regions[0]?.id || 'ashanti' });
                  } else if (next === 'headteacher' || next === 'class_teacher') {
                    setPreviewScope({ role: next, schoolId: schools[0]?.id || 'sch-as-001' });
                  } else {
                    setPreviewScope({ role: next });
                  }
                }}
                className="border border-slate-300 px-2.5 py-1.5 text-xs bg-white text-[#0b1e3d] font-medium"
              >
                <option value="super_admin">View: Super Admin</option>
                <option value="minister">Preview: Minister (National)</option>
                <option value="ges_hq">Preview: GES HQ</option>
                <option value="regional_director">Preview: Regional Director</option>
                <option value="headteacher">Preview: School Headteacher</option>
                <option value="class_teacher">Preview: Class Teacher</option>
                <option value="parent">Preview: Parent Portal</option>
              </select>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {dataError && (
            <div className="mb-4 border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#9b0d1e] no-print">
              {dataError}
            </div>
          )}
          {renderPage()}
        </main>

        <footer className="no-print border-t border-slate-200 bg-white px-6 py-4 text-xs text-slate-500 text-center">
          {settings.footerText}
        </footer>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <DataProvider>
          <AppShell />
        </DataProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
