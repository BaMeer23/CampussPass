import React, { useState, useEffect } from 'react';
import { X, User, QrCode, Check, Copy, Lock } from 'lucide-react';
import QRCode from 'qrcode';
import { StudentProfile } from '../types.js';
import { CAMPUS_DEPARTMENTS } from './DepartmentSelector.js';

interface StudentProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: StudentProfile;
  onSaveProfile: (profile: StudentProfile) => Promise<{ success: boolean; message?: string }>;
  availableSections: string[];
}

export const StudentProfileModal: React.FC<StudentProfileModalProps> = ({
  isOpen,
  onClose,
  profile,
  onSaveProfile,
  availableSections
}) => {
  const [formData, setFormData] = useState<StudentProfile>(profile);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'pass'>('details');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setFormData(profile);
    setSaveError(null);
  }, [profile, isOpen]);

  useEffect(() => {
    // Generate personal digital pass QR
    const passPayload = JSON.stringify({
      app: 'CAMPUS_PASS_STUDENT',
      studentId: formData.studentId,
      name: formData.name,
      section: formData.section,
      yearLevel: formData.yearLevel,
      department: formData.department
    });

    QRCode.toDataURL(passPayload, {
      margin: 2,
      width: 320,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF'
      }
    }).then(setQrDataUrl).catch(() => {});
  }, [formData.studentId, formData.name, formData.section, formData.yearLevel, formData.department]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    const trimmedEmail = formData.email.trim();
    if (!formData.name.trim()) {
      setSaveError('Please enter your full name.');
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      setSaveError('Invalid email format. Please enter a valid email address.');
      return;
    }
    setSaving(true);
    const result = await onSaveProfile({
      ...formData,
      section: profile.section,
      yearLevel: profile.yearLevel,
      email: trimmedEmail
    });
    setSaving(false);
    if (result.success) {
      onClose();
    } else {
      setSaveError(result.message || 'Unable to update profile.');
    }
  };

  const handleCopyId = () => {
    navigator.clipboard.writeText(formData.studentId);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-100 dark:border-indigo-900 text-indigo-700 dark:text-indigo-400 flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Student Profile & Digital Pass</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Manage identity for dual-phase check-ins</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-6 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`pb-2.5 px-3 text-sm font-medium border-b-2 transition-colors cursor-pointer ${
              activeTab === 'details'
                ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 font-semibold'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Profile Information
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('pass')}
            className={`pb-2.5 px-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'pass'
                ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400 font-semibold'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <QrCode className="w-4 h-4" />
            Digital Campus Pass
          </button>
        </div>

        {activeTab === 'details' ? (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {saveError && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 text-xs text-rose-700 dark:text-rose-300">
                {saveError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Student ID Number (Locked)
                </label>
                <input
                  type="text"
                  readOnly
                  value={formData.studentId}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 font-mono cursor-not-allowed"
                />
              </div>

              <div>
                <label htmlFor="profile-full-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Full Name *
                </label>
                <input
                  id="profile-full-name"
                  type="text"
                  required
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Alex Rivera"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="profile-section" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-slate-400" />
                  <span>Section (Locked)</span>
                </label>
                <input
                  id="profile-section"
                  type="text"
                  readOnly
                  value={profile.section}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 font-mono cursor-not-allowed"
                />
              </div>

              <div>
                <label htmlFor="profile-year-level" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-slate-400" />
                  <span>Year Level (Locked)</span>
                </label>
                <input
                  id="profile-year-level"
                  type="text"
                  readOnly
                  value={profile.yearLevel}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 cursor-not-allowed"
                />
              </div>
              <p className="col-span-full -mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                Section and Year Level are fixed after registration. They can only be updated when an administrator sends an update pop-up.
                {availableSections.length === 0 ? ' (No admin sections configured yet.)' : ''}
              </p>
            </div>

            <div>
              <label htmlFor="profile-department" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Department / College *
              </label>
              <select
                id="profile-department"
                value={formData.department}
                onChange={e => setFormData({ ...formData, department: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              >
                {CAMPUS_DEPARTMENTS.map(dept => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
                {!CAMPUS_DEPARTMENTS.includes(formData.department) && formData.department && (
                  <option value={formData.department}>{formData.department}</option>
                )}
              </select>
            </div>

            <div>
              <label htmlFor="profile-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Institutional Email
              </label>
              <input
                id="profile-email"
                type="email"
                value={formData.email}
                onChange={e => setFormData({ ...formData, email: e.target.value })}
                placeholder="e.g. alex.rivera@student.univ.edu"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:hover:bg-indigo-500 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        ) : (
          <div className="p-6 text-center space-y-4">
            <div className="inline-block p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="Student Digital Pass" className="w-56 h-56 mx-auto" />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center bg-slate-50 text-slate-400">
                  Generating pass...
                </div>
              )}
            </div>

            <div className="space-y-1">
              <div className="text-base font-bold text-slate-900 dark:text-white">{formData.name}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono flex items-center justify-center gap-1.5">
                <span>ID: {formData.studentId}</span>
                <button
                  type="button"
                  onClick={handleCopyId}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 inline-flex items-center cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                {formData.section} · {formData.yearLevel} · {formData.department}
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Present this pass at physical verification kiosks, or scan event QR codes on your device.
            </p>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('details')}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Edit details
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
