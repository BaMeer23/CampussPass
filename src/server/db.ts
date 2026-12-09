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
  adminPasscodeHash?: string;
  adminPin?: string; // Legacy field migrated on load to adminPasscodeHash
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
        });
      }

      if (!Array.isArray(this.data.students)) {
        this.data.students = [];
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
    const today = new Date().toISOString().split('T')[0];
    
    // Dates relative to today
    const d = new Date();
    const dMinus2 = new Date(d);
    dMinus2.setDate(d.getDate() - 2);
    const dateMinus2 = dMinus2.toISOString().split('T')[0];

    const dMinus5 = new Date(d);
    dMinus5.setDate(d.getDate() - 5);
    const dateMinus5 = dMinus5.toISOString().split('T')[0];

    const dPlus2 = new Date(d);
    dPlus2.setDate(d.getDate() + 2);
    const datePlus2 = dPlus2.toISOString().split('T')[0];

    const events: CampusEvent[] = [
      {
        id: 'ev-today-summit',
        title: 'College Tech Symposium 2026: AI & Systems',
        description: 'Annual technology symposium exploring edge machine learning, web standards, and campus cloud architectures.',
        department: 'College of Computer Studies',
        venue: 'Grand University Auditorium',
        date: today,
        startTime: '08:30',
        endTime: '12:00',
        joinCode: 'TECH26',
        inWindowActive: true,
        outWindowActive: false,
        requireInBeforeOut: true,
        capacity: 350,
        bannerImage: '/assets/images/campus_tech_summit_1791403755027.jpg',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'ev-today-assembly',
        title: 'Student Council General Assembly',
        description: 'Bi-annual department general assembly, committee reports, and student leadership open forum.',
        department: 'College Student Council',
        venue: 'Student Activity Hall 3',
        date: today,
        startTime: '13:30',
        endTime: '17:00',
        joinCode: 'SCA2026',
        inWindowActive: false,
        outWindowActive: true,
        requireInBeforeOut: false,
        capacity: 200,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'ev-past-cybersec',
        title: 'Cybersecurity & Ethical Hacking Workshop',
        description: 'Hands-on practical security hardening, packet analysis, and secure code audit principles.',
        department: 'Computer Science Dept',
        venue: 'CS Laboratory 401',
        date: dateMinus2,
        startTime: '09:00',
        endTime: '12:00',
        joinCode: 'SEC401',
        inWindowActive: false,
        outWindowActive: false,
        requireInBeforeOut: true,
        capacity: 60,
        createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
      },
      {
        id: 'ev-past-robotics',
        title: 'Robotics Club Autonomous Systems Demo',
        description: 'Showcase of line-following rovers, microcontrollers, and IoT sensor arrays.',
        department: 'Robotics & Automation Society',
        venue: 'Engineering Makerspace',
        date: dateMinus2,
        startTime: '14:00',
        endTime: '16:30',
        joinCode: 'BOTS26',
        inWindowActive: false,
        outWindowActive: false,
        requireInBeforeOut: true,
        capacity: 80,
        createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
      },
      {
        id: 'ev-past-kickoff',
        title: 'Department Welcome & Academic Kickoff',
        description: 'Academic orientations, laboratory rules, club registrations, and faculty mentoring sessions.',
        department: 'College of Computer Studies',
        venue: 'Gymnasium & Multipurpose Court',
        date: dateMinus5,
        startTime: '08:00',
        endTime: '11:30',
        joinCode: 'KICK26',
        inWindowActive: false,
        outWindowActive: false,
        requireInBeforeOut: true,
        capacity: 500,
        createdAt: new Date(Date.now() - 6 * 86400000).toISOString(),
      },
      {
        id: 'ev-future-hackathon',
        title: '48-Hour Campus Hackathon: Build the Future',
        description: 'Flagship inter-collegiate hackathon with industry mentors and cash prizes for best campus solutions.',
        department: 'Innovation & Incubation Hub',
        venue: 'Tech Incubator Commons',
        date: datePlus2,
        startTime: '10:00',
        endTime: '18:00',
        joinCode: 'HACK48',
        inWindowActive: false,
        outWindowActive: false,
        requireInBeforeOut: true,
        capacity: 150,
        createdAt: new Date().toISOString(),
      }
    ];

    const defaultStudent = {
      studentId: '2024-00142',
      name: 'Alex Rivera',
      section: 'BSCS 3-A',
      yearLevel: '3rd Year',
      department: 'College of Computer Studies',
      email: 'alex.rivera@student.univ.edu'
    };

    const peers = [
      { studentId: '2024-00109', name: 'Maya Lin', section: 'BSCS 3-A', yearLevel: '3rd Year', department: 'College of Computer Studies', email: 'maya.lin@student.univ.edu' },
      { studentId: '2024-00215', name: 'Marcus Chen', section: 'BSIT 3-B', yearLevel: '3rd Year', department: 'College of Computer Studies', email: 'marcus.chen@student.univ.edu' },
      { studentId: '2025-00084', name: 'Chloe Santos', section: 'BSCS 2-A', yearLevel: '2nd Year', department: 'College of Computer Studies', email: 'chloe.santos@student.univ.edu' },
      { studentId: '2023-00331', name: 'David Kim', section: 'BSCpE 4-A', yearLevel: '4th Year', department: 'College of Engineering', email: 'david.kim@student.univ.edu' },
      { studentId: '2026-00402', name: 'Sarah Alvarez', section: 'BSIS 1-B', yearLevel: '1st Year', department: 'Information Systems Dept', email: 'sarah.alvarez@student.univ.edu' },
      { studentId: '2024-00188', name: 'Liam O’Connor', section: 'BSIT 3-B', yearLevel: '3rd Year', department: 'College of Computer Studies', email: 'liam.oc@student.univ.edu' },
    ];

    const attendances: AttendanceRecord[] = [
      // Multiple events attended on dateMinus2 by Alex Rivera!
      {
        id: 'att-1',
        eventId: 'ev-past-cybersec',
        eventTitle: 'Cybersecurity & Ethical Hacking Workshop',
        eventDate: dateMinus2,
        eventVenue: 'CS Laboratory 401',
        eventDepartment: 'Computer Science Dept',
        studentId: defaultStudent.studentId,
        name: defaultStudent.name,
        section: defaultStudent.section,
        yearLevel: defaultStudent.yearLevel,
        department: defaultStudent.department,
        email: defaultStudent.email,
        timeIn: `${dateMinus2}T08:52:14.000Z`,
        timeOut: `${dateMinus2}T12:05:40.000Z`,
        inMethod: 'qr',
        outMethod: 'qr',
        status: 'completed',
        remarks: 'Both IN and OUT completed on time.',
        createdAt: `${dateMinus2}T08:52:14.000Z`,
        updatedAt: `${dateMinus2}T12:05:40.000Z`,
      },
      {
        id: 'att-2',
        eventId: 'ev-past-robotics',
        eventTitle: 'Robotics Club Autonomous Systems Demo',
        eventDate: dateMinus2,
        eventVenue: 'Engineering Makerspace',
        eventDepartment: 'Robotics & Automation Society',
        studentId: defaultStudent.studentId,
        name: defaultStudent.name,
        section: defaultStudent.section,
        yearLevel: defaultStudent.yearLevel,
        department: defaultStudent.department,
        email: defaultStudent.email,
        timeIn: `${dateMinus2}T13:58:02.000Z`,
        timeOut: `${dateMinus2}T16:32:19.000Z`,
        inMethod: 'code',
        outMethod: 'qr',
        status: 'completed',
        remarks: 'Active participant in sensor telemetry.',
        createdAt: `${dateMinus2}T13:58:02.000Z`,
        updatedAt: `${dateMinus2}T16:32:19.000Z`,
      },
      // Event on dateMinus5
      {
        id: 'att-3',
        eventId: 'ev-past-kickoff',
        eventTitle: 'Department Welcome & Academic Kickoff',
        eventDate: dateMinus5,
        eventVenue: 'Gymnasium & Multipurpose Court',
        eventDepartment: 'College of Computer Studies',
        studentId: defaultStudent.studentId,
        name: defaultStudent.name,
        section: defaultStudent.section,
        yearLevel: defaultStudent.yearLevel,
        department: defaultStudent.department,
        email: defaultStudent.email,
        timeIn: `${dateMinus5}T07:55:10.000Z`,
        timeOut: `${dateMinus5}T11:35:22.000Z`,
        inMethod: 'qr',
        outMethod: 'qr',
        status: 'completed',
        remarks: 'Attended general session and department breakout.',
        createdAt: `${dateMinus5}T07:55:10.000Z`,
        updatedAt: `${dateMinus5}T11:35:22.000Z`,
      },
      // Event today: Alex has already Checked In for the morning symposium!
      {
        id: 'att-4',
        eventId: 'ev-today-summit',
        eventTitle: 'College Tech Symposium 2026: AI & Systems',
        eventDate: today,
        eventVenue: 'Grand University Auditorium',
        eventDepartment: 'College of Computer Studies',
        studentId: defaultStudent.studentId,
        name: defaultStudent.name,
        section: defaultStudent.section,
        yearLevel: defaultStudent.yearLevel,
        department: defaultStudent.department,
        email: defaultStudent.email,
        timeIn: `${today}T08:28:11.000Z`,
        timeOut: null,
        inMethod: 'qr',
        outMethod: null,
        status: 'present_in',
        remarks: 'Checked in via Entrance Gate 1 QR Scanner.',
        createdAt: `${today}T08:28:11.000Z`,
        updatedAt: `${today}T08:28:11.000Z`,
      }
    ];

    // Add peer attendance for charts & analytics
    let peerCounter = 5;
    for (const peer of peers) {
      attendances.push({
        id: `att-${peerCounter++}`,
        eventId: 'ev-today-summit',
        eventTitle: 'College Tech Symposium 2026: AI & Systems',
        eventDate: today,
        eventVenue: 'Grand University Auditorium',
        eventDepartment: 'College of Computer Studies',
        studentId: peer.studentId,
        name: peer.name,
        section: peer.section,
        yearLevel: peer.yearLevel,
        department: peer.department,
        email: peer.email,
        timeIn: `${today}T08:35:00.000Z`,
        timeOut: null,
        inMethod: 'qr',
        outMethod: null,
        status: 'present_in',
        createdAt: `${today}T08:35:00.000Z`,
        updatedAt: `${today}T08:35:00.000Z`,
      });

      attendances.push({
        id: `att-${peerCounter++}`,
        eventId: 'ev-past-kickoff',
        eventTitle: 'Department Welcome & Academic Kickoff',
        eventDate: dateMinus5,
        eventVenue: 'Gymnasium & Multipurpose Court',
        eventDepartment: 'College of Computer Studies',
        studentId: peer.studentId,
        name: peer.name,
        section: peer.section,
        yearLevel: peer.yearLevel,
        department: peer.department,
        email: peer.email,
        timeIn: `${dateMinus5}T08:02:11.000Z`,
        timeOut: `${dateMinus5}T11:29:45.000Z`,
        inMethod: 'qr',
        outMethod: 'qr',
        status: 'completed',
        createdAt: `${dateMinus5}T08:02:11.000Z`,
        updatedAt: `${dateMinus5}T11:29:45.000Z`,
      });
    }

    const registrations: EventRegistration[] = [
      {
        id: 'reg-1',
        eventId: 'ev-today-summit',
        studentId: defaultStudent.studentId,
        name: defaultStudent.name,
        section: defaultStudent.section,
        yearLevel: defaultStudent.yearLevel,
        department: defaultStudent.department,
        email: defaultStudent.email,
        registeredAt: new Date(Date.now() - 48 * 3600000).toISOString()
      },
      {
        id: 'reg-2',
        eventId: 'ev-future-hackathon',
        studentId: defaultStudent.studentId,
        name: defaultStudent.name,
        section: defaultStudent.section,
        yearLevel: defaultStudent.yearLevel,
        department: defaultStudent.department,
        email: defaultStudent.email,
        registeredAt: new Date(Date.now() - 12 * 3600000).toISOString()
      }
    ];

    return {
      events,
      attendances,
      registrations,
      students: [],
      organizations: getDefaultSavedOrganizations()
    };
  }

  // EVENT METHODS
  private attachEventCapacityStats(event: CampusEvent): CampusEvent {
    const attendances = this.data?.attendances || [];
    const timedIn = attendances.filter(a => a.eventId === event.id && !!a.timeIn).length;
    const totalCap = event.capacity ?? 200;
    return {
      ...event,
      timedInCount: timedIn,
      remainingCapacity: Math.max(0, totalCap - timedIn)
    };
  }

  public async getEvents(): Promise<CampusEvent[]> {
    this.ensureInitialized();
    const events = this.data?.events || [];
    return events.map(e => this.attachEventCapacityStats(e));
  }

  public async getEventById(id: string): Promise<CampusEvent | null> {
    this.ensureInitialized();
    const e = this.data?.events.find(ev => ev.id === id);
    if (!e) return null;
    return this.attachEventCapacityStats(e);
  }

  public async getEventByJoinCode(code: string): Promise<CampusEvent | null> {
    this.ensureInitialized();
    const cleanCode = code.trim().toUpperCase();
    const e = this.data?.events.find(ev => ev.joinCode.toUpperCase() === cleanCode);
    if (!e) return null;
    return this.attachEventCapacityStats(e);
  }

  public async createEvent(eventData: Omit<CampusEvent, 'id' | 'createdAt'>): Promise<CampusEvent> {
    this.ensureInitialized();
    const newEvent: CampusEvent = {
      ...eventData,
      id: `ev-${crypto.randomUUID().slice(0, 8)}`,
      joinCode: sanitize6DigitCode(eventData.joinCode),
      createdAt: new Date().toISOString()
    };
    this.data!.events.unshift(newEvent);
    await this.persist();
    return newEvent;
  }

  public async updateEvent(id: string, updates: Partial<CampusEvent>): Promise<CampusEvent | null> {
    this.ensureInitialized();
    const index = this.data!.events.findIndex(e => e.id === id);
    if (index === -1) return null;

    const current = this.data!.events[index];
    const updated: CampusEvent = {
      ...current,
      ...updates,
      joinCode: updates.joinCode ? sanitize6DigitCode(updates.joinCode) : current.joinCode
    };

    this.data!.events[index] = updated;
    await this.persist();
    return updated;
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
  }): Promise<{ success: boolean; message: string; record?: AttendanceRecord; event?: CampusEvent }> {
    this.ensureInitialized();

    // 1. Resolve Event
    let event: CampusEvent | undefined;
    if (params.eventId) {
      event = this.data!.events.find(e => e.id === params.eventId);
    } else if (params.joinCode) {
      const clean = params.joinCode.trim().toUpperCase();
      event = this.data!.events.find(e => e.joinCode.toUpperCase() === clean);
    }

    if (!event) {
      return { success: false, message: 'Event not found. Please verify the QR code or Join Code.' };
    }

    const cleanStudentId = params.studentId.trim();
    if (!cleanStudentId) {
      return { success: false, message: 'Student ID is required.' };
    }

    // 2. Validate Window Active Status (unless admin manual bypass)
    const isManual = params.method === 'admin_manual';
    if (!isManual) {
      if (params.phase === 'IN' && !event.inWindowActive) {
        return {
          success: false,
          message: `Time-In window for "${event.title}" is currently CLOSED by the organizer.`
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
    const cleanName = params.name.trim() || 'Student';
    const cleanSection = params.section.trim() || 'Unassigned';
    const cleanYear = params.yearLevel.trim() || '1st Year';
    const cleanDept = params.department?.trim() || event.department;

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
    const exists = this.data!.registrations.some(
      r => r.eventId === params.eventId && r.studentId.toLowerCase() === params.studentId.toLowerCase()
    );
    if (exists) {
      return { success: false, message: 'You are already registered for this event.' };
    }
    this.data!.registrations.push(params);
    await this.persist();
    return { success: true, message: 'Successfully pre-registered for event!' };
  }

  public async getRegistrationsForEvent(eventId: string): Promise<EventRegistration[]> {
    this.ensureInitialized();
    return this.data!.registrations.filter(r => r.eventId === eventId);
  }

  // ANALYTICS CALCULATION
  public async getAnalytics(): Promise<AnalyticsSummary> {
    this.ensureInitialized();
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

    if (!cleanId || !cleanName || !params.section.trim() || !params.yearLevel.trim() || !cleanEmail || !params.password) {
      return { success: false, message: 'All student registration fields are required.' };
    }
    if (params.password.length < 6) {
      return { success: false, message: 'Password must be at least 6 characters long.' };
    }

    const students = this.data!.students || [];
    const existing = students.find(
      s => s.studentId.toLowerCase() === cleanId.toLowerCase() || s.email.toLowerCase() === cleanEmail
    );
    if (existing) {
      return {
        success: false,
        message: 'A student account with that Student ID or Email already exists. Please sign in instead.'
      };
    }

    const newStudent: StudentAccount = {
      id: `stu-${crypto.randomUUID().slice(0, 8)}`,
      studentId: cleanId,
      name: cleanName,
      section: params.section.trim(),
      yearLevel: params.yearLevel.trim(),
      department: params.department.trim() || 'College of Computer Studies',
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
      message: 'Student account registered successfully!',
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
      return { success: false, message: 'Student ID / Email and password are required.' };
    }

    const students = this.data!.students || [];
    const account = students.find(
      s => s.studentId.toLowerCase() === cleanIdent || s.email.toLowerCase() === cleanIdent
    );

    if (!account || !verifySecret(password, account.passwordHash)) {
      return { success: false, message: 'Invalid Student ID / Email or password.' };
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
    const updated: StudentAccount = {
      ...current,
      name: updates.name !== undefined ? updates.name.trim() || current.name : current.name,
      section: updates.section !== undefined ? updates.section.trim() || current.section : current.section,
      yearLevel: updates.yearLevel !== undefined ? updates.yearLevel.trim() || current.yearLevel : current.yearLevel,
      department: updates.department !== undefined ? updates.department.trim() || current.department : current.department,
      email: updates.email !== undefined ? updates.email.trim().toLowerCase() || current.email : current.email
    };

    students[idx] = updated;
    await this.persist();
    const { passwordHash: _ignored, id: _id, createdAt: _created, ...profile } = updated;
    return { success: true, student: profile };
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
      ? orgs.find(o => o.id === organizationId) || orgs[0]
      : orgs[0];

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

    const matchedOrg = orgs.find(
      o =>
        o.id.toLowerCase() === cleanIdent ||
        o.email.toLowerCase() === cleanIdent ||
        o.shortCode.toLowerCase() === cleanIdent ||
        o.name.toLowerCase() === cleanIdent
    );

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
