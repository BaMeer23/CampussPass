import React, { useState, useEffect } from 'react';
import {
  GraduationCap,
  Building2,
  UserPlus,
  LogIn,
  Lock,
  Mail,
  IdCard,
  ShieldCheck,
  ArrowRight,
  AlertCircle,
  KeyRound,
  Sun,
  Moon
} from 'lucide-react';
import { AuthRole, PublicOrganization, StudentProfile } from '../types.js';
import { CAMPUS_DEPARTMENTS } from './DepartmentSelector.js';
import { CAMPUS_YEAR_LEVELS, getYearLevelFromSection } from './AudienceSelectors.js';

export interface AuthSuccessPayload {
  token: string;
  role: AuthRole;
  student?: StudentProfile;
  organization?: PublicOrganization;
}

interface AuthScreenProps {
  onAuthenticated: (payload: AuthSuccessPayload) => void;
  initialRole?: AuthRole;
  isDark: boolean;
  onToggleTheme: () => void;
}

const STUDENT_ID_REGEX = /^\d{4}-\d{5}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validateStudentIdFormat(raw: string): string | undefined {
  const val = raw.trim();
  if (!val) {
    return 'Please enter your Student ID number.';
  }
  if (/[a-zA-Z]/.test(val)) {
    return 'Letters are not allowed. Use numbers only in the format YYYY-NNNNN (e.g., 2026-00142).';
  }
  if (!STUDENT_ID_REGEX.test(val)) {
    return 'Invalid Student ID format. Use 4 digits, a hyphen, and 5 digits (e.g., 2026-00142).';
  }
  return undefined;
}

function validateEmailFormat(raw: string): string | undefined {
  const val = raw.trim();
  if (!val) {
    return 'Please enter your institutional email address.';
  }
  if (!EMAIL_REGEX.test(val)) {
    return 'Invalid email format. Please enter a valid email address (e.g., name@student.univ.edu).';
  }
  return undefined;
}

