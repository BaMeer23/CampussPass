import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  Building,
  Search,
  Printer,
  X,
  FileCheck2,
  ArrowRight,
  LogIn,
  LogOut
} from 'lucide-react';
import { AttendanceRecord, EventPhase, StudentProfile } from '../types.js';

interface StudentAttendanceLogsProps {
  attendances: AttendanceRecord[];
  student: StudentProfile;
  onBrowseEvents: () => void;
  onOpenCheckIn: (phase: EventPhase) => void;
}

export const StudentAttendanceLogs: React.FC<StudentAttendanceLogsProps> = ({
  attendances,
  student,
  onBrowseEvents,
  onOpenCheckIn
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'in_only'>('all');
  const [slipModalRecord, setSlipModalRecord] = useState<AttendanceRecord | null>(null);

  const stats = useMemo(() => {
    const total = attendances.length;
    const completed = attendances.filter(a => a.status === 'completed' || (!!a.timeIn && !!a.timeOut)).length;
    const inOnly = total - completed;
    const rate = total > 0 ? Math.round((completed / total) * 100) : 0;

    let totalMinutes = 0;
    for (const a of attendances) {
      if (a.timeIn && a.timeOut) {
        const diffMs = new Date(a.timeOut).getTime() - new Date(a.timeIn).getTime();
        if (diffMs > 0) totalMinutes += Math.round(diffMs / (1000 * 60));
      }
    }
    const totalHours = (totalMinutes / 60).toFixed(1);

    return { total, completed, inOnly, rate, totalHours };
  }, [attendances]);

  const filteredLogs = useMemo(() => {
    return attendances
      .filter(record => {
        const isCompleted = record.status === 'completed' || (!!record.timeIn && !!record.timeOut);
        if (statusFilter === 'completed' && !isCompleted) return false;
        if (statusFilter === 'in_only' && isCompleted) return false;

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchTitle = (record.eventTitle || '').toLowerCase().includes(q);
          const matchDept = (record.eventDepartment || '').toLowerCase().includes(q);
          const matchVenue = (record.eventVenue || '').toLowerCase().includes(q);
          const matchDate = (record.eventDate || '').includes(q);
          if (!matchTitle && !matchDept && !matchVenue && !matchDate) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const timeA = new Date(a.timeIn || a.createdAt).getTime();
        const timeB = new Date(b.timeIn || b.createdAt).getTime();
        return timeB - timeA;
      });
  }, [attendances, statusFilter, searchQuery]);

  const formatDateDisplay = (dateStr?: string) => {
    if (!dateStr) return 'Recent Event';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        return d.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric'
        });
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  const formatTimeDisplay = (isoStr?: string | null) => {
    if (!isoStr) return null;
    try {
      const d = new Date(isoStr);
      return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return isoStr;
    }
  };

  const calculateDuration = (timeIn?: string | null, timeOut?: string | null) => {
    if (!timeIn || !timeOut) return 'In Progress';
    const start = new Date(timeIn).getTime();
    const end = new Date(timeOut).getTime();
    if (isNaN(start) || isNaN(end) || end <= start) return 'N/A';
    const diffMin = Math.round((end - start) / 60000);
    const hrs = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    if (hrs === 0) return `${mins}m`;
    return `${hrs}h ${mins}m`;
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
            Personal Attendance Log
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white mt-0.5 tracking-tight">
            Student Time-In & Time-Out Records
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Chronological log of attended assemblies, laboratory sessions, and department events.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenCheckIn('IN')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Time-In</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenCheckIn('OUT')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Time-Out</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Events
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {stats.total}
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Attended on campus</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            Completed (IN & OUT)
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {stats.completed}
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Both phases verified</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-amber-600 dark:text-amber-400">
            Time-In Only
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-1">
            {stats.inOnly}
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">Awaiting Time-Out</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
            Completion Rate
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-indigo-700 dark:text-indigo-400 mt-1">
            {stats.rate}%
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{stats.totalHours} hours accumulated</div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by event, venue, or date..."
              className="w-full pl-9 pr-8 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 dark:focus:border-indigo-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800 rounded-lg text-xs self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              All ({attendances.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('completed')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === 'completed'
                  ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Completed ({stats.completed})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('in_only')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === 'in_only'
                  ? 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-400 shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Time-In Only ({stats.inOnly})
            </button>
          </div>
        </div>
      </div>

      {/* Attendance Logs List */}
      {filteredLogs.length > 0 ? (
        <div className="space-y-3">
          {filteredLogs.map(record => {
            const isCompleted = record.status === 'completed' || (!!record.timeIn && !!record.timeOut);
            const duration = calculateDuration(record.timeIn, record.timeOut);

            return (
              <div
                key={record.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                {/* Event & Date Info */}
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                      {formatDateDisplay(record.eventDate)}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        isCompleted
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {isCompleted ? 'Completed' : 'Time-In Only'}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {record.eventTitle || 'Campus Activity'}
                  </h3>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    {record.eventDepartment && (
                      <span className="flex items-center gap-1.5">
                        <Building className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                        {record.eventDepartment}
                      </span>
                    )}
                    {record.eventVenue && (
                      <span className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                        {record.eventVenue}
                      </span>
                    )}
                  </div>
                </div>

                {/* Timing & Timestamps Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-950/70 p-3 rounded-lg border border-slate-200/70 dark:border-slate-800 text-xs shrink-0 md:min-w-[340px]">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Time-In
                    </div>
                    {record.timeIn ? (
                      <div className="mt-0.5">
                        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatTimeDisplay(record.timeIn)}
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 block">
                          via {record.inMethod || 'sys'}
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500 italic">None</span>
                    )}
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Time-Out
                    </div>
                    {record.timeOut ? (
                      <div className="mt-0.5">
                        <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400 tabular-nums">
                          {formatTimeDisplay(record.timeOut)}
                        </span>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 block">
                          via {record.outMethod || 'sys'}
                        </span>
                      </div>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400 font-semibold block mt-0.5">
                        Awaiting scan
                      </span>
                    )}
                  </div>

                  <div className="col-span-2 sm:col-span-1 border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 pt-2 sm:pt-0 sm:pl-3">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Duration
                    </div>
                    <div className="font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                      {duration}
                    </div>
                  </div>
                </div>

                {/* Print Slip Button */}
                <div className="flex items-center gap-2 self-end md:self-center">
                  <button
                    type="button"
                    onClick={() => setSlipModalRecord(record)}
                    className="p-2.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                    title="View & Print Official Attendance Slip"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center mx-auto">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">No Attendance Logs Found</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              {searchQuery || statusFilter !== 'all'
                ? 'No records match your search or filter criteria. Try clearing filters.'
                : 'You have not timed in to any events yet. Browse upcoming events to register and record attendance.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-2">
            {searchQuery || statusFilter !== 'all' ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
              >
                Clear Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={onBrowseEvents}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <span>Browse Campus Events</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* OFFICIAL ATTENDANCE SLIP MODAL */}
      {slipModalRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Official Student Attendance Slip</h3>
              </div>
              <button
                type="button"
                onClick={() => setSlipModalRecord(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              {/* Printable slip keeps clean crisp paper styling for physical printing */}
              <div className="border border-slate-300 rounded-lg p-5 bg-white text-slate-900 space-y-4 font-sans text-xs">
                <div className="text-center border-b border-slate-200 pb-3 space-y-0.5">
                  <div className="text-[10px] uppercase font-mono tracking-widest text-slate-500">
                    CampusPass Verification System
                  </div>
                  <h4 className="text-base font-bold text-slate-900">
                    Certificate of Event Attendance
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Dual-Phase Timestamp Authentication
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-slate-700">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase block">Participant</span>
                    <strong className="text-slate-900 font-semibold">{student.name}</strong>
                    <div className="text-[11px] font-mono text-slate-500">ID: {student.studentId}</div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase block">Academic Section</span>
                    <strong className="text-slate-900 font-semibold">{student.section}</strong>
                    <div className="text-[11px] text-slate-500">{student.yearLevel}</div>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-3 space-y-1 text-slate-700">
                  <span className="text-[10px] text-slate-400 uppercase block">Event Details</span>
                  <div className="text-sm font-bold text-slate-900">{slipModalRecord.eventTitle}</div>
                  <div>Date: <strong className="font-mono">{slipModalRecord.eventDate}</strong></div>
                  <div>Venue: {slipModalRecord.eventVenue}</div>
                  <div>Department: {slipModalRecord.eventDepartment}</div>
                </div>

                <div className="border-t border-slate-100 pt-3 grid grid-cols-2 gap-3 bg-slate-50 p-2.5 rounded">
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase block">Time-In (Arrival)</span>
                    <div className="font-mono font-bold text-emerald-700">
                      {formatTimeDisplay(slipModalRecord.timeIn) || 'N/A'}
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase block">Time-Out (Departure)</span>
                    <div className="font-mono font-bold text-indigo-700">
                      {formatTimeDisplay(slipModalRecord.timeOut) || 'Pending'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] text-slate-400 border-t border-slate-100 pt-2 font-mono">
                  <span>Record ID: {slipModalRecord.id}</span>
                  <span>Status: {slipModalRecord.status.toUpperCase()}</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSlipModalRecord(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Slip
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
