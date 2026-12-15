import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  QrCode,
  Users,
  CheckCircle2,
  BookmarkCheck,
  GraduationCap,
  LogIn,
  LogOut
} from 'lucide-react';
import { AttendanceRecord, CampusEvent, EventPhase, StudentProfile } from '../types.js';

interface EventsListProps {
  events: CampusEvent[];
  student: StudentProfile;
  attendances?: AttendanceRecord[];
  onCheckInEvent: (event: CampusEvent | undefined, phase: EventPhase) => void;
  onRefreshEvents: () => void;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<globalThis.Response>;
  isOrganizerView?: boolean;
}

export const EventsList: React.FC<EventsListProps> = ({
  events,
  student,
  attendances = [],
  onCheckInEvent,
  onRefreshEvents,
  authFetch,
  isOrganizerView = false
}) => {
  const [filter, setFilter] = useState<'all' | 'active' | 'upcoming'>('all');
  const [registeringId, setRegisteringId] = useState<string | null>(null);
  const [registeredIds, setRegisteredIds] = useState<Set<string>>(() => {
    return new Set(events.filter(ev => ev.isRegistered).map(ev => ev.id));
  });
  const [regMessage, setRegMessage] = useState<{ id: string; text: string } | null>(null);
  const [heroImageError, setHeroImageError] = useState(false);

  const timedInEventIds = new Set(
    attendances
      .filter(a => Boolean(a.timeIn) && a.studentId.toLowerCase() === (student.studentId || '').toLowerCase())
      .map(a => a.eventId)
  );

  // Sync reservation state from server-loaded events whenever events or signed-in student change
  useEffect(() => {
    setRegisteredIds(new Set(events.filter(ev => ev.isRegistered || ev.hasTimedIn).map(ev => ev.id)));
  }, [events, student.studentId]);

  useEffect(() => {
    setRegMessage(null);
  }, [student.studentId]);

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const handleRegister = async (event: CampusEvent) => {
    if (event.isRegistered || event.hasTimedIn || registeredIds.has(event.id) || timedInEventIds.has(event.id)) {
      return;
    }
    setRegisteringId(event.id);
    setRegMessage(null);
    try {
      const res = await authFetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: event.id,
          studentId: student.studentId,
          name: student.name,
          section: student.section,
          yearLevel: student.yearLevel,
          department: student.department,
          email: student.email
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setRegisteredIds(prev => new Set(prev).add(event.id));
        setRegMessage({ id: event.id, text: 'Pre-registration confirmed. Your seat is reserved.' });
        onRefreshEvents();
      } else {
        const msg = String(data.message || 'Already registered');
        if (res.status === 400 && /already registered/i.test(msg)) {
          setRegisteredIds(prev => new Set(prev).add(event.id));
          onRefreshEvents();
        }
        setRegMessage({ id: event.id, text: msg });
      }
    } catch {
      setRegMessage({ id: event.id, text: 'Registration failed. Try again.' });
    } finally {
      setRegisteringId(null);
    }
  };

  const eligibleEvents = isOrganizerView
    ? events
    : events.filter(ev => {
        const yearTarget = (ev.targetYearLevels || 'All Year Levels').trim();
        const isAllYears =
          !yearTarget ||
          yearTarget.toLowerCase() === 'all' ||
          yearTarget.toLowerCase() === 'all year levels';
        if (!isAllYears) {
          const allowedYears = yearTarget.split(',').map(y => y.trim().toLowerCase()).filter(Boolean);
          if (!allowedYears.includes((student.yearLevel || '').trim().toLowerCase())) {
            return false;
          }
        }
        const secTarget = (ev.targetSections || 'All Sections').trim();
        const isAllSections =
          !secTarget ||
          secTarget.toLowerCase() === 'all' ||
          secTarget.toLowerCase() === 'all sections';
        if (!isAllSections) {
          const allowedSecs = secTarget.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
          if (!allowedSecs.includes((student.section || '').trim().toLowerCase())) {
            return false;
          }
        }
        return true;
      });

  const filteredEvents = eligibleEvents.filter(ev => {
    const isLive = ev.inWindowActive || ev.outWindowActive;
    if (filter === 'active') return isLive;
    if (filter === 'upcoming') return !isLive;
    return true;
  });

  const liveEventsCount = eligibleEvents.filter(e => e.inWindowActive || e.outWindowActive).length;

  return (
    <div className="space-y-6 sm:space-y-8">
      
      {/* Hero Spotlight Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 text-white shadow-sm">
        <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950">
          {!heroImageError && (
            <img
              src="/assets/images/campus_tech_summit_1791403755027.jpg"
              alt="Campus Auditorium Symposium"
              referrerPolicy="no-referrer"
              onError={() => setHeroImageError(true)}
              className="w-full h-full object-cover opacity-30"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-950/85 to-slate-950/35" />
        </div>

        <div className="relative max-w-2xl p-6 sm:p-8 lg:p-10 space-y-3 sm:space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-indigo-300">
            <span>Campus Attendance System</span>
            <span aria-hidden="true">·</span>
            <span>Dual-Phase Verification</span>
          </div>

          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-white text-balance leading-tight">
            Event Registration & Dual-Phase Attendance Portal
          </h1>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-xl">
            Register for school events and department assemblies, scan projected QR codes for Time-In and Time-Out windows, and maintain verified attendance records.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {!isOrganizerView && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const activeInEv = events.find(e => e.inWindowActive);
                    onCheckInEvent(activeInEv, 'IN');
                  }}
                  className="px-4 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg shadow-xs transition-colors flex items-center gap-2 active:scale-95 whitespace-nowrap cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Time-In</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const activeOutEv = events.find(e => e.outWindowActive);
                    onCheckInEvent(activeOutEv, 'OUT');
                  }}
                  className="px-4 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg shadow-xs transition-colors flex items-center gap-2 active:scale-95 whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Time-Out</span>
                </button>
              </div>
            )}

            <span className="text-xs text-slate-300 flex items-center gap-1.5">
              <span>{isOrganizerView ? 'Organizer Preview:' : 'Participant:'}</span>
              <strong className="text-white font-mono">
                {isOrganizerView ? student.department : `${student.name} (${student.studentId})`}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Filter Tabs & Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
            Campus Events & Assembly Schedule
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Browse live sessions with open check-in windows and upcoming seminars
          </p>
        </div>

        {/* Filter Segmented Control */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              filter === 'all'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            All Events ({eligibleEvents.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('active')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              filter === 'active'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Scanning Open ({liveEventsCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('upcoming')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              filter === 'upcoming'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Scheduled
          </button>
        </div>
      </div>

      {/* Events Grid */}
      {filteredEvents.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-3">
          <Calendar className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {eligibleEvents.length === 0 ? 'No events available for your year level' : 'No events match this filter'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {eligibleEvents.length === 0
              ? isOrganizerView
                ? 'New events will appear here once created by an organizer.'
                : `Events matching ${student.yearLevel} (${student.section}) will appear here once published.`
              : 'Switch to All Events to view the complete campus schedule.'}
          </p>
          {eligibleEvents.length > 0 && (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-indigo-600 text-white hover:bg-slate-800 dark:hover:bg-indigo-500 transition-colors cursor-pointer"
            >
              Show All Events
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredEvents.map((ev) => {
            const isToday = ev.date === todayStr;
            const hasTimedIn = Boolean(ev.hasTimedIn) || timedInEventIds.has(ev.id);
            const isRegistered = Boolean(ev.isRegistered) || registeredIds.has(ev.id) || hasTimedIn;
            const totalCapacity = ev.capacity ?? 200;
            const timedIn = ev.timedInCount ?? 0;
            const remainingSeats =
              ev.remainingCapacity !== undefined ? ev.remainingCapacity : Math.max(0, totalCapacity - timedIn);
            const occupiedSeats = Math.max(0, totalCapacity - remainingSeats);
            const fillPct = totalCapacity > 0 ? Math.min(100, Math.round((occupiedSeats / totalCapacity) * 100)) : 0;

            return (
              <div
                key={ev.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex flex-col justify-between group"
              >
                <div>
                  {ev.bannerImage && (
                    <div className="h-32 w-full overflow-hidden relative bg-slate-100 dark:bg-slate-800">
                      <img
                        src={ev.bannerImage}
                        alt={ev.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                    </div>
                  )}

                  <div className="p-5 space-y-3.5">
                    {/* Quiet 1-line kicker metadata & status */}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 dark:text-slate-400 font-medium truncate">
                        {ev.department}
                      </span>

                      <div className="flex items-center gap-2 shrink-0 font-semibold">
                        {ev.inWindowActive && (
                          <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60">
                            Time-In Open
                          </span>
                        )}
                        {ev.outWindowActive && (
                          <span className="text-[11px] px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
                            Time-Out Open
                          </span>
                        )}
                        {!ev.inWindowActive && !ev.outWindowActive && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {isToday ? 'Today' : 'Scheduled'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Title & Description */}
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors leading-snug">
                        {ev.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                        {ev.description}
                      </p>
                    </div>

                    {/* Metadata */}
                    <div className="space-y-2 pt-3 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                        <span className="font-mono tabular-nums">{ev.date}</span>
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                        <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                        <span className="font-mono tabular-nums">{ev.startTime} – {ev.endTime}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                        <span className="truncate">{ev.venue}</span>
                      </div>

                      <div className="flex items-start gap-2">
                        <GraduationCap className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                        <span className="leading-snug">
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {ev.targetYearLevels || 'All Year Levels'}
                          </span>
                          <span className="text-slate-300 dark:text-slate-600 mx-1.5" aria-hidden="true">·</span>
                          <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            {ev.targetSections || 'All Sections'}
                          </span>
                        </span>
                      </div>

                      {/* Seat Capacity (No Join Code Shown to Students) */}
                      <div className="pt-1 space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          <span className="text-slate-400 dark:text-slate-500 flex items-center gap-1">
                            <QrCode className="w-3.5 h-3.5" />
                            <span>Scan QR or enter venue code</span>
                          </span>

                          <div className="flex items-center gap-1.5 font-mono tabular-nums">
                            <Users className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                            <span>
                              <strong
                                className={
                                  remainingSeats === 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : remainingSeats <= 20
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-slate-900 dark:text-slate-100'
                                }
                              >
                                {remainingSeats}
                              </strong>
                              <span className="text-slate-400 dark:text-slate-500"> / {totalCapacity} left</span>
                            </span>
                          </div>
                        </div>

                        <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              remainingSeats === 0
                                ? 'bg-rose-500'
                                : remainingSeats <= 20
                                ? 'bg-amber-500'
                                : 'bg-indigo-600 dark:bg-indigo-500'
                            }`}
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Registration confirmation notice */}
                    {regMessage?.id === ev.id && (
                      <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-lg text-xs text-emerald-800 dark:text-emerald-300">
                        {regMessage.text}
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Buttons (Student Only) */}
                {!isOrganizerView && (
                  <div className="p-5 pt-0 flex flex-wrap items-center gap-2">
                    {ev.inWindowActive && ev.outWindowActive ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onCheckInEvent(ev, 'IN')}
                          className="flex-1 min-w-[110px] py-2 px-3 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Time-In</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onCheckInEvent(ev, 'OUT')}
                          className="flex-1 min-w-[110px] py-2 px-3 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Time-Out</span>
                        </button>
                      </>
                    ) : ev.inWindowActive ? (
                      <button
                        type="button"
                        onClick={() => onCheckInEvent(ev, 'IN')}
                        className="flex-1 py-2 px-3 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Time-In Now</span>
                      </button>
                    ) : ev.outWindowActive ? (
                      <button
                        type="button"
                        onClick={() => onCheckInEvent(ev, 'OUT')}
                        className="flex-1 py-2 px-3 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Time-Out Now</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="flex-1 py-2 px-3 text-xs font-semibold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800 rounded-lg flex items-center justify-center gap-1.5 cursor-not-allowed"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Scanning Closed</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleRegister(ev)}
                      disabled={registeringId === ev.id || isRegistered || remainingSeats === 0}
                      className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors flex items-center justify-center gap-1 ${
                        isRegistered
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 cursor-default'
                          : remainingSeats === 0
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700 cursor-not-allowed'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer'
                      }`}
                      title={
                        isRegistered
                          ? 'Seat Reserved (RSVP Confirmed)'
                          : remainingSeats === 0
                          ? 'Event is full'
                          : 'RSVP / Pre-Register'
                      }
                    >
                      {isRegistered ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>RSVP'd</span>
                        </>
                      ) : remainingSeats === 0 ? (
                        <span>Full</span>
                      ) : (
                        <>
                          <BookmarkCheck className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                          <span>RSVP</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

              </div>
            );
          })}
        </div>
      )}

    </div>
  );
};
