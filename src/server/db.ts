import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  CampusEvent,
  AttendanceRecord,
  EventRegistration,
  AnalyticsSummary,
  EventPhase,
  StudentAccount,
  StudentProfile,
  OrganizationAccount,
  PublicOrganization
} from '../types.js';

interface DatabaseData {
  events: CampusEvent[];
  attendances: AttendanceRecord[];
  registrations: EventRegistration[];
  students?: StudentAccount[];
  organizations?: OrganizationAccount[];
  sections?: string[];
  adminPasscodeHash?: string;
  adminPin?: string; // Legacy field migrated on load to adminPasscodeHash
}

const SECTION_FORMAT_REGEX = /^[A-Za-z]{2,12}\s+[1-4]-[A-Za-z0-9]{1,4}$/;
const YEAR_DIGIT_TO_LABEL: Record<string, string> = {
  '1': '1st Year',
  '2': '2nd Year',
  '3': '3rd Year',
  '4': '4th Year'
};

function getYearLevelFromSection(section: string): string | null {
  const match = (section || '').trim().match(/^[A-Za-z]{2,12}\s+([1-4])-[A-Za-z0-9]{1,4}$/);
  return match ? YEAR_DIGIT_TO_LABEL[match[1]] : null;
}

export function isEventEligibleForStudent(
  event: Pick<CampusEvent, 'targetYearLevels' | 'targetSections'>,
  student: Pick<StudentProfile, 'yearLevel' | 'section'>
): boolean {
  const yearTarget = (event.targetYearLevels || 'All Year Levels').trim();
  const isAllYears =
    !yearTarget ||
    yearTarget.toLowerCase() === 'all' ||
    yearTarget.toLowerCase() === 'all year levels';

  if (!isAllYears) {
    const allowedYears = yearTarget
      .split(',')
      .map(y => y.trim().toLowerCase())
      .filter(Boolean);
    if (!allowedYears.includes((student.yearLevel || '').trim().toLowerCase())) {
      return false;
    }
  }

  const sectionTarget = (event.targetSections || 'All Sections').trim();
  const isAllSections =
    !sectionTarget ||
    sectionTarget.toLowerCase() === 'all' ||
    sectionTarget.toLowerCase() === 'all sections';

  if (!isAllSections) {
    const allowedSections = sectionTarget
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean);
    if (!allowedSections.includes((student.section || '').trim().toLowerCase())) {
      return false;
    }
  }

  return true;
}

