import React, { useState, useEffect } from 'react';
import { ShieldCheck, AlertCircle, CheckCircle2, RefreshCw, LogOut, AlertTriangle } from 'lucide-react';
import { StudentProfile } from '../types.js';
import { CAMPUS_YEAR_LEVELS, getYearLevelFromSection } from './AudienceSelectors.js';

interface SectionYearUpdateModalProps {
  isOpen: boolean;
  student: StudentProfile;
  availableSections: string[];
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<globalThis.Response>;
  onUpdated: (updatedStudent: StudentProfile) => void;
  onLogout: () => void;
}

export const SectionYearUpdateModal: React.FC<SectionYearUpdateModalProps> = ({
  isOpen,
  student,
  availableSections,
  authFetch,
  onUpdated,
  onLogout
}) => {
  const [section, setSection] = useState(student.section || '');
  const [yearLevel, setYearLevel] = useState(student.yearLevel || '1st Year');
  const [confirmStep, setConfirmStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const matched =
        availableSections.find(s => s.toLowerCase() === (student.section || '').trim().toLowerCase()) || '';
      setSection(matched);
      const linkedYear = matched ? getYearLevelFromSection(matched) : null;
      setYearLevel(linkedYear || student.yearLevel || '1st Year');
      setConfirmStep(false);
      setErrorMsg(null);
    }
  }, [isOpen, student.studentId, student.section, student.yearLevel, availableSections]);

  if (!isOpen) return null;

  const matchedSection =
    availableSections.find(s => s.toLowerCase() === section.trim().toLowerCase()) || '';
  const expectedYear = matchedSection ? getYearLevelFromSection(matchedSection) : null;

  const handleRequestConfirmation = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (availableSections.length === 0) {
      setErrorMsg('No sections have been created by the administrator yet. Please contact your admin.');
      return;
    }
    if (!matchedSection) {
      setErrorMsg('Please select your current section.');
      return;
    }
    if (expectedYear && yearLevel !== expectedYear) {
      setErrorMsg(`Year Level must match section ${matchedSection} (${expectedYear}).`);
      return;
    }
    setConfirmStep(true);
  };

  const handleConfirmUpdate = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await authFetch('/api/auth/student/update-section-year', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          section: matchedSection,
          yearLevel: expectedYear || yearLevel
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.student) {
        setErrorMsg(data.message || 'Unable to update your section and year level.');
        setConfirmStep(false);
        return;
      }
      onUpdated(data.student);
    } catch {
      setErrorMsg('Network error updating your section and year level. Please try again.');
      setConfirmStep(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Update Section & Year Level
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Admin-requested student verification
            </p>
          </div>
        </div>

        <div className="p-6 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!confirmStep ? (
            <form onSubmit={handleRequestConfirmation} className="space-y-4">
              <div className="p-3 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-900/60 text-xs text-indigo-900 dark:text-indigo-200 space-y-1">
                <p className="font-semibold">
                  Your administrator requested that you manually confirm or update your Section and Year Level.
                </p>
                <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                  Previous record: <span className="font-mono font-semibold">{student.section}</span> · {student.yearLevel}
                </p>
              </div>

              {(() => {
                const filteredSections = yearLevel
                  ? availableSections.filter(sec => getYearLevelFromSection(sec) === yearLevel)
                  : availableSections;
                const matchedFilteredSection =
                  filteredSections.find(s => s.toLowerCase() === section.trim().toLowerCase()) || '';
                const yearHasNoSections =
                  Boolean(yearLevel) && availableSections.length > 0 && filteredSections.length === 0;

                return (
                  <>
                    <div>
                      <label htmlFor="popup-update-year" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Year Level *
                      </label>
                      <select
                        id="popup-update-year"
                        value={yearLevel}
                        disabled={availableSections.length === 0}
                        onChange={e => {
                          const nextYear = e.target.value;
                          setYearLevel(nextYear);
                          const matchingSections = nextYear
                            ? availableSections.filter(s => getYearLevelFromSection(s) === nextYear)
                            : [];
                          const secYear = getYearLevelFromSection(section);
                          if (secYear !== nextYear) {
                            setSection(matchingSections.length === 1 ? matchingSections[0] : '');
                          }
                          setErrorMsg(null);
                        }}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <option value="">-- Select Year Level --</option>
                        {CAMPUS_YEAR_LEVELS.map(yr => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                      {matchedFilteredSection && expectedYear === yearLevel && (
                        <p className="mt-1 text-[11px] text-indigo-600 dark:text-indigo-400 font-medium">
                          Linked to section <span className="font-mono">{matchedFilteredSection}</span>
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="popup-update-section" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Section *
                      </label>
                      <select
                        id="popup-update-section"
                        value={matchedFilteredSection}
                        disabled={availableSections.length === 0 || yearHasNoSections}
                        onChange={e => {
                          const nextSec = e.target.value;
                          const linkedYear = getYearLevelFromSection(nextSec);
                          setSection(nextSec);
                          if (linkedYear) {
                            setYearLevel(linkedYear);
                          }
                          setErrorMsg(null);
                        }}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {availableSections.length === 0 ? (
                          <option value="">No sections available yet</option>
                        ) : yearHasNoSections ? (
                          <option value="">No {yearLevel} sections available yet</option>
                        ) : (
                          <>
                            <option value="">
                              {yearLevel ? `-- Select ${yearLevel} Section --` : '-- Select Your Section --'}
                            </option>
                            {filteredSections.map(sec => (
                              <option key={sec} value={sec}>
                                {sec}
                              </option>
                            ))}
                          </>
                        )}
                      </select>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {yearHasNoSections
                          ? `No sections created for ${yearLevel} yet. Pick another Year Level.`
                          : 'Section number (1–4) automatically links with your Year Level.'}
                      </p>
                    </div>
                  </>
                );
              })()}

              <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onLogout}
                  className="px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
                <button
                  type="submit"
                  disabled={availableSections.length === 0}
                  className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 dark:hover:bg-indigo-500 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                >
                  Update Section & Year
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 space-y-2.5">
                <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Are you sure?</span>
                </div>
                <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  Please clarify and confirm your updated details below. Once saved, your Section and Year Level will be{' '}
                  <strong>locked</strong> again and you will only see events for this Year Level and Section.
                </p>
                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-slate-700 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">New Section:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">{matchedSection}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">New Year Level:</span>
                    <span className="font-bold text-indigo-600 dark:text-indigo-400">{expectedYear || yearLevel}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmStep(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  No, Go Back
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmUpdate}
                  className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 dark:hover:bg-indigo-500 rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Yes, I&apos;m Sure</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
