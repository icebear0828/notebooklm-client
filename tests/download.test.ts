import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { NotebookRpcSession } from '../src/types.js';

vi.mock('../src/transport-curl.js', () => ({
  CurlTransport: {
    findBinary: vi.fn().mockResolvedValue('/fake/curl-impersonate'),
  },
}));

vi.mock('node:child_process', async () => {
  const actual = await vi.importActual<typeof import('node:child_process')>('node:child_process');
  return {
    ...actual,
    execFile: vi.fn(),
  };
});

const {
  isHtmlResponse,
  classifyDownloadHtml,
  saveDownloadDiagnosticHtml,
  downloadFileHttp,
} = await import('../src/download.js');
const { setHomeDir } = await import('../src/paths.js');
const { execFile } = await import('node:child_process');

type ExecFileCallback = (err: Error | null, stdout: string, stderr: string) => void;

function makeSession(overrides: Partial<NotebookRpcSession> = {}): NotebookRpcSession {
  return {
    at: 'csrf-token-abc',
    bl: 'boq_labs-tailwind-ui_20250101.00_p0',
    fsid: '123456789',
    cookies: 'SID=abc; HSID=def',
    userAgent: 'Mozilla/5.0 Test',
    ...overrides,
  };
}

/**
 * Mock curl `-o <filePath>` writes. Each call pulls the next payload from `responses`
 * (or repeats the last entry when fewer payloads than attempts are supplied).
 */
function mockCurlWrites(responses: readonly (Buffer | string)[]): void {
  let callIndex = 0;
  vi.mocked(execFile).mockImplementation(((
    _cmd: string,
    args: readonly string[],
    optsOrCb: unknown,
    cb?: unknown,
  ) => {
    const callback = (typeof optsOrCb === 'function' ? optsOrCb : cb) as ExecFileCallback;
    const outIdx = args.indexOf('-o');
    const outPath = outIdx >= 0 ? args[outIdx + 1] : undefined;
    const payload = responses[Math.min(callIndex, responses.length - 1)]!;
    callIndex++;
    if (outPath) {
      writeFileSync(outPath, payload);
    }
    setImmediate(() => callback(null, '', ''));
    return {} as ReturnType<typeof execFile>;
  }) as never);
}

