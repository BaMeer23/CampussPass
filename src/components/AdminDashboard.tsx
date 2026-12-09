import React, { useState, useEffect, useMemo } from 'react';
import {
  Shield,
  Plus,
  Trash2,
  Download,
  Search,
  CheckCircle2,
  Clock,
  QrCode,
  Users,
  BarChart3,
  RefreshCw,
  Sliders,
  AlertCircle,
  Building,
  UserPlus,
  Key,
  Edit3,
  AlertTriangle,
  X,
  Eye,
  EyeOff,
  Calendar
} from 'lucide-react';
import { CampusEvent, AttendanceRecord, AnalyticsSummary, EventPhase, PublicOrganization } from '../types.js';
import { TimePicker } from './TimePicker.js';
import { CalendarHistory } from './CalendarHistory.js';

interface AdminDashboardProps {
  events: CampusEvent[];
  onRefreshEvents: () => void;
  onOpenProjector: (event: CampusEvent) => void;
  onTogglePhase: (eventId: string, phase: EventPhase, active: boolean) => Promise<void>;
  isAdmin: boolean;
  onAdminLogin: (pin: string) => Promise<boolean>;
  onExitAdmin?: () => void;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<globalThis.Response>;
  organization?: PublicOrganization | null;
}

const getLocalTodayDateString = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const generate6DigitCode = () => Math.floor(100000 + Math.random() * 900000).toString();

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  events,
  onRefreshEvents,
  onOpenProjector,
  onTogglePhase,
  isAdmin,
  onAdminLogin,
  onExitAdmin,
  authFetch,
  organization
}) => {
  // Login PIN state
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);
  const [submittingPin, setSubmittingPin] = useState(false);

  // Analytics state
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Event creation form
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newEvent, setNewEvent] = useState({
    title: '',
    description: '',
    department: 'College of Computer Studies',
    venue: '',
    date: getLocalTodayDateString(),
    startTime: '08:30',
    endTime: '12:00',
    joinCode: generate6DigitCode(),
    capacity: 200,
    requireInBeforeOut: true,
    showJoinCodeToStudents: true
  });

  const openCreateModal = () => {
    setNewEvent({
      title: '',
      description: '',
      department: 'College of Computer Studies',
      venue: '',
      date: getLocalTodayDateString(),
      startTime: '08:30',
      endTime: '12:00',
      joinCode: generate6DigitCode(),
      capacity: 200,
      requireInBeforeOut: true,
      showJoinCodeToStudents: true
    });
    setShowCreateModal(true);
  };

  // Searchable logs state
  const [selectedEventId, setSelectedEventId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [attendees, setAttendees] = useState<AttendanceRecord[]>([]);
  const [loadingAttendees, setLoadingAttendees] = useState(false);

  // Walk-in modal
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [walkInStudent, setWalkInStudent] = useState({
    eventId: '',
    studentId: '',
    name: '',
    section: 'BSCS 3-A',
    yearLevel: '3rd Year',
    department: 'College of Computer Studies',
    action: 'mark_both' as 'mark_in' | 'mark_out' | 'mark_both'
  });

  // Edit & Delete event modal states
  const [editingEvent, setEditingEvent] = useState<CampusEvent | null>(null);
  const [deletingEvent, setDeletingEvent] = useState<CampusEvent | null>(null);
  const [submittingEdit, setSubmittingEdit] = useState(false);
  const [submittingDelete, setSubmittingDelete] = useState(false);

  // Operator View Switcher (Live Console vs Calendar)
  const [adminView, setAdminView] = useState<'console' | 'calendar'>('console');
  const [allAttendances, setAllAttendances] = useState<AttendanceRecord[]>([]);

  // Fetch analytics & logs
  const loadData = async () => {
    if (!isAdmin) return;
    setLoadingAnalytics(true);
    setLoadingAttendees(true);
    try {
      const aRes = await authFetch('/api/analytics');
      const aJson = await aRes.json();
      if (aJson.success) setAnalytics(aJson.analytics);

      // Fetch all attendances for the Operator Calendar
      try {
        const allAttRes = await authFetch('/api/attendance/all');
        const allAttJson = await allAttRes.json();
        if (allAttJson.success && Array.isArray(allAttJson.attendances)) {
          setAllAttendances(allAttJson.attendances);
        }
      } catch (e) {
        console.error('Error fetching all attendances:', e);
      }

      if (selectedEventId === 'all') {
        if (aJson.analytics?.recentActivity) {
          setAttendees(aJson.analytics.recentActivity);
        }
      } else {
        const attRes = await authFetch(`/api/attendance/event/${selectedEventId}`);
        const attJson = await attRes.json();
        if (attJson.success) setAttendees(attJson.attendees);
      }
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoadingAnalytics(false);
      setLoadingAttendees(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadData();
    }
  }, [selectedEventId, isAdmin]);

  // Handle PIN unlock
  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingPin(true);
    setPinError(false);
    const ok = await onAdminLogin(pinInput);
    if (!ok) {
      setPinError(true);
    }
    setSubmittingPin(false);
  };

  // Create event submission
  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newEvent)
      });
      if (res.ok) {
        setShowCreateModal(false);
        setNewEvent({
          title: '',
          description: '',
          department: 'College of Computer Studies',
          venue: '',
          date: getLocalTodayDateString(),
          startTime: '08:30',
          endTime: '12:00',
          joinCode: generate6DigitCode(),
          capacity: 200,
          requireInBeforeOut: true,
          showJoinCodeToStudents: true
        });
        onRefreshEvents();
        loadData();
      }
    } catch (err) {
      console.error('Create event failed:', err);
    }
  };

  // Delete event confirmation
  const confirmDeleteEvent = async () => {
    if (!deletingEvent) return;
    setSubmittingDelete(true);
    try {
      const res = await authFetch(`/api/events/${deletingEvent.id}`, { method: 'DELETE' });
      if (res.ok) {
        setDeletingEvent(null);
        onRefreshEvents();
        loadData();
      }
    } catch (err) {
      console.error('Delete event failed:', err);
    } finally {
      setSubmittingDelete(false);
    }
  };

  // Update/Edit event submission
  const handleUpdateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvent) return;
    setSubmittingEdit(true);
    try {
      const res = await authFetch(`/api/events/${editingEvent.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingEvent)
      });
      if (res.ok) {
        setEditingEvent(null);
        onRefreshEvents();
        loadData();
      }
    } catch (err) {
      console.error('Update event failed:', err);
    } finally {
      setSubmittingEdit(false);
    }
  };

  // Admin manual mark IN or OUT for a participant
  const handleManualAction = async (eventId: string, studentId: string, action: 'mark_in' | 'mark_out' | 'mark_both' | 'clear' | 'delete') => {
    try {
      const res = await authFetch('/api/admin/manual-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, studentId, action })
      });
      if (res.ok) {
        loadData();
      }
    } catch (err) {
      console.error('Manual action failed:', err);
    }
  };

  // Walk-in participant submit
  const handleWalkInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walkInStudent.eventId || !walkInStudent.studentId || !walkInStudent.name) return;
    try {
      await authFetch('/api/admin/manual-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(walkInStudent)
      });
      setShowWalkInModal(false);
      setWalkInStudent({
        eventId: '',
        studentId: '',
        name: '',
        section: 'BSCS 3-A',
        yearLevel: '3rd Year',
        department: 'College of Computer Studies',
        action: 'mark_both'
      });
      loadData();
    } catch (err) {
      console.error('Walk-in check failed:', err);
    }
  };

  // Authenticated CSV Export download
  const handleExportCsv = async (ev: CampusEvent) => {
    try {
      const res = await authFetch(`/api/export/event/${ev.id}`);
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `attendance_${ev.title.replace(/[^a-zA-Z0-9]/g, '_')}_${ev.date}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('CSV export failed:', err);
    }
  };

  // Filter attendees
  const filteredAttendees = useMemo(() => {
    return attendees.filter(a => {
      if (sectionFilter !== 'all' && a.section !== sectionFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = a.name.toLowerCase().includes(q);
        const matchId = a.studentId.toLowerCase().includes(q);
        const matchSec = a.section.toLowerCase().includes(q);
        if (!matchName && !matchId && !matchSec) return false;
      }
      return true;
    });
  }, [attendees, sectionFilter, searchQuery]);

  // Unique sections for filter dropdown
  const uniqueSections = useMemo(() => {
    const set = new Set<string>();
    attendees.forEach(a => {
      if (a.section) set.add(a.section);
    });
    return Array.from(set).sort();
  }, [attendees]);

  // Admin PIN Gate
  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto my-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 shadow-xs text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-slate-900 dark:bg-indigo-600 text-white flex items-center justify-center mx-auto">
          <Shield className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Administrator & Organizer Console</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Access real-time analytics, IN/OUT phase controls, and attendee management.
          </p>
        </div>

        <form onSubmit={handlePinSubmit} className="space-y-3 pt-2">
          <div>
            <input
              type="password"
              value={pinInput}
              onChange={e => setPinInput(e.target.value)}
              placeholder="Enter Organization Passcode"
              className="w-full px-3 py-2 text-center text-sm tracking-widest font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-indigo-500 focus:border-slate-900 dark:focus:border-indigo-500"
            />
            {pinError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 mt-1.5">
                Invalid organization passcode. Please try again.
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={submittingPin}
            className="w-full py-2 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Key className="w-3.5 h-3.5" />
            <span>Unlock Organizer Console</span>
          </button>

          {onExitAdmin && (
            <button
              type="button"
              onClick={onExitAdmin}
              className="w-full py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
            >
              ← Return to Student Portal
            </button>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      
      {/* Top Banner & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <span className="text-xs font-mono font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
            {organization ? `${organization.name} (${organization.shortCode})` : 'ORGANIZATION OPERATIONS CENTER'}
          </span>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight mt-0.5">
            Attendance Analytics & Phase Controls
          </h1>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={loadData}
            className="p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Refresh Data"
          >
            <RefreshCw className={`w-4 h-4 ${loadingAnalytics ? 'animate-spin' : ''}`} />
          </button>

          <button
            onClick={() => setShowWalkInModal(true)}
            className="px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Manual Walk-In</span>
          </button>

          <button
            onClick={openCreateModal}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Event</span>
          </button>
        </div>
      </div>

      {/* Operator View Switcher: Live Console vs Event Calendar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-1.5 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAdminView('console')}
            className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
              adminView === 'console'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-slate-800/50'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>Live Console & Phase Controls</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminView('calendar')}
            className={`flex items-center gap-2 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
              adminView === 'calendar'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-slate-800/50'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>Event Calendar & Schedule</span>
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-2 px-2 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Today:</span>
          <span className="font-mono tabular-nums bg-white dark:bg-slate-950 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-bold">
            {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </span>
        </div>
      </div>

      {/* VIEW 1: OPERATOR CALENDAR & SCHEDULE */}
      {adminView === 'calendar' ? (
        <CalendarHistory
          attendances={allAttendances.length > 0 ? allAttendances : attendees}
          events={events}
          isOperator={true}
          onOpenProjector={onOpenProjector}
        />
      ) : (
        <div className="space-y-8">
          {/* Real-time Dashboard Analytics Section */}
      {analytics && (
        <div className="space-y-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Real-Time Campus Attendance Analytics
          </h2>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Event Check-Ins</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {analytics.totalAttendances}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Across {analytics.totalEvents} events</div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
              <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Dual-Phase Completed</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 mt-1">
                {analytics.totalCompleted}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">{analytics.completionRatePercent}% completion rate</div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
              <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">Active Phase Windows</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-indigo-700 dark:text-indigo-300 mt-1">
                {analytics.activeInWindowsCount} IN / {analytics.activeOutWindowsCount} OUT
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Currently accepting scans</div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Unique Participants</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {analytics.totalUniqueStudents}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Registered students</div>
            </div>
          </div>

          {/* Team / Section Attendance Monitoring Visual Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            
            {/* Section Breakdown Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200">
                  Section & Team Attendance Ranking
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {analytics.sectionBreakdown.length} active cohorts
                </span>
              </div>

              <div className="mt-3 space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {analytics.sectionBreakdown.map((sec, idx) => {
                  const maxCount = analytics.sectionBreakdown[0]?.count || 1;
                  const pct = Math.round((sec.count / maxCount) * 100);
                  const completionPct = sec.count > 0 ? Math.round((sec.completedCount / sec.count) * 100) : 0;

                  return (
                    <div key={sec.section} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {idx + 1}. {sec.section}
                        </span>
                        <div className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          <strong className="text-slate-900 dark:text-slate-200">{sec.count}</strong> attendees ({completionPct}% completed)
                        </div>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden flex">
                        <div
                          className="bg-indigo-600 dark:bg-indigo-500 h-2 rounded-full transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Year Level Distribution */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200">
                  Academic Year Level Distribution
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Student standing</span>
              </div>

              <div className="mt-3 space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {analytics.yearLevelBreakdown.map((yr) => {
                  const total = analytics.totalAttendances || 1;
                  const sharePct = Math.round((yr.count / total) * 100);

                  return (
                    <div key={yr.year} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{yr.year}</span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {yr.count} ({sharePct}%)
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-emerald-600 dark:bg-emerald-500 h-2 rounded-full transition-all duration-500"
                          style={{ width: `${sharePct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Admin Event Management & Instant Phase Window Toggles */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sliders className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Event Controls & Live Phase Windows
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Use toggles to open or pause TIME-IN / TIME-OUT windows in real-time
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex flex-col justify-between space-y-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {ev.title}
                  </h3>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => setEditingEvent({ ...ev })}
                      className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 rounded-md transition-colors cursor-pointer"
                      title="Edit Event Details"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setDeletingEvent(ev)}
                      className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-md transition-colors cursor-pointer"
                      title="Delete Event"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 space-y-1">
                  <div>{ev.department} · {ev.venue}</div>
                  <div>Date: <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{ev.date}</strong> <span className="tabular-nums">({ev.startTime} - {ev.endTime})</span></div>
                  <div className="flex items-center justify-between pt-0.5">
                    <span>Join Code: <strong className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400 font-bold">{ev.joinCode}</strong></span>
                    <button
                      type="button"
                      onClick={async () => {
                        const nextVal = ev.showJoinCodeToStudents === false ? true : false;
                        await authFetch(`/api/events/${ev.id}`, {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ showJoinCodeToStudents: nextVal })
                        });
                        onRefreshEvents();
                        loadData();
                      }}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors cursor-pointer ${
                        ev.showJoinCodeToStudents !== false
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800/60'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                      }`}
                      title={ev.showJoinCodeToStudents !== false ? 'Join Code is visible to students. Click to hide.' : 'Join Code is hidden from students. Click to make visible.'}
                    >
                      {ev.showJoinCodeToStudents !== false ? (
                        <>
                          <Eye className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          <span>Visible to Students</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                          <span>Hidden from Students</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-0.5 tabular-nums">
                    Capacity: <strong className="font-mono text-slate-700 dark:text-slate-200 font-semibold">{ev.remainingCapacity ?? Math.max(0, (ev.capacity || 200) - (ev.timedInCount || 0))}</strong> seats left of {ev.capacity || 200} <span className="text-slate-400 dark:text-slate-500">({ev.timedInCount || 0} timed in)</span>
                  </div>
                </div>
              </div>

              {/* Instant Phase Toggles */}
              <div className="p-2.5 bg-slate-50 dark:bg-slate-950/60 rounded-lg border border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                {/* Time-In Toggle */}
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Time-In Window</span>
                  <button
                    type="button"
                    onClick={() => onTogglePhase(ev.id, 'IN', !ev.inWindowActive)}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                      ev.inWindowActive
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {ev.inWindowActive ? 'OPEN' : 'CLOSED'}
                  </button>
                </div>

                {/* Time-Out Toggle */}
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Time-Out Window</span>
                  <button
                    type="button"
                    onClick={() => onTogglePhase(ev.id, 'OUT', !ev.outWindowActive)}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                      ev.outWindowActive
                        ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {ev.outWindowActive ? 'OPEN' : 'CLOSED'}
                  </button>
                </div>
              </div>

              {/* Actions: Projector QR, Edit Details & CSV Export */}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onOpenProjector(ev)}
                  className="flex-1 py-1.5 px-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  Projector QR
                </button>

                <button
                  type="button"
                  onClick={() => setEditingEvent({ ...ev })}
                  className="py-1.5 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                  title="Edit Event Details"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit
                </button>

                <button
                  type="button"
                  onClick={() => handleExportCsv(ev)}
                  className="py-1.5 px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
                  title="Export Attendance to CSV"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Searchable Admin Check-in List & Live Logs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
        
        {/* Table Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Searchable Participant Log & Manual Check-In
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Search by name or student ID, view timestamps, and execute manual check-ins
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Filter by event */}
            <select
              value={selectedEventId}
              onChange={e => setSelectedEventId(e.target.value)}
              className="text-xs py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="all">All Events (Recent 10)</option>
              {events.map(ev => (
                <option key={ev.id} value={ev.id}>
                  {ev.title}
                </option>
              ))}
            </select>

            {/* Filter by section */}
            <select
              value={sectionFilter}
              onChange={e => setSectionFilter(e.target.value)}
              className="text-xs py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="all">All Sections</option>
              {uniqueSections.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>

            {/* Search Input */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search participant..."
                className="pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 w-44"
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase text-[11px] font-semibold">
                <th className="py-2.5 px-3">Student Info</th>
                <th className="py-2.5 px-3">Section / Year</th>
                <th className="py-2.5 px-3">Time-In (Arrival)</th>
                <th className="py-2.5 px-3">Time-Out (Departure)</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Manual Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredAttendees.length > 0 ? (
                filteredAttendees.map((a) => {
                  const isCompleted = a.status === 'completed' || (a.timeIn && a.timeOut);

                  return (
                    <tr key={a.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                      {/* Name & ID */}
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{a.name}</div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">{a.studentId}</div>
                      </td>

                      {/* Section */}
                      <td className="py-2.5 px-3">
                        <div className="text-slate-800 dark:text-slate-200">{a.section}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{a.yearLevel}</div>
                      </td>

                      {/* Time-In */}
                      <td className="py-2.5 px-3">
                        {a.timeIn ? (
                          <div>
                            <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                              {new Date(a.timeIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                            </span>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
                              via {a.inMethod || 'sys'}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleManualAction(a.eventId, a.studentId, 'mark_in')}
                            className="px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 rounded border border-emerald-200 dark:border-emerald-800/60 cursor-pointer"
                          >
                            + Mark IN
                          </button>
                        )}
                      </td>

                      {/* Time-Out */}
                      <td className="py-2.5 px-3">
                        {a.timeOut ? (
                          <div>
                            <span className="font-mono tabular-nums font-semibold text-indigo-700 dark:text-indigo-400">
                              {new Date(a.timeOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                            </span>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 block">
                              via {a.outMethod || 'sys'}
                            </span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleManualAction(a.eventId, a.studentId, 'mark_out')}
                            className="px-2 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 rounded border border-indigo-200 dark:border-indigo-800/60 cursor-pointer"
                          >
                            + Mark OUT
                          </button>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-2.5 px-3">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded whitespace-nowrap ${
                            isCompleted
                              ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                              : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          {isCompleted ? 'Completed' : 'Time-In Only'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleManualAction(a.eventId, a.studentId, 'clear')}
                          className="px-2 py-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
                          title="Reset timestamps"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => handleManualAction(a.eventId, a.studentId, 'delete')}
                          className="px-1.5 py-1 text-[11px] text-rose-500 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded cursor-pointer"
                          title="Remove from log"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 dark:text-slate-500">
                    No matching attendance records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

      </div>
      </div>
      )}

      {/* CREATE EVENT MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Create New Campus Event</h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateEvent} className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Event Title *</label>
                <input
                  type="text"
                  required
                  value={newEvent.title}
                  onChange={e => setNewEvent({ ...newEvent, title: e.target.value })}
                  placeholder="e.g. AI Research Colloquium 2026"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={newEvent.description}
                  onChange={e => setNewEvent({ ...newEvent, description: e.target.value })}
                  placeholder="Event agenda and instructions..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Department / Club</label>
                  <input
                    type="text"
                    value={newEvent.department}
                    onChange={e => setNewEvent({ ...newEvent, department: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Venue *</label>
                  <input
                    type="text"
                    required
                    value={newEvent.venue}
                    onChange={e => setNewEvent({ ...newEvent, venue: e.target.value })}
                    placeholder="Auditorium Hall"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Date & Times: Spacious 2-row layout */}
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Date *</label>
                    <button
                      type="button"
                      onClick={() => setNewEvent({ ...newEvent, date: getLocalTodayDateString() })}
                      className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-semibold underline cursor-pointer"
                    >
                      Today
                    </button>
                  </div>
                  <input
                    type="date"
                    required
                    value={newEvent.date}
                    onChange={e => setNewEvent({ ...newEvent, date: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <TimePicker
                    label="Start Time"
                    value={newEvent.startTime}
                    onChange={(val) => setNewEvent({ ...newEvent, startTime: val })}
                    required
                  />

                  <TimePicker
                    label="End Time"
                    value={newEvent.endTime}
                    onChange={(val) => setNewEvent({ ...newEvent, endTime: val })}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">6-Digit Code *</label>
                    <button
                      type="button"
                      onClick={() => setNewEvent({ ...newEvent, joinCode: generate6DigitCode() })}
                      className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-semibold underline cursor-pointer"
                    >
                      Randomize
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    value={newEvent.joinCode}
                    onChange={e => {
                      const numeric = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setNewEvent({ ...newEvent, joinCode: numeric });
                    }}
                    placeholder="e.g. 849201"
                    className="w-full px-3 py-2 text-xs font-mono tracking-widest font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <label className="flex items-center gap-1.5 mt-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={newEvent.showJoinCodeToStudents !== false}
                      onChange={e => setNewEvent({ ...newEvent, showJoinCodeToStudents: e.target.checked })}
                      className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5"
                    />
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">
                      {newEvent.showJoinCodeToStudents !== false ? 'Show code to students' : 'Hide code (venue scan only)'}
                    </span>
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Capacity</label>
                  <input
                    type="number"
                    value={newEvent.capacity}
                    onChange={e => setNewEvent({ ...newEvent, capacity: parseInt(e.target.value, 10) || 100 })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg shadow-xs cursor-pointer"
                >
                  Create Event
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WALK-IN PARTICIPANT MODAL */}
      {showWalkInModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Manual Walk-In Check-In</h3>
              <button
                onClick={() => setShowWalkInModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleWalkInSubmit} className="p-6 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Target Event *</label>
                <select
                  required
                  value={walkInStudent.eventId}
                  onChange={e => setWalkInStudent({ ...walkInStudent, eventId: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">-- Choose Event --</option>
                  {events.map(ev => (
                    <option key={ev.id} value={ev.id}>{ev.title}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Student ID *</label>
                  <input
                    type="text"
                    required
                    value={walkInStudent.studentId}
                    onChange={e => setWalkInStudent({ ...walkInStudent, studentId: e.target.value })}
                    placeholder="2024-XXXXX"
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={walkInStudent.name}
                    onChange={e => setWalkInStudent({ ...walkInStudent, name: e.target.value })}
                    placeholder="Participant Name"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Section</label>
                  <input
                    type="text"
                    value={walkInStudent.section}
                    onChange={e => setWalkInStudent({ ...walkInStudent, section: e.target.value })}
                    placeholder="BSCS 3-A"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Action</label>
                  <select
                    value={walkInStudent.action}
                    onChange={e => setWalkInStudent({ ...walkInStudent, action: e.target.value as any })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="mark_both">Mark Both (IN + OUT)</option>
                    <option value="mark_in">Mark Time-In Only</option>
                    <option value="mark_out">Mark Time-Out Only</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowWalkInModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg shadow-xs cursor-pointer"
                >
                  Record Walk-In
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT EVENT MODAL */}
      {editingEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/60">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Edit Event Details</h3>
              </div>
              <button
                onClick={() => setEditingEvent(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateEvent} className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Event Title *</label>
                <input
                  type="text"
                  required
                  value={editingEvent.title}
                  onChange={e => setEditingEvent({ ...editingEvent, title: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editingEvent.description}
                  onChange={e => setEditingEvent({ ...editingEvent, description: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Department / Club</label>
                  <input
                    type="text"
                    value={editingEvent.department}
                    onChange={e => setEditingEvent({ ...editingEvent, department: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Venue *</label>
                  <input
                    type="text"
                    required
                    value={editingEvent.venue}
                    onChange={e => setEditingEvent({ ...editingEvent, venue: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Date & Times: Spacious 2-row layout */}
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Date *</label>
                    <button
                      type="button"
                      onClick={() => setEditingEvent({ ...editingEvent, date: getLocalTodayDateString() })}
                      className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-semibold underline cursor-pointer"
                    >
                      Today
                    </button>
                  </div>
                  <input
                    type="date"
                    required
                    value={editingEvent.date}
                    onChange={e => setEditingEvent({ ...editingEvent, date: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <TimePicker
                    label="Start Time"
                    value={editingEvent.startTime}
                    onChange={(val) => setEditingEvent({ ...editingEvent, startTime: val })}
                    required
                  />

                  <TimePicker
                    label="End Time"
                    value={editingEvent.endTime}
                    onChange={(val) => setEditingEvent({ ...editingEvent, endTime: val })}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">6-Digit Code *</label>
                    <button
                      type="button"
                      onClick={() => setEditingEvent({ ...editingEvent, joinCode: generate6DigitCode() })}
                      className="text-[10px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 font-semibold underline cursor-pointer"
                    >
                      Randomize
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    value={editingEvent.joinCode}
                    onChange={e => {
                      const numeric = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setEditingEvent({ ...editingEvent, joinCode: numeric });
                    }}
                    placeholder="e.g. 849201"
                    className="w-full px-3 py-2 text-xs font-mono tracking-widest font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <label className="flex items-center gap-1.5 mt-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editingEvent.showJoinCodeToStudents !== false}
                      onChange={e => setEditingEvent({ ...editingEvent, showJoinCodeToStudents: e.target.checked })}
                      className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 h-3.5 w-3.5"
                    />
                    <span className="text-[11px] text-slate-600 dark:text-slate-400">
                      {editingEvent.showJoinCodeToStudents !== false ? 'Show code to students' : 'Hide code (venue scan only)'}
                    </span>
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Capacity</label>
                  <input
                    type="number"
                    value={editingEvent.capacity || 200}
                    onChange={e => setEditingEvent({ ...editingEvent, capacity: parseInt(e.target.value, 10) || 100 })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Toggles */}
              <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-lg space-y-2.5 border border-slate-200/60 dark:border-slate-800 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Code Visibility (Student View)</span>
                  <button
                    type="button"
                    onClick={() => setEditingEvent({ ...editingEvent, showJoinCodeToStudents: editingEvent.showJoinCodeToStudents === false ? true : false })}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                      editingEvent.showJoinCodeToStudents !== false
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {editingEvent.showJoinCodeToStudents !== false ? 'VISIBLE' : 'HIDDEN'}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Time-In Window (Arrival)</span>
                  <button
                    type="button"
                    onClick={() => setEditingEvent({ ...editingEvent, inWindowActive: !editingEvent.inWindowActive })}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                      editingEvent.inWindowActive
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {editingEvent.inWindowActive ? 'OPEN' : 'CLOSED'}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Time-Out Window (Departure)</span>
                  <button
                    type="button"
                    onClick={() => setEditingEvent({ ...editingEvent, outWindowActive: !editingEvent.outWindowActive })}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors cursor-pointer ${
                      editingEvent.outWindowActive
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {editingEvent.outWindowActive ? 'OPEN' : 'CLOSED'}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-slate-600 dark:text-slate-400">Require Time-In Before Time-Out</span>
                  <input
                    type="checkbox"
                    checked={editingEvent.requireInBeforeOut}
                    onChange={e => setEditingEvent({ ...editingEvent, requireInBeforeOut: e.target.checked })}
                    className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingEvent(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingEdit}
                  className="px-5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:hover:bg-indigo-500 rounded-lg shadow-xs disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  {submittingEdit ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save Changes'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE EVENT CONFIRMATION MODAL */}
      {deletingEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 overflow-hidden p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Delete Event Confirmation</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">This action cannot be undone</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Are you sure you want to permanently delete <strong className="text-slate-900 dark:text-white font-semibold">"{deletingEvent.title}"</strong>? All associated attendee records, Time-In/Time-Out logs, and student pre-registrations for this event will also be removed.
            </p>

            <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDeletingEvent(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteEvent}
                disabled={submittingDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {submittingDelete ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    Yes, Delete Event
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
