import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import crypto from 'crypto';
import QRCode from 'qrcode';
import { db, isEventEligibleForStudent } from './src/server/db.js';
import { EventPhase, CheckInPayload, AuthRole } from './src/types.js';

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Ephemeral in-memory fallback signing key if SESSION_SECRET is not set
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const revokedTokens = new Set<string>();

interface SessionPayload {
  jti: string;
  role: AuthRole;
  studentId?: string;
  organizationId?: string;
  organizationName?: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authSession?: SessionPayload;
}

function signSessionToken(payload: Omit<SessionPayload, 'jti' | 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    jti: crypto.randomUUID(),
    exp: Date.now() + 24 * 60 * 60 * 1000 // 24 hours
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token?: string): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionPayload;
    if (!parsed || !parsed.exp || parsed.exp < Date.now()) return null;
    if (revokedTokens.has(parsed.jti)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return undefined;
}

function requireAuth(allowedRoles?: AuthRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    const session = verifySessionToken(token);
    if (!session) {
      return res.status(401).json({ success: false, message: 'Authentication required. Please sign in.' });
    }
    if (allowedRoles && !allowedRoles.includes(session.role)) {
      return res.status(403).json({ success: false, message: 'Access denied for this role.' });
    }
    req.authSession = session;
    next();
  };
}

// ----------------------------------------------------
// AUTHENTICATION ROUTES
// ----------------------------------------------------

