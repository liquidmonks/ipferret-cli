/**
 * Zero-dependency HTTP client for the public IPFerret API (https://ipferret.com).
 * Supports overriding base URL via IPFERRET_BASE_URL for self-hosted deployments.
 */

export const DEFAULT_BASE_URL = 'https://ipferret.com';
const USER_AGENT = 'ipferret-cli/1.0.0 (+https://ipferret.com/cli)';

function resolveBaseUrl(baseUrl) {
  return String(baseUrl || process.env.IPFERRET_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

async function requestJson(url, { method = 'GET', body, timeoutMs = 10_000, fetchImpl = globalThis.fetch } = {}) {
  const headers = {
    accept: 'application/json',
    'user-agent': USER_AGENT,
  };
  const init = {
    method,
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  };
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const res = await fetchImpl(url, init);
  const text = await res.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    // Non-JSON error body
  }
  if (!res.ok) {
    const detail = parsed?.error || parsed?.message || text.slice(0, 180) || res.statusText;
    throw new Error(`IPFerret API HTTP ${res.status}: ${detail}`);
  }
  if (parsed === null) {
    throw new Error(`Unexpected non-JSON response from ${url}`);
  }
  return parsed;
}

export async function fetchMyIp(opts = {}) {
  const base = resolveBaseUrl(opts.baseUrl);
  return requestJson(`${base}/json`, opts);
}

export async function fetchLookup(ipsInput, opts = {}) {
  const base = resolveBaseUrl(opts.baseUrl);
  const ips = Array.isArray(ipsInput) ? ipsInput.map((s) => String(s).trim()).filter(Boolean) : [String(ipsInput).trim()];
  if (ips.length === 0) throw new Error('Provide at least one IPv4 or IPv6 address.');
  if (ips.length > 100) throw new Error('Batch lookup supports up to 100 IP addresses per request.');
  if (ips.length === 1) {
    return requestJson(`${base}/api/lookup/${encodeURIComponent(ips[0])}`, opts);
  }
  return requestJson(`${base}/api/lookup`, { ...opts, method: 'POST', body: { ips } });
}

export async function fetchDns(name, type = 'A', opts = {}) {
  const base = resolveBaseUrl(opts.baseUrl);
  const cleanName = String(name || '').trim();
  const cleanType = String(type || 'A').trim().toUpperCase();
  if (!cleanName) throw new Error('Provide a domain name to resolve (e.g. ipferret dns cloudflare.com MX).');
  const qs = new URLSearchParams({ name: cleanName, type: cleanType });
  return requestJson(`${base}/api/dns?${qs.toString()}`, opts);
}

export async function fetchWhois(ip, opts = {}) {
  const base = resolveBaseUrl(opts.baseUrl);
  const cleanIp = String(ip || '').trim();
  if (!cleanIp) throw new Error('Provide an IPv4 or IPv6 address for RDAP WHOIS lookup.');
  return requestJson(`${base}/api/whois/${encodeURIComponent(cleanIp)}`, opts);
}

export async function fetchHeaders(opts = {}) {
  const base = resolveBaseUrl(opts.baseUrl);
  return requestJson(`${base}/api/headers`, opts);
}
