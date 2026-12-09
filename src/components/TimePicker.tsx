import React, { useState, useEffect, useRef } from 'react';
import { Clock, X, ChevronUp, ChevronDown } from 'lucide-react';

interface TimePickerProps {
  label?: string;
  value: string; // Format: "HH:mm" (24-hour, e.g. "08:30" or "13:00")
  onChange: (value: string) => void;
  required?: boolean;
}

/**
 * Converts 24-hour "HH:mm" string to 12-hour parts { hour, minute, period }
 */
function parse24Hour(timeStr: string): { hour: number; minute: number; period: 'AM' | 'PM' } {
  if (!timeStr || !timeStr.includes(':')) {
    return { hour: 8, minute: 30, period: 'AM' };
  }
  const [hStr, mStr] = timeStr.split(':');
  let h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10) || 0;

  if (isNaN(h)) h = 8;
  const period: 'AM' | 'PM' = h >= 12 ? 'PM' : 'AM';
  let hour12 = h % 12;
  if (hour12 === 0) hour12 = 12;

  return { hour: hour12, minute: m, period };
}

/**
 * Converts 12-hour parts to 24-hour "HH:mm" string
 */
function to24Hour(hour12: number, minute: number, period: 'AM' | 'PM'): string {
  let h24 = hour12;
  if (period === 'AM') {
    if (h24 === 12) h24 = 0;
  } else {
    // PM
    if (h24 !== 12) h24 += 12;
  }
  const hh = String(h24).padStart(2, '0');
  const mm = String(Math.max(0, Math.min(59, minute))).padStart(2, '0');
  return `${hh}:${mm}`;
}

