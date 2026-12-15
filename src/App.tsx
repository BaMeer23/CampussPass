import React, { useState, useEffect, useCallback } from 'react';
import { Navbar } from './components/Navbar.js';
import { EventsList } from './components/EventsList.js';
import { StudentAttendanceLogs } from './components/StudentAttendanceLogs.js';
import { CalendarHistory } from './components/CalendarHistory.js';
import { AdminDashboard } from './components/AdminDashboard.js';
import { StudentProfileModal } from './components/StudentProfileModal.js';
import { CheckInModal } from './components/CheckInModal.js';
import { ProjectorQRModal } from './components/ProjectorQRModal.js';
import { SectionYearUpdateModal } from './components/SectionYearUpdateModal.js';
import { AuthScreen, AuthSuccessPayload } from './components/AuthScreen.js';
import { useTheme } from './hooks/useTheme.js';
import {
  CampusEvent,
  AttendanceRecord,
  StudentProfile,
  EventPhase,
  AuthRole,
  PublicOrganization
} from './types.js';

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const [currentTab, setCurrentTab] = useState<'events' | 'logs' | 'calendar' | 'admin'>('events');

  // Strictly in-memory session state (never stored in localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authRole, setAuthRole] = useState<AuthRole | null>(null);
  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [organization, setOrganization] = useState<PublicOrganization | null>(null);

  // Events, Attendances & Admin-Managed Sections
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [attendances, setAttendances] = useState<AttendanceRecord[]>([]);
  const [allAttendances, setAllAttendances] = useState<AttendanceRecord[]>([]);
  const [sections, setSections] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // Modals state
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isCheckInOpen, setIsCheckInOpen] = useState(false);
  const [checkInEvent, setCheckInEvent] = useState<CampusEvent | null>(null);
  const [checkInPhase, setCheckInPhase] = useState<EventPhase>('IN');
  const [projectorEvent, setProjectorEvent] = useState<CampusEvent | null>(null);

  const authFetch = useCallback(
    (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers || {});
      if (authToken) {
        headers.set('Authorization', `Bearer ${authToken}`);
      }
      const now = new Date();
      const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const localTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      headers.set('X-Client-Local-Date', localDate);
      headers.set('X-Client-Local-Time', localTime);
      return fetch(input, { ...init, headers });
    },
    [authToken]
  );

  // Fetch events from server
  const fetchEvents = useCallback(async () => {
    if (!authToken) return;
    try {
      const res = await authFetch('/api/events');
      const data = await res.json();
      if (res.ok && data.success) {
        setEvents(data.events);
      }
    } catch (err) {
      console.error('Failed to fetch events:', err);
    }
  }, [authToken, authFetch]);

  // Fetch admin-managed sections
  const fetchSections = useCallback(async () => {
    try {
      const res = await fetch('/api/sections');
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.sections)) {
        setSections(data.sections);
      }
    } catch (err) {
      console.error('Failed to fetch sections:', err);
    }
  }, []);

  // Fetch current student profile (including admin-requested update flag)
  const fetchStudentProfile = useCallback(async () => {
    if (!authToken || authRole !== 'student') return;
    try {
      const res = await authFetch('/api/auth/student/me');
      const data = await res.json();
      if (res.ok && data.success && data.student) {
        setStudent(data.student);
      }
    } catch {
      // ignore background sync errors
    }
  }, [authToken, authRole, authFetch]);

  // Fetch student attendance records
  const fetchStudentAttendance = useCallback(
    async (studentId: string) => {
      if (!authToken || !studentId) return;
      try {
        const res = await authFetch(`/api/attendance/student/${encodeURIComponent(studentId)}`);
        const data = await res.json();
        if (res.ok && data.success) {
          setAttendances(data.history);
        }
      } catch (err) {
        console.error('Failed to fetch student attendance:', err);
      }
    },
    [authToken, authFetch]
  );

  // Fetch all attendance records (for Organizer Calendar)
  const fetchAllAttendances = useCallback(async () => {
    if (!authToken || authRole !== 'organization') return;
    try {
      const res = await authFetch('/api/attendance/all');
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.attendances)) {
        setAllAttendances(data.attendances);
      }
    } catch (err) {
      console.error('Failed to fetch all attendances:', err);
    }
  }, [authToken, authRole, authFetch]);

  // Load workspace data after authentication
  useEffect(() => {
    fetchSections();
  }, [fetchSections]);

  useEffect(() => {
    if (!authToken || !authRole) {
      setEvents([]);
      setAttendances([]);
      setAllAttendances([]);
      setLoading(false);
      return;
    }

    let mounted = true;
    setLoading(true);

    const tasks: Promise<void>[] = [fetchEvents(), fetchSections()];
    if (authRole === 'student' && student?.studentId) {
      tasks.push(fetchStudentAttendance(student.studentId));
    }
    if (authRole === 'organization') {
      tasks.push(fetchAllAttendances());
    }

    Promise.all(tasks).finally(() => {
      if (mounted) setLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, [authToken, authRole, student?.studentId, fetchEvents, fetchSections, fetchStudentAttendance, fetchAllAttendances]);

  // Periodically refresh events & student update status
  useEffect(() => {
    if (!authToken) return;
    const intervalId = window.setInterval(() => {
      fetchEvents();
      if (authRole === 'student') {
        fetchStudentProfile();
      }
    }, 15000);
    return () => window.clearInterval(intervalId);
  }, [authToken, authRole, fetchEvents, fetchStudentProfile]);

  const handleAuthenticated = (payload: AuthSuccessPayload) => {
    setAuthToken(payload.token);
    setAuthRole(payload.role);
    if (payload.role === 'student' && payload.student) {
      setStudent(payload.student);
      setOrganization(null);
      setCurrentTab('events');
    } else if (payload.role === 'organization' && payload.organization) {
      setOrganization(payload.organization);
      setStudent(null);
      setCurrentTab('admin');
    }
  };

  const handleLogout = async () => {
    if (authToken) {
      try {
        await authFetch('/api/auth/logout', { method: 'POST' });
      } catch {
        // ignore network errors on logout
      }
    }
    setAuthToken(null);
    setAuthRole(null);
    setStudent(null);
    setOrganization(null);
    setEvents([]);
    setAttendances([]);
    setAllAttendances([]);
    setIsProfileOpen(false);
    setIsCheckInOpen(false);
    setProjectorEvent(null);
    setCurrentTab('events');
  };

  // Save student profile updates to server
  const handleSaveProfile = async (
    newProfile: StudentProfile
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await authFetch('/api/auth/student/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newProfile.name,
          section: newProfile.section,
          yearLevel: newProfile.yearLevel,
          department: newProfile.department,
          email: newProfile.email
        })
      });
      const data = await res.json();
      if (res.ok && data.success && data.student) {
        setStudent(data.student);
        fetchStudentAttendance(data.student.studentId);
        return { success: true };
      }
      return { success: false, message: data.message || 'Could not update profile.' };
    } catch {
      return { success: false, message: 'Network error updating profile.' };
    }
  };

  // Admin Login (for switching/unlocking Organizer role)
  const handleAdminLogin = async (pin: string): Promise<boolean> => {
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin })
      });
      const data = await res.json();
      if (res.ok && data.success && data.token) {
        setAuthToken(data.token);
        setAuthRole('organization');
        setOrganization(data.organization || null);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  // Toggle Phase Window
  const handleTogglePhase = async (eventId: string, phase: EventPhase, active: boolean) => {
    try {
      const res = await authFetch(`/api/events/${eventId}/phase`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phase, active })
      });
      if (res.ok) {
        fetchEvents();
      }
    } catch (err) {
      console.error('Phase toggle failed:', err);
    }
  };

  // Open Check-In Modal with prefilled event & phase
  const handleTriggerCheckIn = (event?: CampusEvent, phase: EventPhase = 'IN') => {
    setCheckInEvent(event || null);
    setCheckInPhase(phase);
    setIsCheckInOpen(true);
  };

  // Refresh data after successful check-in
  const handleCheckInSuccess = () => {
    if (student?.studentId) {
      fetchStudentAttendance(student.studentId);
    }
    fetchEvents();
  };

  // First page of the screen: AuthScreen gate when not authenticated
  if (!authToken || !authRole) {
    return (
      <AuthScreen
        onAuthenticated={handleAuthenticated}
        isDark={isDark}
        onToggleTheme={toggleTheme}
      />
    );
  }

  const isAdmin = authRole === 'organization';
  const organizerDisplayProfile: StudentProfile = student || {
    studentId: organization?.shortCode || 'ORG',
    name: organization?.name || 'Organizer',
    section: organization?.roleLabel || 'Organizer',
    yearLevel: 'Staff',
    department: organization?.department || 'Campus Administration',
    email: organization?.email || ''
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
      
      {/* Top Navigation Bar */}
      <Navbar
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        authRole={authRole}
        student={student}
        organization={organization}
        onOpenProfile={() => {
          fetchSections();
          setIsProfileOpen(true);
        }}
        onOpenCheckIn={(phase) => handleTriggerCheckIn(undefined, phase)}
        onLogout={handleLogout}
        isAdmin={isAdmin}
        isDark={isDark}
        onToggleTheme={toggleTheme}
      />

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-3.5 sm:py-8 overflow-x-hidden">
        {loading ? (
          <div className="py-24 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-indigo-600 dark:border-indigo-400 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Synchronizing campus events and attendance database...
            </p>
          </div>
        ) : (
          <>
            {currentTab === 'events' && (
              <EventsList
                events={events}
                student={organizerDisplayProfile}
                attendances={attendances}
                onCheckInEvent={(ev, ph) => handleTriggerCheckIn(ev, ph)}
                onRefreshEvents={fetchEvents}
                authFetch={authFetch}
                isOrganizerView={isAdmin}
              />
            )}

            {currentTab === 'logs' && !isAdmin && student && (
              <StudentAttendanceLogs
                attendances={attendances}
                student={student}
                onBrowseEvents={() => setCurrentTab('events')}
                onOpenCheckIn={(phase) => handleTriggerCheckIn(undefined, phase)}
              />
            )}

            {currentTab === 'calendar' && isAdmin && (
              <CalendarHistory
                attendances={allAttendances}
                events={events}
                isOperator={true}
                onOpenProjector={(ev) => setProjectorEvent(ev)}
              />
            )}

            {currentTab === 'admin' && (
              <AdminDashboard
                events={events}
                onRefreshEvents={fetchEvents}
                onOpenProjector={(ev) => setProjectorEvent(ev)}
                onTogglePhase={handleTogglePhase}
                isAdmin={isAdmin}
                onAdminLogin={handleAdminLogin}
                onExitAdmin={() => setCurrentTab('events')}
                authFetch={authFetch}
                organization={organization}
                sections={sections}
                onRefreshSections={fetchSections}
              />
            )}
          </>
        )}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-6 mt-auto transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700 dark:text-slate-200">CampusPass Hub</span>
            <span aria-hidden="true">·</span>
            <span>School Department Attendance Enforcement</span>
          </div>
        </div>
      </footer>

      {/* MODALS */}
      {student && (
        <StudentProfileModal
          isOpen={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
          profile={student}
          onSaveProfile={handleSaveProfile}
          availableSections={sections}
        />
      )}

      {student && (
        <CheckInModal
          isOpen={isCheckInOpen}
          onClose={() => setIsCheckInOpen(false)}
          student={student}
          preSelectedEvent={checkInEvent}
          preSelectedPhase={checkInPhase}
          onSuccess={handleCheckInSuccess}
          authFetch={authFetch}
        />
      )}

      <ProjectorQRModal
        isOpen={!!projectorEvent}
        onClose={() => setProjectorEvent(null)}
        event={projectorEvent}
        onTogglePhase={handleTogglePhase}
        authFetch={authFetch}
      />

      {authRole === 'student' && student && Boolean(student.mustUpdateSectionYear) && (
        <SectionYearUpdateModal
          isOpen={true}
          student={student}
          availableSections={sections}
          authFetch={authFetch}
          onUpdated={updatedStudent => {
            setStudent(updatedStudent);
            fetchEvents();
            fetchStudentAttendance(updatedStudent.studentId);
          }}
          onLogout={handleLogout}
        />
      )}

    </div>
  );
}