function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifySecret(secret: string, storedHash?: string): boolean {
  if (!secret || !storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(secret, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

function getDefaultSavedOrganizations(): OrganizationAccount[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'org-ccs',
      name: 'College of Computer Studies',
      shortCode: 'CCS',
      department: 'College of Computer Studies',
      email: 'ccs@campus.univ.edu',
      roleLabel: 'Academic Department Organizer',
      createdAt: now
    },
    {
      id: 'org-csc',
      name: 'College Student Council',
      shortCode: 'CSC',
      department: 'College Student Council',
      email: 'csc@campus.univ.edu',
      roleLabel: 'Student Government Organizer',
      createdAt: now
    },
    {
      id: 'org-robotics',
      name: 'Robotics & Automation Society',
      shortCode: 'RAS',
      department: 'Robotics & Automation Society',
      email: 'robotics@campus.univ.edu',
      roleLabel: 'Campus Club Organizer',
      createdAt: now
    },
    {
      id: 'org-innovation',
      name: 'Innovation & Incubation Hub',
      shortCode: 'IIH',
      department: 'Innovation & Incubation Hub',
      email: 'innovation@campus.univ.edu',
      roleLabel: 'Campus Center Organizer',
      createdAt: now
    }
  ];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.resolve(DATA_DIR, 'database.json');

export function generate6DigitCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export function generateDistinct6DigitCode(excludeCode?: string): string {
  const cleanExclude = (excludeCode || '').trim();
  for (let i = 0; i < 20; i++) {
    const candidate = generate6DigitCode();
    if (candidate !== cleanExclude) return candidate;
  }
  const fallbackNum = ((parseInt(cleanExclude || '100000', 10) + 135791) % 900000) + 100000;
  return String(fallbackNum);
}

export function sanitize6DigitCode(input?: string): string {
  if (!input) return generate6DigitCode();
  const digits = String(input).replace(/\D/g, '');
  if (digits.length === 6) return digits;
  if (digits.length > 0 && digits.length < 6) return digits.padStart(6, '0');
  if (digits.length > 6) return digits.slice(0, 6);
  return generate6DigitCode();
}

class FileDatabase {
  private data: DatabaseData | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor() {
    this.ensureInitialized();
  }

  private ensureInitialized() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (!fs.existsSync(DB_FILE)) {
      const initialData = this.generateSeedData();
      fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2), 'utf-8');
      this.data = initialData;
    } else {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        this.data = JSON.parse(raw);
      } catch (err) {
        console.error('Error reading database file, resetting to seed:', err);
        const initialData = this.generateSeedData();
        fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2), 'utf-8');
        this.data = initialData;
      }
    }

    // Ensure all existing events have fixed 6-digit numeric join codes
    // and ensure saved organizations, students array, and hashed passcodes are initialized
    if (this.data) {
      let changed = false;

      if (this.data.events) {
        this.data.events.forEach(ev => {
          if (!ev.joinCode || !/^\d{6}$/.test(ev.joinCode)) {
            ev.joinCode = sanitize6DigitCode(ev.joinCode);
            changed = true;
          }
          if (!ev.timeOutCode || !/^\d{6}$/.test(ev.timeOutCode) || ev.timeOutCode === ev.joinCode) {
            ev.timeOutCode = ev.timeOutCode && /^\d{6}$/.test(ev.timeOutCode) && ev.timeOutCode !== ev.joinCode
              ? ev.timeOutCode
              : generateDistinct6DigitCode(ev.joinCode);
            changed = true;
          }
          if (!ev.targetYearLevels) {
            ev.targetYearLevels = 'All Year Levels';
            changed = true;
          }
          if (!ev.targetSections) {
            ev.targetSections = 'All Sections';
            changed = true;
          }
        });
      }

      if (!Array.isArray(this.data.students)) {
        this.data.students = [];
        changed = true;
      }

      if (!Array.isArray(this.data.sections)) {
        this.data.sections = [];
        changed = true;
      }

      if (!Array.isArray(this.data.organizations) || this.data.organizations.length === 0) {
        this.data.organizations = getDefaultSavedOrganizations();
        changed = true;
      }

      // Migrate any legacy plaintext adminPin into a salted scrypt hash
      if (this.data.adminPin && !this.data.adminPasscodeHash) {
        this.data.adminPasscodeHash = hashSecret(this.data.adminPin);
        delete this.data.adminPin;
        changed = true;
      } else if (this.data.adminPin) {
        delete this.data.adminPin;
        changed = true;
      }

      if (changed) {
        fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), 'utf-8');
      }
    }
  }

  private async persist(): Promise<void> {
    if (!this.data) return;
    const jsonStr = JSON.stringify(this.data, null, 2);
    const tempFile = `${DB_FILE}.${Date.now()}.tmp`;

    // Write queue for transactional safety
    this.writeQueue = this.writeQueue.then(async () => {
      await fs.promises.writeFile(tempFile, jsonStr, 'utf-8');
      await fs.promises.rename(tempFile, DB_FILE);
    });

    await this.writeQueue;
  }

  private generateSeedData(): DatabaseData {
    return {
      events: [],
      attendances: [],
      registrations: [],
      students: [],
      sections: [],
      organizations: getDefaultSavedOrganizations()
    };
  }

  // EVENT METHODS
  private attachEventCapacityStats(event: CampusEvent): CampusEvent {
    const attendances = this.data?.attendances || [];
    const registrations = this.data?.registrations || [];
    const timedInStudents = new Set(
      attendances
        .filter(a => a.eventId === event.id && !!a.timeIn)
        .map(a => a.studentId.trim().toLowerCase())
    );
    const rsvpStudents = new Set(
      registrations
        .filter(r => r.eventId === event.id)
        .map(r => r.studentId.trim().toLowerCase())
    );
    const occupiedStudents = new Set([...timedInStudents, ...rsvpStudents]);
    const totalCap = event.capacity ?? 200;
    return {
      ...event,
      targetYearLevels: event.targetYearLevels || 'All Year Levels',
      targetSections: event.targetSections || 'All Sections',
      timedInCount: timedInStudents.size,
      rsvpCount: rsvpStudents.size,
      remainingCapacity: Math.max(0, totalCap - occupiedStudents.size)
    };
  }

  public async syncScheduledWindows(localDate?: string, localTime?: string): Promise<void> {
    this.ensureInitialized();
    if (
      !localDate ||
      !localTime ||
      !/^\d{4}-\d{2}-\d{2}$/.test(localDate) ||
      !/^\d{2}:\d{2}$/.test(localTime)
    ) {
      return;
    }

    let changed = false;
    for (const ev of this.data!.events) {
      if (!ev.date || !ev.startTime || !ev.endTime) continue;

      const isWithinWindow =
        localDate === ev.date && localTime >= ev.startTime && localTime < ev.endTime;

      if (isWithinWindow) {
        // Auto-open Time-In when scheduled laptop time has arrived, unless admin manually closed it
        if (!ev.inWindowActive && !ev.inManualClosed) {
          ev.inWindowActive = true;
          changed = true;
        }
      } else {
        // Outside scheduled window: keep closed unless admin manually opened it
        if (ev.inWindowActive && !ev.inManualOpen) {
          ev.inWindowActive = false;
          changed = true;
        }
      }
    }

    if (changed) {
      await this.persist();
    }
  }

  public async getEvents(localDate?: string, localTime?: string): Promise<CampusEvent[]> {
    this.ensureInitialized();
    await this.syncScheduledWindows(localDate, localTime);
    const events = this.data?.events || [];
    return events.map(e => this.attachEventCapacityStats(e));
  }

  public async getEventById(id: string, localDate?: string, localTime?: string): Promise<CampusEvent | null> {
    this.ensureInitialized();
    await this.syncScheduledWindows(localDate, localTime);
    const e = this.data?.events.find(ev => ev.id === id);
    if (!e) return null;
    return this.attachEventCapacityStats(e);
  }

  public async getEventByJoinCode(code: string, localDate?: string, localTime?: string): Promise<CampusEvent | null> {
    this.ensureInitialized();
    await this.syncScheduledWindows(localDate, localTime);
    const cleanCode = code.trim().toUpperCase();
    const e = this.data?.events.find(
      ev => ev.joinCode.toUpperCase() === cleanCode || (ev.timeOutCode || '').toUpperCase() === cleanCode
    );
    if (!e) return null;
    return this.attachEventCapacityStats(e);
  }

  public async createEvent(
    eventData: Omit<CampusEvent, 'id' | 'createdAt'>,
    localDate?: string,
    localTime?: string
  ): Promise<CampusEvent> {
    this.ensureInitialized();
    const cleanInCode = sanitize6DigitCode(eventData.joinCode);
    let cleanOutCode = eventData.timeOutCode
      ? sanitize6DigitCode(eventData.timeOutCode)
      : generateDistinct6DigitCode(cleanInCode);
    if (cleanOutCode === cleanInCode) {
      cleanOutCode = generateDistinct6DigitCode(cleanInCode);
    }
    const newEvent: CampusEvent = {
      ...eventData,
      inWindowActive: false,
      outWindowActive: false,
      inManualOpen: false,
      inManualClosed: false,
      id: `ev-${crypto.randomUUID().slice(0, 8)}`,
      joinCode: cleanInCode,
      timeOutCode: cleanOutCode,
      showJoinCodeToStudents: false,
      createdAt: new Date().toISOString()
    };
    this.data!.events.unshift(newEvent);
    await this.persist();
    await this.syncScheduledWindows(localDate, localTime);
    return this.attachEventCapacityStats(newEvent);
  }

  public async updateEvent(
    id: string,
    updates: Partial<CampusEvent>,
    localDate?: string,
    localTime?: string
  ): Promise<CampusEvent | null> {
    this.ensureInitialized();
    const index = this.data!.events.findIndex(e => e.id === id);
    if (index === -1) return null;

    const current = this.data!.events[index];
    const scheduleChanged =
      (updates.date !== undefined && updates.date !== current.date) ||
      (updates.startTime !== undefined && updates.startTime !== current.startTime) ||
      (updates.endTime !== undefined && updates.endTime !== current.endTime);

    let inManualOpen = current.inManualOpen;
    let inManualClosed = current.inManualClosed;

    if (updates.inWindowActive !== undefined && updates.inWindowActive !== current.inWindowActive) {
      inManualOpen = Boolean(updates.inWindowActive);
      inManualClosed = !Boolean(updates.inWindowActive);
    } else if (scheduleChanged) {
      inManualOpen = false;
      inManualClosed = false;
    }

    const nextInCode = updates.joinCode ? sanitize6DigitCode(updates.joinCode) : current.joinCode;
    let nextOutCode = updates.timeOutCode
      ? sanitize6DigitCode(updates.timeOutCode)
      : current.timeOutCode || generateDistinct6DigitCode(nextInCode);
    if (nextOutCode === nextInCode) {
      nextOutCode = generateDistinct6DigitCode(nextInCode);
    }

    const updated: CampusEvent = {
      ...current,
      ...updates,
      inManualOpen,
      inManualClosed,
      joinCode: nextInCode,
      timeOutCode: nextOutCode,
      showJoinCodeToStudents: false
    };

    this.data!.events[index] = updated;
    await this.persist();
    await this.syncScheduledWindows(localDate, localTime);
    return this.attachEventCapacityStats(this.data!.events[index]);
  }

  public async deleteEvent(id: string): Promise<boolean> {
    this.ensureInitialized();
    const beforeCount = this.data!.events.length;
    this.data!.events = this.data!.events.filter(e => e.id !== id);
    // clean up attendances and registrations
    this.data!.attendances = this.data!.attendances.filter(a => a.eventId !== id);
    this.data!.registrations = this.data!.registrations.filter(r => r.eventId !== id);
    if (this.data!.events.length !== beforeCount) {
      await this.persist();
      return true;
    }
    return false;
  }

  public async toggleEventPhase(id: string, phase: EventPhase, active: boolean): Promise<CampusEvent | null> {
    this.ensureInitialized();
    const event = this.data!.events.find(e => e.id === id);
    if (!event) return null;

    if (phase === 'IN') {
      event.inWindowActive = active;
      event.inManualOpen = active;
      event.inManualClosed = !active;
    } else {
      event.outWindowActive = active;
    }

    await this.persist();
    return event;
  }

  // DUAL-PHASE CHECK-IN METHOD (STRICT ENFORCEMENT)
  public async recordCheckIn(params: {
    eventId?: string;
    joinCode?: string;
    phase: EventPhase;
    studentId: string;
    name: string;
    section: string;
    yearLevel: string;
    department?: string;
    email?: string;
    method?: 'qr' | 'code' | 'admin_manual';
    localDate?: string;
    localTime?: string;
  }): Promise<{ success: boolean; message: string; record?: AttendanceRecord; event?: CampusEvent }> {
    this.ensureInitialized();
    await this.syncScheduledWindows(params.localDate, params.localTime);

    // 1. Resolve Event & validate phase-specific code (Time-In code vs Time-Out code)
    let event: CampusEvent | undefined;
    if (params.eventId) {
      event = this.data!.events.find(e => e.id === params.eventId);
      if (event && params.joinCode && params.method !== 'admin_manual') {
        const clean = params.joinCode.trim().toUpperCase();
        const expectedCode =
          params.phase === 'OUT'
            ? (event.timeOutCode || event.joinCode).toUpperCase()
            : event.joinCode.toUpperCase();
        if (clean !== expectedCode) {
          return {
            success: false,
            message:
              params.phase === 'IN'
                ? 'Invalid Time-In code. Please use the Time-In 6-digit code or QR.'
                : 'Invalid Time-Out code. Please use the Time-Out 6-digit code or QR.'
          };
        }
      }
    } else if (params.joinCode) {
      const clean = params.joinCode.trim().toUpperCase();
      if (params.phase === 'IN') {
        event = this.data!.events.find(e => e.joinCode.toUpperCase() === clean);
        if (!event) {
          const matchedOut = this.data!.events.find(
            e => (e.timeOutCode || '').toUpperCase() === clean
          );
          if (matchedOut) {
            return {
              success: false,
              message: `This code belongs to Time-Out for "${matchedOut.title}". Please enter the Time-In code instead.`
            };
          }
        }
      } else {
        event = this.data!.events.find(
          e => (e.timeOutCode || e.joinCode).toUpperCase() === clean
        );
        if (!event) {
          const matchedIn = this.data!.events.find(e => e.joinCode.toUpperCase() === clean);
          if (matchedIn) {
            return {
              success: false,
              message: `This code belongs to Time-In for "${matchedIn.title}". Please enter the Time-Out code instead.`
            };
          }
        }
      }
    }

    if (!event) {
      return {
        success: false,
        message: `Event not found. Please verify the ${params.phase === 'IN' ? 'Time-In' : 'Time-Out'} QR code or 6-digit code.`
      };
    }

    const cleanStudentId = params.studentId.trim();
    if (!cleanStudentId) {
      return { success: false, message: 'Student ID is required.' };
    }

    // 2. Validate Window Active Status & Student Eligibility (unless admin manual bypass)
    const registeredAccount = (this.data!.students || []).find(
      s => s.studentId.toLowerCase() === cleanStudentId.toLowerCase()
    );
    const effectiveSection = registeredAccount?.section || params.section.trim() || 'Unassigned';
    const effectiveYear = registeredAccount?.yearLevel || params.yearLevel.trim() || '1st Year';

    const isManual = params.method === 'admin_manual';
    if (!isManual) {
      if (!isEventEligibleForStudent(event, { yearLevel: effectiveYear, section: effectiveSection })) {
        return {
          success: false,
          message: `Access denied: "${event.title}" is only for ${event.targetYearLevels || 'All Year Levels'} (${event.targetSections || 'All Sections'}). Your account is ${effectiveYear} (${effectiveSection}).`
        };
      }
      if (params.phase === 'IN' && !event.inWindowActive) {
        return {
          success: false,
          message: `Time-In window for "${event.title}" is currently CLOSED. It opens on ${event.date} at ${event.startTime} or when opened by the organizer.`
        };
      }
      if (params.phase === 'OUT' && !event.outWindowActive) {
        return {
          success: false,
          message: `Time-Out window for "${event.title}" is currently CLOSED by the organizer.`
        };
      }
    }

    // 3. Find existing attendance record for this student and event
    const existingIndex = this.data!.attendances.findIndex(
      a => a.eventId === event!.id && a.studentId.toLowerCase() === cleanStudentId.toLowerCase()
    );

    const nowIso = new Date().toISOString();
    const cleanName = registeredAccount?.name || params.name.trim() || 'Student';
    const cleanSection = effectiveSection;
    const cleanYear = effectiveYear;
    const cleanDept = registeredAccount?.department || params.department?.trim() || event.department;

    if (params.phase === 'IN') {
      // DUPLICATE ENFORCEMENT FOR IN PHASE
      if (existingIndex !== -1) {
        const rec = this.data!.attendances[existingIndex];
        if (rec.timeIn) {
          return {
            success: false,
            message: `Student ${cleanStudentId} has already Checked IN at ${new Date(rec.timeIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}. Duplicate check-in denied.`,
            record: rec,
            event
          };
        }
        // If had only an existing record without timeIn (rare), populate it
        rec.timeIn = nowIso;
        rec.inMethod = params.method || 'code';
        rec.status = rec.timeOut ? 'completed' : 'present_in';
        rec.updatedAt = nowIso;
        await this.persist();
        return {
          success: true,
          message: `Time-In successfully recorded for ${cleanName} (${cleanStudentId})!`,
          record: rec,
          event
        };
      } else {
        // Create new record
        const newRecord: AttendanceRecord = {
          id: `att-${crypto.randomUUID().slice(0, 8)}`,
          eventId: event.id,
          eventTitle: event.title,
          eventDate: event.date,
          eventVenue: event.venue,
          eventDepartment: event.department,
          studentId: cleanStudentId,
          name: cleanName,
          section: cleanSection,
          yearLevel: cleanYear,
          department: cleanDept,
          email: params.email?.trim(),
          timeIn: nowIso,
          timeOut: null,
          inMethod: params.method || 'code',
          outMethod: null,
          status: 'present_in',
          remarks: isManual ? 'Recorded manually by Admin' : 'Checked In via Participant Portal',
          createdAt: nowIso,
          updatedAt: nowIso
        };

        this.data!.attendances.push(newRecord);
        await this.persist();
        return {
          success: true,
          message: `Time-In successfully recorded for ${cleanName}!`,
          record: newRecord,
          event
        };
      }
    } else {
      // PHASE === 'OUT'
      if (existingIndex === -1) {
        // Did not check in yet
        if (event.requireInBeforeOut && !isManual) {
          return {
            success: false,
            message: `Time-Out denied: No previous Time-In record found for Student ${cleanStudentId}. Event rules require Time-In before Time-Out.`
          };
        }

        // Direct Out allowance
        const directOutRecord: AttendanceRecord = {
          id: `att-${crypto.randomUUID().slice(0, 8)}`,
          eventId: event.id,
          eventTitle: event.title,
          eventDate: event.date,
          eventVenue: event.venue,
          eventDepartment: event.department,
          studentId: cleanStudentId,
          name: cleanName,
          section: cleanSection,
          yearLevel: cleanYear,
          department: cleanDept,
          email: params.email?.trim(),
          timeIn: null,
          timeOut: nowIso,
          inMethod: null,
          outMethod: params.method || 'code',
          status: 'direct_out',
          remarks: 'Direct Time-Out without initial Time-In',
          createdAt: nowIso,
          updatedAt: nowIso
        };

        this.data!.attendances.push(directOutRecord);
        await this.persist();
        return {
          success: true,
          message: `Direct Time-Out recorded for ${cleanName} (${cleanStudentId}).`,
          record: directOutRecord,
          event
        };
      } else {
        const rec = this.data!.attendances[existingIndex];
        // DUPLICATE ENFORCEMENT FOR OUT PHASE
        if (rec.timeOut) {
          return {
            success: false,
            message: `Student ${cleanStudentId} has already Checked OUT at ${new Date(rec.timeOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}. Duplicate check-out denied.`,
            record: rec,
            event
          };
        }

        rec.timeOut = nowIso;
        rec.outMethod = params.method || 'code';
        rec.status = 'completed';
        rec.updatedAt = nowIso;
        rec.remarks = isManual ? `${rec.remarks || ''} (Time-out marked by Admin)` : rec.remarks;

        await this.persist();
        return {
          success: true,
          message: `Time-Out successfully recorded! Event attendance marked as COMPLETED for ${rec.name}.`,
          record: rec,
          event
        };
      }
    }
  }

  // CALENDAR HISTORY QUERIES
  public async getStudentAttendance(studentId: string): Promise<AttendanceRecord[]> {
    this.ensureInitialized();
    const cleanId = studentId.trim().toLowerCase();
    const records = this.data!.attendances.filter(a => a.studentId.toLowerCase() === cleanId);

    // Enforce synced event details
    return records.map(record => {
      const ev = this.data!.events.find(e => e.id === record.eventId);
      return {
        ...record,
        eventTitle: ev?.title || record.eventTitle || 'Campus Event',
        eventDate: ev?.date || record.eventDate,
        eventVenue: ev?.venue || record.eventVenue,
        eventDepartment: ev?.department || record.eventDepartment
      };
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  public async getEventAttendance(eventId: string): Promise<AttendanceRecord[]> {
    this.ensureInitialized();
    return this.data!.attendances
      .filter(a => a.eventId === eventId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  public async getAllAttendances(): Promise<AttendanceRecord[]> {
    this.ensureInitialized();
    return this.data!.attendances;
  }

  // ADMIN MANUAL ACTIONS
  public async adminManualUpdateAttendance(params: {
    eventId: string;
    studentId: string;
    action: 'mark_in' | 'mark_out' | 'mark_both' | 'clear' | 'delete';
    name?: string;
    section?: string;
    yearLevel?: string;
    department?: string;
  }): Promise<{ success: boolean; record?: AttendanceRecord }> {
    this.ensureInitialized();
    const { eventId, studentId, action } = params;
    const nowIso = new Date().toISOString();

    const existingIndex = this.data!.attendances.findIndex(
      a => a.eventId === eventId && a.studentId.toLowerCase() === studentId.toLowerCase()
    );

    if (action === 'delete') {
      if (existingIndex !== -1) {
        this.data!.attendances.splice(existingIndex, 1);
        await this.persist();
        return { success: true };
      }
      return { success: false };
    }

    const ev = this.data!.events.find(e => e.id === eventId);
    let record: AttendanceRecord;

    if (existingIndex !== -1) {
      record = this.data!.attendances[existingIndex];
    } else {
      record = {
        id: `att-${crypto.randomUUID().slice(0, 8)}`,
        eventId,
        eventTitle: ev?.title,
        eventDate: ev?.date,
        eventVenue: ev?.venue,
        eventDepartment: ev?.department,
        studentId,
        name: params.name || 'Walk-In Student',
        section: params.section || 'Unassigned',
        yearLevel: params.yearLevel || '1st Year',
        department: params.department || ev?.department || 'General',
        timeIn: null,
        timeOut: null,
        inMethod: 'admin_manual',
        outMethod: 'admin_manual',
        status: 'present_in',
        createdAt: nowIso,
        updatedAt: nowIso
      };
      this.data!.attendances.push(record);
    }

    if (action === 'mark_in') {
      record.timeIn = nowIso;
      record.inMethod = 'admin_manual';
      record.status = record.timeOut ? 'completed' : 'present_in';
    } else if (action === 'mark_out') {
      record.timeOut = nowIso;
      record.outMethod = 'admin_manual';
      record.status = record.timeIn ? 'completed' : 'direct_out';
    } else if (action === 'mark_both') {
      record.timeIn = record.timeIn || nowIso;
      record.timeOut = nowIso;
      record.inMethod = record.inMethod || 'admin_manual';
      record.outMethod = 'admin_manual';
      record.status = 'completed';
    } else if (action === 'clear') {
      record.timeIn = null;
      record.timeOut = null;
      record.status = 'present_in';
    }

    record.updatedAt = nowIso;
    await this.persist();
    return { success: true, record };
  }

  // REGISTRATIONS
  public async registerForEvent(params: EventRegistration): Promise<{ success: boolean; message: string }> {
    this.ensureInitialized();
    const event = this.data!.events.find(e => e.id === params.eventId);
    if (!event) {
      return { success: false, message: 'Event not found.' };
    }
    const registeredAccount = (this.data!.students || []).find(
      s => s.studentId.toLowerCase() === params.studentId.trim().toLowerCase()
    );
    const effectiveYear = registeredAccount?.yearLevel || params.yearLevel;
    const effectiveSection = registeredAccount?.section || params.section;
    if (!isEventEligibleForStudent(event, { yearLevel: effectiveYear, section: effectiveSection })) {
      return {
        success: false,
        message: `RSVP denied: "${event.title}" is only for ${event.targetYearLevels || 'All Year Levels'} (${event.targetSections || 'All Sections'}).`
      };
    }
    const exists = this.data!.registrations.some(
      r => r.eventId === params.eventId && r.studentId.toLowerCase() === params.studentId.toLowerCase()
    );
    if (exists) {
      return { success: false, message: 'You are already registered for this event.' };
    }
    const alreadyTimedIn = this.data!.attendances.some(
      a =>
        a.eventId === params.eventId &&
        a.studentId.toLowerCase() === params.studentId.trim().toLowerCase() &&
        Boolean(a.timeIn)
    );
    if (alreadyTimedIn) {
      return { success: false, message: 'You have already checked in for this event.' };
    }
    const stats = this.attachEventCapacityStats(event);
    if ((stats.remainingCapacity ?? 0) <= 0) {
      return { success: false, message: 'This event has reached full capacity. No seats left.' };
    }
    this.data!.registrations.push(params);
    await this.persist();
    return { success: true, message: 'Successfully pre-registered for event!' };
  }

  public async getRegistrationsForEvent(eventId: string): Promise<EventRegistration[]> {
    this.ensureInitialized();
    return this.data!.registrations.filter(r => r.eventId === eventId);
  }

  public async getStudentRegistrations(studentId: string): Promise<EventRegistration[]> {
    this.ensureInitialized();
    const cleanId = studentId.trim().toLowerCase();
    return this.data!.registrations.filter(r => r.studentId.trim().toLowerCase() === cleanId);
  }

  // ANALYTICS CALCULATION
  public async getAnalytics(localDate?: string, localTime?: string): Promise<AnalyticsSummary> {
    this.ensureInitialized();
    await this.syncScheduledWindows(localDate, localTime);
    const events = this.data!.events;
    const attendances = this.data!.attendances;

    const totalEvents = events.length;
    const totalAttendances = attendances.length;
    const totalCompleted = attendances.filter(a => a.status === 'completed' || (a.timeIn && a.timeOut)).length;

    const uniqueStudents = new Set(attendances.map(a => a.studentId.toLowerCase()));
    const totalUniqueStudents = uniqueStudents.size;

    const completionRatePercent = totalAttendances > 0
      ? Math.round((totalCompleted / totalAttendances) * 100)
      : 0;

    const activeInWindowsCount = events.filter(e => e.inWindowActive).length;
    const activeOutWindowsCount = events.filter(e => e.outWindowActive).length;

    // Section breakdown
    const sectionMap = new Map<string, { total: number; completed: number }>();
    for (const a of attendances) {
      const s = (a.section || 'Unassigned').trim();
      const current = sectionMap.get(s) || { total: 0, completed: 0 };
      current.total += 1;
      if (a.status === 'completed' || (a.timeIn && a.timeOut)) {
        current.completed += 1;
      }
      sectionMap.set(s, current);
    }

    const sectionBreakdown = Array.from(sectionMap.entries())
      .map(([section, stats]) => ({
        section,
        count: stats.total,
        completedCount: stats.completed
      }))
      .sort((a, b) => b.count - a.count);

    // Year level breakdown
    const yearMap = new Map<string, number>();
    for (const a of attendances) {
      const y = (a.yearLevel || 'Other').trim();
      yearMap.set(y, (yearMap.get(y) || 0) + 1);
    }

    const yearLevelBreakdown = Array.from(yearMap.entries())
      .map(([year, count]) => ({ year, count }))
      .sort((a, b) => b.count - a.count);

    // Top events
    const eventMap = new Map<string, { title: string; date: string; attendeesCount: number; completedCount: number }>();
    for (const ev of events) {
      eventMap.set(ev.id, { title: ev.title, date: ev.date, attendeesCount: 0, completedCount: 0 });
    }
    for (const a of attendances) {
      const item = eventMap.get(a.eventId);
      if (item) {
        item.attendeesCount += 1;
        if (a.status === 'completed' || (a.timeIn && a.timeOut)) {
          item.completedCount += 1;
        }
      }
    }

    const topEvents = Array.from(eventMap.entries())
      .map(([id, info]) => ({
        id,
        title: info.title,
        date: info.date,
        attendeesCount: info.attendeesCount,
        completedCount: info.completedCount
      }))
      .sort((a, b) => b.attendeesCount - a.attendeesCount);

    const recentActivity = [...attendances]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 10);

    return {
      totalEvents,
      totalAttendances,
      totalCompleted,
      totalUniqueStudents,
      completionRatePercent,
      activeInWindowsCount,
      activeOutWindowsCount,
      sectionBreakdown,
      yearLevelBreakdown,
      topEvents,
      recentActivity
    };
  }

  // STUDENT & ORGANIZATION AUTHENTICATION
  public async registerStudentAccount(params: {
    studentId: string;
    name: string;
    section: string;
    yearLevel: string;
    department: string;
    email: string;
    password: string;
  }): Promise<{ success: boolean; message: string; student?: StudentProfile }> {
    this.ensureInitialized();
    const cleanId = params.studentId.trim();
    const cleanEmail = params.email.trim().toLowerCase();
    const cleanName = params.name.trim();
    const cleanSection = params.section.trim();
    const cleanYear = params.yearLevel.trim();
    const cleanDept = params.department.trim();

    if (!cleanId || !cleanName || !cleanSection || !cleanYear || !cleanDept || !cleanEmail || !params.password) {
      return { success: false, message: 'Please fill out all required student registration fields.' };
    }
    if (!/^\d{4}-\d{5}$/.test(cleanId)) {
      return {
        success: false,
        message: 'Invalid Student ID format. Use numbers only in the format YYYY-NNNNN (e.g., 2026-00142).'
      };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      return {
        success: false,
        message: 'Invalid email format. Please enter a valid email address (e.g., name@student.univ.edu).'
      };
    }
    if (params.password.length < 6) {
      return { success: false, message: 'Password must be at least 6 characters long.' };
    }

    const savedSections = this.getSections();
    if (savedSections.length === 0) {
      return {
        success: false,
        message: 'No sections have been created by the administrator yet. Please try again after sections are configured.'
      };
    }
    const matchedSection = savedSections.find(s => s.toLowerCase() === cleanSection.toLowerCase());
    if (!matchedSection) {
      return {
        success: false,
        message: 'Please select a valid section created by the administrator.'
      };
    }

    const expectedYearLevel = getYearLevelFromSection(matchedSection);
    if (expectedYearLevel && cleanYear !== expectedYearLevel) {
      return {
        success: false,
        message: `Year Level must match section ${matchedSection} (${expectedYearLevel}).`
      };
    }

    const students = this.data!.students || [];
    const existing = students.find(
      s => s.studentId.toLowerCase() === cleanId.toLowerCase() || s.email.toLowerCase() === cleanEmail
    );
    if (existing) {
      return {
        success: false,
        message: 'A student account with this Student ID or email address already exists. Please sign in instead.'
      };
    }

    const newStudent: StudentAccount = {
      id: `stu-${crypto.randomUUID().slice(0, 8)}`,
      studentId: cleanId,
      name: cleanName,
      section: matchedSection,
      yearLevel: expectedYearLevel || cleanYear,
      department: cleanDept || 'College of Computer Studies',
      email: cleanEmail,
      passwordHash: hashSecret(params.password),
      createdAt: new Date().toISOString()
    };

    students.push(newStudent);
    this.data!.students = students;
    await this.persist();

    const { passwordHash: _ignored, id: _id, createdAt: _created, ...profile } = newStudent;
    return {
      success: true,
      message: 'Student account registered successfully.',
      student: profile
    };
  }

  public async loginStudentAccount(identifier: string, password: string): Promise<{
    success: boolean;
    message: string;
    student?: StudentProfile;
  }> {
    this.ensureInitialized();
    const cleanIdent = identifier.trim().toLowerCase();
    if (!cleanIdent || !password) {
      return { success: false, message: 'Please enter your Student ID or email address and password.' };
    }

    const students = this.data!.students || [];
    const account = students.find(
      s => s.studentId.toLowerCase() === cleanIdent || s.email.toLowerCase() === cleanIdent
    );

    if (!account || !verifySecret(password, account.passwordHash)) {
      return {
        success: false,
        message: 'Incorrect Student ID, email address, or password. Please try again.'
      };
    }

    const { passwordHash: _ignored, id: _id, createdAt: _created, ...profile } = account;
    return {
      success: true,
      message: 'Signed in successfully.',
      student: profile
    };
  }

  public async getStudentProfileById(studentId: string): Promise<StudentProfile | null> {
    this.ensureInitialized();
    const account = (this.data!.students || []).find(
      s => s.studentId.toLowerCase() === studentId.trim().toLowerCase()
    );
    if (!account) return null;
    const { passwordHash: _ignored, id: _id, createdAt: _created, ...profile } = account;
    return profile;
  }

  public async updateStudentProfile(studentId: string, updates: Partial<StudentProfile>): Promise<{
    success: boolean;
    student?: StudentProfile;
    message?: string;
  }> {
    this.ensureInitialized();
    const students = this.data!.students || [];
    const idx = students.findIndex(s => s.studentId.toLowerCase() === studentId.trim().toLowerCase());
    if (idx === -1) {
      return { success: false, message: 'Student account not found.' };
    }

    const current = students[idx];

    if (
      (updates.section !== undefined &&
        updates.section.trim().toLowerCase() !== current.section.trim().toLowerCase()) ||
      (updates.yearLevel !== undefined &&
        updates.yearLevel.trim().toLowerCase() !== current.yearLevel.trim().toLowerCase())
    ) {
      return {
        success: false,
        message: 'Section and Year Level are locked after registration and cannot be edited here.'
      };
    }

    if (updates.email !== undefined) {
      const nextEmail = updates.email.trim().toLowerCase();
      if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nextEmail)) {
        return {
          success: false,
          message: 'Invalid email format. Please enter a valid email address.'
        };
      }
    }

    const updated: StudentAccount = {
      ...current,
      name: updates.name !== undefined ? updates.name.trim() || current.name : current.name,
      section: current.section,
      yearLevel: current.yearLevel,
      department: updates.department !== undefined ? updates.department.trim() || current.department : current.department,
      email: updates.email !== undefined ? updates.email.trim().toLowerCase() || current.email : current.email
    };

    students[idx] = updated;
    await this.persist();
    const { passwordHash: _ignored, id: _id, createdAt: _created, ...profile } = updated;
    return { success: true, student: profile };
  }

  public getStudentUpdateStats(): { totalStudents: number; pendingCount: number } {
    this.ensureInitialized();
    const students = this.data!.students || [];
    return {
      totalStudents: students.length,
      pendingCount: students.filter(s => Boolean(s.mustUpdateSectionYear)).length
    };
  }

  public async requestStudentSectionYearUpdate(): Promise<{
    success: boolean;
    message: string;
    totalStudents: number;
    pendingCount: number;
  }> {
    this.ensureInitialized();
    const students = this.data!.students || [];
    if (students.length === 0) {
      return {
        success: false,
        message: 'No student accounts are registered yet.',
        totalStudents: 0,
        pendingCount: 0
      };
    }
    for (const stu of students) {
      stu.mustUpdateSectionYear = true;
    }
    await this.persist();
    return {
      success: true,
      message: `Section & Year Level update pop-up has been triggered for all ${students.length} registered student(s) upon login.`,
      totalStudents: students.length,
      pendingCount: students.length
    };
  }

  public async selfUpdateStudentSectionYear(
    studentId: string,
    params: { section: string; yearLevel: string }
  ): Promise<{
    success: boolean;
    message: string;
    student?: StudentProfile;
  }> {
    this.ensureInitialized();
    const students = this.data!.students || [];
    const idx = students.findIndex(s => s.studentId.toLowerCase() === studentId.trim().toLowerCase());
    if (idx === -1) {
      return { success: false, message: 'Student account not found.' };
    }

    const current = students[idx];
    if (!current.mustUpdateSectionYear) {
      return {
        success: false,
        message: 'Section and Year Level are currently locked. An administrator must trigger an update request first.'
      };
    }

    const cleanSection = (params.section || '').trim();
    const cleanYear = (params.yearLevel || '').trim();
    const savedSections = this.getSections();
    if (savedSections.length === 0) {
      return {
        success: false,
        message: 'No sections have been created by the administrator yet.'
      };
    }

    const matchedSection = savedSections.find(s => s.toLowerCase() === cleanSection.toLowerCase());
    if (!matchedSection) {
      return {
        success: false,
        message: 'Please select a valid section created by the administrator.'
      };
    }

    const expectedYear = getYearLevelFromSection(matchedSection);
    if (expectedYear && cleanYear !== expectedYear) {
      return {
        success: false,
        message: `Year Level must match section ${matchedSection} (${expectedYear}).`
      };
    }

    const updated: StudentAccount = {
      ...current,
      section: matchedSection,
      yearLevel: expectedYear || cleanYear,
      mustUpdateSectionYear: false
    };

    students[idx] = updated;
    await this.persist();
    const { passwordHash: _ignored, id: _id, createdAt: _created, ...profile } = updated;
    return {
      success: true,
      message: `Your Section (${profile.section}) and Year Level (${profile.yearLevel}) have been updated.`,
      student: profile
    };
  }

  // ADMIN-MANAGED SECTIONS
  public getSections(): string[] {
    this.ensureInitialized();
    return [...(this.data!.sections || [])];
  }

  public async addSection(rawSection: string): Promise<{
    success: boolean;
    message: string;
    section?: string;
    sections?: string[];
  }> {
    this.ensureInitialized();
    const clean = (rawSection || '').trim().replace(/\s+/g, ' ');
    if (!clean) {
      return { success: false, message: 'Please enter a section name (e.g., BSCS 3-A).' };
    }
    if (/^[A-Za-z]{2,12}\s+\d+-[A-Za-z0-9]{1,4}$/.test(clean) && !SECTION_FORMAT_REGEX.test(clean)) {
      return {
        success: false,
        message: 'Section year number must be 1 to 4 only (1 = 1st Year, 2 = 2nd Year, 3 = 3rd Year, 4 = 4th Year). Example: BSCS 3-A.'
      };
    }
    if (!SECTION_FORMAT_REGEX.test(clean)) {
      return {
        success: false,
        message: 'Invalid section format. Use PROGRAM YEAR-BLOCK with year 1 to 4 only (e.g., BSCS 1-A, BSIT 2-B, BSCS 3-A, BSCpE 4-A).'
      };
    }

    const sections = this.data!.sections || [];
    if (sections.some(s => s.toLowerCase() === clean.toLowerCase())) {
      return { success: false, message: `Section "${clean}" already exists.` };
    }

    sections.push(clean);
    this.data!.sections = sections;
    await this.persist();
    return {
      success: true,
      message: `Section "${clean}" added.`,
      section: clean,
      sections: [...sections]
    };
  }

  public async removeSection(rawSection: string): Promise<{
    success: boolean;
    message: string;
    sections: string[];
  }> {
    this.ensureInitialized();
    const clean = (rawSection || '').trim().toLowerCase();
    const sections = this.data!.sections || [];
    const next = sections.filter(s => s.toLowerCase() !== clean);
    if (next.length === sections.length) {
      return { success: false, message: 'Section not found.', sections: [...sections] };
    }
    this.data!.sections = next;
    await this.persist();
    return {
      success: true,
      message: 'Section removed.',
      sections: [...next]
    };
  }

  // PRE-SAVED ORGANIZATIONS (LOGIN ONLY)
  public getSavedOrganizations(): PublicOrganization[] {
    this.ensureInitialized();
    const orgs = this.data!.organizations || [];
    const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const globalHashSet = Boolean(this.data!.adminPasscodeHash);

    return orgs.map(org => ({
      id: org.id,
      name: org.name,
      shortCode: org.shortCode,
      department: org.department,
      email: org.email,
      roleLabel: org.roleLabel,
      hasPasscode: envPasscodeSet || Boolean(org.passwordHash) || globalHashSet
    }));
  }

  public hasOrganizationPasscodeConfigured(organizationId?: string): boolean {
    this.ensureInitialized();
    if (process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0) {
      return true;
    }
    if (organizationId) {
      const org = (this.data!.organizations || []).find(o => o.id === organizationId);
      if (org?.passwordHash) return true;
    }
    return Boolean(this.data!.adminPasscodeHash);
  }

  public getUnifiedOrganization(): PublicOrganization {
    this.ensureInitialized();
    const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const globalHashSet = Boolean(this.data!.adminPasscodeHash);
    return {
      id: 'org-campus-admin',
      name: 'Campus Administration',
      shortCode: 'ADMIN',
      department: 'All Campus Departments',
      email: 'admin@campus.univ.edu',
      roleLabel: 'Unified Campus Organizer',
      hasPasscode: envPasscodeSet || globalHashSet
    };
  }

  public async claimOrganizationPasscode(passcode: string, organizationId?: string): Promise<{
    success: boolean;
    message: string;
    organization?: PublicOrganization;
  }> {
    this.ensureInitialized();
    if (this.hasOrganizationPasscodeConfigured(organizationId)) {
      return { success: false, message: 'Organization passcode is already configured. Please sign in.' };
    }
    const clean = passcode.trim();
    if (clean.length < 6) {
      return { success: false, message: 'Passcode must be at least 6 characters long.' };
    }

    this.data!.adminPasscodeHash = hashSecret(clean);
    await this.persist();

    const orgs = this.getSavedOrganizations();
    const matched = organizationId
      ? orgs.find(o => o.id === organizationId) || this.getUnifiedOrganization()
      : this.getUnifiedOrganization();

    return {
      success: true,
      message: 'Organization passcode configured successfully.',
      organization: matched
    };
  }

  public verifyAdminPin(pin: string, organizationId?: string): boolean {
    this.ensureInitialized();
    const cleanPin = (pin || '').trim();
    if (!cleanPin) return false;

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      const a = Buffer.from(cleanPin);
      const b = Buffer.from(envPasscode);
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    }

    if (organizationId) {
      const org = (this.data!.organizations || []).find(o => o.id === organizationId);
      if (org?.passwordHash && verifySecret(cleanPin, org.passwordHash)) {
        return true;
      }
    }

    if (this.data?.adminPasscodeHash) {
      return verifySecret(cleanPin, this.data.adminPasscodeHash);
    }

    return false;
  }

  public loginOrganization(identifier: string, passcode: string): {
    success: boolean;
    message: string;
    needsSetup?: boolean;
    organization?: PublicOrganization;
  } {
    this.ensureInitialized();
    const orgs = this.getSavedOrganizations();
    const cleanIdent = (identifier || '').trim().toLowerCase();

    // All-in-one organization login when no specific organization is selected
    const matchedOrg = cleanIdent
      ? orgs.find(
          o =>
            o.id.toLowerCase() === cleanIdent ||
            o.email.toLowerCase() === cleanIdent ||
            o.shortCode.toLowerCase() === cleanIdent ||
            o.name.toLowerCase() === cleanIdent
        )
      : this.getUnifiedOrganization();

    if (!matchedOrg) {
      return {
        success: false,
        message: 'Organization not found. Only pre-saved campus organizations can sign in.'
      };
    }

    if (!this.hasOrganizationPasscodeConfigured(matchedOrg.id)) {
      return {
        success: false,
        needsSetup: true,
        message: 'Initial setup required: please set the organization passcode to claim access.'
      };
    }

    if (!this.verifyAdminPin(passcode, matchedOrg.id)) {
      return {
        success: false,
        message: 'Invalid organization passcode.'
      };
    }

    return {
      success: true,
      message: `Signed in as ${matchedOrg.name}.`,
      organization: matchedOrg
    };
  }
}

export const db = new FileDatabase();
