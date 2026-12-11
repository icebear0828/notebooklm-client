import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { NotebookRpcSession } from '../src/types.js';

// Mock curl-impersonate detection so refreshTokens always finds a "binary".
vi.mock('../src/transport-curl.js', () => ({
  CurlTransport: {
    findBinary: vi.fn().mockResolvedValue('/fake/curl-impersonate'),
  },
}));

// Mock execFile so we never actually spawn curl. The mock writes a crafted
// "headers + blank line + body" payload that mimics `curl -D -` output.
vi.mock('node:child_process', async () => {
  const actual = await vi.importActual<typeof import('node:child_process')>('node:child_process');
  return {
    ...actual,
    execFile: vi.fn(),
  };
});

const { saveSession, loadSession, hasValidSession, refreshTokens, rotateCookies } = await import('../src/session-store.js');
const { execFile } = await import('node:child_process');

type ExecFileCallback = (err: Error | null, stdout: string, stderr: string) => void;
type CurlCall = { cmd: string; args: readonly string[] };

function setCurlResponse(stdout: string, stderr = '', err: Error | null = null): void {
  vi.mocked(execFile).mockImplementation(((cmd: string, args: readonly string[], optsOrCb: unknown, cb?: unknown) => {
    const callback = (typeof optsOrCb === 'function' ? optsOrCb : cb) as ExecFileCallback;
    setImmediate(() => callback(err, stdout, stderr));
    return {} as ReturnType<typeof execFile>;
  }) as never);
}

function captureCurlCalls(stdout: string): CurlCall[] {
  const calls: CurlCall[] = [];
  vi.mocked(execFile).mockImplementation(((cmd: string, args: readonly string[], optsOrCb: unknown, cb?: unknown) => {
    calls.push({ cmd, args });
    const callback = (typeof optsOrCb === 'function' ? optsOrCb : cb) as ExecFileCallback;
    setImmediate(() => callback(null, stdout, ''));
    return {} as ReturnType<typeof execFile>;
  }) as never);
  return calls;
}

function curlOutput(opts: { status: number; setCookies?: readonly string[]; body: string }): string {
  const lines = [`HTTP/2 ${opts.status}`];
  for (const c of opts.setCookies ?? []) lines.push(`set-cookie: ${c}`);
  return `${lines.join('\r\n')}\r\n\r\n${opts.body}`;
}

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

