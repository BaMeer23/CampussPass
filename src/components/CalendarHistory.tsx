import React, { useState, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Search,
  QrCode
} from 'lucide-react';
import { AttendanceRecord, StudentProfile, CampusEvent } from '../types.js';

interface CalendarHistoryProps {
  attendances: AttendanceRecord[];
  student?: StudentProfile;
  events?: CampusEvent[];
  isOperator?: boolean;
  onOpenCheckIn?: () => void;
  onOpenProjector?: (event: CampusEvent) => void;
}

const formatLocalDate = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const CalendarHistory: React.FC<CalendarHistoryProps> = ({
  attendances,
  events = [],
  onOpenProjector
}) => {
  const todayDate = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => formatLocalDate(new Date()), []);

  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => formatLocalDate(new Date()));

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'incomplete'>('all');

  const attendancesByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord[]>();
    for (const record of attendances) {
      const dateKey = record.eventDate || (record.createdAt ? record.createdAt.split('T')[0] : '');
      if (!dateKey) continue;
      const list = map.get(dateKey) || [];
      list.push(record);
      map.set(dateKey, list);
    }
    return map;
  }, [attendances]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CampusEvent[]>();
    for (const ev of events) {
      if (!ev.date) continue;
      const list = map.get(ev.date) || [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [events]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const firstDayOfMonth = new Date(year, month, 1);
  const startDayOfWeek = firstDayOfMonth.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const calendarDays = useMemo(() => {
    const days: {
      dateStr: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      hasEvents: boolean;
      eventsCount: number;
      attendeesCount: number;
    }[] = [];

    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const prevDate = new Date(year, month - 1, daysInPrevMonth - i);
      const str = formatLocalDate(prevDate);
      const attCount = attendancesByDate.get(str)?.length || 0;
      const evCount = eventsByDate.get(str)?.length || 0;
      days.push({
        dateStr: str,
        dayNumber: daysInPrevMonth - i,
        isCurrentMonth: false,
        hasEvents: evCount > 0 || attCount > 0,
        eventsCount: evCount,
        attendeesCount: attCount
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const thisDate = new Date(year, month, d);
      const str = formatLocalDate(thisDate);
      const attCount = attendancesByDate.get(str)?.length || 0;
      const evCount = eventsByDate.get(str)?.length || 0;
      days.push({
        dateStr: str,
        dayNumber: d,
        isCurrentMonth: true,
        hasEvents: evCount > 0 || attCount > 0,
        eventsCount: evCount,
        attendeesCount: attCount
      });
    }

    const remaining = 42 - days.length;
    for (let n = 1; n <= remaining; n++) {
      const nextDate = new Date(year, month + 1, n);
      const str = formatLocalDate(nextDate);
      const attCount = attendancesByDate.get(str)?.length || 0;
      const evCount = eventsByDate.get(str)?.length || 0;
      days.push({
        dateStr: str,
        dayNumber: n,
        isCurrentMonth: false,
        hasEvents: evCount > 0 || attCount > 0,
        eventsCount: evCount,
        attendeesCount: attCount
      });
    }

    return days;
  }, [year, month, daysInMonth, daysInPrevMonth, startDayOfWeek, attendancesByDate, eventsByDate]);

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleTodayJump = () => {
    const now = new Date();
    setCurrentDate(now);
    setSelectedDateStr(formatLocalDate(now));
  };

  const eventsOnSelectedDate = useMemo(() => {
    const list = eventsByDate.get(selectedDateStr) || [];
    return list.filter(item => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = (item.title || '').toLowerCase().includes(q);
        const matchDept = (item.department || '').toLowerCase().includes(q);
        const matchVenue = (item.venue || '').toLowerCase().includes(q);
        const matchYear = (item.targetYearLevels || '').toLowerCase().includes(q);
        const matchSection = (item.targetSections || '').toLowerCase().includes(q);
        if (!matchTitle && !matchDept && !matchVenue && !matchYear && !matchSection) return false;
      }
      return true;
    });
  }, [eventsByDate, selectedDateStr, searchQuery]);

  const attendancesOnSelectedDate = useMemo(() => {
    const list = attendancesByDate.get(selectedDateStr) || [];
    return list.filter(item => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = (item.eventTitle || '').toLowerCase().includes(q);
        const matchName = (item.name || '').toLowerCase().includes(q);
        const matchId = (item.studentId || '').toLowerCase().includes(q);
        const matchSec = (item.section || '').toLowerCase().includes(q);
        if (!matchTitle && !matchName && !matchId && !matchSec) return false;
      }
      if (statusFilter === 'completed') {
        return item.status === 'completed' || (item.timeIn && item.timeOut);
      }
      if (statusFilter === 'incomplete') {
        return !item.timeOut;
      }
      return true;
    });
  }, [attendancesByDate, selectedDateStr, searchQuery, statusFilter]);

  const selectedDateStats = useMemo(() => {
    const atts = attendancesByDate.get(selectedDateStr) || [];
    const evs = eventsByDate.get(selectedDateStr) || [];
    const completed = atts.filter(a => a.status === 'completed' || (a.timeIn && a.timeOut)).length;
    const inOnly = atts.filter(a => a.timeIn && !a.timeOut).length;
    const rate = atts.length > 0 ? Math.round((completed / atts.length) * 100) : 0;
    return {
      eventsCount: evs.length,
      totalAttendees: atts.length,
      completed,
      inOnly,
      rate
    };
  }, [attendancesByDate, eventsByDate, selectedDateStr]);

  const formatTime = (iso?: string | null) => {
    if (!iso) return 'Not recorded';
    try {
      return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return iso;
    }
  };

  const getDurationString = (timeIn?: string | null, timeOut?: string | null) => {
    if (!timeIn || !timeOut) return null;
    const diffMs = new Date(timeOut).getTime() - new Date(timeIn).getTime();
    if (diffMs <= 0) return '0 mins';
    const totalMins = Math.floor(diffMs / 60000);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (hrs === 0) return `${mins} mins`;
    return `${hrs}h ${mins}m`;
  };

  const formattedSelectedDate = useMemo(() => {
    try {
      const [y, m, d] = selectedDateStr.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      return dt.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric'
      });
    } catch {
      return selectedDateStr;
    }
  }, [selectedDateStr]);

  const todayFormatted = todayDate.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });

  return (
    <div className="space-y-6">
      
      {/* Top Banner & Date Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-indigo-600 dark:text-indigo-400">
              Campus Schedule & Attendance Calendar
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <span className="font-mono text-slate-600 dark:text-slate-300">
              Today: {todayFormatted}
            </span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white mt-1 tracking-tight">
            Organizer Event Calendar & Daily Attendance
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Overview of past, active, and scheduled campus activities with verified check-in counts.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={handleTodayJump}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-indigo-600 text-white hover:bg-slate-800 dark:hover:bg-indigo-500 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>Jump to Today ({todayDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})</span>
          </button>
        </div>
      </div>

      {/* KPI Cards for the Selected Day */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Events on Selected Date
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {selectedDateStats.eventsCount}
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
            {selectedDateStr === todayStr ? 'Scheduled for Today' : selectedDateStr}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
            Total Check-Ins
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-indigo-700 dark:text-indigo-400 mt-1">
            {selectedDateStats.totalAttendees}
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Students logged on this day</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            Completed (IN & OUT)
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {selectedDateStats.completed}
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Dual-phase verified</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-amber-600 dark:text-amber-400">
            Time-In Only
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
            {selectedDateStats.inOnly}
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Pending Time-Out scan</div>
        </div>
      </div>

      {/* Main Responsive Grid: Calendar on Left, Details on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Column: Interactive Month Calendar */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
          
          {/* Calendar Month Header */}
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {monthNames[month]} {year}
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleTodayJump}
                className="px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                Today ({todayDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})
              </button>
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 gap-1 text-center py-1 text-xs font-semibold text-slate-400 dark:text-slate-500">
            <div>Sun</div>
            <div>Mon</div>
            <div>Tue</div>
            <div>Wed</div>
            <div>Thu</div>
            <div>Fri</div>
            <div>Sat</div>
          </div>

          {/* Calendar Days 6x7 Grid */}
          <div className="grid grid-cols-7 gap-1">
            {calendarDays.map((cell) => {
              const isSelected = cell.dateStr === selectedDateStr;
              const isToday = cell.dateStr === todayStr;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDateStr(cell.dateStr)}
                  className={`h-12 sm:h-auto sm:min-h-[76px] p-1 sm:p-1.5 rounded-lg border text-left flex flex-col justify-between transition-all relative cursor-pointer ${
                    isSelected
                      ? 'border-indigo-600 dark:border-indigo-400 ring-2 ring-indigo-500/20 bg-indigo-50/60 dark:bg-indigo-950/40 z-10'
                      : cell.isCurrentMonth
                      ? 'border-slate-100 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/60'
                      : 'border-transparent bg-slate-50/40 dark:bg-slate-950/40 text-slate-300 dark:text-slate-600 hover:bg-slate-100/50 dark:hover:bg-slate-800/30'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-bold font-mono tabular-nums rounded-full w-5 h-5 flex items-center justify-center transition-colors ${
                        isToday
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-extrabold'
                          : cell.isCurrentMonth
                          ? 'text-slate-700 dark:text-slate-200'
                          : 'text-slate-400 dark:text-slate-600'
                      }`}
                      title={isToday ? `Today (${todayFormatted})` : undefined}
                    >
                      {cell.dayNumber}
                    </span>

                    {(cell.eventsCount > 0 || cell.attendeesCount > 0) && (
                      <span className="hidden sm:inline-block text-[9px] font-bold font-mono tabular-nums px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/80 text-indigo-800 dark:text-indigo-300">
                        {cell.eventsCount > 0 ? `${cell.eventsCount} evt` : `${cell.attendeesCount} att`}
                      </span>
                    )}
                  </div>

                  {(cell.eventsCount > 0 || cell.attendeesCount > 0) && (
                    <div className="sm:hidden flex items-center justify-center gap-1 mt-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 dark:bg-indigo-400" />
                      {cell.attendeesCount > 0 && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      )}
                    </div>
                  )}

                  {cell.isCurrentMonth && (eventsByDate.get(cell.dateStr)?.length || 0) > 0 && (
                    <div className="hidden sm:block mt-1 space-y-0.5">
                      {eventsByDate.get(cell.dateStr)?.slice(0, 1).map((ev) => (
                        <div
                          key={ev.id}
                          className="text-[10px] truncate leading-tight font-medium text-slate-800 dark:text-slate-200 px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/70"
                        >
                          {ev.title}
                        </div>
                      ))}
                      {(eventsByDate.get(cell.dateStr)?.length || 0) > 1 && (
                        <div className="text-[9px] text-indigo-600 dark:text-indigo-400 font-bold pl-0.5">
                          +{(eventsByDate.get(cell.dateStr)?.length || 0) - 1} more
                        </div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Calendar Legend */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 gap-2">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[9px] flex items-center justify-center font-bold">
                  {todayDate.getDate()}
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Today ({todayDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded border border-indigo-600 dark:border-indigo-400 bg-indigo-50 dark:bg-indigo-950/60" />
                <span>Selected Date</span>
              </div>
            </div>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">Click any day to view activity</span>
          </div>

        </div>

        {/* Right Column: Date-Click Events & Attendee Logs */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
            
            {/* Date-Click Header */}
            <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  Date Details & Activity
                </span>
                {selectedDateStr === todayStr && (
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    Active Today
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                {formattedSelectedDate}
              </h3>
            </div>

            {/* Quick search & filter */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter events or students..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'completed' | 'incomplete')}
                className="text-xs py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
              >
                <option value="all">All</option>
                <option value="completed">Completed</option>
                <option value="incomplete">Time-In Only</option>
              </select>
            </div>

            {/* Scheduled Events on this day */}
            <div>
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                Scheduled Events ({eventsOnSelectedDate.length})
              </div>

              {eventsOnSelectedDate.length > 0 ? (
                <div className="space-y-2.5">
                  {eventsOnSelectedDate.map(ev => (
                    <div
                      key={ev.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 bg-slate-50/60 dark:bg-slate-950/60 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white">{ev.title}</h4>
                        <div className="flex items-center gap-1 shrink-0">
                          {ev.inWindowActive && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                              IN OPEN
                            </span>
                          )}
                          {ev.outWindowActive && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300">
                              OUT OPEN
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums">{ev.startTime} – {ev.endTime}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ev.venue}</span>
                      </div>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {ev.targetYearLevels || 'All Year Levels'} · <span className="font-mono">{ev.targetSections || 'All Sections'}</span>
                      </div>

                      <div className="flex items-center justify-between pt-1.5 text-[11px] text-slate-600 dark:text-slate-300 border-t border-slate-200/60 dark:border-slate-800">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>In: <strong className="font-mono text-emerald-600 dark:text-emerald-400">{ev.joinCode}</strong></span>
                          <span>Out: <strong className="font-mono text-indigo-600 dark:text-indigo-400">{ev.timeOutCode || ev.joinCode}</strong></span>
                        </span>
                        {onOpenProjector && (
                          <button
                            type="button"
                            onClick={() => onOpenProjector(ev)}
                            className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
                          >
                            <QrCode className="w-3 h-3" />
                            <span>Projector QR</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-4 bg-slate-50 dark:bg-slate-950/40 rounded-lg border border-slate-100 dark:border-slate-800 text-xs text-slate-400 dark:text-slate-500">
                  No campus events scheduled on this date
                </div>
              )}
            </div>

            {/* Verified Check-Ins on this day */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                Verified Check-Ins ({attendancesOnSelectedDate.length})
              </div>

              {attendancesOnSelectedDate.length > 0 ? (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {attendancesOnSelectedDate.map(record => {
                    const isCompleted = record.status === 'completed' || (record.timeIn && record.timeOut);
                    const duration = getDurationString(record.timeIn, record.timeOut);

                    return (
                      <div
                        key={record.id}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 text-xs space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white block">{record.name}</span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                              {record.studentId} · {record.section}
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                              isCompleted
                                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                                : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {isCompleted ? 'Completed' : 'Time-In Only'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-50 dark:bg-slate-900 p-1.5 rounded">
                          <div>
                            <span className="text-slate-400 dark:text-slate-500 block font-semibold">IN</span>
                            <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-bold">
                              {formatTime(record.timeIn)}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 dark:text-slate-500 block font-semibold">OUT</span>
                            <span className="font-mono tabular-nums text-indigo-700 dark:text-indigo-400 font-bold">
                              {formatTime(record.timeOut)}
                            </span>
                          </div>
                        </div>

                        {duration && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex justify-between">
                            <span>Duration: <strong className="text-slate-700 dark:text-slate-200 font-mono">{duration}</strong></span>
                            <span className="truncate max-w-[160px]">{record.eventTitle}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-4 bg-slate-50 dark:bg-slate-950/40 rounded-lg border border-slate-100 dark:border-slate-800 text-xs text-slate-400 dark:text-slate-500">
                  No attendance records logged on this date
                </div>
              )}
            </div>

          </div>
        </div>

      </div>

    </div>
  );
};