export const TimePicker: React.FC<TimePickerProps> = ({
  label,
  value,
  onChange,
  required
}) => {
  const { hour, minute, period } = parse24Hour(value);

  // Local editing strings
  const [hourText, setHourText] = useState<string>(String(hour).padStart(2, '0'));
  const [minText, setMinText] = useState<string>(String(minute).padStart(2, '0'));
  const [isHourFocused, setIsHourFocused] = useState(false);
  const [isMinFocused, setIsMinFocused] = useState(false);

  // Scroll popup dropdown state
  const [showScrollPicker, setShowScrollPicker] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hourInputRef = useRef<HTMLInputElement>(null);
  const minInputRef = useRef<HTMLInputElement>(null);

  const hoursScrollRef = useRef<HTMLDivElement>(null);
  const minutesScrollRef = useRef<HTMLDivElement>(null);

  // Sync from outside props when not focused
  useEffect(() => {
    if (!isHourFocused) {
      setHourText(String(hour).padStart(2, '0'));
    }
  }, [hour, isHourFocused]);

  useEffect(() => {
    if (!isMinFocused) {
      setMinText(String(minute).padStart(2, '0'));
    }
  }, [minute, isMinFocused]);

  // Click outside listener
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setShowScrollPicker(false);
      }
    };
    if (showScrollPicker) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showScrollPicker]);

  // When popup opens, auto-scroll to current hour & minute
  useEffect(() => {
    if (showScrollPicker) {
      setTimeout(() => {
        if (hoursScrollRef.current) {
          const selectedHourBtn = hoursScrollRef.current.querySelector<HTMLElement>(`[data-hour="${hour}"]`);
          if (selectedHourBtn) {
            selectedHourBtn.scrollIntoView({ block: 'center', behavior: 'smooth' });
          }
        }
        if (minutesScrollRef.current) {
          const selectedMinBtn = minutesScrollRef.current.querySelector<HTMLElement>(`[data-minute="${minute}"]`);
          if (selectedMinBtn) {
            selectedMinBtn.scrollIntoView({ block: 'center', behavior: 'smooth' });
          }
        }
      }, 50);
    }
  }, [showScrollPicker, hour, minute]);

  // Handle typing in Hour input
  const handleHourChange = (raw: string) => {
    const numeric = raw.replace(/\D/g, '');
    
    // If empty, let user clear
    if (numeric === '') {
      setHourText('');
      return;
    }

    // Take at most 2 digits
    const cleanDigits = numeric.slice(-2);
    setHourText(cleanDigits);

    const val = parseInt(cleanDigits, 10);
    if (!isNaN(val) && val >= 1 && val <= 12) {
      onChange(to24Hour(val, minute, period));
      // If 2 digits typed or single digit > 1 (e.g. 2-9), advance focus to minute input
      if (cleanDigits.length === 2 || val >= 2) {
        minInputRef.current?.focus();
        minInputRef.current?.select();
      }
    }
  };

  const handleHourBlur = () => {
    setIsHourFocused(false);
    let h = parseInt(hourText, 10);
    if (isNaN(h) || h < 1) h = 12;
    if (h > 12) h = 12;
    setHourText(String(h).padStart(2, '0'));
    onChange(to24Hour(h, minute, period));
  };

  const handleHourKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const nextH = hour === 12 ? 1 : hour + 1;
      setHourText(String(nextH).padStart(2, '0'));
      onChange(to24Hour(nextH, minute, period));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const prevH = hour === 1 ? 12 : hour - 1;
      setHourText(String(prevH).padStart(2, '0'));
      onChange(to24Hour(prevH, minute, period));
    } else if (e.key === 'Tab' || e.key === ':' || e.key === 'Enter') {
      if (e.key === ':') e.preventDefault();
      minInputRef.current?.focus();
      minInputRef.current?.select();
    }
  };

  // Handle typing in Minute input
  const handleMinChange = (raw: string) => {
    const numeric = raw.replace(/\D/g, '');
    
    if (numeric === '') {
      setMinText('');
      return;
    }

    const cleanDigits = numeric.slice(-2);
    setMinText(cleanDigits);

    const val = parseInt(cleanDigits, 10);
    if (!isNaN(val) && val >= 0 && val <= 59) {
      onChange(to24Hour(hour, val, period));
    }
  };

  const handleMinBlur = () => {
    setIsMinFocused(false);
    let m = parseInt(minText, 10);
    if (isNaN(m) || m < 0) m = 0;
    if (m > 59) m = 59;
    setMinText(String(m).padStart(2, '0'));
    onChange(to24Hour(hour, m, period));
  };

  const handleMinKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const nextM = minute >= 59 ? 0 : minute + 1;
      setMinText(String(nextM).padStart(2, '0'));
      onChange(to24Hour(hour, nextM, period));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const prevM = minute <= 0 ? 59 : minute - 1;
      setMinText(String(prevM).padStart(2, '0'));
      onChange(to24Hour(hour, prevM, period));
    }
  };

  // AM / PM Button Selection (pick with click, no typing)
  const handlePeriodClick = (newPeriod: 'AM' | 'PM') => {
    onChange(to24Hour(hour, minute, newPeriod));
  };

  // Scroll picker selections
  const selectScrollHour = (h: number) => {
    setHourText(String(h).padStart(2, '0'));
    onChange(to24Hour(h, minute, period));
  };

  const selectScrollMinute = (m: number) => {
    setMinText(String(m).padStart(2, '0'));
    onChange(to24Hour(hour, m, period));
  };

  const hoursList = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  // 60 minutes for complete scroll control
  const allMinutesList = Array.from({ length: 60 }, (_, i) => i);

  return (
    <div className="space-y-1.5 relative" ref={containerRef}>
      {label && (
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      {/* Main Composite Input Box */}
      <div className="flex items-stretch rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 shadow-2xs hover:border-slate-400 dark:hover:border-slate-600 focus-within:ring-2 focus-within:ring-indigo-500/25 focus-within:border-indigo-600 dark:focus-within:border-indigo-400 transition-all overflow-hidden h-9">
        
        {/* Clickable Clock Icon button */}
        <button
          type="button"
          onClick={() => setShowScrollPicker(!showScrollPicker)}
          className="px-2.5 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors border-r border-slate-200 dark:border-slate-800 cursor-pointer"
          title="Click clock icon to scroll & pick time"
          aria-label="Open scrollable time picker"
        >
          <Clock className={`w-3.5 h-3.5 transition-transform ${showScrollPicker ? 'text-indigo-600 dark:text-indigo-400 scale-110' : ''}`} />
        </button>

        {/* Typable digits section */}
        <div className="flex items-center gap-1 px-2.5 py-1 flex-1 min-w-0">
          <input
            ref={hourInputRef}
            type="text"
            inputMode="numeric"
            value={hourText}
            onFocus={(e) => {
              setIsHourFocused(true);
              e.target.select();
            }}
            onChange={(e) => handleHourChange(e.target.value)}
            onBlur={handleHourBlur}
            onKeyDown={handleHourKeyDown}
            className="w-8 text-center text-xs font-mono font-bold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none focus:bg-indigo-50 dark:focus:bg-indigo-950/60 focus:text-indigo-900 dark:focus:text-indigo-200 rounded py-0.5 selection:bg-indigo-200 dark:selection:bg-indigo-800 cursor-text"
            title="Type Hour (1-12) or use Arrow Up/Down"
            placeholder="08"
          />

          <span className="text-slate-400 dark:text-slate-500 font-bold text-xs select-none">:</span>

          <input
            ref={minInputRef}
            type="text"
            inputMode="numeric"
            value={minText}
            onFocus={(e) => {
              setIsMinFocused(true);
              e.target.select();
            }}
            onChange={(e) => handleMinChange(e.target.value)}
            onBlur={handleMinBlur}
            onKeyDown={handleMinKeyDown}
            className="w-8 text-center text-xs font-mono font-bold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none focus:bg-indigo-50 dark:focus:bg-indigo-950/60 focus:text-indigo-900 dark:focus:text-indigo-200 rounded py-0.5 selection:bg-indigo-200 dark:selection:bg-indigo-800 cursor-text"
            title="Type Minute (00-59) or use Arrow Up/Down"
            placeholder="30"
          />
        </div>

        {/* Vertical divider */}
        <div className="w-px bg-slate-200 dark:bg-slate-800 self-stretch my-1 shrink-0" />

        {/* AM / PM Pick Only */}
        <div className="flex items-center p-1 bg-slate-50 dark:bg-slate-900 gap-1 shrink-0 select-none">
          <button
            type="button"
            onClick={() => handlePeriodClick('AM')}
            className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
              period === 'AM'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
            title="Pick AM"
          >
            AM
          </button>
          <button
            type="button"
            onClick={() => handlePeriodClick('PM')}
            className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
              period === 'PM'
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
            title="Pick PM"
          >
            PM
          </button>
        </div>
      </div>

      {/* CLOCK POPUP DROPDOWN */}
      {showScrollPicker && (
        <div
          ref={dropdownRef}
          className="absolute left-0 top-full mt-1.5 z-50 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-3 w-68 sm:w-72 text-xs space-y-3"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <span className="font-bold text-slate-800 dark:text-slate-100 text-xs flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Scroll & Select Time</span>
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/70 px-2 py-0.5 rounded text-[11px]">
                {String(hour).padStart(2, '0')}:{String(minute).padStart(2, '0')} {period}
              </span>
              <button
                type="button"
                onClick={() => setShowScrollPicker(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                title="Close time picker"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* AM / PM Picker inside scroll popup */}
          <div className="flex items-center justify-center p-1 bg-slate-100 dark:bg-slate-950 rounded-lg gap-1.5 select-none">
            <button
              type="button"
              onClick={() => handlePeriodClick('AM')}
              className={`flex-1 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                period === 'AM'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800'
              }`}
            >
              AM (Morning)
            </button>
            <button
              type="button"
              onClick={() => handlePeriodClick('PM')}
              className={`flex-1 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                period === 'PM'
                  ? 'bg-indigo-600 text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800'
              }`}
            >
              PM (Afternoon)
            </button>
          </div>

          {/* Dual Scrollable Columns */}
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="bg-slate-50/80 dark:bg-slate-950/70 rounded-lg p-1.5 border border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between px-1 mb-1 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                <span>Hour</span>
                <span className="text-[9px] text-slate-400 dark:text-slate-500 font-normal">1 - 12</span>
              </div>
              <div
                ref={hoursScrollRef}
                className="max-h-40 overflow-y-auto space-y-1 pr-1 overscroll-contain scroll-smooth"
                style={{ scrollbarWidth: 'thin' }}
              >
                {hoursList.map(h => (
                  <button
                    key={h}
                    data-hour={h}
                    type="button"
                    onClick={() => selectScrollHour(h)}
                    className={`w-full py-1.5 text-xs font-mono rounded-md font-bold transition-all cursor-pointer ${
                      hour === h
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hover:text-indigo-600 dark:hover:text-indigo-400'
                    }`}
                  >
                    {String(h).padStart(2, '0')}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-slate-50/80 dark:bg-slate-950/70 rounded-lg p-1.5 border border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between px-1 mb-1 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                <span>Minute</span>
                <span className="text-[9px] text-slate-400 dark:text-slate-500 font-normal">00 - 59</span>
              </div>
              <div
                ref={minutesScrollRef}
                className="max-h-40 overflow-y-auto space-y-1 pr-1 overscroll-contain scroll-smooth"
                style={{ scrollbarWidth: 'thin' }}
              >
                {allMinutesList.map(m => (
                  <button
                    key={m}
                    data-minute={m}
                    type="button"
                    onClick={() => selectScrollMinute(m)}
                    className={`w-full py-1.5 text-xs font-mono rounded-md font-bold transition-all cursor-pointer ${
                      minute === m
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hover:text-indigo-600 dark:hover:text-indigo-400'
                    }`}
                  >
                    {String(m).padStart(2, '0')}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Quick Presets */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase block">
              Quick Time Presets
            </span>
            <div className="grid grid-cols-3 gap-1">
              {[
                { label: '8:00 AM', val: '08:00' },
                { label: '9:00 AM', val: '09:00' },
                { label: '10:00 AM', val: '10:00' },
                { label: '12:00 PM', val: '12:00' },
                { label: '1:00 PM', val: '13:00' },
                { label: '3:00 PM', val: '15:00' },
              ].map(preset => (
                <button
                  key={preset.val}
                  type="button"
                  onClick={() => {
                    onChange(preset.val);
                    setShowScrollPicker(false);
                  }}
                  className="py-1 px-1 text-[10px] rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-700 dark:hover:text-indigo-300 hover:border-indigo-200 dark:hover:border-indigo-700 font-mono font-medium transition-colors cursor-pointer text-center"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Done Button */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowScrollPicker(false)}
              className="w-full py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-indigo-600 text-white hover:bg-slate-800 dark:hover:bg-indigo-500 transition-colors cursor-pointer text-center"
            >
              Done
            </button>
          </div>

        </div>
      )}
    </div>
  );
};
