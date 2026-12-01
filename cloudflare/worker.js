/**
 * AniTube proxy for Lampa — Cloudflare Worker
 *
 * Deploy this Worker, then configure ALLOWED_ORIGINS with the exact Lampa
 * origins that should be allowed to call it (comma-separated).
 *
 * Endpoint:
 *   GET /proxy?url=https%3A%2F%2Fan itube.in.ua%2F...
 *
 * This is deliberately NOT an open proxy: only HTTPS requests to AniTube's
 * own website are accepted. No cookies, authorization headers, or secrets
 * are forwarded from the browser.
 */

const ALLOWED_HOSTS = new Set(["anitube.in.ua", "www.anitube.in.ua"]);
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_REDIRECTS = 4;

function allowedOrigins(env) {
  const configured = (env.ALLOWED_ORIGINS || "https://yumata.github.io")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return new Set(configured);
}

function corsHeaders(origin, env) {
  const headers = new Headers({
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Requested-With, X-AniTube-Referer, Range, If-Range",
    "Access-Control-Max-Age": "86400"
  });

  if (origin && allowedOrigins(env).has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
  }

  return headers;
}

function jsonResponse(status, message, origin, env) {
  const headers = corsHeaders(origin, env);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify({ error: message }), { status, headers });
}

const ASHDI_HOSTS = new Set(["ashdi.vip", "www.ashdi.vip"]);
const ASHDI_STREAM_PREFIXES = ["/content/stream/", "/video01/"];

function isAshdiTarget(url, streamOnly) {
  return url.protocol === "https:" &&
    ASHDI_HOSTS.has(url.hostname.toLowerCase()) &&
    !url.username && !url.password &&
    (!streamOnly || ASHDI_STREAM_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)));
}

function ashdiHeaders(request, target) {
  const headers = new Headers({
    "Accept": "*/*",
    "Origin": "https://ashdi.vip",
    "Referer": "https://ashdi.vip/"
  });
  const ua = request.headers.get("User-Agent");
  if (ua) headers.set("User-Agent", ua);
  for (const name of ["Range", "If-Range"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  return headers;
}

function ashdiProxyUrl(workerUrl, target) {
  const result = new URL(workerUrl);
  result.pathname = "/ashdi/proxy";
  result.search = "";
  result.searchParams.set("url", target);
  return result.toString();
}

async function fetchAshdi(request, target) {
  let current = target;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    const upstream = await fetch(current.toString(), {
      method: request.method === "HEAD" ? "HEAD" : "GET",
      headers: ashdiHeaders(request, current),
      redirect: "manual",
      cf: { cacheTtl: 0, cacheEverything: false }
    });
    if (!REDIRECT_STATUSES.has(upstream.status)) return { upstream, current };
    const location = upstream.headers.get("Location");
    if (!location || redirects === MAX_REDIRECTS) throw new Error("ASHDI redirect limit reached");
    const next = new URL(location, current);
    const isPage = target.pathname.startsWith("/vod/");
    const allowedRedirect = isPage
      ? isAshdiTarget(next, false) && /^\/vod\/[A-Za-z0-9_-]+\/?$/.test(next.pathname)
      : isAshdiTarget(next, true);
    if (!allowedRedirect) throw new Error("ASHDI redirected outside the allowed host/path");
    current = next;
  }
  throw new Error("ASHDI redirect limit reached");
}

function rewriteAshdiManifest(text, manifestUrl, workerUrl) {
  function route(uri) {
    let absolute;
    try { absolute = new URL(uri, manifestUrl); } catch { return uri; }
    if (!isAshdiTarget(absolute, true)) return uri;
    return ashdiProxyUrl(workerUrl, absolute.toString());
  }
  return String(text).split(/\r?\n/).map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (trimmed.charAt(0) === "#") {
      return line.replace(/URI="([^"]+)"/g, (all, uri) => 'URI="' + route(uri) + '"');
    }
    return route(trimmed);
  }).join("\n");
}