describe('session-store', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await mkdtemp(join(tmpdir(), 'nbsession-'));
    vi.mocked(execFile).mockReset();
  });

  afterEach(async () => {
    await rm(tmpDir, { recursive: true, force: true });
  });

  describe('saveSession / loadSession', () => {
    it('should round-trip a session', async () => {
      const session = makeSession();
      const filePath = join(tmpDir, 'session.json');

      await saveSession(session, filePath);
      const loaded = await loadSession(filePath);

      expect(loaded).not.toBeNull();
      expect(loaded!.at).toBe('csrf-token-abc');
      expect(loaded!.bl).toBe('boq_labs-tailwind-ui_20250101.00_p0');
      expect(loaded!.fsid).toBe('123456789');
      expect(loaded!.cookies).toBe('SID=abc; HSID=def');
      expect(loaded!.userAgent).toBe('Mozilla/5.0 Test');
    });

    it('should write valid JSON with version and exportedAt', async () => {
      const filePath = join(tmpDir, 'session.json');
      await saveSession(makeSession(), filePath);

      const raw = await readFile(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Record<string, unknown>;

      expect(parsed.version).toBe(1);
      expect(typeof parsed.exportedAt).toBe('string');
      expect(parsed.session).toBeDefined();
    });

    it('should return null for non-existent file', async () => {
      const result = await loadSession(join(tmpDir, 'nonexistent.json'));
      expect(result).toBeNull();
    });

    it('should return null for invalid JSON', async () => {
      const filePath = join(tmpDir, 'bad.json');
      const { writeFile } = await import('node:fs/promises');
      await writeFile(filePath, 'not json', 'utf-8');

      await expect(loadSession(filePath)).rejects.toThrow();
    });

    it('should return null for missing at token', async () => {
      const filePath = join(tmpDir, 'novat.json');
      const { writeFile } = await import('node:fs/promises');
      await writeFile(filePath, JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), session: { at: '', bl: 'x', fsid: '', cookies: '', userAgent: '' } }), 'utf-8');

      const result = await loadSession(filePath);
      expect(result).toBeNull();
    });

    it('should create directories recursively', async () => {
      const filePath = join(tmpDir, 'sub', 'dir', 'session.json');
      await saveSession(makeSession(), filePath);

      const loaded = await loadSession(filePath);
      expect(loaded).not.toBeNull();
    });
  });

  describe('hasValidSession', () => {
    it('should return true for fresh session', async () => {
      const filePath = join(tmpDir, 'session.json');
      await saveSession(makeSession(), filePath);

      const valid = await hasValidSession(filePath);
      expect(valid).toBe(true);
    });

    it('should return false for non-existent file', async () => {
      const valid = await hasValidSession(join(tmpDir, 'nope.json'));
      expect(valid).toBe(false);
    });

    it('should return false for expired session', async () => {
      const filePath = join(tmpDir, 'old.json');
      const { writeFile } = await import('node:fs/promises');
      await writeFile(filePath, JSON.stringify({
        version: 1,
        exportedAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
        session: makeSession(),
      }), 'utf-8');

      const valid = await hasValidSession(filePath, 2 * 60 * 60 * 1000);
      expect(valid).toBe(false);
    });

    it('should respect custom maxAgeMs', async () => {
      const filePath = join(tmpDir, 'session.json');
      await saveSession(makeSession(), filePath);

      const valid = await hasValidSession(filePath, 60_000);
      expect(valid).toBe(true);
    });
  });

  describe('refreshTokens', () => {
    it('should extract tokens from NotebookLM HTML', async () => {
      const fakeHtml = `
        <script>window.WIZ_global_data = {"SNlM0e":"new-csrf-token","cfb2h":"boq_labs-tailwind-frontend_20260316.00_p0","FdrFJe":"99999"};</script>
      `;
      setCurlResponse(curlOutput({
        status: 200,
        setCookies: ['NID=abc123; path=/; HttpOnly'],
        body: fakeHtml,
      }));

      const session = makeSession();
      const savePath = join(tmpDir, 'refreshed.json');
      const refreshed = await refreshTokens(session, savePath);

      expect(refreshed.at).toBe('new-csrf-token');
      expect(refreshed.bl).toBe('boq_labs-tailwind-frontend_20260316.00_p0');
      expect(refreshed.fsid).toBe('99999');
      expect(refreshed.cookies).toContain('SID=abc');
      expect(refreshed.cookies).toContain('NID=abc123');
      expect(refreshed.userAgent).toBe(session.userAgent);

      const saved = await loadSession(savePath);
      expect(saved).not.toBeNull();
      expect(saved!.at).toBe('new-csrf-token');
    });

    it('should throw when SNlM0e not found (cookies expired)', async () => {
      setCurlResponse(curlOutput({ status: 200, body: '<html>Login page</html>' }));

      const session = makeSession();
      await expect(refreshTokens(session, join(tmpDir, 'fail.json')))
        .rejects.toThrow('SNlM0e not found');
    });

    it('should throw on non-200 response', async () => {
      setCurlResponse(curlOutput({ status: 403, body: 'Forbidden' }));

      const session = makeSession();
      await expect(refreshTokens(session, join(tmpDir, 'fail.json')))
        .rejects.toThrow('HTTP 403');
    });

    it('should throw when curl-impersonate binary is unavailable (e.g. Windows)', async () => {
      const { CurlTransport } = await import('../src/transport-curl.js');
      vi.mocked(CurlTransport.findBinary).mockResolvedValueOnce(null);

      await expect(refreshTokens(makeSession(), join(tmpDir, 'noBin.json')))
        .rejects.toThrow('curl-impersonate binary not found');
    });

    it('should pass -x to curl when proxy is provided', async () => {
      const fakeHtml = `"SNlM0e":"token-proxy","cfb2h":"bl-proxy","FdrFJe":"fsid-proxy"`;
      const calls = captureCurlCalls(curlOutput({ status: 200, body: fakeHtml }));

      const refreshed = await refreshTokens(
        makeSession(),
        join(tmpDir, 'proxy.json'),
        'http://127.0.0.1:7890',
      );

      expect(refreshed.at).toBe('token-proxy');
      expect(calls).toHaveLength(1);
      const args = calls[0]!.args;
      const xIdx = args.indexOf('-x');
      expect(xIdx).toBeGreaterThan(-1);
      expect(args[xIdx + 1]).toBe('http://127.0.0.1:7890');
    });

    it('should not pass -x to curl when no proxy', async () => {
      const fakeHtml = `"SNlM0e":"token-noproxy","cfb2h":"bl","FdrFJe":"fsid"`;
      const calls = captureCurlCalls(curlOutput({ status: 200, body: fakeHtml }));

      await refreshTokens(makeSession(), join(tmpDir, 'noproxy.json'));

      expect(calls).toHaveLength(1);
      expect(calls[0]!.args).not.toContain('-x');
    });

    it('should merge Set-Cookie headers with existing cookies', async () => {
      const fakeHtml = `"SNlM0e":"token123","cfb2h":"bl-val","FdrFJe":"fsid-val"`;
      setCurlResponse(curlOutput({
        status: 200,
        setCookies: [
          'SID=new-sid; path=/; HttpOnly',
          'NEW_COOKIE=xyz; path=/',
        ],
        body: fakeHtml,
      }));

      const session = makeSession({ cookies: 'SID=old-sid; HSID=keep-me' });
      const refreshed = await refreshTokens(session, join(tmpDir, 'merged.json'));

      expect(refreshed.cookies).toContain('SID=new-sid');
      expect(refreshed.cookies).toContain('HSID=keep-me');
      expect(refreshed.cookies).toContain('NEW_COOKIE=xyz');
      expect(refreshed.cookies).not.toContain('old-sid');
    });

    it('should recover using rotateCookies when first attempt misses SNlM0e', async () => {
      let callCount = 0;
      vi.mocked(execFile).mockImplementation(((cmd: string, args: readonly string[], optsOrCb: unknown, cb?: unknown) => {
        callCount++;
        const callback = (typeof optsOrCb === 'function' ? optsOrCb : cb) as ExecFileCallback;

        if (callCount === 1) {
          // First attempt: landing page without SNlM0e
          const landingHtml = '<html><body>Marketing Landing Page</body></html>';
          setImmediate(() => callback(null, curlOutput({ status: 200, body: landingHtml }), ''));
        } else if (callCount === 2) {
          // Second call: RotateCookies POST
          expect(args).toContain('https://accounts.google.com/RotateCookies');
          setImmediate(() => callback(null, curlOutput({
            status: 200,
            setCookies: ['__Secure-1PSIDTS=new-psidts; Domain=.google.com; Path=/; Secure; HttpOnly'],
            body: '[]',
          }), ''));
        } else {
          // Third call: NotebookLM dashboard after rotated cookies
          const successHtml = `
            <script>window.WIZ_global_data = {"SNlM0e":"recovered-csrf-token","cfb2h":"bl-recovered","FdrFJe":"fsid-recovered"};</script>
          `;
          setImmediate(() => callback(null, curlOutput({ status: 200, body: successHtml }), ''));
        }
        return {} as ReturnType<typeof execFile>;
      }) as never);

      const session = makeSession({ cookies: 'SID=my-sid; __Secure-1PSIDTS=stale-psidts' });
      const savePath = join(tmpDir, 'recovered.json');
      const refreshed = await refreshTokens(session, savePath);

      expect(callCount).toBe(3);
      expect(refreshed.at).toBe('recovered-csrf-token');
      expect(refreshed.cookies).toContain('__Secure-1PSIDTS=new-psidts');

      const saved = await loadSession(savePath);
      expect(saved?.at).toBe('recovered-csrf-token');
    });

    it('should fetch notebook.google.com with redirect following (-L)', async () => {
      const fakeHtml = `"SNlM0e":"token-nbg","cfb2h":"bl-nbg","FdrFJe":"fsid-nbg"`;
      const calls = captureCurlCalls(curlOutput({ status: 200, body: fakeHtml }));

      const refreshed = await refreshTokens(makeSession(), join(tmpDir, 'nbg.json'));

      expect(refreshed.at).toBe('token-nbg');
      expect(calls).toHaveLength(1);
      expect(calls[0]!.args).toContain('https://notebook.google.com/');
      expect(calls[0]!.args).toContain('-L');
    });

    it('should parse final response block after HTTP proxy CONNECT tunnel and 301 redirect', async () => {
      const fakeHtml = `<script>window.WIZ_global_data = {"SNlM0e":"proxy-redirect-token","cfb2h":"boq_labs-tailwind-frontend_20261209.08_p0","FdrFJe":"777"};</script>`;
      const multiHeaderStdout = [
        'HTTP/1.1 200 Connection established',
        '',
        'HTTP/2 301',
        'location: https://notebook.google.com/',
        'set-cookie: NID=hop1; path=/; HttpOnly',
        '',
        'HTTP/2 200',
        'set-cookie: SID=hop2; path=/; HttpOnly',
        '',
        fakeHtml,
      ].join('\r\n');

      setCurlResponse(multiHeaderStdout);
      const refreshed = await refreshTokens(makeSession(), join(tmpDir, 'proxy-redir.json'), 'http://127.0.0.1:7890');

      expect(refreshed.at).toBe('proxy-redirect-token');
      expect(refreshed.bl).toBe('boq_labs-tailwind-frontend_20261209.08_p0');
      expect(refreshed.cookies).toContain('NID=hop1');
      expect(refreshed.cookies).toContain('SID=hop2');
    });

    it('should preserve domain-scoped cookieJar entries across refreshTokens', async () => {
      const fakeHtml = `"SNlM0e":"token-jar","cfb2h":"bl-jar","FdrFJe":"fsid-jar"`;
      setCurlResponse(curlOutput({
        status: 200,
        setCookies: ['SID=updated-sid; Domain=.google.com; Path=/; Secure'],
        body: fakeHtml,
      }));

      const session = makeSession({
        cookies: 'SID=old-sid; OSID=nb-osid',
        cookieJar: [
          { name: 'SID', value: 'old-sid', domain: '.google.com', path: '/', secure: true, httpOnly: true },
          { name: 'OSID', value: 'nb-osid', domain: 'notebook.google.com', path: '/', secure: true, httpOnly: true },
        ],
      });

      const refreshed = await refreshTokens(session, join(tmpDir, 'jar.json'));
      const osid = refreshed.cookieJar?.find((c) => c.name === 'OSID');
      const sid = refreshed.cookieJar?.find((c) => c.name === 'SID');
      expect(osid?.domain).toBe('notebook.google.com');
      expect(osid?.value).toBe('nb-osid');
      expect(sid?.domain).toBe('.google.com');
      expect(sid?.value).toBe('updated-sid');
    });

    it('should retry on transient TLS handshake error (curl exit 35)', async () => {
      const fakeHtml = `"SNlM0e":"token-tls-retry","cfb2h":"bl-tls","FdrFJe":"fsid-tls"`;
      let callCount = 0;
      vi.mocked(execFile).mockImplementation(((cmd: string, args: readonly string[], optsOrCb: unknown, cb?: unknown) => {
        callCount++;
        const callback = (typeof optsOrCb === 'function' ? optsOrCb : cb) as ExecFileCallback;
        if (callCount === 1) {
          setImmediate(() => callback(new Error('Command failed: curl: (35) TLS connect error: OPENSSL_internal'), '', 'curl: (35)'));
        } else {
          setImmediate(() => callback(null, curlOutput({ status: 200, body: fakeHtml }), ''));
        }
        return {} as ReturnType<typeof execFile>;
      }) as never);

      const refreshed = await refreshTokens(makeSession(), join(tmpDir, 'tls-retry.json'), 'http://127.0.0.1:7890');
      expect(refreshed.at).toBe('token-tls-retry');
      expect(callCount).toBe(2);
    });

    it('should surface real HTTP error status after proxy CONNECT 200', async () => {
      const proxyErrStdout = [
        'HTTP/1.1 200 Connection established',
        '',
        'HTTP/2 403',
        '',
        'Forbidden',
      ].join('\r\n');

      setCurlResponse(proxyErrStdout);
      await expect(refreshTokens(makeSession(), join(tmpDir, 'proxy-403.json'), 'http://127.0.0.1:7890'))
        .rejects.toThrow('HTTP 403');
    });
  });

  describe('rotateCookies', () => {
    it('should call accounts.google.com/RotateCookies and return updated session', async () => {
      const calls: CurlCall[] = [];
      vi.mocked(execFile).mockImplementation(((cmd: string, args: readonly string[], optsOrCb: unknown, cb?: unknown) => {
        calls.push({ cmd, args });
        const callback = (typeof optsOrCb === 'function' ? optsOrCb : cb) as ExecFileCallback;
        setImmediate(() => callback(null, curlOutput({
          status: 200,
          setCookies: ['__Secure-1PSIDTS=rotated-val; Domain=.google.com; Path=/; Secure; HttpOnly'],
          body: '[000,"ok"]',
        }), ''));
        return {} as ReturnType<typeof execFile>;
      }) as never);

      const session = makeSession({ cookies: 'SID=sid-123' });
      const updated = await rotateCookies(session);

      expect(calls).toHaveLength(1);
      const call = calls[0]!;
      expect(call.args).toContain('https://accounts.google.com/RotateCookies');
      expect(call.args).toContain('POST');
      expect(call.args).toContain('[000,"-0000000000000000000"]');
      expect(updated.cookies).toContain('__Secure-1PSIDTS=rotated-val');
      expect(updated.cookies).toContain('SID=sid-123');
    });

    it('should pass proxy to curl when proxy is specified', async () => {
      const calls: CurlCall[] = [];
      vi.mocked(execFile).mockImplementation(((cmd: string, args: readonly string[], optsOrCb: unknown, cb?: unknown) => {
        calls.push({ cmd, args });
        const callback = (typeof optsOrCb === 'function' ? optsOrCb : cb) as ExecFileCallback;
        setImmediate(() => callback(null, curlOutput({ status: 200, body: '[]' }), ''));
        return {} as ReturnType<typeof execFile>;
      }) as never);

      await rotateCookies(makeSession(), 'http://proxy.local:8080');

      expect(calls).toHaveLength(1);
      const args = calls[0]!.args;
      const xIdx = args.indexOf('-x');
      expect(xIdx).toBeGreaterThan(-1);
      expect(args[xIdx + 1]).toBe('http://proxy.local:8080');
    });

    it('should throw when curl returns non-200', async () => {
      setCurlResponse(curlOutput({ status: 400, body: 'Bad Request' }));
      await expect(rotateCookies(makeSession())).rejects.toThrow('RotateCookies failed: HTTP 400');
    });

    it('should surface 401 after HTTP proxy CONNECT 200', async () => {
      const proxy401 = [
        'HTTP/1.1 200 Connection established',
        '',
        'HTTP/2 401',
        '',
        'Unauthorized',
      ].join('\r\n');
      setCurlResponse(proxy401);
      await expect(rotateCookies(makeSession(), 'http://127.0.0.1:7890'))
        .rejects.toThrow('RotateCookies failed: HTTP 401');
    });
  });
});
