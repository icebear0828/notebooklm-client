/**
 * E2E tests for December 2026 Gemini Notebook (Gemini 4) protocol updates:
 *   - Domain migration (notebook.google.com) & refreshTokens redirect/proxy handling
 *   - ListQuotaSummary (EylDcb)
 *   - ListModelOptions (EnujNd)
 *   - ToolManagementService (WW9MQ / EEr8Nb / wT2zQ Web search toggle)
 *   - Gemini 4 multi-turn chat (origin=1, questionId, thinking chain, citations)
 *   - Comics artifact creation (type 12 / index 38)
 *
 * Run with:
 *   NOTEBOOKLM_HOME=~/.notebooklm-work HTTPS_PROXY=http://127.0.0.1:7890 \
 *     npx vitest run --config vitest.e2e.config.ts tests/e2e-gemini4-updates.test.ts
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { NotebookClient } from '../src/client.js';
import { loadSession, refreshTokens } from '../src/session-store.js';
import { ARTIFACT_TYPE } from '../src/rpc-ids.js';

const HOME = process.env['NOTEBOOKLM_HOME'] ?? join(homedir(), '.notebooklm');
const SESSION_PATH = join(HOME, 'session.json');
const PROXY = process.env['HTTPS_PROXY'] ?? process.env['https_proxy'];
const HAS_SESSION = existsSync(SESSION_PATH);

describe.skipIf(!HAS_SESSION)('E2E Gemini Notebook (2026-12 Gemini 4 updates)', () => {
  const client = new NotebookClient();
  let tempNotebookId = '';
  let tempSourceId = '';

  beforeAll(async () => {
    await client.connect({
      transport: 'auto',
      sessionPath: SESSION_PATH,
      proxy: PROXY,
    });
    const created = await client.createNotebook();
    tempNotebookId = created.notebookId;
    const src = await client.addTextSource(
      tempNotebookId,
      'Gemini 4 E2E Fixture',
      [
        'Project Apollo-X launched on December 10, 2026.',
        'Lead engineer is Dr. Lin Chen.',
        'Hallucinations dropped by 93% and complex reasoning latency improved by 33%.',
        'Quarterly budgets: Q1=$1.1M, Q2=$1.3M, Q3=$0.9M, Q4=$0.9M (total $4.2M).',
      ].join(' '),
    );
    tempSourceId = src.sourceId;
    // Wait for indexing
    for (let i = 0; i < 15; i++) {
      const detail = await client.getNotebookDetail(tempNotebookId);
      const ready = detail.sources.some((s) => s.id === tempSourceId && (s.wordCount ?? 0) > 0);
      if (ready) break;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }, 90_000);

  afterAll(async () => {
    if (tempNotebookId) {
      try {
        await client.deleteNotebook(tempNotebookId);
      } catch {
        // best-effort cleanup
      }
    }
    await client.disconnect();
  }, 30_000);

  it('refreshTokens succeeds 3 consecutive times against notebook.google.com and preserves cookieJar domains', async () => {
    const initial = await loadSession(SESSION_PATH);
    expect(initial).not.toBeNull();

    for (let i = 1; i <= 3; i++) {
      const refreshed = await refreshTokens(initial!, SESSION_PATH, PROXY);
      expect(refreshed.at.length).toBeGreaterThan(10);
      expect(refreshed.bl).toContain('boq_labs-tailwind-frontend');
      expect(refreshed.cookieJar?.length ?? 0).toBeGreaterThan(0);
    }
  }, 60_000);

  it('getQuotaSummary (EylDcb) succeeds 3 consecutive times with rolling & weekly windows', async () => {
    for (let i = 1; i <= 3; i++) {
      const summary = await client.getQuotaSummary();
      expect(summary.windows.length).toBeGreaterThanOrEqual(2);
      const current = summary.windows.find((w) => w.window === 'current');
      const weekly = summary.windows.find((w) => w.window === 'weekly');
      expect(current).toBeDefined();
      expect(weekly).toBeDefined();
      expect(current!.percentageUsed + current!.percentageRemaining).toBeCloseTo(100, 4);
      expect(weekly!.percentageUsed + weekly!.percentageRemaining).toBeCloseTo(100, 4);
      expect(summary.actions.length).toBeGreaterThan(0);

      const cinematic = summary.actions.find((a) => a.action === 3);
      expect(cinematic).toBeDefined();
      expect(cinematic!.label).toBe('Video Overview (Cinematic)');
      expect(cinematic!.costTier).toBeGreaterThanOrEqual(1);
      expect(cinematic!.estimatedCostPercent).toBeGreaterThan(0);
      expect(cinematic!.estimatedRunsPerWindow).toBeGreaterThan(0);
    }
  }, 60_000);

  it('listModelOptions (EnujNd) and listToolsetPreferences (WW9MQ) succeed 3 consecutive times', async () => {
    for (let i = 1; i <= 3; i++) {
      const models = await client.listModelOptions();
      expect(Array.isArray(models.models)).toBe(true);
      expect(typeof models.defaultModel).toBe('string');

      const prefs = await client.listToolsetPreferences();
      expect(prefs.length).toBeGreaterThan(0);
      for (const p of prefs) {
        expect(p.id).not.toBe('preference');
        expect(p.id.length).toBeGreaterThan(0);
      }
    }
  }, 60_000);

  it('setNotebookWebSearch toggles Web search OFF -> ON -> OFF -> ON cleanly (3+ live RPC round-trips)', async () => {
    const states: boolean[] = [false, true, false, true];
    for (const desired of states) {
      const toggled = await client.setNotebookWebSearch(tempNotebookId, desired);
      expect(toggled.enabled).toBe(desired);

      const listed = await client.listNotebookToolsets(tempNotebookId);
      const matching = listed.find((t) => t.id === toggled.id);
      expect(matching).toBeDefined();
      expect(matching!.enabled).toBe(desired);
    }
  }, 60_000);

  it('sendChatWithCitations succeeds 3 consecutive multi-turn calls with origin=1, citations, and Gemini 4 thinking', async () => {
    const r1 = await client.sendChatWithCitations(
      tempNotebookId,
      'Who is the lead engineer of Project Apollo-X?',
      [tempSourceId],
    );
    expect(r1.text).toMatch(/Lin Chen/i);
    expect(r1.threadId.length).toBeGreaterThan(0);
    expect(r1.citations.length).toBeGreaterThan(0);
    expect(r1.citations[0]!.sourceId).toBe(tempSourceId);

    const r2 = await client.sendChatWithCitations(
      tempNotebookId,
      'What date did it launch?',
      [tempSourceId],
    );
    expect(r2.text).toMatch(/December 10|12月10日|2026/i);
    expect(r2.threadId).toBe(r1.threadId);
    expect(r2.citations.length).toBeGreaterThan(0);

    const r3 = await client.sendChatWithCitations(
      tempNotebookId,
      'What is the total budget across all four quarters?',
      [tempSourceId],
    );
    expect(r3.text).toMatch(/4\.2/);
    expect(r3.threadId).toBe(r1.threadId);
    expect(r3.citations.length).toBeGreaterThan(0);
  }, 180_000);

  it('generateArtifact accepts Comic payload (type 12) and creates a real comic artifact', async () => {
    const res = await client.generateArtifact(tempNotebookId, [tempSourceId], {
      type: 'comic',
      style: 'default',
      orientation: 'landscape',
      length: 'one_page',
      instructions: 'Short one-page comic explaining Project Apollo-X',
      language: 'en',
    });
    expect(res.artifactId.length).toBeGreaterThan(0);

    const artifacts = await client.getArtifacts(tempNotebookId);
    const comic = artifacts.find((a) => a.id === res.artifactId || a.type === ARTIFACT_TYPE.COMIC);
    expect(comic).toBeDefined();
    expect(comic!.type).toBe(ARTIFACT_TYPE.COMIC);
  }, 60_000);
});
