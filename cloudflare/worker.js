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
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Requested-With, X-AniTube-Referer",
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

    if (request.method !== "GET" && request.method !== "POST") {
      return jsonResponse(405, "Only GET and POST requests are supported", origin, env);
    }

    if (origin && !allowedOrigins(env).has(origin)) {
      return jsonResponse(403, "This Lampa origin is not allowed", origin, env);
    }

    const workerUrl = new URL(request.url);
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
