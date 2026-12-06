import { z } from 'zod';

export const CORE_PAIRS = [
  'EUR/USD', 'GBP/USD', 'USD/JPY', 'USD/CHF', 'AUD/USD',
  'NZD/USD', 'USD/CAD', 'EUR/GBP', 'EUR/JPY', 'GBP/JPY',
] as const;

export const SESSIONS = ['Asia', 'London', 'New York', 'Overlap', 'Other'] as const;
export const DIRECTIONS = ['Buy', 'Sell'] as const;
export const OUTCOMES = ['Win', 'Loss', 'Break-even', 'Open'] as const;

export const DEFAULT_MISTAKES = [
  'Early entry', 'Late entry', 'Chased price', 'Overtrading',
  'Emotional decision', 'Broke trading rules', 'Poor risk management',
  'Exited too early', 'Exited too late', 'No clear setup',
  'Revenge trading', 'None',
] as const;

export const tradeSchema = z.object({
  trade_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format'),
  asset: z.string().trim().min(3, 'Select or enter an asset').max(20),
  session: z.enum(SESSIONS),
  session_note: z.string().trim().max(200).optional().nullable(),
  direction: z.enum(DIRECTIONS),
  outcome: z.enum(OUTCOMES),
  risk_percent: z.coerce.number().positive('Risk must be > 0').max(100),
  planned_rr: z.coerce.number().min(0).max(100).optional().nullable(),
  actual_rr: z.coerce.number().min(-100).max(100).optional().nullable(),
  confidence: z.coerce.number().int().min(1).max(10),
  mistake_tags: z.array(z.string()).default([]),
  learning_notes: z.string().max(5000).optional().nullable(),
  checklist_responses: z.array(z.object({ label: z.string(), checked: z.boolean() })).optional().default([]),
  confirm_unusual_rr: z.boolean().optional(),
}).superRefine((data, ctx) => {
  if (data.outcome !== 'Open' && data.actual_rr !== null && data.actual_rr !== undefined && !data.confirm_unusual_rr) {
    if (data.outcome === 'Win' && data.actual_rr < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['actual_rr'],
        message: 'UNUSUAL_RR: Winning trade has negative realized R. Confirm to save.',
      });
    }
    if (data.outcome === 'Loss' && data.actual_rr > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['actual_rr'],
        message: 'UNUSUAL_RR: Losing trade has positive realized R. Confirm to save.',
      });
    }
  }
});

// CSV Formula-Injection Protection
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = Array.isArray(value) ? value.join('; ') : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}