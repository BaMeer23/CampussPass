export type EventPhase = 'IN' | 'OUT';

export interface CampusEvent {
  id: string;
  title: string;
  description: string;
  department: string;
  targetYearLevels?: string; // e.g. "All Year Levels" or "1st Year, 2nd Year"
  targetSections?: string; // e.g. "All Sections" or "BSCS 3-A, BSIT 3-B"
  venue: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  joinCode: string; // 6-digit Time-In code
  timeOutCode?: string; // 6-digit Time-Out code (distinct from joinCode)
  showJoinCodeToStudents?: boolean; // Deprecated: codes are hidden from students
  inWindowActive: boolean;
  outWindowActive: boolean;
  inManualOpen?: boolean;
  inManualClosed?: boolean;
  inWindowStart?: string;
  inWindowEnd?: string;
  outWindowStart?: string;
  outWindowEnd?: string;
  requireInBeforeOut: boolean;
  capacity?: number;
  timedInCount?: number; // Number of students who have checked in (time-in)
  rsvpCount?: number; // Number of students who have RSVPed
  remainingCapacity?: number; // Total capacity minus occupied seats (RSVPs + time-ins)
  isRegistered?: boolean; // Whether current authenticated student has an existing RSVP or Time-In
  hasTimedIn?: boolean; // Whether current authenticated student has already timed in
  bannerImage?: string;
  createdAt: string;
}

export interface StudentProfile {
  studentId: string;
  name: string;
  section: string;
  yearLevel: string;
  department: string;
  email: string;
  mustUpdateSectionYear?: boolean;
}

export interface StudentAccount extends StudentProfile {
  id: string;
  passwordHash: string;
  createdAt: string;
}

export interface OrganizationAccount {
  id: string;
  name: string;
  shortCode: string;
  department: string;
  email: string;
  roleLabel: string;
  passwordHash?: string;
  createdAt: string;
}

export interface PublicOrganization {
  id: string;
  name: string;
  shortCode: string;
  department: string;
  email: string;
  roleLabel: string;
  hasPasscode: boolean;
}

export type AuthRole = 'student' | 'organization';

export type CheckInMethod = 'qr' | 'code' | 'admin_manual';

export interface AttendanceRecord {
  id: string;
  eventId: string;
  eventTitle?: string;
  eventDate?: string;
  eventVenue?: string;
  eventDepartment?: string;
  studentId: string;
  name: string;
  section: string;
  yearLevel: string;
  department: string;
  email?: string;
  timeIn: string | null; // ISO Date String
  timeOut: string | null; // ISO Date String
  inMethod: CheckInMethod | null;
  outMethod: CheckInMethod | null;
  status: 'present_in' | 'completed' | 'direct_out';
  remarks?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EventRegistration {
  id: string;
  eventId: string;
  studentId: string;
  name: string;
  section: string;
  yearLevel: string;
  department: string;
  email: string;
  registeredAt: string;
}

export interface CheckInPayload {
  eventId?: string;
  joinCode?: string;
  phase: EventPhase;
  studentId: string;
  name: string;
  section: string;
  yearLevel: string;
  department?: string;
  email?: string;
  method?: CheckInMethod;
}

export interface CheckInResponse {
  success: boolean;
  message: string;
  record?: AttendanceRecord;
  event?: CampusEvent;
  phase?: EventPhase;
  timestamp?: string;
}

export interface AnalyticsSummary {
  totalEvents: number;
  totalAttendances: number;
  totalCompleted: number;
  totalUniqueStudents: number;
  completionRatePercent: number;
  activeInWindowsCount: number;
  activeOutWindowsCount: number;
  sectionBreakdown: { section: string; count: number; completedCount: number }[];
  yearLevelBreakdown: { year: string; count: number }[];
  topEvents: { id: string; title: string; date: string; attendeesCount: number; completedCount: number }[];
  recentActivity: AttendanceRecord[];
}