describe('download HTML classification', () => {
  it('detects HTML regardless of DOCTYPE casing or leading whitespace', () => {
    expect(isHtmlResponse(Buffer.from('<!doctype html><html><body>hi</body></html>'))).toBe(true);
    expect(isHtmlResponse(Buffer.from('  \n<!DOCTYPE HTML><HTML><BODY>hi</BODY></HTML>'))).toBe(true);
    expect(isHtmlResponse(Buffer.from('<html><head><title>404</title></head></html>'))).toBe(true);
  });

  it('returns false for binary media buffers', () => {
    const fakeMp4 = Buffer.from([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(isHtmlResponse(fakeMp4)).toBe(false);
    expect(isHtmlResponse(fakePng)).toBe(false);
  });

  it('classifies Google sign-in and 401/403 pages as auth', () => {
    const loginHtml = '<!DOCTYPE html><html><head><title>Sign in - Google Accounts</title></head><body>accounts.google.com/ServiceLogin</body></html>';
    const d1 = classifyDownloadHtml(loginHtml);
    expect(d1.category).toBe('auth');
    expect(d1.title).toBe('Sign in - Google Accounts');

    const forbiddenHtml = '<!doctype html><html><head><title>Error 403 (Forbidden)!!1</title></head><body>403 Forbidden</body></html>';
    expect(classifyDownloadHtml(forbiddenHtml).category).toBe('auth');
  });

  it('classifies throttling and 429 pages as rate_limit', () => {
    const html = '<!DOCTYPE html><html><head><title>Error 429 (Too Many Requests)</title></head><body>Please try again later.</body></html>';
    const d = classifyDownloadHtml(html);
    expect(d.category).toBe('rate_limit');
    expect(d.title).toBe('Error 429 (Too Many Requests)');
  });

  it('classifies 404 / not-found pages as not_found', () => {
    const html = '<!DOCTYPE html><html><head><title>Error 404 (Not Found)!!1</title></head><body>The requested URL was not found on this server.</body></html>';
    const d = classifyDownloadHtml(html);
    expect(d.category).toBe('not_found');
    expect(d.title).toBe('Error 404 (Not Found)!!1');
  });

  it('classifies placeholder / loading pages as loading', () => {
    const html = '<!DOCTYPE html><html><head><title>Loading...</title></head><body>Please wait while your audio is still generating.</body></html>';
    const d = classifyDownloadHtml(html);
    expect(d.category).toBe('loading');
    expect(d.title).toBe('Loading...');
  });

  it('falls back to unknown_html and truncates preview to 500 chars', () => {
    const body = 'x'.repeat(800);
    const html = `<!DOCTYPE html><html><head><title>Unexpected\n  Page</title></head><body>${body}</body></html>`;
    const d = classifyDownloadHtml(html);
    expect(d.category).toBe('unknown_html');
    expect(d.title).toBe('Unexpected Page');
    expect(d.preview).toHaveLength(500);
    expect(html.startsWith(d.preview)).toBe(true);
  });
});

describe('downloadFileHttp diagnostics', () => {
  let tmpDir: string;
  let diagDir: string;
  let stderrSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'nb-dl-test-'));
    diagDir = join(tmpDir, 'diagnostics');
    vi.mocked(execFile).mockReset();
    stderrSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(async () => {
    stderrSpy.mockRestore();
    await rm(tmpDir, { recursive: true, force: true });
  });

  it('downloads binary media cleanly without creating diagnostic HTML', async () => {
    const media = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]);
    mockCurlWrites([media]);

    const saved = await downloadFileHttp(
      { session: makeSession(), maxRetries: 3, retryDelayMs: () => 0, diagnosticsDir: diagDir },
      'https://lh3.googleusercontent.com/media',
      tmpDir,
      'audio.mp4',
    );

    expect(saved).toBe(join(tmpDir, 'audio.mp4'));
    expect(await readFile(saved)).toEqual(media);
    expect(existsSync(diagDir)).toBe(false);
  });

  it('fails immediately on auth HTML and dumps diagnostic HTML', async () => {
    const loginHtml = '<!DOCTYPE html><html><head><title>Sign in - Google Accounts</title></head><body>ServiceLogin</body></html>';
    mockCurlWrites([loginHtml]);

    await expect(
      downloadFileHttp(
        { session: makeSession(), maxRetries: 3, retryDelayMs: () => 0, diagnosticsDir: diagDir },
        'https://lh3.googleusercontent.com/media',
        tmpDir,
        'audio.mp4',
      ),
    ).rejects.toThrow(/CDN rejected cookies.*Diagnostic HTML saved to:/);

    expect(vi.mocked(execFile)).toHaveBeenCalledTimes(1);
    expect(existsSync(join(tmpDir, 'audio.mp4'))).toBe(false);
    const diagFiles = await readdir(diagDir);
    expect(diagFiles).toHaveLength(1);
    expect(await readFile(join(diagDir, diagFiles[0]!), 'utf-8')).toBe(loginHtml);
  });

  it('logs the 500-char HTML preview once across retries and succeeds when CDN catches up', async () => {
    const notFoundHtml = '<!DOCTYPE html><html><head><title>Error 404</title></head><body>Not Found</body></html>';
    const media = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    mockCurlWrites([notFoundHtml, notFoundHtml, media]);

    const saved = await downloadFileHttp(
      { session: makeSession(), maxRetries: 3, retryDelayMs: () => 0, diagnosticsDir: diagDir },
      'https://lh3.googleusercontent.com/img',
      tmpDir,
      'infographic.png',
    );

    expect(saved).toBe(join(tmpDir, 'infographic.png'));
    expect(vi.mocked(execFile)).toHaveBeenCalledTimes(3);

    const previewLogs = stderrSpy.mock.calls
      .map((args) => String(args[0]))
      .filter((msg) => msg.includes('first 500 chars'));
    expect(previewLogs).toHaveLength(1);
    expect(previewLogs[0]).toContain('not_found');
    expect(previewLogs[0]).toContain('Error 404');
    expect(existsSync(diagDir)).toBe(false);
  });

  it('dumps full HTML and reports category-specific error when retries are exhausted', async () => {
    const throttleHtml = '<!DOCTYPE html><html><head><title>Error 429</title></head><body>Too Many Requests — please try again later</body></html>';
    mockCurlWrites([throttleHtml]);

    let caughtError: Error | undefined;
    try {
      await downloadFileHttp(
        { session: makeSession(), maxRetries: 3, retryDelayMs: () => 0, diagnosticsDir: diagDir },
        'https://lh3.googleusercontent.com/media',
        tmpDir,
        'audio.mp4',
      );
    } catch (err) {
      caughtError = err as Error;
    }

    expect(caughtError).toBeDefined();
    expect(caughtError!.message).toMatch(/rate limited/i);
    expect(caughtError!.message).toContain('Error 429');
    expect(caughtError!.message).toContain('Diagnostic HTML saved to:');

    const previewLogs = stderrSpy.mock.calls
      .map((args) => String(args[0]))
      .filter((msg) => msg.includes('first 500 chars'));
    expect(previewLogs).toHaveLength(1);

    const diagFiles = await readdir(diagDir);
    expect(diagFiles).toHaveLength(1);
    const dumpedPath = join(diagDir, diagFiles[0]!);
    expect(caughtError!.message).toContain(dumpedPath);
    expect(await readFile(dumpedPath, 'utf-8')).toBe(throttleHtml);
    expect(existsSync(join(tmpDir, 'audio.mp4'))).toBe(false);
  });

  it('defaults diagnostic dumps to <NOTEBOOKLM_HOME>/diagnostics when diagnosticsDir is omitted', async () => {
    setHomeDir(tmpDir);
    try {
      const diagPath = saveDownloadDiagnosticHtml(Buffer.from('<html>not found</html>'), 'slides/1.pdf');
      expect(diagPath.startsWith(join(tmpDir, 'diagnostics', 'download-failure-slides_1.pdf-'))).toBe(true);
      expect(await readFile(diagPath, 'utf-8')).toBe('<html>not found</html>');
    } finally {
      setHomeDir(null);
    }
  });

  it.each([
    {
      label: 'not_found',
      html: '<!DOCTYPE html><html><head><title>Error 404</title></head><body>was not found on this server</body></html>',
      expected: /artifact not found \(404 HTML\)/i,
    },
    {
      label: 'loading',
      html: '<!DOCTYPE html><html><body>Please wait, still generating</body></html>',
      expected: /still generating\/loading/i,
    },
    {
      label: 'unknown_html',
      html: '<!DOCTYPE html><html><head><title>Blank</title></head><body>mystery</body></html>',
      expected: /unexpected HTML response/i,
    },
  ])('reports specific exhausted-retry error for $label', async ({ html, expected }) => {
    mockCurlWrites([html]);

    await expect(
      downloadFileHttp(
        { session: makeSession(), maxRetries: 2, retryDelayMs: () => 0, diagnosticsDir: diagDir },
        'https://lh3.googleusercontent.com/item',
        tmpDir,
        'out.bin',
      ),
    ).rejects.toThrow(expected);
  });
});
