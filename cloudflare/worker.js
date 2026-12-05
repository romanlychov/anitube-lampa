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
const ASHDI_STREAM_PREFIXES = ["/content/stream/", "/video01/", "/video05/", "/video5/"];

function isAshdiTarget(url, streamOnly) {
  const host = url.hostname.toLowerCase();
  const hostAllowed = ASHDI_HOSTS.has(host) || (streamOnly && /^[a-z0-9-]+\.ashdi\.vip$/.test(host));
  return url.protocol === "https:" && hostAllowed && !url.username && !url.password &&
    (!streamOnly
      ? ASHDI_HOSTS.has(host) && /^\/vod\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)
      : ASHDI_STREAM_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)));
}
function ashdiHeaders(request, pageRequest, mediaReferer) {
  const headers = new Headers({
    "Accept": pageRequest ? "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" : "*/*"
  });
  if (pageRequest) {
    headers.set("Accept-Language", "uk,ru-RU;q=0.9,ru;q=0.8,en-US;q=0.7,en;q=0.6");
    headers.set("Referer", "https://anitube.in.ua/");
    headers.set("Sec-Fetch-Dest", "iframe");
    headers.set("Sec-Fetch-Mode", "navigate");
    headers.set("Sec-Fetch-Site", "cross-site");
    headers.set("Sec-Fetch-Storage-Access", "active");
    headers.set("Sec-Fetch-User", "?1");
    headers.set("Upgrade-Insecure-Requests", "1");
    headers.set("sec-ch-ua", '"Chromium";v="158", "Not.A/Brand";v="24", "Google Chrome";v="158"');
    headers.set("sec-ch-ua-mobile", "?0");
    headers.set("sec-ch-ua-platform", '"Windows"');
  } else {
    headers.set("Origin", "https://ashdi.vip");
    headers.set("Referer", mediaReferer || "https://ashdi.vip/");
  }
  const ua = request.headers.get("User-Agent") || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
  headers.set("User-Agent", ua);
  for (const name of ["Range", "If-Range"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  return headers;
}
function ashdiProxyUrl(workerUrl, target, mediaReferer) {
  const result = new URL(workerUrl);
  result.pathname = "/ashdi/proxy";
  result.search = "";
  result.searchParams.set("url", target);
  if (mediaReferer) result.searchParams.set("ref", mediaReferer);
  return result.toString();
}
async function fetchAshdi(request, target, pageRequest, mediaReferer) {
  let current = target;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    const upstream = await fetch(current.toString(), {
      method: request.method === "HEAD" ? "HEAD" : "GET",
      headers: ashdiHeaders(request, pageRequest, mediaReferer),
      redirect: "manual",
      cf: { cacheTtl: 0, cacheEverything: false }
    });
    if (!REDIRECT_STATUSES.has(upstream.status)) return { upstream, current };
    const location = upstream.headers.get("Location");
    if (!location || redirects === MAX_REDIRECTS) throw new Error("ASHDI redirect limit reached");
    const next = new URL(location, current);
    if (!isAshdiTarget(next, !pageRequest)) throw new Error("ASHDI redirected outside the allowed host/path");
    current = next;
  }
  throw new Error("ASHDI redirect limit reached");
}
function rewriteAshdiManifest(text, manifestUrl, workerUrl) {
  function route(uri) {
    let absolute;
    try { absolute = new URL(uri, manifestUrl); } catch { return uri; }
    return isAshdiTarget(absolute, true) ? ashdiProxyUrl(workerUrl, absolute.toString()) : uri;
  }
  return String(text).split(/\r?\n/).map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (trimmed.charAt(0) === "#") return line.replace(/URI="([^"]+)"/g, (all, uri) => 'URI="' + route(uri) + '"');
    return route(trimmed);
  }).join("\n");
}
async function handleAshdi(request, env, origin, workerUrl) {
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") return jsonResponse(405, "Only GET and HEAD are supported for ASHDI", origin, env);
  const rawTarget = url.searchParams.get("url");
  if (!rawTarget || rawTarget.length > 8000) return jsonResponse(400, "Missing or oversized ASHDI url", origin, env);
  let target;
  try { target = new URL(rawTarget); } catch { return jsonResponse(400, "Invalid ASHDI url", origin, env); }
  const resolving = url.pathname === "/ashdi/resolve";
  if (resolving) {
    if (!isAshdiTarget(target, false)) return jsonResponse(403, "Only ASHDI /vod/ pages are allowed", origin, env);
    try {
      const result = await fetchAshdi(request, target, true);
      if (!result.upstream.ok) {
        const details = (await result.upstream.text()).replace(/\s+/g, " ").slice(0, 320);
        return jsonResponse(result.upstream.status, "ASHDI page returned HTTP " + result.upstream.status + (details ? ": " + details : ""), origin, env);
      }
      const source = (await result.upstream.text()).replace(/\\\//g, "/").replace(/&amp;/g, "&");
      const fileMatch = source.match(/\bfile\s*:\s*(['"])(https?:\/\/[^'"]+)\1/i);
      if (!fileMatch) return jsonResponse(502, "ASHDI page did not contain a Playerjs file URL", origin, env);
      let stream;
      try { stream = new URL(fileMatch[2]); } catch { return jsonResponse(502, "ASHDI returned an invalid stream URL", origin, env); }
      if (!isAshdiTarget(stream, true) || !/\.m3u8(?:[?#]|$)/i.test(stream.href)) {
        return jsonResponse(502, "ASHDI returned an unsupported stream address (host=" + stream.hostname.toLowerCase() + ", path=" + stream.pathname.slice(0, 240) + ")", origin, env);
      }
      const posterMatch = source.match(/\bposter\s*:\s*(['"])(https?:\/\/[^'"]+)\1/i);
      const headers = corsHeaders(origin, env);
      headers.set("Content-Type", "application/json; charset=utf-8");
      headers.set("Cache-Control", "no-store");
      return new Response(JSON.stringify({ streamUrl: ashdiProxyUrl(workerUrl, stream.toString(), target.toString()), poster: posterMatch ? posterMatch[2] : "", resolver: "ashdi-worker-v2" }), { status: 200, headers });
    } catch (error) {
      return jsonResponse(502, error && error.message ? error.message : "Could not resolve ASHDI page", origin, env);
    }
  }
  if (url.pathname !== "/ashdi/proxy" || !isAshdiTarget(target, true)) return jsonResponse(403, "Only supported ASHDI media paths are allowed", origin, env);
  try {
    const rawReferer = url.searchParams.get("ref") || "";
    let mediaReferer = "";
    try {
      const parsedReferer = new URL(rawReferer);
      if (parsedReferer.protocol === "https:" && parsedReferer.hostname === "ashdi.vip" && /^\/vod\/[A-Za-z0-9_-]+\/?$/.test(parsedReferer.pathname)) mediaReferer = parsedReferer.toString();
    } catch {}
    const result = await fetchAshdi(request, target, false, mediaReferer);
    const upstream = result.upstream;
    const contentType = upstream.headers.get("Content-Type") || "";
    const isManifest = /\.m3u8(?:[?#]|$)/i.test(result.current.pathname) || /mpegurl|vnd\.apple\.mpegurl/i.test(contentType);
    const headers = corsHeaders(origin, env);
    headers.set("Cache-Control", "no-store");
    headers.set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges, ETag, Last-Modified");
    headers.set("X-Ashdi-Proxy", "1");
    if (isManifest && upstream.ok) {
      headers.set("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
      return new Response(rewriteAshdiManifest(await upstream.text(), result.current.toString(), workerUrl), { status: upstream.status, headers });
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

/* MOON signed HLS: iframe page -> s.moonanime.net manifest -> s3.mooncdn.wtf segments. */
const MOON_HOST = "moonanime.net";
const MOON_STREAM_HOSTS = new Set(["s.moonanime.net", "s3.mooncdn.wtf"]);
function isMoonPage(url) {
  return url.protocol === "https:" && url.hostname.toLowerCase() === MOON_HOST && !url.username && !url.password &&
    /^\/iframe\/[a-z0-9]+\/?$/i.test(url.pathname);
}
function isMoonMedia(url) {
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || !MOON_STREAM_HOSTS.has(host) || url.username || url.password) return false;
  if (host === "s3.mooncdn.wtf") return /^\/stream\d+\//i.test(url.pathname);
  return url.pathname.startsWith("/content/stream/") ||
    (/^\/content\/anime\/share\//i.test(url.pathname) && /\.(?:vtt|srt|ass)$/i.test(url.pathname));
}
function moonProxyUrl(workerUrl, target) {
  const result = new URL(workerUrl);
  result.pathname = "/moon/proxy";
  result.search = "";
  result.searchParams.set("url", target);
  return result.toString();
}
async function fetchMoon(request, target) {
  let current = target;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    const headers = new Headers({ "Accept": "*/*", "Origin": "https://moonanime.net" });
    const ua = request.headers.get("User-Agent");
    if (ua) headers.set("User-Agent", ua);
    for (const name of ["Range", "If-Range"]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const upstream = await fetch(current.toString(), { method: request.method === "HEAD" ? "HEAD" : "GET", headers, redirect: "manual", cf: { cacheTtl: 0, cacheEverything: false } });
    if (!REDIRECT_STATUSES.has(upstream.status)) return { upstream, current };
    const location = upstream.headers.get("Location");
    if (!location || redirects === MAX_REDIRECTS) throw new Error("MOON redirect limit reached");
    const next = new URL(location, current);
    if (!isMoonMedia(next)) throw new Error("MOON redirected outside supported media hosts");
    current = next;
  }
  throw new Error("MOON redirect limit reached");
}
function rewriteMoonManifest(text, manifestUrl, workerUrl) {
  function route(uri) {
    let absolute;
    try { absolute = new URL(uri, manifestUrl); } catch { return uri; }
    return isMoonMedia(absolute) ? moonProxyUrl(workerUrl, absolute.toString()) : uri;
  }
  return String(text).split(/\r?\n/).map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (trimmed.charAt(0) === "#") return line.replace(/URI="([^"]+)"/g, (all, uri) => 'URI="' + route(uri) + '"');
    return route(trimmed);
  }).join("\n");
}
async function handleMoon(request, env, origin, workerUrl) {
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") return jsonResponse(405, "Only GET and HEAD are supported for MOON", origin, env);
  const rawTarget = url.searchParams.get("url");
  if (!rawTarget || rawTarget.length > 10000) return jsonResponse(400, "Missing or oversized MOON url", origin, env);
  let target;
  try { target = new URL(rawTarget); } catch { return jsonResponse(400, "Invalid MOON url", origin, env); }
  if (url.pathname === "/moon/resolve") {
    if (!isMoonPage(target)) return jsonResponse(403, "Only MOON /iframe/ pages are allowed", origin, env);
    try {
      const upstream = await fetch(target.toString(), {
        headers: {
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
          "Accept-Language": "uk,ru-RU;q=0.9,ru;q=0.8,en-US;q=0.7,en;q=0.6",
          "Referer": "https://anitube.in.ua/",
          "Sec-Fetch-Dest": "iframe", "Sec-Fetch-Mode": "navigate",
          "Sec-Fetch-Site": "cross-site", "Sec-Fetch-Storage-Access": "active",
          "Sec-Fetch-User": "?1", "Upgrade-Insecure-Requests": "1",
          "sec-ch-ua": '"Chromium";v="158", "Not.A/Brand";v="24", "Google Chrome";v="158"',
          "sec-ch-ua-mobile": "?0", "sec-ch-ua-platform": '"Windows"',
          "User-Agent": request.headers.get("User-Agent") || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36'
        },
        redirect: "follow", cf: { cacheTtl: 0, cacheEverything: false }
      });
      if (!upstream.ok) {
        const details = (await upstream.text()).replace(/\s+/g, " ").slice(0, 320);
        return jsonResponse(upstream.status, "MOON iframe returned HTTP " + upstream.status + (details ? ": " + details : ""), origin, env);
      }
      const html = (await upstream.text()).replace(/\\\//g, "/").replace(/&amp;/g, "&").replace(/\\u0026/gi, "&");
      const matches = html.match(/https?:\/\/s\.moonanime\.net\/content\/stream\/[^"'\\\s<>]+?\.m3u8(?:\?[^"'\\\s<>]*)?/gi) || [];
      const urls = [];
      for (const value of matches) {
        try { const candidate = new URL(value); if (isMoonMedia(candidate) && !urls.includes(candidate.toString())) urls.push(candidate.toString()); } catch {}
      }
      urls.sort((a, b) => {
        const score = (v) => /hls:manifest\.m3u8/i.test(v) ? 0 : /\/quality\/\d+\/index\.m3u8/i.test(v) ? 2 : 1;
        return score(a) - score(b);
      });
      if (!urls.length) return jsonResponse(502, "MOON iframe did not expose a signed HLS manifest URL", origin, env);
      const subtitles = [];
      const subPattern = /(?:https?:\/\/s\.moonanime\.net)?\/content\/(?:stream|anime\/share)\/[^"'\\\s<>]+\.(?:vtt|srt|ass)(?:\?[^"'\\\s<>]*)?/gi;
      let match;
      while ((match = subPattern.exec(html))) {
        if (/thumbnails/i.test(match[0])) continue;
        try {
          const candidate = new URL(match[0], "https://s.moonanime.net");
          if (isMoonMedia(candidate) && !subtitles.some((item) => item.url === candidate.toString())) {
            subtitles.push({ url: moonProxyUrl(workerUrl, candidate.toString()), label: "Субтитри", lang: "uk" });
          }
        } catch {}
      }
      const headers = corsHeaders(origin, env);
      headers.set("Content-Type", "application/json; charset=utf-8");
      headers.set("Cache-Control", "no-store");
      return new Response(JSON.stringify({ streamUrl: moonProxyUrl(workerUrl, urls[0]), subtitles, resolver: "moon-worker-v1" }), { status: 200, headers });
    } catch (error) {
      return jsonResponse(502, error && error.message ? error.message : "Could not resolve MOON iframe", origin, env);
    }
  }
  if (url.pathname !== "/moon/proxy" || !isMoonMedia(target)) return jsonResponse(403, "Only supported MOON media paths are allowed", origin, env);
  try {
    const result = await fetchMoon(request, target);
    const upstream = result.upstream;
    const contentType = upstream.headers.get("Content-Type") || "";
    const isManifest = /\.m3u8(?:[?#]|$)/i.test(result.current.pathname) || /mpegurl|vnd\.apple\.mpegurl/i.test(contentType);
    const headers = corsHeaders(origin, env);
    headers.set("Cache-Control", "no-store");
    headers.set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges, ETag, Last-Modified");
    headers.set("X-Moon-Proxy", "1");
    if (isManifest && upstream.ok) {
      headers.set("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
      return new Response(rewriteMoonManifest(await upstream.text(), result.current.toString(), workerUrl), { status: upstream.status, headers });
    }
    for (const name of ["Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "ETag", "Last-Modified"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    return jsonResponse(502, error && error.message ? error.message : "Could not fetch MOON media", origin, env);
  }
}

/* FENIX media proxy: keeps signed media-vie delivery URLs and rewrites nested HLS resources. */
const FENIX_MEDIA_HOSTS = new Set(["media.fenixplay.xyz", "media-vie.fenixplay.xyz", "media-a1.fenixplay.xyz"]);
function isFenixMedia(url) {
  return url.protocol === "https:" && FENIX_MEDIA_HOSTS.has(url.hostname.toLowerCase()) &&
    !url.username && !url.password &&
    (url.pathname.startsWith("/anime/") || url.pathname.startsWith("/delivery/anime/"));
}
function fenixProxyUrl(workerUrl, target) {
  const result = new URL(workerUrl);
  result.pathname = "/fenix/proxy";
  result.search = "";
  result.searchParams.set("url", target);
  return result.toString();
}
async function fetchFenix(request, target) {
  let current = target;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
    const headers = new Headers({ "Accept": "*/*", "Origin": "https://fenixplay.xyz", "Referer": "https://fenixplay.xyz/" });
    const ua = request.headers.get("User-Agent");
    if (ua) headers.set("User-Agent", ua);
    for (const name of ["Range", "If-Range"]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const upstream = await fetch(current.toString(), { method: request.method === "HEAD" ? "HEAD" : "GET", headers, redirect: "manual", cf: { cacheTtl: 0, cacheEverything: false } });
    if (!REDIRECT_STATUSES.has(upstream.status)) return { upstream, current };
    const location = upstream.headers.get("Location");
    if (!location || redirects === MAX_REDIRECTS) throw new Error("FENIX redirect limit reached");
    const next = new URL(location, current);
    if (!isFenixMedia(next)) throw new Error("FENIX redirected outside supported media hosts");
    current = next;
  }
  throw new Error("FENIX redirect limit reached");
}
function rewriteFenixManifest(text, manifestUrl, workerUrl) {
  function route(uri) {
    let absolute;
    try { absolute = new URL(uri, manifestUrl); } catch { return uri; }
    return isFenixMedia(absolute) ? fenixProxyUrl(workerUrl, absolute.toString()) : uri;
  }
  return String(text).split(/\r?\n/).map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;
    if (trimmed.charAt(0) === "#") return line.replace(/URI="([^"]+)"/g, (all, uri) => 'URI="' + route(uri) + '"');
    return route(trimmed);
  }).join("\n");
}
function selectFenixMediaPlaylist(text, baseUrl) {
  const lines = String(text || "").split(/\r?\n/);
  const variants = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^#EXT-X-STREAM-INF:/i.test(lines[i].trim())) continue;
    for (let j = i + 1; j < lines.length; j++) {
      const candidate = lines[j].trim();
      if (!candidate || candidate.charAt(0) === "#") continue;
      try { variants.push(new URL(candidate, baseUrl).toString()); } catch {}
      break;
    }
  }
  // FENIX master playlists list variants from lower to higher quality.
  return variants.length ? variants[variants.length - 1] : baseUrl;
}

async function handleFenixMaster(request, env, origin, workerUrl) {
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") return jsonResponse(405, "Only GET and HEAD are supported for FENIX master", origin, env);
  const rawVideo = url.searchParams.get("video") || "";
  const rawAudio = url.searchParams.get("audio") || "";
  if (!rawVideo || !rawAudio || rawVideo.length + rawAudio.length > 18000) return jsonResponse(400, "Missing or oversized FENIX video/audio URL", origin, env);
  let video, audio;
  try { video = new URL(rawVideo); audio = new URL(rawAudio); }
  catch { return jsonResponse(400, "Invalid FENIX video/audio URL", origin, env); }
  if (!isFenixMedia(video) || !isFenixMedia(audio) ||
      !/\/video\//i.test(video.pathname) || !/\/audio\//i.test(audio.pathname)) {
    return jsonResponse(403, "Only matching FENIX video and audio playlists are allowed", origin, env);
  }
  try {
    const [videoResult, audioResult] = await Promise.all([
      fetchFenix(request, video),
      fetchFenix(request, audio)
    ]);
    if (!videoResult.upstream.ok) return jsonResponse(videoResult.upstream.status, "FENIX video playlist returned HTTP " + videoResult.upstream.status, origin, env);
    if (!audioResult.upstream.ok) return jsonResponse(audioResult.upstream.status, "FENIX audio playlist returned HTTP " + audioResult.upstream.status, origin, env);
    const videoText = await videoResult.upstream.text();
    const audioText = await audioResult.upstream.text();
    const videoMedia = selectFenixMediaPlaylist(videoText, videoResult.current.toString());
    const audioMedia = selectFenixMediaPlaylist(audioText, audioResult.current.toString());
    const videoProxy = fenixProxyUrl(workerUrl, videoMedia);
    const audioProxy = fenixProxyUrl(workerUrl, audioMedia);
    const body = [
      "#EXTM3U",
      "#EXT-X-VERSION:7",
      '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="anitube-audio",NAME="Аудіодоріжка",DEFAULT=YES,AUTOSELECT=YES,URI="' + audioProxy + '"',
      '#EXT-X-STREAM-INF:BANDWIDTH=6000000,AUDIO="anitube-audio"',
      videoProxy,
      ""
    ].join("\n");
    const headers = corsHeaders(origin, env);
    headers.set("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
    headers.set("Cache-Control", "no-store");
    headers.set("X-Fenix-Proxy", "1");
    return new Response(body, { status: 200, headers });
  } catch (error) {
    return jsonResponse(502, error && error.message ? error.message : "Could not combine FENIX audio/video playlists", origin, env);
  }
}

const MP4UPLOAD_HOSTS = new Set(["mp4upload.com", "www.mp4upload.com"]);
function isMp4UploadPage(url) {
  return url.protocol === "https:" && MP4UPLOAD_HOSTS.has(url.hostname.toLowerCase()) &&
    !url.username && !url.password && /^\/embed-[a-z0-9]+\.html$/i.test(url.pathname);
}
async function handleMp4Upload(request, env, origin) {
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") return jsonResponse(405, "Only GET and HEAD are supported for MP4Upload", origin, env);
  const rawTarget = url.searchParams.get("url") || "";
  if (!rawTarget || rawTarget.length > 4000) return jsonResponse(400, "Missing or oversized MP4Upload url", origin, env);
  let target;
  try { target = new URL(rawTarget); } catch { return jsonResponse(400, "Invalid MP4Upload url", origin, env); }
  if (!isMp4UploadPage(target)) return jsonResponse(403, "Only MP4Upload embed pages are allowed", origin, env);
  try {
    let current = target;
    let upstream;
    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
      upstream = await fetch(current.toString(), {
        headers: {
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Referer": "https://anitube.in.ua/",
          "User-Agent": request.headers.get("User-Agent") || "Mozilla/5.0"
        },
        redirect: "manual",
        cf: { cacheTtl: 0, cacheEverything: false }
      });
      if (!REDIRECT_STATUSES.has(upstream.status)) break;
      const location = upstream.headers.get("Location");
      if (!location || redirects === MAX_REDIRECTS) throw new Error("MP4Upload redirect limit reached");
      const next = new URL(location, current);
      if (!MP4UPLOAD_HOSTS.has(next.hostname.toLowerCase()) || next.protocol !== "https:") {
        throw new Error("MP4Upload redirected outside its own host");
      }
      current = next;
    }
    if (!upstream || !upstream.ok) return jsonResponse(upstream ? upstream.status : 502, "MP4Upload embed returned HTTP " + (upstream ? upstream.status : 502), origin, env);
    const source = (await upstream.text()).replace(/\\\//g, "/").replace(/&amp;/g, "&").replace(/\\u0026/gi, "&");
    const files = [];
    const filePattern = /(?:['"]file['"]|\bfile)\s*:\s*(['"])(https?:\/\/[^'"]+)\1/gi;
    let match;
    while ((match = filePattern.exec(source))) {
      const candidate = match[2].trim();
      if (/^https:\/\//i.test(candidate) && !files.includes(candidate)) files.push(candidate);
    }
    if (!files.length) return jsonResponse(502, "MP4Upload page did not expose a direct file URL", origin, env);
    // У modes[] MP4Upload зазвичай перший file — download, наступний — HTML5 player.
    const streamUrl = files.length > 1 ? files[1] : files[0];
    const posterMatch = source.match(/(?:['"]image['"]|\bposter)\s*:\s*(['"])(https?:\/\/[^'"]+)\1/i);
    const headers = corsHeaders(origin, env);
    headers.set("Content-Type", "application/json; charset=utf-8");
    headers.set("Cache-Control", "no-store");
    return new Response(JSON.stringify({ streamUrl, poster: posterMatch ? posterMatch[2] : "", resolver: "mp4upload-worker-v1", candidates: files.length }), { status: 200, headers });
  } catch (error) {
    return jsonResponse(502, error && error.message ? error.message : "Could not resolve MP4Upload embed", origin, env);
  }
}


const FENIX_PAGE_HOSTS = new Set(["fenixplay.xyz", "www.fenixplay.xyz"]);
function isFenixPage(url) {
  return url.protocol === "https:" && FENIX_PAGE_HOSTS.has(url.hostname.toLowerCase()) &&
    !url.username && !url.password && /^\/vod\/[A-Za-z0-9._%-]+\/?$/i.test(url.pathname);
}
function decodeFenixJwt(token) {
  try {
    const part = String(token || "").split(".")[1];
    if (!part) return null;
    let value = part.replace(/-/g, "+").replace(/_/g, "/");
    while (value.length % 4) value += "=";
    const binary = atob(value);
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch { return null; }
}
function extractFenixJson(html, marker) {
  const at = String(html || "").indexOf(marker);
  if (at < 0) return null;
  const start = html.indexOf("{", at);
  if (start < 0) return null;
  let depth = 0, inString = false, escaped = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) {
      try { return JSON.parse(html.slice(start, i + 1)); } catch { return null; }
    }
  }
  return null;
}
async function handleFenixResolve(request, env, origin) {
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") return jsonResponse(405, "Only GET and HEAD are supported for FENIX resolve", origin, env);
  const rawTarget = url.searchParams.get("url") || "";
  if (!rawTarget || rawTarget.length > 10000) return jsonResponse(400, "Missing or oversized FENIX page URL", origin, env);
  let target;
  try { target = new URL(rawTarget); } catch { return jsonResponse(400, "Invalid FENIX page URL", origin, env); }
  if (!isFenixPage(target)) return jsonResponse(403, "Only FENIX /vod/ pages are allowed", origin, env);
  try {
    const ua = request.headers.get("User-Agent") || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
    const page = await fetch(target.toString(), {
      headers: {
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "uk,ru-RU;q=0.9,ru;q=0.8,en-US;q=0.7,en;q=0.6",
        "Referer": "https://anitube.in.ua/",
        "Sec-Fetch-Dest": "iframe", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Site": "cross-site",
        "Sec-Fetch-Storage-Access": "active", "Sec-Fetch-User": "?1",
        "Upgrade-Insecure-Requests": "1", "User-Agent": ua
      },
      redirect: "follow", cf: { cacheTtl: 0, cacheEverything: false }
    });
    if (!page.ok) {
      const details = (await page.text()).replace(/\s+/g, " ").slice(0, 260);
      return jsonResponse(page.status, "FENIX page returned HTTP " + page.status + (details ? ": " + details : ""), origin, env);
    }
    const html = (await page.text()).replace(/\\\//g, "/").replace(/&amp;/g, "&").replace(/\\u0026/gi, "&");
    const pathToken = target.pathname.split("/").filter(Boolean).pop() || "";
    const meta = decodeFenixJwt(pathToken);
    if (!meta || !meta.s || !meta.e) return jsonResponse(502, "FENIX page URL does not contain a readable series token", origin, env);

    let playback = "", mediaToken = "";
    const jwtList = html.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g) || [];
    for (const jwt of jwtList) {
      const payload = decodeFenixJwt(jwt);
      if (!payload) continue;
      if (payload.iss === "fenix-playback" && payload.k === "index" && !playback) playback = jwt;
      else if (payload.role === "media" && !mediaToken) mediaToken = jwt;
    }

    const embeddedPlaylist = extractFenixJson(html, "window.FENIX_PLAYLIST");
    const embeddedAccess = extractFenixJson(html, "window.FENIX_MEDIA_ACCESS");
    const embeddedList = embeddedPlaylist && (embeddedPlaylist.episodes || []).concat(embeddedPlaylist.mini_episodes || []);
    if (embeddedList && embeddedList.length && embeddedAccess && embeddedAccess.token) {
      const selected = embeddedList.find((item) =>
        Number(item.number || item.episode_number || item.episode) === Number(meta.e)) || embeddedList[0];
      const headers = corsHeaders(origin, env);
      headers.set("Content-Type", "application/json; charset=utf-8");
      headers.set("Cache-Control", "no-store");
      return new Response(JSON.stringify({ episode: selected, token: embeddedAccess.token, source: selected, resolver: "fenix-worker-v1" }), { status: 200, headers });
    }
    if (!playback) return jsonResponse(502, "FENIX page did not expose the X-Fenix-Playback token", origin, env);

    const apiUrl = "https://fenixplay.xyz/api/playback/" + encodeURIComponent(meta.s) +
      "/episodes/" + encodeURIComponent(meta.v || "tv") + "/" + encodeURIComponent(meta.e);
    const api = await fetch(apiUrl, {
      headers: {
        "Accept": "application/json, text/plain, */*",
        "Origin": "https://fenixplay.xyz",
        "Referer": target.toString(),
        "X-Fenix-Playback": playback,
        "User-Agent": ua
      },
      redirect: "follow", cf: { cacheTtl: 0, cacheEverything: false }
    });
    if (!api.ok) {
      const details = (await api.text()).replace(/\s+/g, " ").slice(0, 260);
      return jsonResponse(api.status, "FENIX playback API returned HTTP " + api.status + (details ? ": " + details : ""), origin, env);
    }
    let json;
    try { json = await api.json(); } catch { return jsonResponse(502, "FENIX playback API did not return JSON", origin, env); }
    const episode = json && (json.episode || (json.data && json.data.episode) || json.data || json);
    if (!episode || typeof episode !== "object") return jsonResponse(502, "FENIX API response has no episode object", origin, env);
    const token = mediaToken || json.token || json.media_token ||
      (json.media_access && json.media_access.token) ||
      (json.data && (json.data.token || json.data.media_token)) || "";
    const headers = corsHeaders(origin, env);
    headers.set("Content-Type", "application/json; charset=utf-8");
    headers.set("Cache-Control", "no-store");
    return new Response(JSON.stringify({ episode, token, source: json, resolver: "fenix-worker-v1" }), { status: 200, headers });
  } catch (error) {
    return jsonResponse(502, error && error.message ? error.message : "Could not resolve FENIX playback", origin, env);
  }
}

async function handleFenix(request, env, origin, workerUrl) {
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") return jsonResponse(405, "Only GET and HEAD are supported for FENIX media", origin, env);
  const rawTarget = url.searchParams.get("url");
  if (!rawTarget || rawTarget.length > 10000) return jsonResponse(400, "Missing or oversized FENIX url", origin, env);
  let target;
  try { target = new URL(rawTarget); } catch { return jsonResponse(400, "Invalid FENIX url", origin, env); }
  if (!isFenixMedia(target)) return jsonResponse(403, "Only supported FENIX media URLs are allowed", origin, env);
  try {
    const result = await fetchFenix(request, target);
    const upstream = result.upstream;
    const contentType = upstream.headers.get("Content-Type") || "";
    const isManifest = /\.m3u8(?:[?#]|$)/i.test(result.current.pathname) || /mpegurl|vnd\.apple\.mpegurl/i.test(contentType);
    const headers = corsHeaders(origin, env);
    headers.set("Cache-Control", "no-store");
    headers.set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges, ETag, Last-Modified");
    headers.set("X-Fenix-Proxy", "1");
    if (isManifest && upstream.ok) {
      headers.set("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
      return new Response(rewriteFenixManifest(await upstream.text(), result.current.toString(), workerUrl), { status: upstream.status, headers });
    }
    for (const name of ["Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "ETag", "Last-Modified"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    return jsonResponse(502, error && error.message ? error.message : "Could not fetch FENIX media", origin, env);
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
    if (workerUrl.pathname === "/moon/resolve" || workerUrl.pathname === "/moon/proxy") {
      return handleMoon(request, env, origin, workerUrl);
    }
    if (workerUrl.pathname === "/fenix/resolve") {
      return handleFenixResolve(request, env, origin);
    }
    if (workerUrl.pathname === "/fenix/proxy") {
      return handleFenix(request, env, origin, workerUrl);
    }
    if (workerUrl.pathname === "/fenix/master") {
      return handleFenixMaster(request, env, origin, workerUrl);
    }
    if (workerUrl.pathname === "/mp4upload/resolve") {
      return handleMp4Upload(request, env, origin);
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
