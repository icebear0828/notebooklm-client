import { describe, it, expect } from 'vitest';
import { formatQuotaSummary } from '../src/commands/quota.js';
import type { QuotaSummary } from '../src/types.js';

const SAMPLE_SUMMARY: QuotaSummary = {
  windows: [
    {
      window: 'weekly',
      windowCode: 2,
      percentageUsed: 0.0320675,
      percentageRemaining: 99.9679325,
      resetAt: '2026-12-18T00:17:42.000Z',
    },
    {
      window: 'current',
      windowCode: 1,
      percentageUsed: 10.5,
      percentageRemaining: 89.5,
      resetAt: '2026-12-11T05:17:42.000Z',
    },
  ],
  actions: [
    {
      action: 16,
      label: 'Chat (Agentic / Gemini 4)',
      allowed: true,
      costTier: 1,
      windowCode: 1,
      estimatedCostPercent: 0.03958333333333333,
      estimatedRunsPerWindow: 2526,
    },
    {
      action: 3,
      label: 'Video Overview (Cinematic)',
      allowed: true,
      concurrencyLimit: 6,
      costTier: 4,
      windowCode: 1,
      estimatedCostPercent: 3.6254166666666667,
      estimatedRunsPerWindow: 27,
    },
    {
      action: 10,
      label: 'Quiz',
      allowed: false,
      concurrencyLimit: 6,
      costTier: 1,
      windowCode: 1,
      estimatedCostPercent: 0.03333333333333333,
      estimatedRunsPerWindow: 3000,
    },
    {
      action: 14,
      allowed: true,
      costTier: 1,
      windowCode: 1,
      estimatedCostPercent: 0.0004166666666666667,
      estimatedRunsPerWindow: 240000,
    },
  ],
};

describe('formatQuotaSummary', () => {
  it('shows current (5h) before weekly (7d) with used/remaining percentages and reset times', () => {
    const out = formatQuotaSummary(SAMPLE_SUMMARY);
    const currentIdx = out.indexOf('current');
    const weeklyIdx = out.indexOf('weekly');
    expect(currentIdx).toBeGreaterThanOrEqual(0);
    expect(weeklyIdx).toBeGreaterThan(currentIdx);
    expect(out).toContain('10.50% used');
    expect(out).toContain('89.50% left');
    expect(out).toContain('2026-12-11T05:17:42.000Z');
    expect(out).toContain('0.03% used');
    expect(out).toContain('99.97% left');
  });

  it('sorts known actions by estimated cost descending and computes remaining runs', () => {
    const out = formatQuotaSummary(SAMPLE_SUMMARY);
    const cinematicIdx = out.indexOf('Video Overview (Cinematic)');
    const chatIdx = out.indexOf('Chat (Agentic / Gemini 4)');
    const quizIdx = out.indexOf('Quiz');
    expect(cinematicIdx).toBeGreaterThan(0);
    expect(chatIdx).toBeGreaterThan(cinematicIdx);
    expect(quizIdx).toBeGreaterThan(chatIdx);

    // 89.5 / 3.6254166... = 24 remaining runs vs 27 per full 5h window
    expect(out).toContain('3.63%');
    expect(out).toContain('~24');
    expect(out).toContain('~27');
    expect(out).toContain('limit');
  });

  it('hides unlabeled internal actions by default and shows them with --all', () => {
    const defaultOut = formatQuotaSummary(SAMPLE_SUMMARY);
    expect(defaultOut).not.toContain('action #14');
    expect(defaultOut).toContain('1 unlabeled internal action');

    const allOut = formatQuotaSummary(SAMPLE_SUMMARY, { all: true });
    expect(allOut).toContain('action #14');
    expect(allOut).not.toContain('unlabeled internal action');
  });

  it('returns clear message when summary is empty', () => {
    expect(formatQuotaSummary({ windows: [], actions: [] })).toContain('No usage quota summary');
  });
});
