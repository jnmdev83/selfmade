'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarBlank, CaretLeft, CaretRight, Clock, X } from '@phosphor-icons/react';
import styles from './DatePicker.module.css';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MINUTE_STEPS = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toIsoDate(year, monthIdx, day) {
  return `${year}-${pad2(monthIdx + 1)}-${pad2(day)}`;
}

function parseIsoDate(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const datePart = raw.split('T')[0];
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  if (mo < 0 || mo > 11 || d < 1 || d > 31) return null;
  return { year: y, month: mo, day: d };
}

function parseIsoTime(raw) {
  if (!raw || typeof raw !== 'string' || !raw.includes('T')) {
    return { hour24: 19, minute: 0 };
  }
  const timePart = raw.split('T')[1] || '';
  const m = /^(\d{2}):(\d{2})/.exec(timePart);
  if (!m) return { hour24: 19, minute: 0 };
  return {
    hour24: Math.min(23, Math.max(0, Number(m[1]))),
    minute: Math.min(59, Math.max(0, Number(m[2]))),
  };
}

function to12Hour(hour24) {
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const h = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return { hour12: h, period };
}

function to24Hour(hour12, period) {
  const h = Number(hour12) % 12;
  return period === 'PM' ? h + 12 : h;
}

function formatReadable(value, withTime) {
  const d = parseIsoDate(value);
  if (!d) return '';
  const base = `${pad2(d.day)} ${MONTHS_SHORT[d.month]} ${d.year}`;
  if (!withTime) return base;
  const t = parseIsoTime(value);
  const { hour12, period } = to12Hour(t.hour24);
  return `${base} · ${hour12}:${pad2(t.minute)} ${period}`;
}

function getDaysInMonth(year, monthIdx) {
  return new Date(year, monthIdx + 1, 0).getDate();
}

