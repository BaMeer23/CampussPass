import React, { useMemo } from 'react';
import { Check, AlertCircle } from 'lucide-react';

export const CAMPUS_YEAR_LEVELS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year'
];

export const YEAR_DIGIT_TO_LABEL: Record<string, string> = {
  '1': '1st Year',
  '2': '2nd Year',
  '3': '3rd Year',
  '4': '4th Year'
};

export const SECTION_FORMAT_REGEX = /^[A-Za-z]{2,12}\s+[1-4]-[A-Za-z0-9]{1,4}$/;

export function getSectionYearDigit(section: string): '1' | '2' | '3' | '4' | null {
  const match = (section || '').trim().match(/^[A-Za-z]{2,12}\s+([1-4])-[A-Za-z0-9]{1,4}$/);
  return match ? (match[1] as '1' | '2' | '3' | '4') : null;
}

export function getYearLevelFromSection(section: string): string | null {
  const digit = getSectionYearDigit(section);
  return digit ? YEAR_DIGIT_TO_LABEL[digit] : null;
}

export function parseMultiAudienceValue(
  value: string,
  allToken: string
): { isAll: boolean; selected: string[] } {
  const trimmed = (value || '').trim();
  const normalizedAll = allToken.toLowerCase();
  if (
    trimmed.toLowerCase() === 'all' ||
    trimmed.toLowerCase() === normalizedAll
  ) {
    return { isAll: true, selected: [] };
  }
  if (!trimmed) {
    return { isAll: false, selected: [] };
  }
  const parts = trimmed
    .split(',')
    .map(p => p.trim())
    .filter(Boolean);
  return { isAll: false, selected: Array.from(new Set(parts)) };
}

export function filterSectionsByYearLevels(
  sectionsValue: string,
  yearLevelsValue: string
): string {
  const parsedYears = parseMultiAudienceValue(yearLevelsValue, 'All Year Levels');
  if (!parsedYears.isAll && parsedYears.selected.length === 0) {
    return '';
  }
  const parsedSections = parseMultiAudienceValue(sectionsValue, 'All Sections');
  if (parsedSections.isAll || parsedSections.selected.length === 0 || parsedYears.isAll) {
    return sectionsValue;
  }
  const allowedYears = new Set(parsedYears.selected.map(y => y.toLowerCase()));
  const kept = parsedSections.selected.filter(sec => {
    const yr = getYearLevelFromSection(sec);
    return yr !== null && allowedYears.has(yr.toLowerCase());
  });
  return kept.join(', ');
}

export function validateYearSectionMatch(
  yearLevelsValue: string,
  sectionsValue: string
): string | null {
  const parsedYears = parseMultiAudienceValue(yearLevelsValue, 'All Year Levels');
  const parsedSections = parseMultiAudienceValue(sectionsValue, 'All Sections');

  if (!parsedYears.isAll && parsedYears.selected.length === 0) {
    return 'Pick at least 1 Year Level (or All Year Levels) first before selecting sections.';
  }
  if (!parsedSections.isAll && parsedSections.selected.length === 0) {
    return 'No section selected. Pick at least 1 matching section or choose All Sections.';
  }
  if (parsedSections.isAll) {
    return null;
  }

  const effectiveYears = parsedYears.isAll ? CAMPUS_YEAR_LEVELS : parsedYears.selected;
  const selectedYearSet = new Set(effectiveYears.map(y => y.toLowerCase()));
  const matchedYearSet = new Set<string>();

  for (const sec of parsedSections.selected) {
    const secYear = getYearLevelFromSection(sec);
    if (!secYear || !selectedYearSet.has(secYear.toLowerCase())) {
      return `Section "${sec}" does not match the selected Year Level (${effectiveYears.join(', ')}).`;
    }
    matchedYearSet.add(secYear.toLowerCase());
  }

  if (parsedYears.isAll) {
    const missingYears = effectiveYears.filter(y => !matchedYearSet.has(y.toLowerCase()));
    if (missingYears.length > 0) {
      const matchedLabels = Array.from(matchedYearSet)
        .map(m => CAMPUS_YEAR_LEVELS.find(y => y.toLowerCase() === m) || m)
        .join(', ');
      return `Exact match required: All Year Levels is selected, but your section selection only covers ${matchedLabels}. Select ${matchedLabels} above instead of All Year Levels, or choose All Sections.`;
    }
    return null;
  }

  const missingYears = parsedYears.selected.filter(
    y => !matchedYearSet.has(y.toLowerCase())
  );
  if (missingYears.length > 0) {
    return `Exact match required: ${missingYears.join(', ')} has no matching section selected. Select a ${missingYears.join('/')} section, uncheck ${missingYears.join(', ')}, or choose All Sections.`;
  }

  return null;
}

