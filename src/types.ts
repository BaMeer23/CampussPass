export type EventPhase = 'IN' | 'OUT';

export interface CampusEvent {
  id: string;
  title: string;
  description: string;
  department: string;
  venue: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  joinCode: string; // e.g. "TECH26"
  showJoinCodeToStudents?: boolean; // Controls whether join code is visible to students or hidden
  inWindowActive: boolean;
  outWindowActive: boolean;
  inWindowStart?: string;
  inWindowEnd?: string;
  outWindowStart?: string;
  outWindowEnd?: string;
  requireInBeforeOut: boolean;
  capacity?: number;
  timedInCount?: number; // Number of students who have checked in (time-in)
  remainingCapacity?: number; // Total capacity minus students timed-in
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
