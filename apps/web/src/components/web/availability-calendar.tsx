'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { getCarAvailability, getDriverAvailability } from '@/lib/api';

type BookedRange = { startDate: string; endDate: string };

export type CalendarStatusLabels = {
  pickStart: string;
  pickReturn: (pickupLabel: string) => string;
  rangeSummary: (start: string, end: string, days: number) => string;
  clear: string;
  selected: string;
  booked: string;
  unavailable: string;
};

export type Props = {
  kind: 'car' | 'driver';
  entityId: string;
  initialBookedRanges: BookedRange[];
  selectedStart: Date | null;
  selectedEnd: Date | null;
  onSelect: (start: Date, end: Date | null) => void;
  statusLabels?: CalendarStatusLabels;
  /** Jump the visible month when a date is chosen from outside the grid. */
  revealDate?: Date | null;
};

const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function dayStart(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
}

function toMonthKey(y: number, m: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

const DEFAULT_STATUS: CalendarStatusLabels = {
  pickStart: 'Click a day to set your pick-up date.',
  pickReturn: (pickupLabel) => `Pick-up: ${pickupLabel} — now click your return date.`,
  rangeSummary: (start, end, days) => `${start} → ${end} · ${days} day(s)`,
  clear: 'clear',
  selected: 'Selected',
  booked: 'Already booked',
  unavailable: 'Unavailable',
};

export function AvailabilityCalendar({
  kind,
  entityId,
  initialBookedRanges,
  selectedStart,
  selectedEnd,
  onSelect,
  statusLabels,
  revealDate,
}: Props) {
  const labels = statusLabels ?? DEFAULT_STATUS;
  const today = dayStart(new Date());
  const initYear = today.getFullYear();
  const initMonth = today.getMonth();

  const [viewYear, setViewYear] = useState(initYear);
  const [viewMonth, setViewMonth] = useState(initMonth);
  const [hoverDate, setHoverDate] = useState<Date | null>(null);
  const [allRanges, setAllRanges] = useState<BookedRange[]>(initialBookedRanges);
  const fetchedMonths = useRef<Set<string>>(new Set([toMonthKey(initYear, initMonth)]));

  async function fetchMonth(y: number, m: number) {
    const key = toMonthKey(y, m);
    if (fetchedMonths.current.has(key)) return;
    fetchedMonths.current.add(key);
    try {
      const data =
        kind === 'car'
          ? await getCarAvailability(entityId, key)
          : await getDriverAvailability(entityId, key);
      setAllRanges(prev => {
        const existingKeys = new Set(prev.map(r => r.startDate + '|' + r.endDate));
        const fresh = data.bookedRanges
          .map(r => ({ startDate: r.startDate, endDate: r.endDate }))
          .filter(r => !existingKeys.has(r.startDate + '|' + r.endDate));
        return fresh.length ? [...prev, ...fresh] : prev;
      });
    } catch { /* ignore */ }
  }

  useEffect(() => {
    void fetchMonth(viewYear, viewMonth);
    const nm = viewMonth === 11 ? 0 : viewMonth + 1;
    const ny = viewMonth === 11 ? viewYear + 1 : viewYear;
    void fetchMonth(ny, nm);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewYear, viewMonth]);

  const revealKey = revealDate
    ? `${revealDate.getFullYear()}-${revealDate.getMonth()}`
    : '';

  useEffect(() => {
    if (!revealDate) return;
    setViewYear(revealDate.getFullYear());
    setViewMonth(revealDate.getMonth());
  // revealKey changes only when the revealed month changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealKey]);

  function isBooked(d: Date): boolean {
    const ds = dayStart(d).getTime();
    return allRanges.some(r => {
      const s = dayStart(new Date(r.startDate)).getTime();
      const e = dayStart(new Date(r.endDate)).getTime();
      return ds >= s && ds <= e;
    });
  }

  function rangeHasConflict(start: Date, end: Date): boolean {
    const cur = new Date(dayStart(start));
    cur.setDate(cur.getDate() + 1);
    while (cur.getTime() < dayStart(end).getTime()) {
      if (isBooked(cur)) return true;
      cur.setDate(cur.getDate() + 1);
    }
    return false;
  }

  function isInRange(d: Date): boolean {
    const start = selectedStart ? dayStart(selectedStart) : null;
    const tentativeEnd = selectedEnd
      ? dayStart(selectedEnd)
      : hoverDate && selectedStart && !selectedEnd
        ? dayStart(hoverDate)
        : null;
    if (!start || !tentativeEnd) return false;
    const ds = dayStart(d).getTime();
    return ds > start.getTime() && ds < tentativeEnd.getTime();
  }

  function handleClick(d: Date) {
    const ds = dayStart(d);
    if (ds.getTime() < today.getTime()) return;
    if (isBooked(ds)) return;

    if (!selectedStart || selectedEnd) {
      onSelect(ds, null);
      return;
    }

    const startDs = dayStart(selectedStart);
    if (ds.getTime() < startDs.getTime()) {
      onSelect(ds, null);
    } else if (sameDay(ds, startDs)) {
      onSelect(startDs, ds);
    } else if (rangeHasConflict(startDs, ds)) {
      onSelect(ds, null);
    } else {
      onSelect(startDs, ds);
    }
  }

  function prevMonth() {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11); }
    else setViewMonth(m => m - 1);
  }

  function nextMonth() {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0); }
    else setViewMonth(m => m + 1);
  }

  const canGoPrev = viewYear > initYear || (viewYear === initYear && viewMonth > initMonth);

  const firstDow = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  type Cell = { date: Date } | null;
  const cells: Cell[] = [
    ...Array<null>(firstDow).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => ({ date: new Date(viewYear, viewMonth, i + 1) })),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const selStart = selectedStart ? dayStart(selectedStart) : null;
  const selEnd = selectedEnd ? dayStart(selectedEnd) : null;

  return (
    <div className="w-full select-none">
      {/* Month navigation */}
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={prevMonth}
          disabled={!canGoPrev}
          className="rounded-full p-1.5 text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-30"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-sm font-bold text-foreground">
          {MONTH_NAMES[viewMonth]} {viewYear}
        </span>
        <button
          type="button"
          onClick={nextMonth}
          className="rounded-full p-1.5 text-foreground transition hover:bg-muted"
          aria-label="Next month"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Day-of-week headers */}
      <div className="mb-1 grid grid-cols-7">
        {DAY_LABELS.map(d => (
          <div key={d} className="py-1 text-center text-[10px] font-black uppercase tracking-wider text-muted-foreground">
            {d}
          </div>
        ))}
      </div>

      {/* Day cells */}
      <div className="grid grid-cols-7">
        {cells.map((cell, idx) => {
          if (!cell) return <div key={`e-${idx}`} className="h-11" />;

          const ds = dayStart(cell.date);
          const isPast = ds.getTime() < today.getTime();
          const booked = isBooked(ds);
          const isStart = selStart ? sameDay(ds, selStart) : false;
          const isEnd = selEnd ? sameDay(ds, selEnd) : false;
          const inRange = isInRange(ds);
          const isToday = sameDay(ds, today);
          const disabled = isPast || booked;

          let dayCls = 'relative z-10 flex h-9 w-9 items-center justify-center rounded-full text-sm ';
          if (isStart || isEnd) {
            dayCls += 'bg-brand font-bold text-white ';
          } else if (booked) {
            dayCls += 'font-medium text-red-400 line-through ';
          } else if (isPast) {
            dayCls += 'font-medium text-neutral-300 ';
          } else if (inRange) {
            dayCls += 'font-semibold text-brand-strong ';
          } else {
            dayCls += 'font-medium text-foreground group-hover:bg-brand-soft group-hover:text-brand-strong ';
          }

          const showRangeBar = (inRange || isStart || isEnd) && !(isStart && isEnd);
          const barLeft = isStart && !isEnd ? 'left-1/2' : 'left-0';
          const barRight = isEnd && !isStart ? 'right-1/2' : 'right-0';

          return (
            <button
              key={ds.toISOString()}
              type="button"
              disabled={disabled}
              onClick={() => handleClick(ds)}
              onMouseEnter={() => {
                if (!disabled && selectedStart && !selectedEnd) setHoverDate(ds);
              }}
              onMouseLeave={() => setHoverDate(null)}
              className={`group relative flex h-11 w-full items-center justify-center touch-manipulation ${
                disabled ? 'cursor-not-allowed' : 'cursor-pointer'
              }`}
              aria-label={ds.toLocaleDateString()}
              aria-pressed={isStart || isEnd}
            >
              {showRangeBar ? (
                <span className={`absolute inset-y-1 ${barLeft} ${barRight} bg-brand-soft`} />
              ) : null}
              <span className={dayCls}>
                <span className={isToday && !isStart && !isEnd ? 'underline underline-offset-2' : ''}>
                  {cell.date.getDate()}
                </span>
              </span>
              {booked ? (
                <span className="absolute bottom-1 left-1/2 z-10 h-1 w-1 -translate-x-1/2 rounded-full bg-red-400" />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Status message + legend */}
      <div className="mt-2 border-t border-neutral-100 pt-2">
        {!selectedStart && (
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">{labels.pickStart}</p>
        )}
        {selectedStart && !selectedEnd && (
          <p className="mb-1.5 text-xs font-medium text-brand">
            {labels.pickReturn(
              dayStart(selectedStart).toLocaleDateString('en', { month: 'short', day: 'numeric' }),
            )}
          </p>
        )}
        {selectedStart && selectedEnd && (
          <p className="mb-1.5 text-xs font-medium text-brand">
            {labels.rangeSummary(
              dayStart(selectedStart).toLocaleDateString('en', { month: 'short', day: 'numeric' }),
              dayStart(selectedEnd).toLocaleDateString('en', { month: 'short', day: 'numeric' }),
              Math.max(1, Math.round((dayStart(selectedEnd).getTime() - dayStart(selectedStart).getTime()) / 86400000)),
            )}
            {' '}
            <button type="button" onClick={() => onSelect(selectedStart, null)} className="ml-1 font-black text-muted-foreground underline hover:text-red-600">
              {labels.clear}
            </button>
          </p>
        )}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-medium text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-brand" /> {labels.selected}
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm border border-red-200 bg-red-50" /> {labels.booked}
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-muted" /> {labels.unavailable}
          </span>
        </div>
      </div>
    </div>
  );
}