interface YearLevelSelectorProps {
  value: string;
  onChange: (nextValue: string) => void;
  idPrefix: string;
  hasError?: boolean;
}

export const YearLevelSelector: React.FC<YearLevelSelectorProps> = ({
  value,
  onChange,
  idPrefix,
  hasError = false
}) => {
  const { isAll, selected } = useMemo(
    () => parseMultiAudienceValue(value, 'All Year Levels'),
    [value]
  );
  const isZeroSelected = !isAll && selected.length === 0;

  const handleToggleAll = () => {
    onChange(isAll ? '' : 'All Year Levels');
  };

  const handleToggleYear = (year: string) => {
    if (isAll) {
      onChange(year);
      return;
    }

    const exists = selected.some(s => s.toLowerCase() === year.toLowerCase());
    const next = exists
      ? selected.filter(s => s.toLowerCase() !== year.toLowerCase())
      : [...selected, year];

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
            ? 'All year levels included'
            : `${selected.length} ${selected.length === 1 ? 'year level' : 'year levels'} selected`}
        </span>
        <button
          type="button"
          id={`${idPrefix}-all-year-levels`}
          onClick={handleToggleAll}
          aria-pressed={isAll}
          className={`px-2.5 py-1 text-[11px] font-bold rounded-md border transition-colors flex items-center gap-1 cursor-pointer ${
            isAll
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          {isAll && <Check className="w-3 h-3" />}
          <span>All Year Levels</span>
        </button>
      </div>

      <div
        className={`grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-2 rounded-lg border bg-slate-50/70 dark:bg-slate-950/60 transition-colors ${
          isZeroSelected
            ? 'border-amber-400 dark:border-amber-700/80'
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        {CAMPUS_YEAR_LEVELS.map(year => {
          const checked = !isAll && selected.some(s => s.toLowerCase() === year.toLowerCase());
          return (
            <button
              key={year}
              type="button"
              onClick={() => handleToggleYear(year)}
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
              <span className="truncate">{year}</span>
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
          <span>
            No year level selected. Pick at least 1 year level or choose All Year Levels before saving the event.
          </span>
        </div>
      )}
    </div>
  );
};

interface SectionSelectorProps {
  value: string;
  onChange: (nextValue: string) => void;
  idPrefix: string;
  hasError?: boolean;
  sections: string[];
  selectedYearLevels?: string;
}

export const SectionSelector: React.FC<SectionSelectorProps> = ({
  value,
  onChange,
  idPrefix,
  hasError = false,
  sections,
  selectedYearLevels = 'All Year Levels'
}) => {
  const { isAll: isAllYears, selected: selectedYears } = useMemo(
    () => parseMultiAudienceValue(selectedYearLevels, 'All Year Levels'),
    [selectedYearLevels]
  );
  const yearLocked = !isAllYears && selectedYears.length === 0;

  const { isAll, selected } = useMemo(
    () => parseMultiAudienceValue(value, 'All Sections'),
    [value]
  );
  const isZeroSelected = !isAll && selected.length === 0;

  const availableOptions = useMemo(() => {
    if (yearLocked) return [];
    const allowedYears = new Set(selectedYears.map(y => y.toLowerCase()));
    const merged: string[] = [];
    for (const sec of sections) {
      const clean = sec.trim();
      if (!clean) continue;
      const secYear = getYearLevelFromSection(clean);
      if (!isAllYears) {
        if (!secYear || !allowedYears.has(secYear.toLowerCase())) {
          continue;
        }
      }
      if (!merged.some(item => item.toLowerCase() === clean.toLowerCase())) {
        merged.push(clean);
      }
    }
    return merged;
  }, [sections, yearLocked, isAllYears, selectedYears]);

  const mismatchWarning = useMemo(() => {
    if (yearLocked) return null;
    if (isZeroSelected) return null;
    return validateYearSectionMatch(selectedYearLevels, value);
  }, [yearLocked, isZeroSelected, selectedYearLevels, value]);

  const handleToggleAll = () => {
    if (yearLocked) return;
    onChange(isAll ? '' : 'All Sections');
  };

  const handleToggleSection = (section: string) => {
    if (yearLocked) return;
    if (isAll) {
      onChange(section);
      return;
    }

    const exists = selected.some(s => s.toLowerCase() === section.toLowerCase());
    const next = exists
      ? selected.filter(s => s.toLowerCase() !== section.toLowerCase())
      : [...selected, section];

    onChange(next.join(', '));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-[11px] font-medium ${
            yearLocked || isZeroSelected || mismatchWarning
              ? 'text-amber-600 dark:text-amber-400 font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {yearLocked
            ? 'Pick a Target Year Level first'
            : isAll
            ? `All matching sections included${!isAllYears ? ` (${selectedYears.join(', ')})` : ''}`
            : `${selected.length} specific ${selected.length === 1 ? 'section' : 'sections'} selected${
                !isAllYears ? ` · ${selectedYears.join(', ')}` : ''
              }`}
        </span>
        <button
          type="button"
          id={`${idPrefix}-all-sections`}
          onClick={handleToggleAll}
          disabled={yearLocked}
          aria-pressed={isAll}
          className={`px-2.5 py-1 text-[11px] font-bold rounded-md border transition-colors flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
            isAll && !yearLocked
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          {isAll && !yearLocked && <Check className="w-3 h-3" />}
          <span>All Sections</span>
        </button>
      </div>

      <div
        className={`grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-2 rounded-lg border bg-slate-50/70 dark:bg-slate-950/60 max-h-36 overflow-y-auto transition-colors ${
          yearLocked
            ? 'border-slate-200 dark:border-slate-800 opacity-75'
            : isZeroSelected || mismatchWarning
            ? 'border-amber-400 dark:border-amber-700/80'
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        {yearLocked ? (
          <div className="col-span-full py-2.5 px-2 text-center text-[11px] font-medium text-amber-700 dark:text-amber-300">
            Select at least 1 Year Level (or All Year Levels) above first before picking a section.
          </div>
        ) : availableOptions.length > 0 ? (
          availableOptions.map(section => {
            const checked = !isAll && selected.some(s => s.toLowerCase() === section.toLowerCase());
            return (
              <button
                key={section}
                type="button"
                onClick={() => handleToggleSection(section)}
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
                <span className="truncate font-mono">{section}</span>
              </button>
            );
          })
        ) : (
          <div className="col-span-full py-2.5 px-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
            {sections.length === 0
              ? 'No sections created by admin yet. Add sections in Campus Sections Manager or keep All Sections selected.'
              : `No sections match ${selectedYears.join(', ')}. Choose All Sections or add matching sections in Campus Sections Manager.`}
          </div>
        )}
      </div>

      {yearLocked ? (
        <div
          role="alert"
          className={`px-3 py-2 rounded-lg border text-[11px] font-medium flex items-center gap-2 transition-colors ${
            hasError
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800/70 text-amber-800 dark:text-amber-300'
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Pick a Target Year Level first before choosing a section.</span>
        </div>
      ) : mismatchWarning ? (
        <div
          role="alert"
          className="px-3 py-2 rounded-lg border text-[11px] font-medium flex items-center gap-2 bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{mismatchWarning}</span>
        </div>
      ) : isZeroSelected ? (
        <div
          role="alert"
          className={`px-3 py-2 rounded-lg border text-[11px] font-medium flex items-center gap-2 transition-colors ${
            hasError
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800/70 text-amber-800 dark:text-amber-300'
          }`}
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>
            {availableOptions.length > 0
              ? 'No section selected. Pick at least 1 matching section or choose All Sections before saving the event.'
              : 'No matching sections available yet. Choose All Sections or add a matching section in Campus Sections Manager first.'}
          </span>
        </div>
      ) : null}
    </div>
  );
};
