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
  CheckCircle2,
  KeyRound,
  Sun,
  Moon
} from 'lucide-react';
import { AuthRole, PublicOrganization, StudentProfile } from '../types.js';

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

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onAuthenticated,
  initialRole = 'student',
  isDark,
  onToggleTheme
}) => {
  const [roleTab, setRoleTab] = useState<AuthRole>(initialRole);
  const [studentMode, setStudentMode] = useState<'login' | 'register'>('register');

  // Student Sign-In form
  const [studentIdentifier, setStudentIdentifier] = useState('');
  const [studentLoginPassword, setStudentLoginPassword] = useState('');

  // Student Registration form
  const [regForm, setRegForm] = useState({
    studentId: '',
    name: '',
    section: '',
    yearLevel: '1st Year',
    department: 'College of Computer Studies',
    email: '',
    password: '',
    confirmPassword: ''
  });

  // Organization Login-Only state
  const [organizations, setOrganizations] = useState<PublicOrganization[]>([]);
  const [loadingOrgs, setLoadingOrgs] = useState(true);
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [orgPasscode, setOrgPasscode] = useState('');
  const [orgConfirmPasscode, setOrgConfirmPasscode] = useState('');
  const [needsOrgSetup, setNeedsOrgSetup] = useState(false);

  // Submission & Feedback state
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setRoleTab(initialRole);
  }, [initialRole]);

  useEffect(() => {
    let active = true;
    setLoadingOrgs(true);
    fetch('/api/auth/organizations')
      .then(res => res.json())
      .then(data => {
        if (!active) return;
        if (data.success && Array.isArray(data.organizations)) {
          setOrganizations(data.organizations);
          if (data.organizations.length > 0) {
            setSelectedOrgId(data.organizations[0].id);
          }
          setNeedsOrgSetup(Boolean(data.needsSetup));
        }
      })
      .catch(() => {
        // ignore network error until user interacts
      })
      .finally(() => {
        if (active) setLoadingOrgs(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const switchRole = (nextRole: AuthRole) => {
    setRoleTab(nextRole);
    setErrorMsg(null);
  };

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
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
        setErrorMsg(data.message || 'Unable to sign in. Check your Student ID/Email and password.');
        return;
      }

      onAuthenticated({
        token: data.token,
        role: 'student',
        student: data.student
      });
    } catch {
      setErrorMsg('Network error while signing in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStudentRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (regForm.password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    if (regForm.password !== regForm.confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/student/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId: regForm.studentId.trim(),
          name: regForm.name.trim(),
          section: regForm.section.trim(),
          yearLevel: regForm.yearLevel,
          department: regForm.department.trim(),
          email: regForm.email.trim(),
          password: regForm.password
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success || !data.token) {
        setErrorMsg(data.message || 'Registration failed. Please review your details.');
        return;
      }

      onAuthenticated({
        token: data.token,
        role: 'student',
        student: data.student
      });
    } catch {
      setErrorMsg('Network error while creating your student account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOrganizationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedOrgId) {
      setErrorMsg('Please select a saved organization.');
      return;
    }

    if (needsOrgSetup) {
      if (orgPasscode.length < 4) {
        setErrorMsg('Passcode must be at least 4 characters.');
        return;
      }
      if (orgPasscode !== orgConfirmPasscode) {
        setErrorMsg('Passcodes do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const endpoint = needsOrgSetup
        ? '/api/auth/organization/setup-passcode'
        : '/api/auth/organization/login';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: selectedOrgId,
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
        setErrorMsg(data.message || 'Invalid organization credentials.');
        return;
      }

      onAuthenticated({
        token: data.token,
        role: 'organization',
        organization: data.organization
      });
    } catch {
      setErrorMsg('Network error while signing in to organization console.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedOrg = organizations.find(o => o.id === selectedOrgId);

  const inputBaseClass =
    'w-full px-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-600 dark:focus:border-indigo-400 transition-colors';

  const inputWithIconClass =
    'w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-600 dark:focus:border-indigo-400 transition-colors';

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
                Register as a student or sign in with your organization
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-md">
                Students create an individual CampusPass account to RSVP, scan Time-In and Time-Out QR codes, and download verified attendance logs.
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
                    Open registration using your Student ID, academic section, and email. Your Digital Campus Pass is generated automatically.
                  </p>
                </div>
              </div>

              <div className="py-4 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Saved Organizations (Login Only)
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Campus departments and recognized student councils are pre-saved by administration. Select your organization and enter its passcode.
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
              {/* Error Banner */}
              {errorMsg && (
                <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="font-medium leading-relaxed">{errorMsg}</div>
                </div>
              )}

              {roleTab === 'student' ? (
                <>
                  {/* Student Sub-Tabs */}
                  <div className="flex items-center gap-6 border-b border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => { setStudentMode('register'); setErrorMsg(null); }}
                      className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        studentMode === 'register'
                          ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                          : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Register Student Account</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => { setStudentMode('login'); setErrorMsg(null); }}
                      className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                        studentMode === 'login'
                          ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                          : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <LogIn className="w-4 h-4" />
                      <span>Student Sign In</span>
                    </button>
                  </div>

                  {studentMode === 'register' ? (
                    <form onSubmit={handleStudentRegister} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Student ID Number *
                          </label>
                          <div className="relative">
                            <IdCard className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              required
                              value={regForm.studentId}
                              onChange={e => setRegForm({ ...regForm, studentId: e.target.value })}
                              placeholder="e.g. 2026-00142"
                              className={`${inputWithIconClass} font-mono`}
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Full Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={regForm.name}
                            onChange={e => setRegForm({ ...regForm, name: e.target.value })}
                            placeholder="e.g. Maria Santos"
                            className={inputBaseClass}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Section *
                          </label>
                          <input
                            type="text"
                            required
                            value={regForm.section}
                            onChange={e => setRegForm({ ...regForm, section: e.target.value })}
                            placeholder="e.g. BSCS 3-A"
                            className={inputBaseClass}
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Year Level *
                          </label>
                          <select
                            value={regForm.yearLevel}
                            onChange={e => setRegForm({ ...regForm, yearLevel: e.target.value })}
                            className={inputBaseClass}
                          >
                            <option value="1st Year">1st Year</option>
                            <option value="2nd Year">2nd Year</option>
                            <option value="3rd Year">3rd Year</option>
                            <option value="4th Year">4th Year</option>
                            <option value="Graduate / Postgrad">Graduate / Postgrad</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Department / College *
                          </label>
                          <input
                            type="text"
                            required
                            value={regForm.department}
                            onChange={e => setRegForm({ ...regForm, department: e.target.value })}
                            placeholder="College of Computer Studies"
                            className={inputBaseClass}
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Institutional Email *
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="email"
                              required
                              value={regForm.email}
                              onChange={e => setRegForm({ ...regForm, email: e.target.value })}
                              placeholder="name@student.univ.edu"
                              className={inputWithIconClass}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Password * (min. 6 chars)
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="password"
                              required
                              minLength={6}
                              value={regForm.password}
                              onChange={e => setRegForm({ ...regForm, password: e.target.value })}
                              placeholder="Create a password"
                              className={inputWithIconClass}
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            Confirm Password *
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="password"
                              required
                              minLength={6}
                              value={regForm.confirmPassword}
                              onChange={e => setRegForm({ ...regForm, confirmPassword: e.target.value })}
                              placeholder="Re-enter password"
                              className={inputWithIconClass}
                            />
                          </div>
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
                        Already registered?{' '}
                        <button
                          type="button"
                          onClick={() => { setStudentMode('login'); setErrorMsg(null); }}
                          className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Sign in to your student account
                        </button>
                      </p>
                    </form>
                  ) : (
                    <form onSubmit={handleStudentLogin} className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Student ID or Institutional Email *
                        </label>
                        <div className="relative">
                          <IdCard className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            required
                            value={studentIdentifier}
                            onChange={e => setStudentIdentifier(e.target.value)}
                            placeholder="e.g. 2026-00142 or email"
                            className={inputWithIconClass}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          Password *
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="password"
                            required
                            value={studentLoginPassword}
                            onChange={e => setStudentLoginPassword(e.target.value)}
                            placeholder="Enter your password"
                            className={inputWithIconClass}
                          />
                        </div>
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
                          onClick={() => { setStudentMode('register'); setErrorMsg(null); }}
                          className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          Register a student account
                        </button>
                      </p>
                    </form>
                  )}
                </>
              ) : (
                /* ORGANIZATION TAB: LOGIN ONLY (PRE-SAVED DATA) */
                <form onSubmit={handleOrganizationSubmit} className="space-y-4">
                  <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      <strong className="text-slate-900 dark:text-white font-semibold">Login Only:</strong>{' '}
                      Organization accounts are pre-saved by campus administration. Only students can self-register.
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                      Select Saved Organization *
                    </label>
                    {loadingOrgs ? (
                      <div className="p-4 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 text-center">
                        Loading saved campus organizations...
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {organizations.map(org => {
                          const isSelected = org.id === selectedOrgId;
                          return (
                            <button
                              key={org.id}
                              type="button"
                              onClick={() => setSelectedOrgId(org.id)}
                              className={`text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-1 cursor-pointer ${
                                isSelected
                                  ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-600 dark:ring-indigo-400'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                                  {org.shortCode}
                                </span>
                                {isSelected && (
                                  <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                )}
                              </div>
                              <div className="text-xs font-bold text-slate-900 dark:text-white leading-snug mt-0.5">
                                {org.name}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {org.email}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {selectedOrg && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between px-0.5">
                      <span>Selected unit: <strong className="text-slate-800 dark:text-slate-200">{selectedOrg.department}</strong></span>
                      <span className="font-mono text-[11px]">{selectedOrg.roleLabel}</span>
                    </div>
                  )}

                  {needsOrgSetup ? (
                    <div className="space-y-3 p-4 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl">
                      <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                        First-Time Passcode Setup Required
                      </div>
                      <p className="text-xs text-amber-800 dark:text-amber-300/90 leading-relaxed">
                        No organizer passcode has been configured on this instance yet. Set the organization passcode now to unlock the console.
                      </p>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Create Organization Passcode *
                        </label>
                        <input
                          type="password"
                          required
                          minLength={4}
                          value={orgPasscode}
                          onChange={e => setOrgPasscode(e.target.value)}
                          placeholder="Enter new organizer passcode"
                          className={inputBaseClass}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Confirm Passcode *
                        </label>
                        <input
                          type="password"
                          required
                          minLength={4}
                          value={orgConfirmPasscode}
                          onChange={e => setOrgConfirmPasscode(e.target.value)}
                          placeholder="Confirm organizer passcode"
                          className={inputBaseClass}
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Organization Passcode *
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          required
                          value={orgPasscode}
                          onChange={e => setOrgPasscode(e.target.value)}
                          placeholder="Enter organizer passcode"
                          className={`${inputWithIconClass} font-mono tracking-wider`}
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || loadingOrgs || !selectedOrgId}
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
          <span>Student Registration & Pre-Saved Organization Portal</span>
        </div>
      </footer>
    </div>
  );
};