async function handleAshdi(request, env, origin, workerUrl) {
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse(405, "Only GET and HEAD are supported for ASHDI", origin, env);
  }
  const rawTarget = url.searchParams.get("url");
  if (!rawTarget || rawTarget.length > 8000) return jsonResponse(400, "Missing or oversized ASHDI url", origin, env);

  let target;
  try { target = new URL(rawTarget); }
  catch { return jsonResponse(400, "Invalid ASHDI url", origin, env); }

  const resolving = url.pathname === "/ashdi/resolve";
  if (resolving) {
    if (!isAshdiTarget(target, false) || !/^\/vod\/[A-Za-z0-9_-]+\/?$/.test(target.pathname)) {
      return jsonResponse(403, "Only ASHDI /vod/ pages are allowed", origin, env);
    }
    try {
      const result = await fetchAshdi(request, target);
      if (!result.upstream.ok) return jsonResponse(result.upstream.status, "ASHDI page returned HTTP " + result.upstream.status, origin, env);
      const html = await result.upstream.text();
      const source = html.replace(/\\\//g, "/").replace(/&amp;/g, "&");
      const fileMatch = source.match(/\bfile\s*:\s*(['"])(https?:\/\/[^'"]+)\1/i);
      if (!fileMatch) return jsonResponse(502, "ASHDI page did not contain a Playerjs file URL", origin, env);
      let stream;
      try { stream = new URL(fileMatch[2]); } catch { return jsonResponse(502, "ASHDI returned an invalid stream URL", origin, env); }
      if (!isAshdiTarget(stream, true) || !/\.m3u8(?:[?#]|$)/i.test(stream.href)) {
        const safeHost = stream.hostname.toLowerCase();
        const safePath = stream.pathname.slice(0, 240);
        return jsonResponse(502, "ASHDI returned an unsupported stream address (host=" + safeHost + ", path=" + safePath + ")", origin, env);
      }
      const posterMatch = source.match(/\bposter\s*:\s*(['"])(https?:\/\/[^'"]+)\1/i);
      const proxyStream = ashdiProxyUrl(workerUrl, stream.toString());
      const headers = corsHeaders(origin, env);
      headers.set("Content-Type", "application/json; charset=utf-8");
      headers.set("Cache-Control", "no-store");
      return new Response(JSON.stringify({
        streamUrl: proxyStream,
        poster: posterMatch ? posterMatch[2] : "",
        resolver: "ashdi-worker-v1"
      }), { status: 200, headers });
    } catch (error) {
      return jsonResponse(502, error && error.message ? error.message : "Could not resolve ASHDI page", origin, env);
    }
  }

  if (url.pathname !== "/ashdi/proxy" || !isAshdiTarget(target, true)) {
    return jsonResponse(403, "Only supported ASHDI media paths are allowed", origin, env);
  }

  try {
    const result = await fetchAshdi(request, target);
    const upstream = result.upstream;
    const contentType = upstream.headers.get("Content-Type") || "";
    const isManifest = /\.m3u8(?:[?#]|$)/i.test(result.current.pathname) ||
      /mpegurl|vnd\.apple\.mpegurl/i.test(contentType);
    const headers = corsHeaders(origin, env);
    headers.set("Cache-Control", "no-store");
    headers.set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges, ETag, Last-Modified");
    headers.set("X-Ashdi-Proxy", "1");
    if (isManifest && upstream.ok) {
      const body = rewriteAshdiManifest(await upstream.text(), result.current.toString(), workerUrl);
      headers.set("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
      return new Response(body, { status: upstream.status, headers });
    }
    for (const name of ["Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "ETag", "Last-Modified"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    return jsonResponse(502, error && error.message ? error.message : "Could not fetch ASHDI media", origin, env);
  }
}

function isAllowedTarget(url) {
  return url.protocol === "https:" &&
    ALLOWED_HOSTS.has(url.hostname.toLowerCase()) &&
    !url.username &&
    !url.password;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin, env);

    if (request.method === "OPTIONS") {
      if (!origin || !allowedOrigins(env).has(origin)) {
        return new Response(null, { status: 403, headers: cors });
      }
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method !== "GET" && request.method !== "HEAD" && request.method !== "POST") {
      return jsonResponse(405, "Only GET and POST requests are supported", origin, env);
    }

    if (origin && !allowedOrigins(env).has(origin)) {
      return jsonResponse(403, "This Lampa origin is not allowed", origin, env);
    }

    const workerUrl = new URL(request.url);
    if (workerUrl.pathname === "/ashdi/resolve" || workerUrl.pathname === "/ashdi/proxy") {
      return handleAshdi(request, env, origin, workerUrl);
    }
    if (workerUrl.pathname !== "/proxy") {
      return jsonResponse(404, "Use /proxy?url=...", origin, env);
    }

    const rawTarget = workerUrl.searchParams.get("url");
    if (!rawTarget || rawTarget.length > 8000) {
      return jsonResponse(400, "Missing or oversized url parameter", origin, env);
    }

    let target;
    try {
      target = new URL(rawTarget);
    } catch {
      return jsonResponse(400, "Invalid target URL", origin, env);
    }

    if (!isAllowedTarget(target)) {
      return jsonResponse(403, "Only HTTPS AniTube URLs are allowed", origin, env);
    }

    // POST is required by AniTube's DLE search form. Keep it restricted to /anime/.
    if (request.method === "POST" && !/^\/anime\/?$/.test(target.pathname)) {
      return jsonResponse(405, "POST is only allowed for AniTube /anime/", origin, env);
    }

    let upstreamReferer = "https://anitube.in.ua/";
    const requestedReferer = request.headers.get("X-AniTube-Referer");
    if (requestedReferer) {
      try {
        const parsedReferer = new URL(requestedReferer);
        if (parsedReferer.protocol === "https:" &&
            ALLOWED_HOSTS.has(parsedReferer.hostname.toLowerCase())) {
          upstreamReferer = parsedReferer.toString();
        }
      } catch {
        // Ignore invalid Referer values and use the safe AniTube root.
      }
    }

    const upstreamHeaders = new Headers({
      "Accept": "text/html,application/json,application/xhtml+xml,*/*;q=0.8",
      "Accept-Language": "uk-UA,uk;q=0.9,en;q=0.7",
      "Origin": "https://anitube.in.ua",
      "Referer": upstreamReferer,
      "Sec-Fetch-Dest": "empty",
      "Sec-Fetch-Mode": "cors",
      "Sec-Fetch-Site": "same-origin"
    });
    const browserUserAgent = request.headers.get("User-Agent");
    if (browserUserAgent) upstreamHeaders.set("User-Agent", browserUserAgent);
    if (request.headers.get("X-Requested-With") === "XMLHttpRequest") {
      upstreamHeaders.set("X-Requested-With", "XMLHttpRequest");
    }

    let upstream;
    let current = target;

    try {
      for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
        upstream = await fetch(current.toString(), {
          method: request.method,
          headers: upstreamHeaders,
          body: request.method === "POST" ? request.body : undefined,
          redirect: "manual",
          cf: { cacheTtl: 0, cacheEverything: false }
        });

        if (!REDIRECT_STATUSES.has(upstream.status)) break;

        const location = upstream.headers.get("Location");
        if (!location || redirects === MAX_REDIRECTS) {
          return jsonResponse(502, "AniTube redirect limit reached", origin, env);
        }

        const next = new URL(location, current);
        if (!isAllowedTarget(next)) {
          return jsonResponse(502, "AniTube redirected outside the allowed host", origin, env);
        }
        current = next;
      }
    } catch {
      return jsonResponse(502, "Could not reach AniTube from the proxy", origin, env);
    }

    const responseHeaders = corsHeaders(origin, env);
    const contentType = upstream.headers.get("Content-Type");
    if (contentType) responseHeaders.set("Content-Type", contentType);
    responseHeaders.set("Cache-Control", "no-store");
    responseHeaders.set("X-Content-Type-Options", "nosniff");
    responseHeaders.set("X-AniTube-Proxy", "1");
    responseHeaders.set("X-AniTube-Upstream-Status", String(upstream.status));

    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders
    });
  }
};
