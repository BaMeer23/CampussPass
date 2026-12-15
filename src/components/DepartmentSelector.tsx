import React, { useMemo } from 'react';
import { Check, AlertCircle } from 'lucide-react';

export const CAMPUS_DEPARTMENTS = [
  'College of Computer Studies',
  'College of Engineering',
  'College of Business & Accountancy',
  'College of Arts & Sciences',
  'College of Education',
  'College of Nursing & Health'
];

interface DepartmentSelectorProps {
  value: string;
  onChange: (nextValue: string) => void;
  idPrefix: string;
  hasError?: boolean;
}

export function parseDepartmentValue(value: string): { isAll: boolean; selected: string[] } {
  const trimmed = (value || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'all' || trimmed.toLowerCase() === 'all departments') {
    return { isAll: trimmed.toLowerCase().startsWith('all'), selected: [] };
  }
  const parts = trimmed
    .split(',')
    .map(p => p.trim())
    .filter(Boolean);
  return { isAll: false, selected: Array.from(new Set(parts)) };
}

export const DepartmentSelector: React.FC<DepartmentSelectorProps> = ({
  value,
  onChange,
  idPrefix,
  hasError = false
}) => {
  const { isAll, selected } = useMemo(() => parseDepartmentValue(value), [value]);
  const isZeroSelected = !isAll && selected.length === 0;

  const allOptions = useMemo(() => {
    const merged = [...CAMPUS_DEPARTMENTS];
    for (const item of selected) {
      if (!merged.some(d => d.toLowerCase() === item.toLowerCase())) {
        merged.push(item);
      }
    }
    return merged;
  }, [selected]);

  const handleToggleAll = () => {
    if (isAll) {
      onChange('');
    } else {
      onChange('All Departments');
    }
  };

  const handleToggleDepartment = (dept: string) => {
    if (isAll) {
      onChange(dept);
      return;
    }

    const exists = selected.some(s => s.toLowerCase() === dept.toLowerCase());
    const next = exists
      ? selected.filter(s => s.toLowerCase() !== dept.toLowerCase())
      : [...selected, dept];

    onChange(next.join(', '));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-[11px] font-medium ${
            isZeroSelected
              ? 'text-amber-600 dark:text-amber-400 font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {isAll
            ? 'All campus departments selected'
            : `${selected.length} ${selected.length === 1 ? 'department' : 'departments'} selected`}
        </span>
        <button
          type="button"
          id={`${idPrefix}-all-departments`}
          onClick={handleToggleAll}
          aria-pressed={isAll}
          className={`px-2.5 py-1 text-[11px] font-bold rounded-md border transition-colors flex items-center gap-1 cursor-pointer ${
            isAll
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          {isAll && <Check className="w-3 h-3" />}
          <span>All Departments</span>
        </button>
      </div>

      <div
        className={`grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2 rounded-lg border bg-slate-50/70 dark:bg-slate-950/60 transition-colors ${
          isZeroSelected
            ? 'border-amber-400 dark:border-amber-700/80'
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        {allOptions.map(dept => {
          const checked = !isAll && selected.some(s => s.toLowerCase() === dept.toLowerCase());
          return (
            <button
              key={dept}
              type="button"
              onClick={() => handleToggleDepartment(dept)}
              aria-pressed={checked}
              className={`text-left px-2.5 py-1.5 rounded-md text-[11px] font-medium border transition-colors flex items-center gap-2 cursor-pointer ${
                checked
                  ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 border-indigo-300 dark:border-indigo-700 font-semibold'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <span
                className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border ${
                  checked
                    ? 'bg-indigo-600 border-indigo-600 text-white'
                    : isAll
                    ? 'bg-indigo-100 dark:bg-indigo-950 border-indigo-300 dark:border-indigo-700 text-indigo-600 dark:text-indigo-400'
                    : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950'
                }`}
              >
                {(checked || isAll) && <Check className="w-2.5 h-2.5" />}
              </span>
              <span className="truncate">{dept}</span>
            </button>
          );
        })}
      </div>

      {isZeroSelected && (
        <div
          role="alert"
          className={`px-3 py-2 rounded-lg border text-[11px] font-medium flex items-center gap-2 transition-colors ${
            hasError
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800/70 text-amber-800 dark:text-amber-300'
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>No department selected. Pick at least 1 department or choose All Departments before creating the event.</span>
        </div>
      )}
    </div>
  );
};