function makeDateFromTodayOffset(offsetDays) {
  const dt = new Date();
  dt.setHours(0, 0, 0, 0);
  dt.setDate(dt.getDate() + offsetDays);
  return toIsoDate(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

/**
 * Branded, easy-to-use Date & DateTime picker with instant Month/Year dropdowns,
 * smart DOB defaults, quick shortcuts, portal positioning, and mobile sheet UX.
 * Emits standard `YYYY-MM-DD` (or `YYYY-MM-DDTHH:mm` when `withTime` is true).
 */
export default function DatePicker({
  id,
  value = '',
  onChange,
  withTime = false,
  mode = 'date', // 'date' | 'dob' | 'historical'
  placeholder = '',
  required = false,
  disabled = false,
  minDate = '',
  maxDate = '',
  className = '',
}) {
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, isMobile: false });

  const today = useMemo(() => {
    const dt = new Date();
    return {
      year: dt.getFullYear(),
      month: dt.getMonth(),
      day: dt.getDate(),
      iso: toIsoDate(dt.getFullYear(), dt.getMonth(), dt.getDate()),
    };
  }, []);

  const effectiveMaxDate = useMemo(() => {
    if (maxDate) return maxDate;
    if (mode === 'dob') {
      const dt = new Date(today.year - 18, today.month, today.day);
      return toIsoDate(dt.getFullYear(), dt.getMonth(), dt.getDate());
    }
    if (mode === 'historical') {
      return makeDateFromTodayOffset(-30);
    }
    return '';
  }, [maxDate, mode, today]);

  const parsedValue = parseIsoDate(value);
  const parsedTime = parseIsoTime(value);

  const defaultView = useMemo(() => {
    if (parsedValue) return { year: parsedValue.year, month: parsedValue.month };
    if (effectiveMaxDate) {
      const mx = parseIsoDate(effectiveMaxDate);
      if (mx && mode === 'dob') {
        return { year: Math.max(1950, mx.year - 7), month: 0 };
      }
      if (mx && mode === 'historical') {
        return { year: mx.year, month: mx.month };
      }
    }
    return { year: today.year, month: today.month };
  }, [parsedValue?.year, parsedValue?.month, effectiveMaxDate, mode, today.year, today.month]);

  const [viewYear, setViewYear] = useState(defaultView.year);
  const [viewMonth, setViewMonth] = useState(defaultView.month);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (open) {
      setViewYear(defaultView.year);
      setViewMonth(defaultView.month);
    }
  }, [open, defaultView.year, defaultView.month]);

  const yearsList = useMemo(() => {
    const maxY = effectiveMaxDate
      ? parseIsoDate(effectiveMaxDate)?.year || today.year
      : withTime
      ? today.year + 5
      : today.year + 2;
    const minY = minDate
      ? parseIsoDate(minDate)?.year || 1920
      : mode === 'dob'
      ? 1920
      : today.year - 10;
    const arr = [];
    for (let y = maxY; y >= minY; y -= 1) {
      arr.push(y);
    }
    return arr;
  }, [effectiveMaxDate, minDate, mode, today.year, withTime]);

  const recomputePosition = () => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw <= 520) {
      setCoords({ top: 0, left: 0, isMobile: true });
      return;
    }
    const rect = el.getBoundingClientRect();
    const popW = 312;
    const popH = withTime ? 430 : 356;
    const spaceBelow = vh - rect.bottom - 12;
    const openUp = spaceBelow < popH && rect.top > popH;
    const top = openUp ? Math.max(12, rect.top - popH - 6) : Math.min(vh - popH - 12, rect.bottom + 6);
    const left = Math.min(Math.max(12, rect.left), Math.max(12, vw - popW - 12));
    setCoords({ top, left, isMobile: false });
  };

  useEffect(() => {
    if (!open) return undefined;
    recomputePosition();
    const onResizeOrScroll = () => recomputePosition();
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const onPointerDown = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        popoverRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [open, withTime]);

  const isDisabledDay = (iso) => {
    if (minDate && iso < minDate) return true;
    if (effectiveMaxDate && iso > effectiveMaxDate) return true;
    return false;
  };

  const emitValue = (nextDateIso, nextHour24 = parsedTime.hour24, nextMinute = parsedTime.minute) => {
    if (!nextDateIso) {
      onChange?.('');
      return;
    }
    if (withTime) {
      onChange?.(`${nextDateIso}T${pad2(nextHour24)}:${pad2(nextMinute)}`);
    } else {
      onChange?.(nextDateIso);
    }
  };

  const handleSelectDay = (day) => {
    const iso = toIsoDate(viewYear, viewMonth, day);
    if (isDisabledDay(iso)) return;
    emitValue(iso);
    if (!withTime) {
      setOpen(false);
    }
  };

  const stepMonth = (dir) => {
    let m = viewMonth + dir;
    let y = viewYear;
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    if (yearsList.includes(y)) {
      setViewYear(y);
      setViewMonth(m);
    }
  };

  const { hour12, period } = to12Hour(parsedTime.hour24);
  const minuteRounded = MINUTE_STEPS.includes(pad2(parsedTime.minute))
    ? pad2(parsedTime.minute)
    : pad2(parsedTime.minute);
  const minuteOptions = MINUTE_STEPS.includes(minuteRounded)
    ? MINUTE_STEPS
    : [...MINUTE_STEPS, minuteRounded].sort();

  const handleTimeChange = (nextH12, nextMin, nextPeriod) => {
    const baseDate = parsedValue
      ? toIsoDate(parsedValue.year, parsedValue.month, parsedValue.day)
      : toIsoDate(viewYear, viewMonth, Math.min(today.day, getDaysInMonth(viewYear, viewMonth)));
    const safeDate = isDisabledDay(baseDate) ? effectiveMaxDate || today.iso : baseDate;
    emitValue(safeDate, to24Hour(Number(nextH12), nextPeriod), Number(nextMin));
  };

  const cells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = getDaysInMonth(viewYear, viewMonth);
    const list = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      list.push(null);
    }
    for (let d = 1; d <= totalDays; d += 1) {
      list.push(d);
    }
    return list;
  }, [viewYear, viewMonth]);

  const quickPresets = useMemo(() => {
    if (mode === 'dob') return [];
    if (mode === 'historical') {
      return [
        { label: '30d ago', iso: makeDateFromTodayOffset(-30) },
        { label: '60d ago', iso: makeDateFromTodayOffset(-60) },
        { label: '90d ago', iso: makeDateFromTodayOffset(-90) },
      ].filter((p) => !isDisabledDay(p.iso));
    }
    if (withTime) {
      return [
        { label: 'Today', iso: today.iso },
        { label: 'Tomorrow', iso: makeDateFromTodayOffset(1) },
        { label: '+7 days', iso: makeDateFromTodayOffset(7) },
      ].filter((p) => !isDisabledDay(p.iso));
    }
    return [
      { label: 'Today', iso: today.iso },
      { label: 'Yesterday', iso: makeDateFromTodayOffset(-1) },
    ].filter((p) => !isDisabledDay(p.iso));
  }, [mode, withTime, today.iso, effectiveMaxDate, minDate]);

  const displayText = formatReadable(value, withTime);
  const effectivePlaceholder =
    placeholder || (withTime ? 'Select date & time' : mode === 'dob' ? 'Select birth date' : 'Select date');

  return (
    <div className={`${styles.root} ${className}`}>
      {/* Visually hidden input preserves native HTML form required validation */}
      <input
        type="text"
        value={value}
        onChange={() => {}}
        required={required}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden="true"
        className={styles.hiddenValidator}
      />

      <button
        id={id}
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={`${styles.trigger} ${open ? styles.triggerOpen : ''} ${
          !displayText ? styles.triggerPlaceholder : ''
        }`}
      >
        <span className={styles.triggerText}>{displayText || effectivePlaceholder}</span>
        <CalendarBlank size={17} weight="regular" className={styles.triggerIcon} aria-hidden="true" />
      </button>

      {open &&
        mounted &&
        createPortal(
          <>
            {coords.isMobile && (
              <div
                className={styles.backdrop}
                onClick={() => setOpen(false)}
                aria-hidden="true"
              />
            )}
            <div
              ref={popoverRef}
              role="dialog"
              aria-label={withTime ? 'Choose date and time' : 'Choose date'}
              className={`${styles.popover} ${coords.isMobile ? styles.popoverMobile : ''}`}
              style={coords.isMobile ? undefined : { top: `${coords.top}px`, left: `${coords.left}px` }}
            >
              {coords.isMobile && (
                <div className={styles.mobileHead}>
                  <span className={styles.mobileHeadTitle}>
                    {withTime ? 'Select date & time' : mode === 'dob' ? 'Select date of birth' : 'Select date'}
                  </span>
                  <button
                    type="button"
                    className={styles.closeBtn}
                    onClick={() => setOpen(false)}
                    aria-label="Close calendar"
                  >
                    <X size={16} weight="bold" />
                  </button>
                </div>
              )}

              {/* Instant Month & Year Dropdowns + Prev/Next */}
              <div className={styles.header}>
                <button
                  type="button"
                  onClick={() => stepMonth(-1)}
                  className={styles.navBtn}
                  aria-label="Previous month"
                >
                  <CaretLeft size={15} weight="bold" />
                </button>

                <div className={styles.selectGroup}>
                  <select
                    aria-label="Select month"
                    className={styles.headSelect}
                    value={viewMonth}
                    onChange={(e) => setViewMonth(Number(e.target.value))}
                  >
                    {MONTHS.map((name, idx) => (
                      <option key={name} value={idx}>
                        {name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Select year"
                    className={`${styles.headSelect} ${styles.yearSelect}`}
                    value={viewYear}
                    onChange={(e) => setViewYear(Number(e.target.value))}
                  >
                    {yearsList.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => stepMonth(1)}
                  className={styles.navBtn}
                  aria-label="Next month"
                >
                  <CaretRight size={15} weight="bold" />
                </button>
              </div>

              <div className={styles.weekdays}>
                {WEEKDAYS.map((wd) => (
                  <span key={wd} className={styles.weekday}>
                    {wd}
                  </span>
                ))}
              </div>

              <div className={styles.grid}>
                {cells.map((day, idx) => {
                  if (!day) return <span key={`empty-${idx}`} />;
                  const iso = toIsoDate(viewYear, viewMonth, day);
                  const isSelected = Boolean(parsedValue && parsedValue.year === viewYear && parsedValue.month === viewMonth && parsedValue.day === day);
                  const isToday = iso === today.iso;
                  const dayDisabled = isDisabledDay(iso);
                  return (
                    <button
                      key={iso}
                      type="button"
                      disabled={dayDisabled}
                      onClick={() => handleSelectDay(day)}
                      className={`${styles.dayBtn} ${isSelected ? styles.daySelected : ''} ${
                        isToday && !isSelected ? styles.dayToday : ''
                      }`}
                      aria-pressed={isSelected}
                      aria-label={`${day} ${MONTHS[viewMonth]} ${viewYear}`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              {withTime && (
                <div className={styles.timeRow}>
                  <span className={styles.timeLabel}>
                    <Clock size={14} aria-hidden="true" />
                    <span>Time</span>
                  </span>
                  <div className={styles.timeControls}>
                    <select
                      aria-label="Hour"
                      className={styles.timeSelect}
                      value={hour12}
                      onChange={(e) => handleTimeChange(e.target.value, parsedTime.minute, period)}
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((h) => (
                        <option key={h} value={h}>
                          {pad2(h)}
                        </option>
                      ))}
                    </select>
                    <span className={styles.colon}>:</span>
                    <select
                      aria-label="Minute"
                      className={styles.timeSelect}
                      value={minuteRounded}
                      onChange={(e) => handleTimeChange(hour12, e.target.value, period)}
                    >
                      {minuteOptions.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <div className={styles.ampmGroup} role="group" aria-label="AM or PM">
                      {['AM', 'PM'].map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => handleTimeChange(hour12, parsedTime.minute, p)}
                          className={`${styles.ampmBtn} ${period === p ? styles.ampmActive : ''}`}
                          aria-pressed={period === p}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className={styles.footer}>
                <div className={styles.presetGroup}>
                  {quickPresets.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className={styles.presetBtn}
                      onClick={() => {
                        const d = parseIsoDate(preset.iso);
                        if (d) {
                          setViewYear(d.year);
                          setViewMonth(d.month);
                        }
                        emitValue(preset.iso);
                        if (!withTime) setOpen(false);
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                  {!required && value && (
                    <button
                      type="button"
                      className={styles.clearBtn}
                      onClick={() => {
                        emitValue('');
                        setOpen(false);
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>

                {withTime && (
                  <button type="button" className={styles.doneBtn} onClick={() => setOpen(false)}>
                    Done
                  </button>
                )}
              </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
