import React, { useState } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  QrCode,
  Users,
  CheckCircle2,
  BookmarkCheck,
  EyeOff
} from 'lucide-react';
import { CampusEvent, EventPhase, StudentProfile } from '../types.js';

interface EventsListProps {
  events: CampusEvent[];
  student: StudentProfile;
  onCheckInEvent: (event: CampusEvent, phase: EventPhase) => void;
  onRefreshEvents: () => void;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<globalThis.Response>;
  isOrganizerView?: boolean;
}

export const EventsList: React.FC<EventsListProps> = ({
  events,
  student,
  onCheckInEvent,
  authFetch,
  isOrganizerView = false
}) => {
  const [filter, setFilter] = useState<'all' | 'active' | 'upcoming'>('all');
  const [registeringId, setRegisteringId] = useState<string | null>(null);
  const [registeredIds, setRegisteredIds] = useState<Set<string>>(new Set());
  const [regMessage, setRegMessage] = useState<{ id: string; text: string } | null>(null);
  const [heroImageError, setHeroImageError] = useState(false);

  const todayStr = new Date().toISOString().split('T')[0];

  const handleRegister = async (event: CampusEvent) => {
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
      } else {
        setRegMessage({ id: event.id, text: data.message || 'Already registered' });
      }
    } catch {
      setRegMessage({ id: event.id, text: 'Registration failed. Try again.' });
    } finally {
      setRegisteringId(null);
    }
  };

  const filteredEvents = events.filter(ev => {
    const isLive = ev.inWindowActive || ev.outWindowActive;
    if (filter === 'active') return isLive;
    if (filter === 'upcoming') return !isLive;
    return true;
  });

  const liveEventsCount = events.filter(e => e.inWindowActive || e.outWindowActive).length;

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
            Register for school events and club assemblies, scan projected QR codes for Time-In and Time-Out windows, and maintain verified attendance records.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {!isOrganizerView && (
              <button
                type="button"
                onClick={() => {
                  const activeEv = events.find(e => e.inWindowActive || e.outWindowActive);
                  if (activeEv) {
                    onCheckInEvent(activeEv, activeEv.inWindowActive ? 'IN' : 'OUT');
                  } else if (events[0]) {
                    onCheckInEvent(events[0], 'IN');
                  }
                }}
                className="px-4 py-2.5 text-xs font-bold text-slate-900 bg-white hover:bg-slate-100 rounded-lg shadow-xs transition-colors flex items-center gap-2 active:scale-95 whitespace-nowrap cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-indigo-600" />
                <span>Launch Quick QR Scanner</span>
              </button>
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
            All Events ({events.length})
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
            No events match this filter
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Switch to All Events to view the complete campus schedule.
          </p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-indigo-600 text-white hover:bg-slate-800 dark:hover:bg-indigo-500 transition-colors cursor-pointer"
          >
            Show All Events
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredEvents.map((ev) => {
            const isToday = ev.date === todayStr;
            const isRegistered = registeredIds.has(ev.id);
            const totalCapacity = ev.capacity ?? 200;
            const timedIn = ev.timedInCount ?? 0;
            const remainingSeats =
              ev.remainingCapacity !== undefined ? ev.remainingCapacity : Math.max(0, totalCapacity - timedIn);
            const fillPct = totalCapacity > 0 ? Math.min(100, Math.round((timedIn / totalCapacity) * 100)) : 0;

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

                      {/* Join Code & Capacity */}
                      <div className="pt-1 space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                          {ev.showJoinCodeToStudents !== false ? (
                            <span>
                              Code:{' '}
                              <strong className="font-mono text-slate-900 dark:text-slate-100 font-bold">
                                {ev.joinCode}
                              </strong>
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500 flex items-center gap-1">
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Scan QR at venue</span>
                            </span>
                          )}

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
                        onClick={() => onCheckInEvent(ev, 'IN')}
                        className="flex-1 py-2 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Check-In Pass</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleRegister(ev)}
                      disabled={registeringId === ev.id || isRegistered}
                      className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                        isRegistered
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                      title="RSVP / Pre-Register"
                    >
                      {isRegistered ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>RSVP'd</span>
                        </>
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
