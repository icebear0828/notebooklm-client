/**
 * Session persistence — save/load NotebookRpcSession to disk.
 *
 * Stored at ~/.notebooklm/session.json by default.
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, writeFileSync, unlinkSync } from 'node:fs';
import { execFile as execFileCb } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CurlTransport } from './transport-curl.js';
import { getSessionPath } from './paths.js';
import { NB_URLS } from './rpc-ids.js';
import type { NotebookRpcSession, SessionCookie } from './types.js';

function execFileAsync(
  cmd: string,
  args: string[],
  opts: { timeout?: number; maxBuffer?: number } = {},
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFileCb(cmd, args, opts, (err, stdout, stderr) => {
      if (err) reject(err);
      else resolve({ stdout: stdout as string, stderr: stderr as string });
    });
  });
}

async function execCurlWithTlsRetry(
  cmd: string,
  args: string[],
  opts: { timeout?: number; maxBuffer?: number } = {},
): Promise<{ stdout: string; stderr: string }> {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await execFileAsync(cmd, args, opts);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isTlsHandshake = /curl:\s*\(35\)|TLS connect error|OPENSSL_internal/i.test(msg);
      if (isTlsHandshake && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 500));
        continue;
      }
      throw err;
    }
  }
  throw new Error('curl-impersonate retry loop exhausted');
}

/**
 * Infer a domain-scoped cookieJar from a flat cookie string.
 * Google downloads (lh3.googleusercontent.com, contribution.usercontent.google.com)
 * require cookies sent with matching domains. CDP export provides this natively;
 * for imported sessions we infer it from cookie naming conventions.
 */
/**
 * Build a basic cookieJar from flat cookie string for API calls.
 *
 * NOTE: This only sets cookies on .google.com — sufficient for RPC calls
 * (notebooklm.google.com) but NOT for downloads from Google CDN domains
 * (lh3.googleusercontent.com, contribution.usercontent.google.com).
 * Downloads require export-session which captures domain-scoped cookies
 * from Chrome CDP (Network.getAllCookies).
 */
function inferCookieJar(cookies: string): SessionCookie[] {
  if (!cookies) return [];

  const jar: SessionCookie[] = [];

  for (const pair of cookies.split(';')) {
    const eq = pair.indexOf('=');
    if (eq <= 0) continue;
    const name = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (!name || !value) continue;

    const secure = name.startsWith('__Secure') || name.startsWith('__Host');
    jar.push({ name, value, domain: '.google.com', path: '/', secure, httpOnly: true });
  }

  return jar;
}

interface StoredSession {
  version: 1;
  exportedAt: string;
  session: NotebookRpcSession;
}

function defaultSessionPath(): string {
  return getSessionPath();
}

/**
 * Save a session to disk.
 */
export async function saveSession(
  session: NotebookRpcSession,
  path?: string,
): Promise<string> {
  const filePath = path ?? defaultSessionPath();
  const dir = join(filePath, '..');

  if (!existsSync(dir)) {
    await mkdir(dir, { recursive: true });
  }

  const stored: StoredSession = {
    version: 1,
    exportedAt: new Date().toISOString(),
    session,
  };

  await writeFile(filePath, JSON.stringify(stored, null, 2), 'utf-8');
  return filePath;
}

/**
 * Load a session from disk. Returns null if file doesn't exist.
 */
export async function loadSession(
  path?: string,
): Promise<NotebookRpcSession | null> {
  const filePath = path ?? defaultSessionPath();

  let raw: string;
  try {
    raw = await readFile(filePath, 'utf-8');
  } catch {
    return null;
  }

  const stored = JSON.parse(raw) as StoredSession;

  if (stored.version !== 1 || !stored.session?.at) {
    return null;
  }

  // Auto-generate cookieJar from flat cookies if missing (import-session compat)
  if (!stored.session.cookieJar?.length && stored.session.cookies) {
    stored.session.cookieJar = inferCookieJar(stored.session.cookies);
  }

  return stored.session;
}

/**
 * Check if a stored session exists and is reasonably fresh.
 * Google sessions typically last hours, not days.
 */
