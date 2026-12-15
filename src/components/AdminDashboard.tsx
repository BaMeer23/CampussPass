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
  EyeOff,
  Calendar,
  Layers,
  Send
} from 'lucide-react';
import { CampusEvent, AttendanceRecord, AnalyticsSummary, EventPhase, PublicOrganization } from '../types.js';
import { TimePicker } from './TimePicker.js';
import { CalendarHistory } from './CalendarHistory.js';
import { DepartmentSelector } from './DepartmentSelector.js';
import {
  YearLevelSelector,
  SectionSelector,
  SECTION_FORMAT_REGEX,
  getYearLevelFromSection,
  filterSectionsByYearLevels,
  validateYearSectionMatch
} from './AudienceSelectors.js';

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
  sections: string[];
  onRefreshSections: () => void;
}

const getLocalTodayDateString = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const generate6DigitCode = () => Math.floor(100000 + Math.random() * 900000).toString();

const generateDistinct6DigitCode = (exclude?: string) => {
  for (let i = 0; i < 20; i++) {
    const candidate = generate6DigitCode();
    if (candidate !== exclude) return candidate;
  }
  return String(((parseInt(exclude || '100000', 10) + 135791) % 900000) + 100000);
};

const createInitialEventState = () => {
  const inCode = generate6DigitCode();
  return {
    title: '',
    description: '',
    department: 'College of Computer Studies',
    targetYearLevels: '',
    targetSections: '',
    venue: '',
    date: getLocalTodayDateString(),
    startTime: '08:30',
    endTime: '12:00',
    joinCode: inCode,
    timeOutCode: generateDistinct6DigitCode(inCode),
    capacity: 200,
    requireInBeforeOut: true
  };
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  events,
  onRefreshEvents,
  onOpenProjector,
  onTogglePhase,
  isAdmin,
  onAdminLogin,
  onExitAdmin,
  authFetch,
  organization,
  sections,
  onRefreshSections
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
  const [createDeptError, setCreateDeptError] = useState(false);
  const [createYearError, setCreateYearError] = useState(false);
  const [createSectionError, setCreateSectionError] = useState(false);
  const [createFormError, setCreateFormError] = useState<string | null>(null);
  const [newEvent, setNewEvent] = useState(createInitialEventState);

  const openCreateModal = () => {
    setCreateDeptError(false);
    setCreateYearError(false);
    setCreateSectionError(false);
    setCreateFormError(null);
    setNewEvent(createInitialEventState());
    setShowCreateModal(true);
  };

  // Searchable logs state
  const [selectedEventId, setSelectedEventId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [attendees, setAttendees] = useState<AttendanceRecord[]>([]);
  const [loadingAttendees, setLoadingAttendees] = useState(false);

  // Campus Sections Manager state
  const [newSectionInput, setNewSectionInput] = useState('');
  const [sectionAdminError, setSectionAdminError] = useState<string | null>(null);
  const [sectionAdminSuccess, setSectionAdminSuccess] = useState<string | null>(null);
  const [savingSection, setSavingSection] = useState(false);
  const [deletingSectionName, setDeletingSectionName] = useState<string | null>(null);
  const [studentUpdateStats, setStudentUpdateStats] = useState<{ totalStudents: number; pendingCount: number } | null>(null);
  const [showRequestUpdateConfirm, setShowRequestUpdateConfirm] = useState(false);
  const [requestingStudentUpdate, setRequestingStudentUpdate] = useState(false);

  // Walk-in modal
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [walkInStudent, setWalkInStudent] = useState({
    eventId: '',
    studentId: '',
    name: '',
    section: '',
    yearLevel: '3rd Year',
    department: 'College of Computer Studies',
    action: 'mark_both' as 'mark_in' | 'mark_out' | 'mark_both'
  });

  // Edit & Delete event modal states
  const [editingEvent, setEditingEvent] = useState<CampusEvent | null>(null);
  const [editDeptError, setEditDeptError] = useState(false);
  const [editYearError, setEditYearError] = useState(false);
  const [editSectionError, setEditSectionError] = useState(false);
  const [editFormError, setEditFormError] = useState<string | null>(null);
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

      try {
        const updRes = await authFetch('/api/admin/section-update-status');
        const updJson = await updRes.json();
        if (updRes.ok && updJson.success) {
          setStudentUpdateStats({
            totalStudents: updJson.totalStudents ?? 0,
            pendingCount: updJson.pendingCount ?? 0
          });
        }
      } catch (e) {
        console.error('Error fetching student update stats:', e);
      }
    } catch (err) {
      console.error('Error fetching admin data:', err);
    } finally {
      setLoadingAnalytics(false);
      setLoadingAttendees(false);
    }
  };

  const handleConfirmRequestStudentUpdate = async () => {
    setRequestingStudentUpdate(true);
    setSectionAdminError(null);
    setSectionAdminSuccess(null);
    try {
      const res = await authFetch('/api/admin/request-section-update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setStudentUpdateStats({
          totalStudents: data.totalStudents ?? 0,
          pendingCount: data.pendingCount ?? 0
        });
        setSectionAdminSuccess(
          data.message || 'Section & Year Level update pop-up has been triggered for students upon login.'
        );
        setShowRequestUpdateConfirm(false);
      } else {
        setSectionAdminError(data.message || 'Unable to trigger student Section & Year Level update.');
        setShowRequestUpdateConfirm(false);
      }
    } catch (err) {
      console.error('Failed to trigger student section/year update:', err);
      setSectionAdminError('Network error while triggering student update prompt.');
      setShowRequestUpdateConfirm(false);
    } finally {
      setRequestingStudentUpdate(false);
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
    setCreateFormError(null);
    const missingDept = !newEvent.department.trim();
    const missingYear = !newEvent.targetYearLevels.trim();
    const missingSection = !newEvent.targetSections.trim();
    const matchError = validateYearSectionMatch(
      newEvent.targetYearLevels,
      newEvent.targetSections
    );
    setCreateDeptError(missingDept);
    setCreateYearError(missingYear);
    setCreateSectionError(missingSection || Boolean(matchError));
    if (missingDept || missingYear || missingSection || matchError) {
      if (matchError) setCreateFormError(matchError);
      return;
    }

    if (!/^\d{6}$/.test(newEvent.joinCode)) {
      setCreateFormError('Time-In Code must be a 6-digit number.');
      return;
    }
    if (!/^\d{6}$/.test(newEvent.timeOutCode)) {
      setCreateFormError('Time-Out Code must be a 6-digit number.');
      return;
    }
    if (newEvent.joinCode === newEvent.timeOutCode) {
      setCreateFormError('Time-In Code and Time-Out Code must be different.');
      return;
    }

    try {
      const res = await authFetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newEvent)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setShowCreateModal(false);
        setNewEvent(createInitialEventState());
        onRefreshEvents();
        loadData();
      } else {
        setCreateFormError(data.message || 'Unable to create event.');
      }
    } catch (err) {
      console.error('Create event failed:', err);
      setCreateFormError('Network error creating event.');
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
    setEditFormError(null);
    const missingDept = !(editingEvent.department || '').trim();
    const missingYear = !(editingEvent.targetYearLevels || '').trim();
    const missingSection = !(editingEvent.targetSections || '').trim();
    const matchError = validateYearSectionMatch(
      editingEvent.targetYearLevels || '',
      editingEvent.targetSections || ''
    );
    setEditDeptError(missingDept);
    setEditYearError(missingYear);
    setEditSectionError(missingSection || Boolean(matchError));
    if (missingDept || missingYear || missingSection || matchError) {
      if (matchError) setEditFormError(matchError);
      return;
    }

    const editInCode = (editingEvent.joinCode || '').trim();
    const editOutCode = (editingEvent.timeOutCode || '').trim();
    if (!/^\d{6}$/.test(editInCode)) {
      setEditFormError('Time-In Code must be a 6-digit number.');
      return;
    }
    if (!/^\d{6}$/.test(editOutCode)) {
      setEditFormError('Time-Out Code must be a 6-digit number.');
      return;
    }
    if (editInCode === editOutCode) {
      setEditFormError('Time-In Code and Time-Out Code must be different.');
      return;
    }

    setSubmittingEdit(true);
    try {
      const res = await authFetch(`/api/events/${editingEvent.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingEvent)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEditingEvent(null);
        onRefreshEvents();
        loadData();
      } else {
        setEditFormError(data.message || 'Unable to update event.');
      }
    } catch (err) {
      console.error('Update event failed:', err);
      setEditFormError('Network error updating event.');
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

  // Admin Section Manager handlers
  const handleAddSection = async (e: React.FormEvent) => {
    e.preventDefault();
    setSectionAdminError(null);
    setSectionAdminSuccess(null);

    const clean = newSectionInput.trim().replace(/\s+/g, ' ');
    if (!clean) {
      setSectionAdminError('Please enter a section name (e.g., BSCS 3-A).');
      return;
    }
    if (/^[A-Za-z]{2,12}\s+\d+-[A-Za-z0-9]{1,4}$/.test(clean) && !SECTION_FORMAT_REGEX.test(clean)) {
      setSectionAdminError(
        'Section year number must be 1 to 4 only (1 = 1st Year, 2 = 2nd Year, 3 = 3rd Year, 4 = 4th Year). Example: BSCS 3-A.'
      );
      return;
    }
    if (!SECTION_FORMAT_REGEX.test(clean)) {
      setSectionAdminError(
        'Invalid section format. Use PROGRAM YEAR-BLOCK with year 1 to 4 only (e.g., BSCS 1-A, BSIT 2-B, BSCS 3-A, BSCpE 4-A).'
      );
      return;
    }

    setSavingSection(true);
    try {
      const res = await authFetch('/api/sections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ section: clean })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setSectionAdminError(data.message || 'Unable to add section.');
        return;
      }
      setNewSectionInput('');
      setSectionAdminSuccess(data.message || `Section "${clean}" added.`);
      onRefreshSections();
    } catch {
      setSectionAdminError('Unable to connect to the server while adding the section.');
    } finally {
      setSavingSection(false);
    }
  };

  const handleRemoveSection = async (sec: string) => {
    setSectionAdminError(null);
    setSectionAdminSuccess(null);
    setDeletingSectionName(sec);
    try {
      const res = await authFetch(`/api/sections/${encodeURIComponent(sec)}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setSectionAdminError(data.message || 'Unable to remove section.');
        return;
      }
      setSectionAdminSuccess(`Section "${sec}" removed.`);
      onRefreshSections();
    } catch {
      setSectionAdminError('Unable to connect to the server while removing the section.');
    } finally {
      setDeletingSectionName(null);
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
        section: '',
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
                {analytics.sectionBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
                    No section attendance recorded yet.
                  </p>
                ) : (
                  analytics.sectionBreakdown.map((sec, idx) => {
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
                  })
                )}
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
                {analytics.yearLevelBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
                    No year level attendance recorded yet.
                  </p>
                ) : (
                  analytics.yearLevelBreakdown.map((yr) => {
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
                  })
                )}
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Campus Sections Manager (Connected to Student Registration, Profile & Events) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Campus Sections Manager
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Sections created here appear in Student Registration, Student Profile, and Event audience targeting.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {studentUpdateStats && studentUpdateStats.pendingCount > 0 && (
              <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 px-2.5 py-1 rounded-md">
                {studentUpdateStats.pendingCount} / {studentUpdateStats.totalStudents} student(s) pending update
              </span>
            )}
            <span className="text-[11px] font-mono font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-md">
              {sections.length} {sections.length === 1 ? 'section' : 'sections'} active
            </span>
            <button
              type="button"
              onClick={() => {
                setSectionAdminError(null);
                setSectionAdminSuccess(null);
                setShowRequestUpdateConfirm(true);
              }}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:hover:bg-indigo-500 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Prompt Student Section &amp; Year Update</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleAddSection} noValidate className="flex flex-col sm:flex-row gap-2.5">
          <div className="flex-1">
            <input
              id="admin-new-section-input"
              type="text"
              value={newSectionInput}
              onChange={e => {
                setNewSectionInput(e.target.value);
                if (sectionAdminError) setSectionAdminError(null);
                if (sectionAdminSuccess) setSectionAdminSuccess(null);
              }}
              placeholder="Enter section in format PROGRAM YEAR-BLOCK (e.g., BSCS 3-A)"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
          <button
            type="submit"
            disabled={savingSection}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{savingSection ? 'Adding...' : 'Add Section'}</span>
          </button>
        </form>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Required format: <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">PROGRAM YEAR-BLOCK</span>{' '}
          with Year <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">1–4</span> only (1 = 1st Year, 2 = 2nd Year, 3 = 3rd Year, 4 = 4th Year · e.g.,{' '}
          <span className="font-mono">BSCS 1-A</span>, <span className="font-mono">BSIT 2-B</span>,{' '}
          <span className="font-mono">BSCS 3-A</span>, <span className="font-mono">BSCpE 4-A</span>)
        </p>

        {sectionAdminError && (
          <div
            role="alert"
            className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{sectionAdminError}</span>
          </div>
        )}

        {sectionAdminSuccess && (
          <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/70 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{sectionAdminSuccess}</span>
          </div>
        )}

        {sections.length > 0 ? (
          <div className="flex flex-wrap gap-2 pt-1">
            {sections.map(sec => (
              <div
                key={sec}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono font-semibold text-slate-800 dark:text-slate-200"
              >
                <span>{sec}</span>
                <button
                  type="button"
                  disabled={deletingSectionName === sec}
                  onClick={() => handleRemoveSection(sec)}
                  aria-label={`Remove section ${sec}`}
                  title={`Remove ${sec}`}
                  className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              No sections created yet. Student Registration, Student Profile, and Event section lists will stay empty until you add at least one section above.
            </span>
          </div>
        )}
      </div>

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

        {events.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2.5">
            <Calendar className="w-7 h-7 text-slate-400 dark:text-slate-500 mx-auto" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              No events created yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Start fresh by clicking New Event to publish your first campus event.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Event</span>
            </button>
          </div>
        ) : (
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
                      onClick={() => {
                        setEditDeptError(false);
                        setEditYearError(false);
                        setEditSectionError(false);
                        setEditFormError(null);
                        setEditingEvent({
                          ...ev,
                          timeOutCode: ev.timeOutCode || generateDistinct6DigitCode(ev.joinCode),
                          targetYearLevels: ev.targetYearLevels || 'All Year Levels',
                          targetSections: ev.targetSections || 'All Sections'
                        });
                      }}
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
                  <div>
                    Year / Section:{' '}
                    <strong className="font-semibold text-slate-700 dark:text-slate-200">
                      {ev.targetYearLevels || 'All Year Levels'}
                    </strong>{' '}
                    ·{' '}
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {ev.targetSections || 'All Sections'}
                    </span>
                  </div>
                  <div>Date: <strong className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{ev.date}</strong> <span className="tabular-nums">({ev.startTime} - {ev.endTime})</span></div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-2.5">
                      <span>
                        In Code:{' '}
                        <strong className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-bold">
                          {ev.joinCode}
                        </strong>
                      </span>
                      <span>
                        Out Code:{' '}
                        <strong className="font-mono tabular-nums text-indigo-600 dark:text-indigo-400 font-bold">
                          {ev.timeOutCode || '—'}
                        </strong>
                      </span>
                    </div>
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                      title="Codes are hidden from students and only shown on the Admin console & Projector QR."
                    >
                      <EyeOff className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                      <span>Hidden from Students</span>
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-0.5 tabular-nums">
                    Capacity: <strong className="font-mono text-slate-700 dark:text-slate-200 font-semibold">{ev.remainingCapacity ?? Math.max(0, (ev.capacity || 200) - (ev.timedInCount || 0))}</strong> seats left of {ev.capacity || 200} <span className="text-slate-400 dark:text-slate-500">({ev.rsvpCount || 0} RSVP · {ev.timedInCount || 0} timed in)</span>
                  </div>
                </div>
              </div>

              {/* Instant Phase Toggles */}
              <div className="p-2.5 bg-slate-50 dark:bg-slate-950/60 rounded-lg border border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                {/* Time-In Toggle */}
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-700 dark:text-slate-300 block">Time-In Window</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      {ev.inWindowActive
                        ? ev.inManualOpen
                          ? 'Opened manually'
                          : `Auto-opened (${ev.startTime}–${ev.endTime})`
                        : `Auto-opens ${ev.date} at ${ev.startTime}`}
                    </span>
                  </div>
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
                  onClick={() => {
                    setEditDeptError(false);
                    setEditYearError(false);
                    setEditSectionError(false);
                    setEditFormError(null);
                    setEditingEvent({
                      ...ev,
                      targetYearLevels: ev.targetYearLevels || 'All Year Levels',
                      targetSections: ev.targetSections || 'All Sections'
                    });
                  }}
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
        )}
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
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl max-w-xl w-full border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]">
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Department *</label>
                <DepartmentSelector
                  idPrefix="create-event"
                  value={newEvent.department}
                  hasError={createDeptError}
                  onChange={val => {
                    setNewEvent({ ...newEvent, department: val });
                    if (val.trim()) setCreateDeptError(false);
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Target Year Level * <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">(Step 1: Pick year level first)</span>
                </label>
                <YearLevelSelector
                  idPrefix="create-event"
                  value={newEvent.targetYearLevels}
                  hasError={createYearError}
                  onChange={val => {
                    setNewEvent(prev => ({
                      ...prev,
                      targetYearLevels: val,
                      targetSections: filterSectionsByYearLevels(prev.targetSections, val)
                    }));
                    if (val.trim()) setCreateYearError(false);
                    setCreateFormError(null);
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Specific Section * <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">(Step 2: Matched to selected year level)</span>
                </label>
                <SectionSelector
                  idPrefix="create-event"
                  value={newEvent.targetSections}
                  hasError={createSectionError}
                  sections={sections}
                  selectedYearLevels={newEvent.targetYearLevels}
                  onChange={val => {
                    setNewEvent(prev => ({ ...prev, targetSections: val }));
                    if (val.trim()) setCreateSectionError(false);
                    setCreateFormError(null);
                  }}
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      Time-In Code (6-Digit) *
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setNewEvent(prev => ({
                          ...prev,
                          joinCode: generateDistinct6DigitCode(prev.timeOutCode)
                        }))
                      }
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
                      setNewEvent(prev => ({ ...prev, joinCode: numeric }));
                      setCreateFormError(null);
                    }}
                    placeholder="e.g. 849201"
                    className="w-full px-3 py-2 text-xs font-mono tracking-widest font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                      Time-Out Code (6-Digit) *
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setNewEvent(prev => ({
                          ...prev,
                          timeOutCode: generateDistinct6DigitCode(prev.joinCode)
                        }))
                      }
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
                    value={newEvent.timeOutCode}
                    onChange={e => {
                      const numeric = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setNewEvent(prev => ({ ...prev, timeOutCode: numeric }));
                      setCreateFormError(null);
                    }}
                    placeholder="e.g. 512904"
                    className="w-full px-3 py-2 text-xs font-mono tracking-widest font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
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

              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
                Time-In and Time-Out codes stay hidden from students and are only shown in the Admin console and Projector QR. Time-In stays <strong className="text-slate-800 dark:text-slate-200">CLOSED</strong> when created unless the scheduled start time has arrived on your device clock, or you open it manually.
              </div>

              {createFormError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{createFormError}</span>
                </div>
              )}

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
                  <select
                    value={walkInStudent.section}
                    disabled={sections.length === 0}
                    onChange={e => {
                      const nextSec = e.target.value;
                      const linkedYear = getYearLevelFromSection(nextSec);
                      setWalkInStudent({
                        ...walkInStudent,
                        section: nextSec,
                        yearLevel: linkedYear || walkInStudent.yearLevel
                      });
                    }}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {sections.length === 0 ? (
                      <option value="">No sections available yet</option>
                    ) : (
                      <>
                        <option value="">-- Select Section --</option>
                        {sections.map(sec => (
                          <option key={sec} value={sec}>{sec}</option>
                        ))}
                      </>
                    )}
                  </select>
                  {walkInStudent.section && (
                    <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                      Year Level: <span className="font-semibold text-slate-700 dark:text-slate-300">{walkInStudent.yearLevel}</span>
                    </p>
                  )}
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
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl max-w-xl w-full border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]">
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

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Department *</label>
                <DepartmentSelector
                  idPrefix="edit-event"
                  value={editingEvent.department}
                  hasError={editDeptError}
                  onChange={val => {
                    setEditingEvent({ ...editingEvent, department: val });
                    if (val.trim()) setEditDeptError(false);
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Target Year Level * <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">(Step 1: Pick year level first)</span>
                </label>
                <YearLevelSelector
                  idPrefix="edit-event"
                  value={editingEvent.targetYearLevels || 'All Year Levels'}
                  hasError={editYearError}
                  onChange={val => {
                    setEditingEvent(prev =>
                      prev
                        ? {
                            ...prev,
                            targetYearLevels: val,
                            targetSections: filterSectionsByYearLevels(
                              prev.targetSections || '',
                              val
                            )
                          }
                        : prev
                    );
                    if (val.trim()) setEditYearError(false);
                    setEditFormError(null);
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Specific Section * <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">(Step 2: Matched to selected year level)</span>
                </label>
                <SectionSelector
                  idPrefix="edit-event"
                  value={editingEvent.targetSections || 'All Sections'}
                  hasError={editSectionError}
                  sections={sections}
                  selectedYearLevels={editingEvent.targetYearLevels || 'All Year Levels'}
                  onChange={val => {
                    setEditingEvent(prev => (prev ? { ...prev, targetSections: val } : prev));
                    if (val.trim()) setEditSectionError(false);
                    setEditFormError(null);
                  }}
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      Time-In Code (6-Digit) *
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingEvent({
                          ...editingEvent,
                          joinCode: generateDistinct6DigitCode(editingEvent.timeOutCode)
                        })
                      }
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
                      setEditFormError(null);
                    }}
                    placeholder="e.g. 849201"
                    className="w-full px-3 py-2 text-xs font-mono tracking-widest font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                      Time-Out Code (6-Digit) *
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingEvent({
                          ...editingEvent,
                          timeOutCode: generateDistinct6DigitCode(editingEvent.joinCode)
                        })
                      }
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
                    value={editingEvent.timeOutCode || ''}
                    onChange={e => {
                      const numeric = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setEditingEvent({ ...editingEvent, timeOutCode: numeric });
                      setEditFormError(null);
                    }}
                    placeholder="e.g. 512904"
                    className="w-full px-3 py-2 text-xs font-mono tracking-widest font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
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

              {/* Toggles */}
              <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-lg space-y-2.5 border border-slate-200/60 dark:border-slate-800 text-xs">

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

              {editFormError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{editFormError}</span>
                </div>
              )}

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

      {/* PROMPT STUDENT SECTION & YEAR UPDATE CONFIRMATION MODAL */}
      {showRequestUpdateConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 overflow-hidden p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Prompt Student Section &amp; Year Update
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Confirmation required before notifying students
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 space-y-1.5 text-xs text-amber-900 dark:text-amber-200">
              <p className="font-bold text-slate-900 dark:text-white">Are you sure?</p>
              <p className="leading-relaxed">
                This will show a pop-up to all{' '}
                <strong className="font-semibold">
                  {studentUpdateStats?.totalStudents ?? 0} registered student(s)
                </strong>{' '}
                after they log in, requiring them to manually select and confirm their updated{' '}
                <strong className="font-semibold">Section</strong> and{' '}
                <strong className="font-semibold">Year Level</strong> themselves.
              </p>
            </div>

            {sections.length === 0 && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Please add at least one section in Campus Sections Manager before prompting students.</span>
              </div>
            )}

            {sections.length > 0 && (studentUpdateStats?.totalStudents ?? 0) === 0 && (
              <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>There are currently no registered student accounts to prompt.</span>
              </div>
            )}

            <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowRequestUpdateConfirm(false)}
                disabled={requestingStudentUpdate}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRequestStudentUpdate}
                disabled={
                  requestingStudentUpdate ||
                  sections.length === 0 ||
                  (studentUpdateStats?.totalStudents ?? 0) === 0
                }
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:hover:bg-indigo-500 rounded-lg shadow-xs flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {requestingStudentUpdate ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Sending Pop-Up...
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    Yes, I&apos;m Sure — Trigger Pop-Up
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
