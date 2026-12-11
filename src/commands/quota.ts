/**
 * Human-readable formatter for `notebooklm quota` (ListQuotaSummary / EylDcb).
 */

import type { QuotaActionStatus, QuotaSummary, QuotaWindow } from '../types.js';

export interface FormatQuotaOptions {
  /** Include unlabeled internal action codes in the table. Default: false. */
  all?: boolean;
}

const WINDOW_ORDER: Readonly<Record<string, number>> = {
  current: 0,
  weekly: 1,
  unknown: 2,
};

function windowTag(w: QuotaWindow): string {
  if (w.window === 'current') return 'current (5h)';
  if (w.window === 'weekly') return 'weekly  (7d)';
  return `window  (#${w.windowCode})`;
}

function formatCostPercent(cost: number | undefined): string {
  if (cost === undefined) return '-';
  if (cost >= 0.1) return `${cost.toFixed(2)}%`;
  if (cost >= 0.01) return `${cost.toFixed(3)}%`;
  return `${cost.toFixed(4)}%`;
}

function actionDisplayName(a: QuotaActionStatus): string {
  return a.label ?? `action #${a.action}`;
}

export function formatQuotaSummary(
  summary: QuotaSummary,
  options: FormatQuotaOptions = {},
): string {
  if (summary.windows.length === 0 && summary.actions.length === 0) {
    return 'No usage quota summary returned by server for this account.';
  }

  const lines: string[] = [];

  const sortedWindows = [...summary.windows].sort(
    (a, b) => (WINDOW_ORDER[a.window] ?? 9) - (WINDOW_ORDER[b.window] ?? 9),
  );
  for (const w of sortedWindows) {
    const reset = w.resetAt ? `  (resets ${w.resetAt})` : '';
    lines.push(
      `${windowTag(w)}: ${w.percentageUsed.toFixed(2).padStart(6)}% used / ${w.percentageRemaining.toFixed(2).padStart(6)}% left${reset}`,
    );
  }

  const currentWindow = summary.windows.find((w) => w.window === 'current');
  const currentRemaining = currentWindow?.percentageRemaining;

  const showAll = options.all === true;
  const visible = showAll
    ? [...summary.actions]
    : summary.actions.filter((a) => a.label !== undefined);
  const hiddenCount = summary.actions.length - visible.length;

  visible.sort((a, b) => {
    const ca = a.estimatedCostPercent ?? -1;
    const cb = b.estimatedCostPercent ?? -1;
    if (cb !== ca) return cb - ca;
    return a.action - b.action;
  });

  if (visible.length > 0) {
    if (lines.length > 0) lines.push('');
    const nameWidth = Math.max(
      'Action'.length,
      ...visible.map((a) => actionDisplayName(a).length),
    );
    const header = [
      'Action'.padEnd(nameWidth),
      'Status'.padEnd(6),
      'Cost/run'.padStart(9),
      '~Left(5h)'.padStart(10),
      '~Cap(5h)'.padStart(10),
    ].join('  ');
    lines.push(header);
    lines.push('-'.repeat(header.length));

    for (const a of visible) {
      const name = actionDisplayName(a).padEnd(nameWidth);
      const status = (a.allowed ? 'ok' : 'limit').padEnd(6);
      const costStr = formatCostPercent(a.estimatedCostPercent).padStart(9);
      const leftStr =
        currentRemaining !== undefined &&
        a.estimatedCostPercent !== undefined &&
        a.estimatedCostPercent > 0
          ? `~${Math.floor(currentRemaining / a.estimatedCostPercent + 1e-9)}`.padStart(10)
          : '-'.padStart(10);
      const capStr =
        a.estimatedRunsPerWindow !== undefined
          ? `~${a.estimatedRunsPerWindow}`.padStart(10)
          : '-'.padStart(10);
      lines.push([name, status, costStr, leftStr, capStr].join('  '));
    }
  }

  if (hiddenCount > 0) {
    lines.push(
      `(${hiddenCount} unlabeled internal action${hiddenCount === 1 ? '' : 's'} hidden; pass --all to show)`,
    );
  }

  return lines.join('\n');
}