// Saved Organizations list (public metadata only, never passcodes)
app.get('/api/auth/organizations', (_req: Request, res: Response) => {
  try {
    const organizations = db.getSavedOrganizations();
    const needsSetup = !db.hasOrganizationPasscodeConfigured();
    res.json({ success: true, organizations, needsSetup });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin-managed Sections (public read for registration/profile/events; admin-only write)
app.get('/api/sections', (_req: Request, res: Response) => {
  try {
    res.json({ success: true, sections: db.getSections() });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/sections', requireAuth(['organization']), async (req: Request, res: Response) => {
  try {
    const result = await db.addSection(req.body?.section || '');
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.status(201).json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/sections/:section', requireAuth(['organization']), async (req: Request, res: Response) => {
  try {
    const sectionName = decodeURIComponent(req.params.section || '');
    const result = await db.removeSection(sectionName);
    if (!result.success) {
      return res.status(404).json(result);
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Student Registration (Students ONLY)
app.post('/api/auth/student/register', async (req: Request, res: Response) => {
  try {
    const { studentId, name, section, yearLevel, department, email, password } = req.body;
    const result = await db.registerStudentAccount({
      studentId: studentId || '',
      name: name || '',
      section: section || '',
      yearLevel: yearLevel || '1st Year',
      department: department || 'College of Computer Studies',
      email: email || '',
      password: password || ''
    });

    if (!result.success || !result.student) {
      return res.status(400).json(result);
    }

    const token = signSessionToken({
      role: 'student',
      studentId: result.student.studentId
    });

    res.status(201).json({
      success: true,
      message: result.message,
      token,
      role: 'student',
      student: result.student
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Student Sign In
app.post('/api/auth/student/login', async (req: Request, res: Response) => {
  try {
    const { identifier, password } = req.body;
    const result = await db.loginStudentAccount(identifier || '', password || '');
    if (!result.success || !result.student) {
      return res.status(401).json(result);
    }

    const token = signSessionToken({
      role: 'student',
      studentId: result.student.studentId
    });

    res.json({
      success: true,
      message: result.message,
      token,
      role: 'student',
      student: result.student
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Organization Login ONLY (uses pre-saved organization accounts)
app.post('/api/auth/organization/login', (req: Request, res: Response) => {
  try {
    const { organizationId, identifier, passcode } = req.body;
    const target = organizationId || identifier || '';
    const result = db.loginOrganization(target, passcode || '');
    if (!result.success || !result.organization) {
      return res.status(result.needsSetup ? 428 : 401).json(result);
    }

    const token = signSessionToken({
      role: 'organization',
      organizationId: result.organization.id,
      organizationName: result.organization.name
    });

    res.json({
      success: true,
      message: result.message,
      token,
      role: 'organization',
      organization: result.organization
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// First-run Organization Passcode Setup (only when no env passcode or saved hash exists yet)
app.post('/api/auth/organization/setup-passcode', async (req: Request, res: Response) => {
  try {
    const { organizationId, passcode } = req.body;
    const result = await db.claimOrganizationPasscode(passcode || '', organizationId);
    if (!result.success || !result.organization) {
      return res.status(400).json(result);
    }

    const token = signSessionToken({
      role: 'organization',
      organizationId: result.organization.id,
      organizationName: result.organization.name
    });

    res.json({
      success: true,
      message: result.message,
      token,
      role: 'organization',
      organization: result.organization
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Get Authenticated Student Profile
app.get('/api/auth/student/me', requireAuth(['student']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const studentId = req.authSession?.studentId;
    if (!studentId) {
      return res.status(401).json({ success: false, message: 'Student session required.' });
    }
    const profile = await db.getStudentProfileById(studentId);
    if (!profile) {
      return res.status(404).json({ success: false, message: 'Student account not found.' });
    }
    res.json({ success: true, student: profile });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Update Authenticated Student Profile (Section & Year Level remain locked)
app.put('/api/auth/student/profile', requireAuth(['student']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const studentId = req.authSession?.studentId;
    if (!studentId) {
      return res.status(401).json({ success: false, message: 'Student session required.' });
    }
    const result = await db.updateStudentProfile(studentId, req.body);
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Self-Update Student Section & Year Level (Only unlocked when admin triggered an update prompt)
app.post('/api/auth/student/update-section-year', requireAuth(['student']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const studentId = req.authSession?.studentId;
    if (!studentId) {
      return res.status(401).json({ success: false, message: 'Student session required.' });
    }
    const result = await db.selfUpdateStudentSectionYear(studentId, {
      section: req.body?.section || '',
      yearLevel: req.body?.yearLevel || ''
    });
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin Student Section & Year Update Prompt Controls
app.get('/api/admin/section-update-status', requireAuth(['organization']), (_req: Request, res: Response) => {
  try {
    const stats = db.getStudentUpdateStats();
    res.json({ success: true, ...stats });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/admin/request-section-update', requireAuth(['organization']), async (_req: Request, res: Response) => {
  try {
    const result = await db.requestStudentSectionYearUpdate();
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Logout
app.post('/api/auth/logout', (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  const session = verifySessionToken(token);
  if (session) {
    revokedTokens.add(session.jti);
  }
  res.json({ success: true });
});

// ----------------------------------------------------
// API ROUTES
// ----------------------------------------------------

function getClientLocalScheduleHeaders(req: Request): { localDate?: string; localTime?: string } {
  const localDateRaw = req.header('x-client-local-date');
  const localTimeRaw = req.header('x-client-local-time');
  const localDate = localDateRaw && /^\d{4}-\d{2}-\d{2}$/.test(localDateRaw.trim()) ? localDateRaw.trim() : undefined;
  const localTime = localTimeRaw && /^\d{2}:\d{2}$/.test(localTimeRaw.trim()) ? localTimeRaw.trim() : undefined;
  return { localDate, localTime };
}

const YEAR_DIGIT_MAP: Record<string, string> = {
  '1': '1st Year',
  '2': '2nd Year',
  '3': '3rd Year',
  '4': '4th Year'
};

function validateEventYearSectionMatch(
  yearLevelsRaw?: string,
  sectionsRaw?: string
): string | null {
  const yearStr = (yearLevelsRaw || '').trim();
  const secStr = (sectionsRaw || '').trim();
  if (!yearStr) {
    return 'Please select at least 1 year level or All Year Levels first.';
  }
  if (!secStr) {
    return 'Please select at least 1 matching section or All Sections.';
  }
  const isAllYears =
    yearStr.toLowerCase() === 'all' || yearStr.toLowerCase() === 'all year levels';
  const isAllSections =
    secStr.toLowerCase() === 'all' || secStr.toLowerCase() === 'all sections';

  if (isAllSections) {
    return null;
  }

  const selectedYears = isAllYears
    ? ['1st Year', '2nd Year', '3rd Year', '4th Year']
    : Array.from(new Set(yearStr.split(',').map(y => y.trim()).filter(Boolean)));
  const selectedSections = Array.from(
    new Set(secStr.split(',').map(s => s.trim()).filter(Boolean))
  );
  const selectedYearSet = new Set(selectedYears.map(y => y.toLowerCase()));
  const matchedYearSet = new Set<string>();

  for (const sec of selectedSections) {
    const match = sec.match(/^[A-Za-z]{2,12}\s+([1-4])-[A-Za-z0-9]{1,4}$/);
    const secYear = match ? YEAR_DIGIT_MAP[match[1]] : null;
    if (!secYear || !selectedYearSet.has(secYear.toLowerCase())) {
      return `Section "${sec}" does not match the selected Year Level (${selectedYears.join(', ')}).`;
    }
    matchedYearSet.add(secYear.toLowerCase());
  }

  const missingYears = selectedYears.filter(y => !matchedYearSet.has(y.toLowerCase()));
  if (missingYears.length > 0) {
    return `Exact match required: ${missingYears.join(', ')} has no matching section selected.`;
  }
  return null;
}

// 1. Events list & detail (Authenticated Students & Organizations)
app.get('/api/events', requireAuth(['student', 'organization']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { localDate, localTime } = getClientLocalScheduleHeaders(req);
    const events = await db.getEvents(localDate, localTime);
    const isStudent = req.authSession?.role === 'student';
    if (isStudent && req.authSession?.studentId) {
      const studentProfile = await db.getStudentProfileById(req.authSession.studentId);
      const studentRegs = await db.getStudentRegistrations(req.authSession.studentId);
      const studentAttendances = await db.getStudentAttendance(req.authSession.studentId);
      const registeredEventIds = new Set(studentRegs.map(r => r.eventId));
      const timedInEventIds = new Set(
        studentAttendances.filter(a => Boolean(a.timeIn)).map(a => a.eventId)
      );
      const eligibleEvents = studentProfile
        ? events.filter(ev => isEventEligibleForStudent(ev, studentProfile))
        : events;
      const sanitized = eligibleEvents.map(ev => {
        const hasTimedIn = timedInEventIds.has(ev.id);
        return {
          ...ev,
          joinCode: '',
          timeOutCode: '',
          showJoinCodeToStudents: false,
          hasTimedIn,
          isRegistered: registeredEventIds.has(ev.id) || hasTimedIn
        };
      });
      return res.json({ success: true, events: sanitized });
    }
    res.json({ success: true, events });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/events/:id', requireAuth(['student', 'organization']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { localDate, localTime } = getClientLocalScheduleHeaders(req);
    const event = await db.getEventById(req.params.id, localDate, localTime);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }
    const isStudent = req.authSession?.role === 'student';
    let isRegistered = false;
    let hasTimedIn = false;
    if (isStudent && req.authSession?.studentId) {
      const studentProfile = await db.getStudentProfileById(req.authSession.studentId);
      if (studentProfile && !isEventEligibleForStudent(event, studentProfile)) {
        return res.status(403).json({
          success: false,
          message: 'This event is restricted to another year level or section.'
        });
      }
      const studentRegs = await db.getStudentRegistrations(req.authSession.studentId);
      const studentAttendances = await db.getStudentAttendance(req.authSession.studentId);
      hasTimedIn = studentAttendances.some(a => a.eventId === event.id && Boolean(a.timeIn));
      isRegistered = studentRegs.some(r => r.eventId === event.id) || hasTimedIn;
    }
    const attendees = await db.getEventAttendance(event.id);
    const sanitizedEvent = isStudent
      ? {
          ...event,
          joinCode: '',
          timeOutCode: '',
          showJoinCodeToStudents: false,
          hasTimedIn,
          isRegistered
        }
      : event;
    res.json({
      success: true,
      event: sanitizedEvent,
      stats: {
        totalAttendees: attendees.length,
        inCount: attendees.filter(a => !!a.timeIn).length,
        outCount: attendees.filter(a => !!a.timeOut).length,
        completedCount: attendees.filter(a => a.status === 'completed' || (!!a.timeIn && !!a.timeOut)).length
      }
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. Admin Event Management (Organization Role Only)
app.post('/api/events', requireAuth(['organization']), async (req: Request, res: Response) => {
  try {
    const {
      title,
      description,
      department,
      targetYearLevels,
      targetSections,
      venue,
      date,
      startTime,
      endTime,
      joinCode,
      timeOutCode,
      capacity,
      requireInBeforeOut
    } = req.body;
    if (!title || !date || !startTime || !endTime) {
      return res.status(400).json({ success: false, message: 'Title, date, and times are required.' });
    }
    if (typeof department === 'string' && !department.trim()) {
      return res.status(400).json({ success: false, message: 'Please select at least 1 department or All Departments.' });
    }
    if (typeof targetYearLevels === 'string' && !targetYearLevels.trim()) {
      return res.status(400).json({ success: false, message: 'Please select at least 1 year level or All Year Levels.' });
    }
    if (typeof targetSections === 'string' && !targetSections.trim()) {
      return res.status(400).json({ success: false, message: 'Please select at least 1 section or All Sections.' });
    }
    const cleanInCode = String(joinCode || '').trim();
    const cleanOutCode = String(timeOutCode || '').trim();
    if (!/^\d{6}$/.test(cleanInCode)) {
      return res.status(400).json({ success: false, message: 'Time-In Code must be a 6-digit number.' });
    }
    if (!/^\d{6}$/.test(cleanOutCode)) {
      return res.status(400).json({ success: false, message: 'Time-Out Code must be a 6-digit number.' });
    }
    if (cleanInCode === cleanOutCode) {
      return res.status(400).json({ success: false, message: 'Time-In Code and Time-Out Code must be different.' });
    }

    const yearSectionError = validateEventYearSectionMatch(
      targetYearLevels || 'All Year Levels',
      targetSections || 'All Sections'
    );
    if (yearSectionError) {
      return res.status(400).json({ success: false, message: yearSectionError });
    }

    const { localDate, localTime } = getClientLocalScheduleHeaders(req);
    const newEvent = await db.createEvent(
      {
        title: title.trim(),
        description: (description || '').trim(),
        department: (department || 'General Academic').trim(),
        targetYearLevels: (targetYearLevels || 'All Year Levels').trim(),
        targetSections: (targetSections || 'All Sections').trim(),
        venue: (venue || 'Campus Auditorium').trim(),
        date,
        startTime,
        endTime,
        joinCode: cleanInCode,
        timeOutCode: cleanOutCode,
        showJoinCodeToStudents: false,
        inWindowActive: false,
        outWindowActive: false,
        requireInBeforeOut: requireInBeforeOut !== false,
        capacity: capacity ? parseInt(capacity, 10) : 250,
      },
      localDate,
      localTime
    );

    res.status(201).json({ success: true, event: newEvent });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put('/api/events/:id', requireAuth(['organization']), async (req: Request, res: Response) => {
  try {
    const { department, targetYearLevels, targetSections, joinCode, timeOutCode } = req.body;
    if (typeof department === 'string' && !department.trim()) {
      return res.status(400).json({ success: false, message: 'Please select at least 1 department or All Departments.' });
    }
    if (typeof targetYearLevels === 'string' && !targetYearLevels.trim()) {
      return res.status(400).json({ success: false, message: 'Please select at least 1 year level or All Year Levels.' });
    }
    if (typeof targetSections === 'string' && !targetSections.trim()) {
      return res.status(400).json({ success: false, message: 'Please select at least 1 section or All Sections.' });
    }
    const existing = await db.getEventById(req.params.id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    if (joinCode !== undefined || timeOutCode !== undefined) {
      const nextIn = String(joinCode ?? existing.joinCode).trim();
      const nextOut = String(timeOutCode ?? existing.timeOutCode ?? '').trim();
      if (!/^\d{6}$/.test(nextIn)) {
        return res.status(400).json({ success: false, message: 'Time-In Code must be a 6-digit number.' });
      }
      if (!/^\d{6}$/.test(nextOut)) {
        return res.status(400).json({ success: false, message: 'Time-Out Code must be a 6-digit number.' });
      }
      if (nextIn === nextOut) {
        return res.status(400).json({ success: false, message: 'Time-In Code and Time-Out Code must be different.' });
      }
    }

    if (targetYearLevels !== undefined || targetSections !== undefined) {
      const yearSectionError = validateEventYearSectionMatch(
        targetYearLevels ?? existing.targetYearLevels,
        targetSections ?? existing.targetSections
      );
      if (yearSectionError) {
        return res.status(400).json({ success: false, message: yearSectionError });
      }
    }

    const { localDate, localTime } = getClientLocalScheduleHeaders(req);
    const updated = await db.updateEvent(req.params.id, req.body, localDate, localTime);
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }
    res.json({ success: true, event: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/events/:id', requireAuth(['organization']), async (req: Request, res: Response) => {
  try {
    const deleted = await db.deleteEvent(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }
    res.json({ success: true, message: 'Event deleted successfully.' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. Admin Phase Window Toggles (IN / OUT)
app.patch('/api/events/:id/phase', requireAuth(['organization']), async (req: Request, res: Response) => {
  try {
    const { phase, active } = req.body as { phase: EventPhase; active: boolean };
    if (!phase || !['IN', 'OUT'].includes(phase)) {
      return res.status(400).json({ success: false, message: 'Invalid phase. Must be IN or OUT.' });
    }
    const updated = await db.toggleEventPhase(req.params.id, phase, Boolean(active));
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }
    res.json({
      success: true,
      event: updated,
      message: `${phase === 'IN' ? 'Time-In' : 'Time-Out'} window is now ${active ? 'OPEN' : 'CLOSED'}.`
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4. QR Code Generator (Organization Only)
app.get('/api/events/:id/qr', requireAuth(['organization']), async (req: Request, res: Response) => {
  try {
    const event = await db.getEventById(req.params.id);
    if (!event) {
      return res.status(404).json({ success: false, message: 'Event not found' });
    }

    const phase: EventPhase = req.query.phase === 'OUT' ? 'OUT' : 'IN';
    const phaseCode = phase === 'OUT' ? (event.timeOutCode || event.joinCode) : event.joinCode;
    // Structured QR payload that our scanner can decode instantly
    const payload = JSON.stringify({
      app: 'CAMPUS_PASS',
      version: '1.0',
      eventId: event.id,
      joinCode: phaseCode,
      phase,
      title: event.title,
      timestamp: Date.now()
    });

    const qrDataUrl = await QRCode.toDataURL(payload, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 480,
      color: {
        dark: phase === 'IN' ? '#0F172A' : '#1E1B4B',
        light: '#FFFFFF'
      }
    });

    res.json({
      success: true,
      phase,
      qrDataUrl,
      eventTitle: event.title,
      joinCode: phaseCode
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 5. Dual-Phase Check-In Endpoint (With strict duplicate prevention & ownership check)
app.post('/api/check-in', requireAuth(['student', 'organization']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const body = req.body as CheckInPayload;

    if (!body.phase || !['IN', 'OUT'].includes(body.phase)) {
      return res.status(400).json({ success: false, message: 'Invalid check-in phase. Must be IN or OUT.' });
    }

    if (!body.studentId || !body.studentId.trim()) {
      return res.status(400).json({ success: false, message: 'Student ID is required.' });
    }

    if (
      req.authSession?.role === 'student' &&
      req.authSession.studentId?.toLowerCase() !== body.studentId.trim().toLowerCase()
    ) {
      return res.status(403).json({ success: false, message: 'You can only record check-ins for your own Student ID.' });
    }

    if (!body.name || !body.name.trim()) {
      return res.status(400).json({ success: false, message: 'Student Name is required.' });
    }

    if (!body.section || !body.section.trim()) {
      return res.status(400).json({ success: false, message: 'Section is required.' });
    }

    if (!body.yearLevel || !body.yearLevel.trim()) {
      return res.status(400).json({ success: false, message: 'Year Level is required.' });
    }

    if (!body.eventId && !body.joinCode) {
      return res.status(400).json({ success: false, message: 'Either Event ID or Join Code must be provided.' });
    }

    const { localDate, localTime } = getClientLocalScheduleHeaders(req);
    const result = await db.recordCheckIn({
      eventId: body.eventId,
      joinCode: body.joinCode,
      phase: body.phase,
      studentId: body.studentId,
      name: body.name,
      section: body.section,
      yearLevel: body.yearLevel,
      department: body.department,
      email: body.email,
      method: body.method || 'code',
      localDate,
      localTime
    });

    const isStudentRole = req.authSession?.role === 'student';
    const sanitizedEvent = result.event
      ? isStudentRole
        ? {
            ...result.event,
            joinCode: '',
            timeOutCode: '',
            showJoinCodeToStudents: false
          }
        : result.event
      : undefined;

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: result.message,
        record: result.record,
        event: sanitizedEvent
      });
    }

    res.json({
      success: true,
      message: result.message,
      record: result.record,
      event: sanitizedEvent,
      phase: body.phase,
      timestamp: new Date().toISOString()
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 6. Student Attendance History (Ownership checked for students)
app.get('/api/attendance/student/:studentId', requireAuth(['student', 'organization']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const studentId = req.params.studentId;
    if (!studentId) {
      return res.status(400).json({ success: false, message: 'Student ID parameter required' });
    }
    if (
      req.authSession?.role === 'student' &&
      req.authSession.studentId?.toLowerCase() !== studentId.trim().toLowerCase()
    ) {
      return res.status(403).json({ success: false, message: 'Access denied to another student\'s attendance logs.' });
    }
    const history = await db.getStudentAttendance(studentId);
    res.json({ success: true, history, count: history.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 7. Event Attendance Logs (Organization Only)
app.get('/api/attendance/all', requireAuth(['organization']), async (_req: Request, res: Response) => {
  try {
    const attendances = await db.getAllAttendances();
    res.json({ success: true, attendances, count: attendances.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/attendance/event/:eventId', requireAuth(['organization']), async (req: Request, res: Response) => {
  try {
    const eventId = req.params.eventId;
    const attendees = await db.getEventAttendance(eventId);
    res.json({ success: true, attendees, count: attendees.length });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 8. Admin Manual Check-In / Action (Organization Only)
app.post('/api/admin/manual-check', requireAuth(['organization']), async (req: Request, res: Response) => {
  try {
    const { eventId, studentId, action, name, section, yearLevel, department } = req.body;
    if (!eventId || !studentId || !action) {
      return res.status(400).json({ success: false, message: 'Event ID, Student ID, and action are required.' });
    }

    const result = await db.adminManualUpdateAttendance({
      eventId,
      studentId,
      action,
      name,
      section,
      yearLevel,
      department
    });

    res.json({ ...result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 9. Pre-Registration
app.post('/api/register', requireAuth(['student', 'organization']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { eventId, studentId, name, section, yearLevel, department, email } = req.body;
    if (!eventId || !studentId || !name) {
      return res.status(400).json({ success: false, message: 'Event ID, Student ID, and Name are required.' });
    }

    if (
      req.authSession?.role === 'student' &&
      req.authSession.studentId?.toLowerCase() !== String(studentId).trim().toLowerCase()
    ) {
      return res.status(403).json({ success: false, message: 'You can only register yourself for events.' });
    }

    const result = await db.registerForEvent({
      id: `reg-${Date.now()}`,
      eventId,
      studentId,
      name,
      section: section || 'Unassigned',
      yearLevel: yearLevel || '1st Year',
      department: department || 'General',
      email: email || '',
      registeredAt: new Date().toISOString()
    });

    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 9b. Fetch Student Pre-Registrations (Student Owner or Organization)
app.get('/api/registrations/student/:studentId', requireAuth(['student', 'organization']), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const targetId = req.params.studentId;
    if (
      req.authSession?.role === 'student' &&
      req.authSession.studentId?.toLowerCase() !== targetId.trim().toLowerCase()
    ) {
      return res.status(403).json({ success: false, message: 'You can only view your own registrations.' });
    }
    const registrations = await db.getStudentRegistrations(targetId);
    res.json({ success: true, registrations });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 10. Real-time Dashboard Analytics (Organization Only)
app.get('/api/analytics', requireAuth(['organization']), async (req: Request, res: Response) => {
  try {
    const { localDate, localTime } = getClientLocalScheduleHeaders(req);
    const analytics = await db.getAnalytics(localDate, localTime);
    res.json({ success: true, analytics });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 11. Export Event Attendance to CSV (Organization Only)
app.get('/api/export/event/:eventId', requireAuth(['organization']), async (req: Request, res: Response) => {
  try {
    const event = await db.getEventById(req.params.id || req.params.eventId);
    if (!event) {
      return res.status(404).send('Event not found');
    }
    const attendees = await db.getEventAttendance(event.id);

    // CSV format with UTF-8 BOM
    const headers = [
      'Student ID',
      'Full Name',
      'Section',
      'Year Level',
      'Department',
      'Email',
      'Time In',
      'In Method',
      'Time Out',
      'Out Method',
      'Status',
      'Remarks'
    ];

    const rows = attendees.map(a => [
      `"${a.studentId.replace(/"/g, '""')}"`,
      `"${a.name.replace(/"/g, '""')}"`,
      `"${(a.section || '').replace(/"/g, '""')}"`,
      `"${(a.yearLevel || '').replace(/"/g, '""')}"`,
      `"${(a.department || '').replace(/"/g, '""')}"`,
      `"${(a.email || '').replace(/"/g, '""')}"`,
      a.timeIn ? `"${new Date(a.timeIn).toLocaleString()}"` : '""',
      `"${a.inMethod || ''}"`,
      a.timeOut ? `"${new Date(a.timeOut).toLocaleString()}"` : '""',
      `"${a.outMethod || ''}"`,
      `"${a.status}"`,
      `"${(a.remarks || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');

    const filename = `attendance_${event.title.replace(/[^a-zA-Z0-9]/g, '_')}_${event.date}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csvContent);
  } catch (err: any) {
    res.status(500).send(`Export failed: ${err.message}`);
  }
});

// 12. Admin Authentication (Legacy/Switch-Role PIN login returning Bearer token)
app.post('/api/admin/login', (req: Request, res: Response) => {
  const { pin, organizationId } = req.body;
  if (db.verifyAdminPin(pin, organizationId)) {
    const orgs = db.getSavedOrganizations();
    const matched = organizationId ? orgs.find(o => o.id === organizationId) || db.getUnifiedOrganization() : db.getUnifiedOrganization();
    const token = signSessionToken({
      role: 'organization',
      organizationId: matched?.id,
      organizationName: matched?.name
    });
    return res.json({ success: true, token, organization: matched });
  }
  return res.status(401).json({ success: false, message: 'Invalid organization passcode.' });
});

// ----------------------------------------------------
// VITE DEV SERVER / STATIC ASSETS INTEGRATION
// ----------------------------------------------------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CampusPass server running on http://localhost:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