function validateLoginIdentifier(raw: string): string | undefined {
  const val = raw.trim();
  if (!val) {
    return 'Please enter your Student ID or institutional email address.';
  }
  if (val.includes('@')) {
    if (!EMAIL_REGEX.test(val)) {
      return 'Invalid email format. Please enter a valid email address (e.g., name@student.univ.edu).';
    }
    return undefined;
  }
  if (!STUDENT_ID_REGEX.test(val)) {
    if (/[a-zA-Z]/.test(val)) {
      return 'Invalid format. Enter a Student ID like 2026-00142 (numbers only) or a valid email address.';
    }
    return 'Invalid Student ID format. Use YYYY-NNNNN (e.g., 2026-00142) or enter your email address.';
  }
  return undefined;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onAuthenticated,
  initialRole = 'student',
  isDark,
  onToggleTheme
}) => {
  const [roleTab, setRoleTab] = useState<AuthRole>(initialRole);
  const [studentMode, setStudentMode] = useState<'login' | 'register'>('login');

  // Student Sign-In form
  const [studentIdentifier, setStudentIdentifier] = useState('');
  const [studentLoginPassword, setStudentLoginPassword] = useState('');
  const [loginErrors, setLoginErrors] = useState<{ identifier?: string; password?: string }>({});

  // Student Registration form
  const [regForm, setRegForm] = useState({
    studentId: '',
    name: '',
    section: '',
    yearLevel: '',
    department: CAMPUS_DEPARTMENTS[0],
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [adminSections, setAdminSections] = useState<string[]>([]);
  const [loadingSections, setLoadingSections] = useState(true);
  const [regErrors, setRegErrors] = useState<Partial<Record<keyof typeof regForm, string>>>({});

  // Organization Login-Only state (All-in-one unified login)
  const [orgPasscode, setOrgPasscode] = useState('');
  const [orgConfirmPasscode, setOrgConfirmPasscode] = useState('');
  const [needsOrgSetup, setNeedsOrgSetup] = useState(false);
  const [orgErrors, setOrgErrors] = useState<{ passcode?: string; confirmPasscode?: string }>({});

  // Submission & Feedback state
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setRoleTab(initialRole);
  }, [initialRole]);

  const loadAdminSections = async () => {
    setLoadingSections(true);
    try {
      const res = await fetch('/api/sections');
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.sections)) {
        setAdminSections(data.sections);
      }
    } catch {
      // ignore network error until user interacts
    } finally {
      setLoadingSections(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/auth/organizations')
      .then(res => res.json())
      .then(data => {
        if (!active) return;
        if (data.success) {
          setNeedsOrgSetup(Boolean(data.needsSetup));
        }
      })
      .catch(() => {
        // ignore network error until user interacts
      });

    loadAdminSections();

    return () => {
      active = false;
    };
  }, []);

  const switchRole = (nextRole: AuthRole) => {
    setRoleTab(nextRole);
    setErrorMsg(null);
    setLoginErrors({});
    setRegErrors({});
    setOrgErrors({});
  };

  const switchStudentMode = (nextMode: 'login' | 'register') => {
    setStudentMode(nextMode);
    setErrorMsg(null);
    setLoginErrors({});
    setRegErrors({});
    if (nextMode === 'register') {
      loadAdminSections();
    }
  };

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const nextErrors: { identifier?: string; password?: string } = {};
    const identErr = validateLoginIdentifier(studentIdentifier);
    if (identErr) nextErrors.identifier = identErr;
    if (!studentLoginPassword) {
      nextErrors.password = 'Please enter your password.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setLoginErrors(nextErrors);
      setErrorMsg('Please fill out all required fields in the correct format.');
      return;
    }

    setLoginErrors({});
    setSubmitting(true);

    try {
      const res = await fetch('/api/auth/student/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: studentIdentifier.trim(),
          password: studentLoginPassword
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.token) {
        setErrorMsg(
          data.message || 'Incorrect Student ID, email address, or password. Please try again.'
        );
        return;
      }

      onAuthenticated({
        token: data.token,
        role: 'student',
        student: data.student
      });
    } catch {
      setErrorMsg('Unable to connect to the server while signing in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStudentRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const nextErrors: Partial<Record<keyof typeof regForm, string>> = {};
    const idErr = validateStudentIdFormat(regForm.studentId);
    if (idErr) nextErrors.studentId = idErr;

    const cleanName = regForm.name.trim();
    if (!cleanName) {
      nextErrors.name = 'Please enter your full name.';
    } else if (cleanName.length < 2) {
      nextErrors.name = 'Full name must be at least 2 characters long.';
    }

    const cleanSection = regForm.section.trim();
    const matchedAdminSection = adminSections.find(
      s => s.toLowerCase() === cleanSection.toLowerCase()
    );
    if (adminSections.length === 0) {
      nextErrors.section = 'No sections have been created by the administrator yet. Please ask your admin to add at least one section.';
    } else if (!cleanSection || !matchedAdminSection) {
      nextErrors.section = 'Please select your section.';
    }

    const expectedYearForSection = matchedAdminSection
      ? getYearLevelFromSection(matchedAdminSection)
      : null;

    if (!regForm.yearLevel.trim()) {
      nextErrors.yearLevel = 'Please select your year level.';
    } else if (expectedYearForSection && regForm.yearLevel !== expectedYearForSection) {
      nextErrors.yearLevel = `Year Level must match ${matchedAdminSection} (${expectedYearForSection}).`;
    }

    if (!regForm.department.trim()) {
      nextErrors.department = 'Please select your department or college.';
    }

    const emailErr = validateEmailFormat(regForm.email);
    if (emailErr) nextErrors.email = emailErr;

    if (!regForm.password) {
      nextErrors.password = 'Please create a password.';
    } else if (regForm.password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters long.';
    }

    if (!regForm.confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your password.';
    } else if (regForm.password !== regForm.confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match. Please re-enter the same password.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setRegErrors(nextErrors);
      setErrorMsg('Please correct the highlighted fields below before registering.');
      return;
    }

    setRegErrors({});
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/student/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: regForm.studentId.trim(),
          name: cleanName,
          section: regForm.section.trim(),
          yearLevel: regForm.yearLevel,
          department: regForm.department.trim(),
          email: regForm.email.trim(),
          password: regForm.password
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success || !data.token) {
        setErrorMsg(data.message || 'Registration could not be completed. Please review your details.');
        return;
      }

      onAuthenticated({
        token: data.token,
        role: 'student',
        student: data.student
      });
    } catch {
      setErrorMsg('Unable to connect to the server while creating your student account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOrganizationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const nextErrors: { passcode?: string; confirmPasscode?: string } = {};
    if (!orgPasscode.trim()) {
      nextErrors.passcode = 'Please enter the organization passcode.';
    } else if (needsOrgSetup && orgPasscode.trim().length < 6) {
      nextErrors.passcode = 'Organization passcode must be at least 6 characters long.';
    }

    if (needsOrgSetup) {
      if (!orgConfirmPasscode) {
        nextErrors.confirmPasscode = 'Please confirm the organization passcode.';
      } else if (orgPasscode !== orgConfirmPasscode) {
        nextErrors.confirmPasscode = 'Passcodes do not match. Please re-enter the same passcode.';
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setOrgErrors(nextErrors);
      setErrorMsg('Please fix the required passcode fields below.');
      return;
    }

    setOrgErrors({});
    setSubmitting(true);
    try {
      const endpoint = needsOrgSetup
        ? '/api/auth/organization/setup-passcode'
        : '/api/auth/organization/login';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passcode: orgPasscode
        })
      });

      const data = await res.json();
      if (res.status === 428 || data.needsSetup) {
        setNeedsOrgSetup(true);
        setErrorMsg(data.message || 'Initial organization passcode setup is required.');
        return;
      }

      if (!res.ok || !data.success || !data.token) {
        setOrgErrors({ passcode: 'Incorrect organization passcode.' });
        setErrorMsg(data.message || 'Incorrect organization passcode. Please try again.');
        return;
      }

      onAuthenticated({
        token: data.token,
        role: 'organization',
        organization: data.organization
      });
    } catch {
      setErrorMsg('Unable to connect to the server while signing in to the organization console.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputBaseClass =
    'w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-600 dark:focus:border-indigo-400 transition-colors';

  const inputErrorClass =
    'w-full px-3 py-2.5 text-sm rounded-lg border border-rose-500 dark:border-rose-500 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500/25 focus:border-rose-600 dark:focus:border-rose-400 transition-colors';

  const inputWithIconClass =
    'w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-600 dark:focus:border-indigo-400 transition-colors';

  const inputWithIconErrorClass =
    'w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-rose-500 dark:border-rose-500 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500/25 focus:border-rose-600 dark:focus:border-rose-400 transition-colors';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between font-sans transition-colors">
      {/* Clean Top Bar */}
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-indigo-600 text-white flex items-center justify-center font-bold text-sm tracking-tight">
              CP
            </div>
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              CampusPass
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Event & Attendance Hub</span>
            <span aria-hidden="true">·</span>
            <span>Dual-Phase QR Verification</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/80 transition-colors flex items-center gap-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              {isDark ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  <span>Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-slate-600" />
                  <span>Dark Mode</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Portal */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          
          {/* Left Column: Editorial Context & Clear Role Guide */}
          <div className="lg:col-span-5 space-y-6 lg:pt-2">
            <div className="space-y-3">
              <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                Campus Access Portal · Academic Year 2026
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance leading-tight">
                Sign in or register as a student to access CampusPass
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-md">
                Students can sign in or create an individual CampusPass account to RSVP, scan Time-In and Time-Out QR codes, and download verified attendance logs.
              </p>
            </div>

            {/* Clean Architectural Separation with Hairline Dividers */}
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              <div className="py-4 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Student Accounts
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Sign in with your Student ID (e.g., 2026-00142) or institutional email, or register a new student account to generate your Digital Campus Pass.
                  </p>
                </div>
              </div>

              <div className="py-4 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Campus Organization (Login Only)
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Unified organizer login with a single passcode. Manage events across one, multiple, or all campus departments, year levels, and sections.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Auth Card */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
            
            {/* Role Switcher Segmented Bar */}
            <div className="p-2 bg-slate-100 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => switchRole('student')}
                className={`py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer ${
                  roleTab === 'student'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <GraduationCap className={`w-4 h-4 ${roleTab === 'student' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 dark:text-slate-500'}`} />
                <span>Student Portal</span>
              </button>

              <button
                type="button"
                onClick={() => switchRole('organization')}
                className={`py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer ${
                  roleTab === 'organization'
                    ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Building2 className={`w-4 h-4 ${roleTab === 'organization' ? 'text-indigo-300 dark:text-indigo-100' : 'text-slate-400 dark:text-slate-500'}`} />
                <span>Organization Login</span>
              </button>
            </div>

            <div className="p-6 sm:p-8 space-y-5">
              {/* Top Error Alert Banner */}
              {errorMsg && (
                <div
                  role="alert"
                  className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="font-medium leading-relaxed">{errorMsg}</div>
                </div>
              )}

              {roleTab === 'student' ? (
                <>
                  {/* Student Sub-Tabs: Sign In first, then Register */}
                  <div className="flex items-center gap-6 border-b border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => switchStudentMode('login')}
                      className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        studentMode === 'login'
                          ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                          : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <LogIn className="w-4 h-4" />
                      <span>Student Sign In</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => switchStudentMode('register')}
                      className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        studentMode === 'register'
                          ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                          : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Register Student Account</span>
                    </button>
                  </div>

                  {studentMode === 'register' ? (
                    <form onSubmit={handleStudentRegister} noValidate className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label htmlFor="student-reg-id" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Student ID Number *
                          </label>
                          <div className="relative">
                            <IdCard className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              id="student-reg-id"
                              type="text"
                              inputMode="numeric"
                              maxLength={10}
                              value={regForm.studentId}
                              onChange={e => {
                                const val = e.target.value;
                                setRegForm({ ...regForm, studentId: val });
                                if (/[a-zA-Z]/.test(val)) {
                                  setRegErrors(prev => ({
                                    ...prev,
                                    studentId: 'Letters are not allowed. Use numbers only in the format YYYY-NNNNN (e.g., 2026-00142).'
                                  }));
                                } else if (regErrors.studentId) {
                                  const nextErr = STUDENT_ID_REGEX.test(val.trim()) ? undefined : regErrors.studentId;
                                  setRegErrors(prev => ({ ...prev, studentId: nextErr }));
                                }
                              }}
                              onBlur={() => {
                                if (regForm.studentId.trim()) {
                                  const err = validateStudentIdFormat(regForm.studentId);
                                  setRegErrors(prev => ({ ...prev, studentId: err }));
                                }
                              }}
                              placeholder="e.g., 2026-00142"
                              className={`${regErrors.studentId ? inputWithIconErrorClass : inputWithIconClass} font-mono`}
                            />
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Example: <span className="font-mono">2026-00142</span> (numbers only, YYYY-NNNNN)
                          </p>
                          {regErrors.studentId && (
                            <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                              {regErrors.studentId}
                            </p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="student-reg-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Full Name *
                          </label>
                          <input
                            id="student-reg-name"
                            type="text"
                            value={regForm.name}
                            onChange={e => {
                              setRegForm({ ...regForm, name: e.target.value });
                              if (regErrors.name) setRegErrors(prev => ({ ...prev, name: undefined }));
                            }}
                            placeholder="e.g., Maria Santos"
                            className={regErrors.name ? inputErrorClass : inputBaseClass}
                          />
                          {regErrors.name && (
                            <p role="alert" className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                              {regErrors.name}
                            </p>
                          )}
                        </div>
                      </div>

                      {(() => {
                        const filteredSectionsForYear = regForm.yearLevel
                          ? adminSections.filter(
                              sec => getYearLevelFromSection(sec) === regForm.yearLevel
                            )
                          : adminSections;
                        const matchedCurrentSection =
                          filteredSectionsForYear.find(
                            s => s.toLowerCase() === regForm.section.trim().toLowerCase()
                          ) || '';
                        const yearHasNoSections =
                          Boolean(regForm.yearLevel) &&
                          adminSections.length > 0 &&
                          filteredSectionsForYear.length === 0;

                        return (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div>
                              <label htmlFor="student-reg-year-level" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                Year Level *
                              </label>
                              <select
                                id="student-reg-year-level"
                                value={regForm.yearLevel}
                                disabled={adminSections.length === 0}
                                onChange={e => {
                                  const nextYear = e.target.value;
                                  const matchingSections = nextYear
                                    ? adminSections.filter(s => getYearLevelFromSection(s) === nextYear)
                                    : [];
                                  setRegForm(prev => {
                                    if (!nextYear) {
                                      return { ...prev, yearLevel: '', section: '' };
                                    }
                                    const currentSecYear = getYearLevelFromSection(prev.section);
                                    const currentStillValid =
                                      currentSecYear === nextYear &&
                                      matchingSections.some(
                                        s => s.toLowerCase() === prev.section.trim().toLowerCase()
                                      );
                                    const nextSection = currentStillValid
                                      ? prev.section
                                      : matchingSections.length === 1
                                      ? matchingSections[0]
                                      : '';
                                    return {
                                      ...prev,
                                      yearLevel: nextYear,
                                      section: nextSection
                                    };
                                  });
                                  setRegErrors(prev => ({
                                    ...prev,
                                    yearLevel: undefined,
                                    section: undefined
                                  }));
                                }}
                                className={`${regErrors.yearLevel ? inputErrorClass : inputBaseClass} disabled:opacity-60 disabled:cursor-not-allowed`}
                              >
                                <option value="">-- Select Year Level --</option>
                                {CAMPUS_YEAR_LEVELS.map(yr => (
                                  <option key={yr} value={yr}>
                                    {yr}
                                  </option>
                                ))}
                              </select>
                              {matchedCurrentSection &&
                              getYearLevelFromSection(matchedCurrentSection) === regForm.yearLevel ? (
                                <p className="mt-1 text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                                  Linked to section <span className="font-mono">{matchedCurrentSection}</span>
                                </p>
                              ) : (
                                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                  Selecting Year Level filters matching sections (1–4).
                                </p>
                              )}
                              {regErrors.yearLevel && (
                                <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                  {regErrors.yearLevel}
                                </p>
                              )}
                            </div>

                            <div>
                              <label htmlFor="student-reg-section" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                Section *
                              </label>
                              <select
                                id="student-reg-section"
                                value={matchedCurrentSection}
                                disabled={adminSections.length === 0 || yearHasNoSections}
                                onChange={e => {
                                  const nextSection = e.target.value;
                                  const linkedYear = getYearLevelFromSection(nextSection);
                                  setRegForm(prev => ({
                                    ...prev,
                                    section: nextSection,
                                    yearLevel: linkedYear || prev.yearLevel
                                  }));
                                  if (regErrors.section || regErrors.yearLevel) {
                                    setRegErrors(prev => ({ ...prev, section: undefined, yearLevel: undefined }));
                                  }
                                }}
                                className={`${regErrors.section ? inputErrorClass : inputBaseClass} disabled:opacity-60 disabled:cursor-not-allowed`}
                              >
                                {adminSections.length === 0 ? (
                                  <option value="">
                                    {loadingSections ? 'Loading sections...' : 'No sections available yet'}
                                  </option>
                                ) : yearHasNoSections ? (
                                  <option value="">
                                    No {regForm.yearLevel} sections available yet
                                  </option>
                                ) : (
                                  <>
                                    <option value="">
                                      {regForm.yearLevel
                                        ? `-- Select ${regForm.yearLevel} Section --`
                                        : '-- Select Section --'}
                                    </option>
                                    {filteredSectionsForYear.map(sec => (
                                      <option key={sec} value={sec}>
                                        {sec}
                                      </option>
                                    ))}
                                  </>
                                )}
                              </select>
                              {regErrors.section ? (
                                <p role="alert" className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                  {regErrors.section}
                                </p>
                              ) : adminSections.length === 0 && !loadingSections ? (
                                <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                  No sections have been created by the administrator yet. Please contact your admin before registering.
                                </p>
                              ) : yearHasNoSections ? (
                                <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                  No sections added for {regForm.yearLevel} yet. Pick another Year Level or ask your admin to add one.
                                </p>
                              ) : (
                                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                  Section number (1–4) automatically sets your Year Level.
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })()}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label htmlFor="student-reg-department" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Department / College *
                          </label>
                          <select
                            id="student-reg-department"
                            value={regForm.department}
                            onChange={e => {
                              setRegForm({ ...regForm, department: e.target.value });
                              if (regErrors.department) setRegErrors(prev => ({ ...prev, department: undefined }));
                            }}
                            className={regErrors.department ? inputErrorClass : inputBaseClass}
                          >
                            {CAMPUS_DEPARTMENTS.map(dept => (
                              <option key={dept} value={dept}>
                                {dept}
                              </option>
                            ))}
                          </select>
                          {regErrors.department && (
                            <p role="alert" className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                              {regErrors.department}
                            </p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="student-reg-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Institutional Email *
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              id="student-reg-email"
                              type="email"
                              value={regForm.email}
                              onChange={e => {
                                const val = e.target.value;
                                setRegForm({ ...regForm, email: val });
                                if (regErrors.email && EMAIL_REGEX.test(val.trim())) {
                                  setRegErrors(prev => ({ ...prev, email: undefined }));
                                }
                              }}
                              onBlur={() => {
                                if (regForm.email.trim()) {
                                  const err = validateEmailFormat(regForm.email);
                                  setRegErrors(prev => ({ ...prev, email: err }));
                                }
                              }}
                              placeholder="name@student.univ.edu"
                              className={regErrors.email ? inputWithIconErrorClass : inputWithIconClass}
                            />
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            Example: <span className="font-mono">name@student.univ.edu</span>
                          </p>
                          {regErrors.email && (
                            <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                              {regErrors.email}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label htmlFor="student-reg-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Password * (min. 6 characters)
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              id="student-reg-password"
                              type="password"
                              value={regForm.password}
                              onChange={e => {
                                const val = e.target.value;
                                setRegForm({ ...regForm, password: val });
                                if (regErrors.password && val.length >= 6) {
                                  setRegErrors(prev => ({ ...prev, password: undefined }));
                                }
                              }}
                              placeholder="Create a password"
                              className={regErrors.password ? inputWithIconErrorClass : inputWithIconClass}
                            />
                          </div>
                          {regErrors.password && (
                            <p role="alert" className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                              {regErrors.password}
                            </p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="student-reg-confirm-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Confirm Password *
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              id="student-reg-confirm-password"
                              type="password"
                              value={regForm.confirmPassword}
                              onChange={e => {
                                const val = e.target.value;
                                setRegForm({ ...regForm, confirmPassword: val });
                                if (regErrors.confirmPassword && val === regForm.password) {
                                  setRegErrors(prev => ({ ...prev, confirmPassword: undefined }));
                                }
                              }}
                              placeholder="Re-enter your password"
                              className={regErrors.confirmPassword ? inputWithIconErrorClass : inputWithIconClass}
                            />
                          </div>
                          {regErrors.confirmPassword && (
                            <p role="alert" className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                              {regErrors.confirmPassword}
                            </p>
                          )}
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-2.5 px-4 text-xs sm:text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>{submitting ? 'Creating Student Account...' : 'Register & Enter CampusPass'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      <p className="text-xs text-center text-slate-500 dark:text-slate-400">
                        Already have an account?{' '}
                        <button
                          type="button"
                          onClick={() => switchStudentMode('login')}
                          className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Sign in to your student account
                        </button>
                      </p>
                    </form>
                  ) : (
                    <form onSubmit={handleStudentLogin} noValidate className="space-y-4">
                      <div>
                        <label htmlFor="student-login-identifier" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Student ID or Institutional Email *
                        </label>
                        <div className="relative">
                          <IdCard className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="student-login-identifier"
                            type="text"
                            value={studentIdentifier}
                            onChange={e => {
                              const val = e.target.value;
                              setStudentIdentifier(val);
                              if (loginErrors.identifier && !validateLoginIdentifier(val)) {
                                setLoginErrors(prev => ({ ...prev, identifier: undefined }));
                              }
                            }}
                            placeholder="e.g., 2026-00142 or name@student.univ.edu"
                            className={loginErrors.identifier ? inputWithIconErrorClass : inputWithIconClass}
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          Example: <span className="font-mono">2026-00142</span> or <span className="font-mono">name@student.univ.edu</span>
                        </p>
                        {loginErrors.identifier && (
                          <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            {loginErrors.identifier}
                          </p>
                        )}
                      </div>

                      <div>
                        <label htmlFor="student-login-password" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Password *
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            id="student-login-password"
                            type="password"
                            value={studentLoginPassword}
                            onChange={e => {
                              setStudentLoginPassword(e.target.value);
                              if (loginErrors.password && e.target.value) {
                                setLoginErrors(prev => ({ ...prev, password: undefined }));
                              }
                            }}
                            placeholder="Enter your password"
                            className={loginErrors.password ? inputWithIconErrorClass : inputWithIconClass}
                          />
                        </div>
                        {loginErrors.password && (
                          <p role="alert" className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            {loginErrors.password}
                          </p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-2.5 px-4 text-xs sm:text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                      >
                        <LogIn className="w-4 h-4" />
                        <span>{submitting ? 'Signing In...' : 'Sign In as Student'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      <p className="text-xs text-center text-slate-500 dark:text-slate-400">
                        New student on campus?{' '}
                        <button
                          type="button"
                          onClick={() => switchStudentMode('register')}
                          className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Register a student account
                        </button>
                      </p>
                    </form>
                  )}
                </>
              ) : (
                /* ORGANIZATION TAB: UNIFIED ALL-IN-ONE LOGIN */
                <form onSubmit={handleOrganizationSubmit} noValidate className="space-y-4">
                  <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      <strong className="text-slate-900 dark:text-white font-semibold">All-in-One Organizer Login:</strong>{' '}
                      Enter the administration passcode to create and manage events for any department, year level, or section.
                    </div>
                  </div>

                  {needsOrgSetup ? (
                    <div className="space-y-3 p-4 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl">
                      <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                        First-Time Passcode Setup Required
                      </div>
                      <p className="text-xs text-amber-800 dark:text-amber-300/90 leading-relaxed">
                        No organizer passcode has been configured yet. Set an organization passcode below to unlock the organizer console.
                      </p>
                      <div>
                        <label htmlFor="org-setup-passcode" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Create Organization Passcode * (min. 6 characters)
                        </label>
                        <input
                          id="org-setup-passcode"
                          type="password"
                          value={orgPasscode}
                          onChange={e => {
                            setOrgPasscode(e.target.value);
                            if (orgErrors.passcode) setOrgErrors(prev => ({ ...prev, passcode: undefined }));
                          }}
                          placeholder="Enter a new organizer passcode"
                          className={orgErrors.passcode ? inputErrorClass : inputBaseClass}
                        />
                        {orgErrors.passcode && (
                          <p role="alert" className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            {orgErrors.passcode}
                          </p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="org-setup-confirm-passcode" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Confirm Passcode *
                        </label>
                        <input
                          id="org-setup-confirm-passcode"
                          type="password"
                          value={orgConfirmPasscode}
                          onChange={e => {
                            setOrgConfirmPasscode(e.target.value);
                            if (orgErrors.confirmPasscode) setOrgErrors(prev => ({ ...prev, confirmPasscode: undefined }));
                          }}
                          placeholder="Re-enter the organizer passcode"
                          className={orgErrors.confirmPasscode ? inputErrorClass : inputBaseClass}
                        />
                        {orgErrors.confirmPasscode && (
                          <p role="alert" className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            {orgErrors.confirmPasscode}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="org-login-passcode" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Organization Passcode *
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          id="org-login-passcode"
                          type="password"
                          value={orgPasscode}
                          onChange={e => {
                            setOrgPasscode(e.target.value);
                            if (orgErrors.passcode) setOrgErrors(prev => ({ ...prev, passcode: undefined }));
                          }}
                          placeholder="Enter your organizer passcode"
                          className={`${orgErrors.passcode ? inputWithIconErrorClass : inputWithIconClass} font-mono tracking-wider`}
                        />
                      </div>
                      {orgErrors.passcode && (
                        <p role="alert" className="mt-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          {orgErrors.passcode}
                        </p>
                      )}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 text-xs sm:text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-xl shadow-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>
                      {submitting
                        ? 'Verifying Organization...'
                        : needsOrgSetup
                        ? 'Save Passcode & Sign In'
                        : 'Sign In to Organization Console'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-4">
        <div className="max-w-6xl mx-auto px-4 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-700 dark:text-slate-300">CampusPass Hub</span>
          <span aria-hidden="true">·</span>
          <span>Student Portal & Campus Organization Console</span>
        </div>
      </footer>
    </div>
  );
};
