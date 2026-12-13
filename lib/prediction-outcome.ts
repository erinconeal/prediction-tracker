import type { Outcome, TerminalOutcome } from '@/types/prediction';
import { isHttpOrHttpsUrl } from '@/utils/form-helpers';

export type JudgePredictionInput = {
  currentOutcome: Outcome;
  requestedOutcome: TerminalOutcome;
  targetDate: string | null;
  resolutionUrl: string | null;
  now: Date;
};

export type JudgeReason
  = | 'allowed'
    | 'same_outcome'
    | 'already_terminal'
    | 'missing_deadline'
    | 'deadline_not_passed'
    | 'resolution_url_required';

/** Pre-resolution row — no terminal outcome yet (constitution capture / open window). */
export function isStillOpenOutcome(outcome: Outcome): boolean {
  return outcome === 'still_open';
}

/** Terminal lifecycle outcome (Correct / Incorrect / Unresolved / Invalid in constitution §6.3). */
export function isTerminalOutcome(outcome: Outcome): boolean {
  return outcome !== 'still_open';
}

/** Included in accuracy denominator: Correct + Incorrect only (constitution §7.2). */
export function isScoredOutcome(outcome: Outcome): boolean {
  return outcome === 'correct' || outcome === 'incorrect';
}

/**
 * Whether a requested outcome is allowed for this row at `now`.
 * A date-only deadline is a calendar day in America/New_York and stays open through that day.
 * Scoring opens at the next midnight in that zone, 05:00Z in EST and 04:00Z in EDT.
 * A blank or unparseable deadline is `missing_deadline`, not an open window.
 *
 * still_open
 *   deadline America/New_York day ended + http(s) URL -> correct | incorrect
 *   deadline America/New_York day ended               -> unresolved
 *   any time, no URL required            -> invalid
 * correct | incorrect | unresolved
 *   requested invalid                    -> allowed
 *   any other request                    -> already_terminal
 * same requested outcome                 -> same_outcome (no write)
 */
export function judgePredictionOutcome(input: JudgePredictionInput): { reason: JudgeReason } {
  const { currentOutcome, requestedOutcome, targetDate, resolutionUrl, now } = input;

  if (currentOutcome === requestedOutcome) {
    return { reason: 'same_outcome' };
  }

  if (isTerminalOutcome(currentOutcome) && requestedOutcome !== 'invalid') {
    return { reason: 'already_terminal' };
  }

  if (requestedOutcome === 'invalid') {
    return { reason: 'allowed' };
  }

  const deadline = parseDeadlineInstant(targetDate);
  if (!deadline) {
    return { reason: 'missing_deadline' };
  }

  if (!newYorkDayHasEnded(deadline, now)) {
    return { reason: 'deadline_not_passed' };
  }

  if (isScoredOutcome(requestedOutcome) && !isHttpOrHttpsUrl(resolutionUrl ?? '')) {
    return { reason: 'resolution_url_required' };
  }

  return { reason: 'allowed' };
}

/** A trimmed instant, or null when the deadline is blank or not a date. */
function parseDeadlineInstant(targetDate: string | null): Date | null {
  const trimmed = targetDate?.trim() ?? '';
  if (!trimmed) return null;

  const target = new Date(trimmed);
  if (Number.isNaN(target.getTime())) return null;
  return target;
}

/**
 * True once `now` is at or after the America/New_York midnight that follows
 * `target`'s UTC calendar date. That date is the stored YYYY-MM-DD prefix,
 * not the New York local date of the instant.
 */
function newYorkDayHasEnded(target: Date, now: Date): boolean {
  const calendarDateAfterDeadline = new Date(Date.UTC(
    target.getUTCFullYear(),
    target.getUTCMonth(),
    target.getUTCDate() + 1,
  ));

  const opensAt = newYorkMidnightUtc(
    calendarDateAfterDeadline.getUTCFullYear(),
    calendarDateAfterDeadline.getUTCMonth() + 1,
    calendarDateAfterDeadline.getUTCDate(),
  );

  return now.getTime() >= opensAt;
}

/**
 * UTC timestamp of midnight in America/New_York on this calendar date.
 * `month` is 1-based. The instant is 05:00Z during EST and 04:00Z during EDT.
 */
function newYorkMidnightUtc(year: number, month: number, day: number): number {
  // 05:30Z is after New York midnight and before the 2:00 local transition, so the offset is the one at midnight. A noon probe would read the other offset on a transition day.
  const probe = new Date(Date.UTC(year, month - 1, day, 5, 30));
  return Date.UTC(year, month - 1, day) - newYorkOffsetMs(probe);
}

/**
 * America/New_York's offset from UTC in milliseconds at a given instant.
 * The value is negative: −5 hours in EST and −4 hours in EDT.
 */
function newYorkOffsetMs(instant: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);

  const pick = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(part => part.type === type)?.value);

  // turns a New York wall-clock reading back into a UTC timestamp.
  const wallAsUtc = Date.UTC(
    pick('year'),
    pick('month') - 1,
    pick('day'),
    pick('hour'),
    pick('minute'),
    pick('second'),
  );

  return wallAsUtc - instant.getTime();
}
