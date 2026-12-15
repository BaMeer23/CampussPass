import React from 'react';
import { Calendar, Shield, Clock, LogOut, LogIn, Building2, Sun, Moon } from 'lucide-react';
import { AuthRole, EventPhase, PublicOrganization, StudentProfile } from '../types.js';

interface NavbarProps {
  currentTab: 'events' | 'logs' | 'calendar' | 'admin';
  onSelectTab: (tab: 'events' | 'logs' | 'calendar' | 'admin') => void;
  authRole: AuthRole;
  student: StudentProfile | null;
  organization: PublicOrganization | null;
  onOpenProfile: () => void;
  onOpenCheckIn: (phase: EventPhase) => void;
  onLogout: () => void;
  isAdmin: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentTab,
  onSelectTab,
  authRole,
  student,
  organization,
  onOpenProfile,
  onOpenCheckIn,
  onLogout,
  isAdmin,
  isDark,
  onToggleTheme
}) => {
  const isOrganization = authRole === 'organization' || isAdmin;

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8">
        
        {/* Row 1: Brand, Nav Links, Actions */}
        <div className="h-14 sm:h-16 flex items-center justify-between gap-4">
          
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab(isOrganization ? 'admin' : 'events')}
            className="flex items-center gap-2 text-left focus:outline-none group shrink-0 whitespace-nowrap cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-indigo-600 text-white flex items-center justify-center font-bold text-sm tracking-tight group-hover:bg-indigo-600 dark:group-hover:bg-indigo-500 transition-colors">
              CP
            </div>
            <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              CampusPass
            </span>
          </button>

          {/* Zone 2: Clean Typographic Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-6">
            {isOrganization && (
              <button
                type="button"
                onClick={() => onSelectTab('admin')}
                className={`py-1.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  currentTab === 'admin'
                    ? 'border-indigo-600 dark:border-indigo-400 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Shield className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Organizer Console</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelectTab('events')}
              className={`py-1.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentTab === 'events'
                  ? 'border-indigo-600 dark:border-indigo-400 text-slate-900 dark:text-white'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Events & Portal
            </button>

            {!isOrganization && (
              <button
                type="button"
                onClick={() => onSelectTab('logs')}
                className={`py-1.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  currentTab === 'logs'
                    ? 'border-indigo-600 dark:border-indigo-400 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Clock className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <span>My Attendance Logs</span>
              </button>
            )}

            {isOrganization && (
              <button
                type="button"
                onClick={() => onSelectTab('calendar')}
                className={`py-1.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  currentTab === 'calendar'
                    ? 'border-indigo-600 dark:border-indigo-400 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
                title="Event Calendar & Schedule (Organizer)"
              >
                <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Event Calendar & Schedule</span>
              </button>
            )}
          </nav>

          {/* Zone 3: Primary Actions & Account Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Dark Mode Toggle */}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
            </button>

            {/* Role Badge / Profile Trigger */}
            {isOrganization && organization ? (
              <div
                title={`Signed in as ${organization.name}`}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 text-xs font-medium"
              >
                <div className="w-6 h-6 rounded-md bg-slate-900 dark:bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <Building2 className="w-3.5 h-3.5" />
                </div>
                <div className="hidden lg:block text-left max-w-[155px]">
                  <div className="truncate font-semibold text-xs leading-none text-slate-900 dark:text-white">
                    {organization.shortCode} · Organizer
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate leading-none mt-0.5">
                    {organization.name}
                  </div>
                </div>
              </div>
            ) : student ? (
              <button
                type="button"
                onClick={onOpenProfile}
                title={`Logged in as ${student.name} (${student.studentId})`}
                className="flex items-center gap-2 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors cursor-pointer"
              >
                <div className="w-6 h-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-bold text-xs uppercase shrink-0">
                  {student.name.charAt(0) || 'S'}
                </div>
                <div className="hidden lg:block text-left max-w-[130px]">
                  <div className="truncate font-semibold text-xs leading-none text-slate-900 dark:text-white">
                    {student.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono leading-none mt-0.5">
                    {student.studentId}
                  </div>
                </div>
              </button>
            ) : null}

            {/* Separate Time-In & Time-Out CTAs (Student View) */}
            {!isOrganization && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenCheckIn('IN')}
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0 active:scale-95 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>Time-In</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCheckIn('OUT')}
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0 active:scale-95 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>Time-Out</span>
                </button>
              </div>
            )}

            {/* Sign Out Button */}
            <button
              type="button"
              onClick={onLogout}
              title="Sign Out"
              className="flex items-center gap-1.5 px-2.5 py-2 sm:px-3 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-slate-200 dark:border-slate-700 hover:border-rose-200 dark:hover:border-rose-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Row 2: Mobile Navigation Segmented Tabs (< md) */}
        <div className="md:hidden pb-2.5 pt-0.5">
          <div className={`grid p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg gap-1 text-center ${isOrganization ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {isOrganization && (
              <button
                type="button"
                onClick={() => onSelectTab('admin')}
                className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-all whitespace-nowrap flex items-center justify-center gap-1 ${
                  currentTab === 'admin'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Shield className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Console</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelectTab('events')}
              className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-all whitespace-nowrap ${
                currentTab === 'events'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Events
            </button>

            {!isOrganization ? (
              <button
                type="button"
                onClick={() => onSelectTab('logs')}
                className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-all whitespace-nowrap flex items-center justify-center gap-1 ${
                  currentTab === 'logs'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Logs</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelectTab('calendar')}
                className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-all whitespace-nowrap flex items-center justify-center gap-1 ${
                  currentTab === 'calendar'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Calendar</span>
              </button>
            )}
          </div>
        </div>

      </div>
    </header>
  );
};