export async function hasValidSession(
  path?: string,
  maxAgeMs = 2 * 60 * 60 * 1000, // 2 hours default
): Promise<boolean> {
  const filePath = path ?? defaultSessionPath();

  let raw: string;
  try {
    raw = await readFile(filePath, 'utf-8');
  } catch {
    return false;
  }

  try {
    const stored = JSON.parse(raw) as StoredSession;
    if (!stored.exportedAt || !stored.session?.at) return false;

    const age = Date.now() - new Date(stored.exportedAt).getTime();
    return age < maxAgeMs;
  } catch {
    return false;
  }
}

const DEFAULT_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function writeNetscapeCookieFile(session: NotebookRpcSession): { filePath: string; cleanup: () => void } {
  const filePath = join(tmpdir(), `.nblm-session-cookies-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const cookieLines = ['# Netscape HTTP Cookie File'];

  if (session.cookieJar && session.cookieJar.length > 0) {
    for (const c of session.cookieJar) {
      const domainFlag = c.domain.startsWith('.') ? 'TRUE' : 'FALSE';
      const secure = c.secure ? 'TRUE' : 'FALSE';
      cookieLines.push(`${c.domain}\t${domainFlag}\t${c.path ?? '/'}\t${secure}\t0\t${c.name}\t${c.value}`);
    }
  } else {
    for (const pair of session.cookies.split(';')) {
      const eq = pair.indexOf('=');
      if (eq <= 0) continue;
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      const secure = name.startsWith('__Secure') || name.startsWith('__Host') ? 'TRUE' : 'FALSE';
      cookieLines.push(`.google.com\tTRUE\t/\t${secure}\t0\t${name}\t${value}`);
    }
  }

  writeFileSync(filePath, cookieLines.join('\n'), 'utf-8');
  return {
    filePath,
    cleanup: () => {
      try { unlinkSync(filePath); } catch { /* ignore cleanup errors */ }
    },
  };
}

/**
 * Parse output from `curl -D -` which may contain multiple consecutive HTTP
 * header blocks — e.g. an HTTP proxy `200 Connection established` tunnel header
 * and/or 301/302 redirect hops before the final response headers and body.
 *
 * Collects `Set-Cookie` across all hops and returns the final status code and body.
 */
function parseCurlDumpedResponse(stdout: string): {
  statusCode: number;
  setCookies: string[];
  body: string;
} {
  let remaining = stdout;
  let statusCode = 0;
  const setCookies: string[] = [];

  while (/^HTTP\/[\d.]+\s+\d{3}/.test(remaining)) {
    const sepMatch = /\r?\n\r?\n/.exec(remaining);
    const rawHeaders = sepMatch ? remaining.slice(0, sepMatch.index) : remaining;
    remaining = sepMatch ? remaining.slice(sepMatch.index + sepMatch[0].length) : '';

    const statusLine = rawHeaders.split(/\r?\n/)[0] ?? '';
    const statusMatch = /^HTTP\/[\d.]+\s+(\d{3})/.exec(statusLine);
    if (statusMatch) {
      statusCode = parseInt(statusMatch[1]!, 10);
    }

    for (const line of rawHeaders.split(/\r?\n/)) {
      const m = /^set-cookie:\s*(.*)$/i.exec(line);
      if (m) setCookies.push(m[1]!);
    }
  }

  return { statusCode, setCookies, body: remaining };
}

/**
 * Rotate Google authentication cookies (specifically __Secure-1PSIDTS / __Secure-3PSIDTS)
 * by calling accounts.google.com/RotateCookies.
 *
 * This provides pure-HTTP session extension without needing a browser.
 */
export async function rotateCookies(
  session: NotebookRpcSession,
  proxy?: string,
): Promise<NotebookRpcSession> {
  const binaryPath = await CurlTransport.findBinary();
  if (!binaryPath) {
    throw new Error('RotateCookies failed: curl-impersonate binary not found');
  }

  const ua = session.userAgent || DEFAULT_USER_AGENT;
  const { filePath: cookieFilePath, cleanup } = writeNetscapeCookieFile(session);

  const args: string[] = [
    '--impersonate', 'chrome136',
    NB_URLS.ROTATE_COOKIES,
    '-s', '-S',
    '--compressed',
    '-D', '-',
    '-b', cookieFilePath,
    '-X', 'POST',
    '--data', '[000,"-0000000000000000000"]',
    '-H', 'Content-Type: application/json',
    '-H', 'Origin: https://accounts.google.com',
    '-H', `User-Agent: ${ua}`,
  ];
  if (proxy) args.push('-x', proxy);

  let stdout: string;
  try {
    const result = await execCurlWithTlsRetry(binaryPath, args, { timeout: 30_000, maxBuffer: 10 * 1024 * 1024 });
    stdout = result.stdout;
    if (result.stderr && result.stderr.includes('curl:')) {
      throw new Error(`curl-impersonate: ${result.stderr.trim()}`);
    }
  } finally {
    cleanup();
  }

  const { statusCode, setCookies } = parseCurlDumpedResponse(stdout);
  if (statusCode !== 200) {
    throw new Error(`RotateCookies failed: HTTP ${statusCode}`);
  }

  const updatedCookies = mergeCookies(session.cookies, setCookies);
  return {
    ...session,
    cookies: updatedCookies,
    cookieJar: mergeCookieJar(session.cookieJar, updatedCookies, setCookies),
  };
}

/**
 * Refresh short-lived tokens (at, bl, fsid) using long-lived cookies.
 *
 * Makes a GET request to the NotebookLM dashboard and extracts
 * WIZ_global_data values from the HTML. No browser needed.
 *
 * Cookies (SID, HSID, etc.) last weeks/months. Tokens (SNlM0e) expire in ~1-2h.
 * This function bridges the gap — as long as cookies are valid, we can
 * keep refreshing tokens indefinitely.
 */
export async function refreshTokens(
  session: NotebookRpcSession,
  savePath?: string,
  proxy?: string,
): Promise<NotebookRpcSession> {
  // Must use curl-impersonate: Google guards this endpoint with cookie-to-TLS
  // fingerprint binding ("CookieMismatch"), which rejects Node/undici even
  // with valid cookies. curl-impersonate reproduces Chrome's TLS + H2 signature.
  const binaryPath = await CurlTransport.findBinary();
  if (!binaryPath) {
    throw new Error('Token refresh failed: curl-impersonate binary not found');
  }

  const fetchDashboard = async (currSession: NotebookRpcSession): Promise<{
    html: string;
    setCookies: string[];
    statusCode: number;
  }> => {
    const ua = currSession.userAgent || DEFAULT_USER_AGENT;
    const { filePath: cookieFilePath, cleanup } = writeNetscapeCookieFile(currSession);

    const args: string[] = [
      '--impersonate', 'chrome136',
      NB_URLS.DASHBOARD,
      '-s', '-S',
      '-L',
      '--max-redirs', '10',
      '--compressed',
      '-D', '-',               // dump response headers to stdout before body
      '-b', cookieFilePath,
      '-H', `User-Agent: ${ua}`,
      '-H', 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      '-H', 'Accept-Language: en-US,en;q=0.9',
    ];
    if (proxy) args.push('-x', proxy);

    let stdout: string;
    try {
      const result = await execCurlWithTlsRetry(binaryPath, args, { timeout: 60_000, maxBuffer: 10 * 1024 * 1024 });
      stdout = result.stdout;
      if (result.stderr && result.stderr.includes('curl:')) {
        throw new Error(`curl-impersonate: ${result.stderr.trim()}`);
      }
    } finally {
      cleanup();
    }

    const { statusCode, setCookies, body: html } = parseCurlDumpedResponse(stdout);
    return { html, setCookies, statusCode };
  };

  let activeSession = session;
  let firstResponse = await fetchDashboard(activeSession);

  if (firstResponse.statusCode !== 200) {
    throw new Error(`Token refresh failed: HTTP ${firstResponse.statusCode}`);
  }

  let html = firstResponse.html;
  let accumulatedCookies = [...firstResponse.setCookies];
  let atMatch = /"SNlM0e":"([^"]+)"/.exec(html);

  // If SNlM0e is not found (e.g. __Secure-1PSIDTS is missing or expired,
  // causing Google to serve the HTTP 200 landing page instead of the app),
  // attempt to recover by rotating cookies via accounts.google.com/RotateCookies.
  if (!atMatch?.[1]) {
    try {
      const rotated = await rotateCookies(activeSession, proxy);
      if (rotated.cookies !== activeSession.cookies) {
        activeSession = rotated;
        const secondResponse = await fetchDashboard(activeSession);
        if (secondResponse.statusCode === 200) {
          const secondAtMatch = /"SNlM0e":"([^"]+)"/.exec(secondResponse.html);
          if (secondAtMatch?.[1]) {
            html = secondResponse.html;
            accumulatedCookies.push(...secondResponse.setCookies);
            atMatch = secondAtMatch;
          }
        }
      }
    } catch {
      // Rotation failed or inconclusive; fall through to strict validation below
    }
  }

  if (!atMatch?.[1]) {
    throw new Error('Token refresh failed: SNlM0e not found in page (cookies may be expired)');
  }

  const blMatch = /"cfb2h":"([^"]+)"/.exec(html);
  const fsidMatch = /"FdrFJe":"([^"]+)"/.exec(html);
  const langMatch = /<html[^>]*\slang="([^"]+)"/.exec(html);

  const updatedCookies = mergeCookies(activeSession.cookies, accumulatedCookies);

  const refreshed: NotebookRpcSession = {
    at: atMatch[1],
    bl: blMatch?.[1] ?? activeSession.bl,
    fsid: fsidMatch?.[1] ?? activeSession.fsid,
    cookies: updatedCookies,
    cookieJar: mergeCookieJar(activeSession.cookieJar, updatedCookies, accumulatedCookies),
    userAgent: activeSession.userAgent,
    language: langMatch?.[1]?.split('-')[0] ?? activeSession.language,
  };

  // Auto-save refreshed session
  const filePath = savePath ?? defaultSessionPath();
  await saveSession(refreshed, filePath);
  console.error(`NotebookLM: Tokens refreshed and saved to ${filePath}`);

  return refreshed;
}

/**
 * Merge existing cookies with new Set-Cookie headers.
 * New values override old ones by cookie name.
 */
function mergeCookies(existing: string, setCookieHeader: string | string[] | undefined): string {
  // Parse existing cookies into a map
  const cookieMap = new Map<string, string>();
  for (const pair of existing.split('; ')) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx > 0) {
      cookieMap.set(pair.slice(0, eqIdx), pair.slice(eqIdx + 1));
    }
  }

  // Parse Set-Cookie headers (only name=value, ignore attributes)
  if (setCookieHeader) {
    const headers = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
    for (const h of headers) {
      const nameValue = h.split(';')[0];
      if (nameValue) {
        const eqIdx = nameValue.indexOf('=');
        if (eqIdx > 0) {
          cookieMap.set(nameValue.slice(0, eqIdx).trim(), nameValue.slice(eqIdx + 1).trim());
        }
      }
    }
  }

  return [...cookieMap.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

/**
 * Merge Set-Cookie updates into an existing domain-scoped cookieJar, preserving
 * original domains (e.g. `notebook.google.com`, `.googleusercontent.com`) instead
 * of flattening everything back to `.google.com`.
 */
function mergeCookieJar(
  existingJar: SessionCookie[] | undefined,
  flatCookies: string,
  setCookieHeaders: readonly string[],
): SessionCookie[] {
  const baseJar = existingJar && existingJar.length > 0
    ? existingJar.map((c) => ({ ...c }))
    : inferCookieJar(flatCookies);

  for (const header of setCookieHeaders) {
    const parts = header.split(';').map((p) => p.trim());
    const nameValue = parts[0];
    if (!nameValue) continue;
    const eqIdx = nameValue.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = nameValue.slice(0, eqIdx).trim();
    const value = nameValue.slice(eqIdx + 1).trim();
    if (!name) continue;

    let domain: string | undefined;
    let path = '/';
    let secure = name.startsWith('__Secure') || name.startsWith('__Host');
    let httpOnly = false;
    for (const attr of parts.slice(1)) {
      const lower = attr.toLowerCase();
      if (lower.startsWith('domain=')) domain = attr.slice(7).trim();
      else if (lower.startsWith('path=')) path = attr.slice(5).trim() || '/';
      else if (lower === 'secure') secure = true;
      else if (lower === 'httponly') httpOnly = true;
    }

    const existing = baseJar.find((c) => c.name === name && (!domain || c.domain === domain));
    if (existing) {
      existing.value = value;
      if (domain) existing.domain = domain;
    } else {
      baseJar.push({ name, value, domain: domain ?? '.google.com', path, secure, httpOnly });
    }
  }

  return baseJar;
}

export { defaultSessionPath };
