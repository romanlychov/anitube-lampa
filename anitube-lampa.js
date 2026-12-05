(function () {
    'use strict';

    var ID = 'anitube_lampa_plugin';
    var VERSION = '0.3.31';
    var BASE = 'https://anitube.in.ua/';
    var PROXY = 'https://anitube-lampa-proxy.romanlychov.workers.dev/proxy?url=';
    var ASHDI_RESOLVER = 'https://anitube-lampa-proxy.romanlychov.workers.dev/ashdi/resolve?url=';
    var MOON_RESOLVER = 'https://anitube-lampa-proxy.romanlychov.workers.dev/moon/resolve?url=';
    var FENIX_PROXY = 'https://anitube-lampa-proxy.romanlychov.workers.dev/fenix/proxy?url=';
    var FENIX_MASTER = 'https://anitube-lampa-proxy.romanlychov.workers.dev/fenix/master?video=';
    var MP4UPLOAD_RESOLVER = 'https://anitube-lampa-proxy.romanlychov.workers.dev/mp4upload/resolve?url=';
    var FENIX = 'https://fenixplay.xyz/';
    var LIST = 'anitube_lampa_list';
    var DETAIL = 'anitube_lampa_detail';
    var PLAYER = 'anitube_lampa_player';
    var STYLE = 'anitube-lampa-v0391-style';

    if (window[ID]) return;
    window[ID] = true;

    function esc(value) {
        return String(value || '').replace(/[&<>\"]/g, function (c) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' })[c];
        });
    }

    function absolute(url, base) {
        if (!url) return '';
        try { return new URL(url, base || BASE).href; } catch (e) { return ''; }
    }

function posterUrl(raw, base) {
        raw = String(raw || '').trim().replace(/&amp;/g, '&').replace(/\\\//g, '/');
        if (!raw || /^(?:data:|blob:|javascript:)/i.test(raw)) return '';
        var url = absolute(raw, base || BASE);
        if (!url) return '';
        var host;
        try { host = new URL(url).hostname.toLowerCase(); } catch (e) { return ''; }
        if (host !== 'anitube.in.ua' && host !== 'www.anitube.in.ua') return '';
        if (!/\/uploads\//i.test(url) || !/\.(?:jpe?g|png|webp|gif)(?:[?#]|$)/i.test(url)) return '';
        return url;
    }
    function posterFromElement(node, base) {
        if (!node || !node.getAttribute) return '';
        var attrs = ['data-original','data-src','data-lazy-src','data-original-src','data-image','data-thumb','data-fallback-src','content','src','href'];
        for (var i = 0; i < attrs.length; i++) {
            var found = posterUrl(node.getAttribute(attrs[i]), base);
            if (found) return found;
        }
        var sets = ['data-srcset','data-lazy-srcset','data-original-srcset','srcset'];
        for (var j = 0; j < sets.length; j++) {
            var values = String(node.getAttribute(sets[j]) || '').split(',');
            for (var k = values.length - 1; k >= 0; k--) {
                var candidate = posterUrl(values[k].trim().split(/\s+/)[0], base);
                if (candidate) return candidate;
            }
        }
        var style = String(node.getAttribute('style') || '');
        var match = style.match(/background-image\s*:\s*url\(["']?([^"')]+)["']?\)/i);
        return match ? posterUrl(match[1], base) : '';
    }
    function posterInScope(scope, base) {
        if (!scope || !scope.querySelectorAll) return '';
        var selectors = ['a[href*="/uploads/"]','[itemprop="image"]','.story_post img','.story_post a','.poster img','.poster a','.cover img','.cover a','img','source','[style*="background-image"]'];
        for (var s = 0; s < selectors.length; s++) {
            var nodes = scope.querySelectorAll(selectors[s]);
            for (var n = 0; n < nodes.length; n++) {
                var value = posterFromElement(nodes[n], base);
                if (value) return value;
            }
        }
        return '';
    }
    function detailPoster(html, pageUrl) {
        var doc = document.createElement('div');
        doc.innerHTML = html;
        var metas = doc.querySelectorAll('meta[property="og:image"],meta[name="twitter:image"],meta[property="twitter:image"],meta[itemprop="image"]');
        for (var m = 0; m < metas.length; m++) {
            var metaUrl = posterFromElement(metas[m], pageUrl);
            if (metaUrl) return metaUrl;
        }
        var content = doc.querySelector('#dle-content');
        if (content) {
            var preferred = content.querySelector('.story_post,.poster,.cover,[itemprop="image"]');
            if (preferred) {
                var preferredUrl = posterFromElement(preferred, pageUrl) || posterInScope(preferred, pageUrl);
                if (preferredUrl) return preferredUrl;
            }
            var direct = posterInScope(content, pageUrl);
            if (direct) return direct;
        }
        return posterInScope(doc, pageUrl);
    }
    function addStyle() {
        if (document.getElementById(STYLE)) return;
        var css = ''
            + '.atl-wrap{padding:1.2em 1.5em 3em;color:#fff;box-sizing:border-box;min-height:70vh;}'
            + '.atl-head{display:flex;align-items:center;gap:.8em;flex-wrap:wrap;margin-bottom:1em;}'
            + '.atl-title{font-size:1.5em;font-weight:600;margin-right:auto;}'
            + '.atl-search{display:flex;gap:.5em;width:100%;margin:.6em 0 1em;}'
            + '.atl-search input.selector{min-width:0;flex:1;background:#202630;color:#fff;border:1px solid #48515e;border-radius:.3em;padding:.8em;font-size:1em;}'
            + '.atl-button{background:#263746;color:#fff;border:1px solid #526273;border-radius:.3em;padding:.7em 1em;font-size:1em;}'
            + '.atl-button.active{background:#124b52;color:#fff;border:2px solid #20c6bd;box-shadow:0 0 0 1px rgba(32,198,189,.25);}'
            + '.atl-grid{display:flex;flex-wrap:wrap;gap:1em;}'
            + '.atl-card{flex:0 0 10em;max-width:14em;min-width:0;background:#1b222c;border-radius:.45em;overflow:hidden;}'
            + '.atl-card .atl-poster{width:100%;height:14em;object-fit:cover;background:#303844;display:block;}'
            + '.atl-card .atl-poster.atl-missing{visibility:hidden;}'
            + '.atl-card .atl-name{padding:.7em;font-size:1em;line-height:1.35;min-height:3.8em;}'
            + '.atl-card.selector.focus,.atl-button.selector.focus,.atl-query.selector.focus,.atl-open-player.selector.focus{outline:3px solid #20c6bd;outline-offset:2px;}'
            + '.atl-card.selector.focus{transform:scale(1.025);}'
            + '.atl-status{padding:1em 0;color:#c8d0da;line-height:1.5;}'
            + '.atl-meta{color:#b9c4d0;line-height:1.6;margin:.8em 0;white-space:normal;}'
            + '.atl-detail-head{display:flex;align-items:flex-start;gap:1.2em;margin:.6em 0 1.2em;min-height:10em;}'
            + '.atl-detail-poster{display:block;flex:0 0 auto;width:10em;height:14em;max-width:10em;max-height:14em;object-fit:contain;background:#202a35;border-radius:.35em;}'
            + '.atl-detail-poster.atl-missing{display:none;}'
            + '.atl-detail-intro{min-width:0;flex:1;}'
            + '.atl-detail-intro .atl-title{font-size:1.55em;line-height:1.3;white-space:normal;margin:0 0 .8em;}'
            + '.atl-detail-facts{color:#aebdca;line-height:1.7;white-space:normal;}'
            + '.atl-section-title{font-size:1.2em;font-weight:600;margin:1.4em 0 .65em;color:#fff;}'
            + '.atl-detail .atl-meta{margin:.2em 0 1em;white-space:normal;line-height:1.65;color:#d0d9e2;}'
            + '.atl-detail .atl-actions{margin:.5em 0 1em;}'
            + '.atl-detail .atl-player-screen{min-height:0;display:flex;flex-direction:column;gap:.55em;background:transparent;border:0;padding:0;margin:0;overflow:visible;text-align:left;}'
            + '.atl-detail .atl-player-status{padding:.4em 0;color:#aebdca;line-height:1.5;}'
            + '.atl-detail .atl-episode{margin:.25em 0;}'
            + '.atl-detail .atl-open-player{margin:.25em 0;padding:1em;}'
            + '.atl-detail .atl-clear{clear:both;}'
            + '.atl-actions{display:flex;gap:.7em;flex-wrap:wrap;margin-top:1.2em;}'
            + '.atl-episode{display:block;width:100%;text-align:left;margin:.35em 0;background:#202a35;color:#fff;border:1px solid #465565;border-radius:.35em;padding:.85em;}'
            + '.atl-clear{clear:both;}'
            + '.atl-player{clear:both;margin:1.4em 0;padding:1em;background:#111923;border:1px solid #344554;border-radius:.55em;}'
            + '.atl-player-screen{min-height:30em;display:block;background:#080d13;border-radius:.4em;text-align:center;color:#dce8f2;overflow:hidden;}'
            + '.atl-player-mark{font-size:2.5em;color:#22c8bd;}'
            + '.atl-player-caption{font-size:1.05em;padding:.6em;}'
            + '.atl-player-frame{display:block;width:100%;height:28em;border:0;background:#000;}'
            + '.atl-player-frame.atl-anitube-frame{height:52em;background:#101722;}'
            + '.atl-open-player{display:block;width:100%;padding:1.1em;text-align:left;background:#152b39;border:1px solid #20aeb2;border-radius:.45em;color:#fff;font-size:1.05em;}'
            + '.atl-full-player{position:fixed;top:0;right:0;bottom:0;left:0;z-index:9999;width:100%;height:100%;background:#000;}'
            + '.atl-player-toolbar{position:absolute;top:auto;bottom:1.5em;left:1.5em;right:1.5em;z-index:20;display:flex;justify-content:flex-start;pointer-events:none;}'
            + '.atl-player-back{position:relative;z-index:21;pointer-events:auto;padding:1em 1.4em;border:2px solid #20b8b2;border-radius:.5em;background:rgba(20,42,56,.96);color:#fff;font-size:1.05em;}'
            + '.atl-player-placeholder{position:absolute;inset:5.5em 1.5em 1.5em;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:1.2em;text-align:center;color:#dce8f2;}'
            + '.atl-player-placeholder-title{font-size:1.5em;font-weight:600;}'
            + '.atl-player-placeholder-text{max-width:48em;color:#aebdca;line-height:1.6;font-size:1em;}'
            + '.atl-full-player iframe,.atl-full-player .atl-ashdi-frame{position:absolute;inset:0;display:block;width:100%;height:100%;min-height:100vh;border:0;background:#000;overflow:auto;}'
            + '.atl-full-player-status{position:absolute;top:1em;left:1em;right:1em;z-index:1;color:#cbd7e2;text-align:center;pointer-events:none;}'
            + '.atl-player-heading{font-size:1.15em;font-weight:600;margin-bottom:.6em;}'

            + '.atl-player-status{padding-top:.65em;color:#aebdca;font-size:.9em;line-height:1.45;}'
;
        var style = document.createElement('style');
        style.id = STYLE;
        style.appendChild(document.createTextNode(css));
        document.head.appendChild(style);
    }

    function requestText(network, url, success, failure, headers, postData, requestOptions) {
        var requestUrl = url;
        var requestHeaders = headers || {};
        var isAniTubeRequest = false;

        try {
            var target = new URL(url);
            if (target.protocol === 'https:' &&
                (target.hostname.toLowerCase() === 'anitube.in.ua' || target.hostname.toLowerCase() === 'www.anitube.in.ua')) {
                requestUrl = PROXY + encodeURIComponent(target.href);
                isAniTubeRequest = true;

                // Referer браузера не можна надійно встановити з JavaScript.
                // Передаємо його окремим дозволеним заголовком, який Worker перевіряє.
                requestHeaders = {};
                Object.keys(headers || {}).forEach(function (key) {
                    if (key.toLowerCase() === 'referer') requestHeaders['X-AniTube-Referer'] = headers[key];
                    else requestHeaders[key] = headers[key];
                });
            }
        } catch (e) {}

        var options = { dataType: 'text', timeout: 25000, headers: requestHeaders };
        if (requestOptions) Object.keys(requestOptions).forEach(function (key) { options[key] = requestOptions[key]; });
        network.native(requestUrl, function (data) {
            var body;
            if (typeof data === 'string') body = data;
            else if (data && typeof data === 'object') {
                if (typeof data.responseText === 'string') body = data.responseText;
                else if (typeof data.response === 'string') body = data.response;
                else if (typeof data.data === 'string') body = data.data;
                else if (typeof data.body === 'string') body = data.body;
                else if (typeof data.text === 'string') body = data.text;
                else {
                    try { body = JSON.stringify(data); } catch (e) { body = String(data); }
                }
            } else body = String(data || '');
            if (/Error\s*1015|You are being rate limited|Access denied \| .*Cloudflare|used Cloudflare to restrict access/i.test(body)) {
                failure('AniTube тимчасово обмежив запити через Cloudflare (помилка 1015). Зачекайте перед наступною спробою.', null);
                return;
            }
            success(body);
        }, function (xhr, error) {
            var message = network.errorDecode ? network.errorDecode(xhr, error) : 'Помилка мережі';
            if (isAniTubeRequest) {
                var responseBody = '';
                var responseHeaders = '';
                try { responseBody = String(xhr && xhr.responseText || '').replace(/\s+/g, ' ').slice(0, 700); } catch (debugError) {}
                try { responseHeaders = String(xhr && xhr.getAllResponseHeaders ? xhr.getAllResponseHeaders() : '').slice(0, 1200); } catch (debugError) {}
                var upstreamStatus = '';
                try { upstreamStatus = xhr && xhr.getResponseHeader ? xhr.getResponseHeader('X-AniTube-Upstream-Status') || '' : ''; } catch (debugError) {}
                console.warn('[AniTube] proxy request failed', {
                    status: xhr && xhr.status || 0,
                    statusText: xhr && xhr.statusText || '',
                    upstreamStatus: upstreamStatus,
                    responseBody: responseBody,
                    responseHeaders: responseHeaders
                });
            }
            failure(message || 'Не вдалося завантажити сторінку', xhr || null);
        }, postData || null, options);
    }

    function cleanTitle(value) {
        return String(value || '')
            .replace(/\s+/g, ' ')
            .replace(/\s+(?:D\+S|Рік випуску аніме:|Рік виходу аніме:|Рік аніме:|Серій:|Жанр:|Категорія:|Переклад:|Ролі озвучували:|Опис:)[\s\S]*$/i, '')
            .replace(/^\s*[|·–—-]+\s*|\s*[|·–—-]+\s*$/g, '')
            .trim();
    }

    function relatedBaseTitle(value) {
        var name = cleanTitle(value).toLowerCase()
            .replace(/\([^)]*(?:сезон|season|фільм|film|movie|ova|спецвипуск|special)[^)]*\)/ig, ' ')
            .split(/\s*\/\s*/)[0]
            .split(/\s*[:：]\s*/)[0]
            .replace(/\s+/g, ' ').trim();
        name = name.replace(/\s+(?:фільм|film|movie|ova|special|спецвипуск)\s*(?:№?\s*\d+)?(?:\s+.*)?$/i, '').trim();
        if (/^(?:naruto|наруто)\b/i.test(name)) return 'naruto';
        if (/^(?:one\s*piece|ван\s*пісс?|великий\s+куш)\b/i.test(name)) return 'one piece';
        return name;
    }


    function parseCards(html) {
        var doc = document.createElement('div');
        doc.innerHTML = html;
        var content = doc.querySelector('#dle-content') || doc;
        var found = [], seen = {};
        function articleUrl(link) {
            var href = absolute(link && link.getAttribute('href'), BASE);
            if (!href || !/^https?:\/\/(?:www\.)?anitube\.in\.ua\//i.test(href)) return '';
            return /\/\d+-[^/]+\.html(?:$|[?#])/i.test(href) ? href : '';
        }
        function scopeFor(link) {
            var scope = link;
            for (var depth = 0; depth < 7 && scope && scope.parentNode; depth++) {
                scope = scope.parentNode;
                if (!scope.querySelectorAll) continue;
                var cls = String(scope.className || '');
                if (scope.tagName === 'ARTICLE' || /(?:^|\s)(?:story|shortstory|catalog-item|item|card|news-item)(?:\s|$)/i.test(cls)) return scope;
            }
            return link.parentNode || link;
        }
        function addLink(link) {
            var href = articleUrl(link);
            if (!href || seen[href]) return;
            var scope = scopeFor(link);
            var heading = scope.querySelector ? scope.querySelector('h1,h2[itemprop="name"],h2,h3,h4,[itemprop="name"]') : null;
            var imageNode = scope.querySelector ? scope.querySelector('img[alt],img[title]') : null;
            var title = cleanTitle((heading && heading.textContent) || link.getAttribute('title') || link.getAttribute('aria-label') ||
                (imageNode && (imageNode.getAttribute('alt') || imageNode.getAttribute('title'))) || '');
            // Не використовуємо повний текст картки: у ньому часто змішані жанри, рік, опис та службові підписи.
            if (!title || title.length < 2 || title.length > 120 || /(?:жанр:|рік|серій:|озвуч|субтитр|дивитися онлайн)/i.test(title)) return;
            var image = posterInScope(scope, href);
            if (!image) {
                var parent = scope;
                for (var depth = 0; depth < 3 && parent && parent.parentNode && !image; depth++) {
                    parent = parent.parentNode;
                    var parentLinks = parent.querySelectorAll ? parent.querySelectorAll('a[href]') : [];
                    var otherCards = false;
                    for (var p = 0; p < parentLinks.length; p++) {
                        var otherUrl = articleUrl(parentLinks[p]);
                        if (otherUrl && otherUrl !== href) { otherCards = true; break; }
                    }
                    if (otherCards) break;
                    image = posterInScope(parent, href);
                }
            }
            seen[href] = true;
            found.push({title:title,url:href,image:image});
        }
        var articles = content.querySelectorAll('article.story,article,.story,.shortstory');
        for (var a = 0; a < articles.length; a++) {
            var links = articles[a].querySelectorAll('a[href]');
            for (var l = 0; l < links.length; l++) if (articleUrl(links[l])) { addLink(links[l]); break; }
        }
        var allLinks = content.querySelectorAll('a[href]');
        for (var i = 0; i < allLinks.length; i++) if (articleUrl(allLinks[i])) addLink(allLinks[i]);
        return found;
    }
    function parsePlaylist(raw) {
        // Lampa.Reguest.native залежно від версії може повертати рядок,
        // JSON-об'єкт або обгортку XHR. Зводимо всі варіанти до HTML.
        function unwrap(value, depth) {
            if (depth > 4 || value === null || value === undefined) return '';
            if (typeof value === 'string') {
                var text = value.replace(/^\uFEFF/, '').trim();
                if (!text) return '';
                if (text.charAt(0) === '{' || text.charAt(0) === '[') {
                    try { return unwrap(JSON.parse(text), depth + 1); } catch (e) {}
                }
                return /data-file|playlists-player|<li[\s>]/i.test(text) ? text : '';
            }
            if (typeof value !== 'object') return '';
            if (value.success === false) return '';
            var fields = ['response', 'responseText', 'data', 'body', 'text', 'result'];
            for (var i = 0; i < fields.length; i++) {
                if (value[fields[i]] !== undefined && value[fields[i]] !== value) {
                    var found = unwrap(value[fields[i]], depth + 1);
                    if (found) return found;
                }
            }
            return '';
        }

        var playlistHtml = unwrap(raw, 0);
        if (!playlistHtml) return [];

        var doc = document.createElement('div');
        doc.innerHTML = playlistHtml;

        // У відповіді AniTube назви категорій, озвучень і плеєрів
        // знаходяться в окремих li без data-file. Серії — в li з data-file.
        var allNodes = doc.querySelectorAll('li[data-id]');
        var labels = {};
        for (var i = 0; i < allNodes.length; i++) {
            var labelNode = allNodes[i];
            var id = labelNode.getAttribute('data-id');
            if (id && !labelNode.hasAttribute('data-file')) {
                labels[id] = (labelNode.textContent || '').replace(/\s+/g, ' ').trim();
            }
        }

        var entries = doc.querySelectorAll('li[data-file]');
        var result = [];
        for (var j = 0; j < entries.length; j++) {
            var node = entries[j];
            var file = String(node.getAttribute('data-file') || '').replace(/&amp;/g, '&').trim();
            if (!file || file === 'false' || file === '0') continue;

            var idParts = String(node.getAttribute('data-id') || '').split('_');
            var category = idParts.length >= 2 ? (labels[idParts.slice(0, 2).join('_')] || '') : '';
            var voice = idParts.length >= 3 ? (labels[idParts.slice(0, 3).join('_')] || '') : '';
            var provider = idParts.length >= 4 ? (labels[idParts.slice(0, 4).join('_')] || '') : '';
            var rawVoice = node.getAttribute('data-voice') || node.getAttribute('data-dub') || '';
            if (!voice) voice = rawVoice || 'Основне озвучення';

            var episodeLabel = (node.textContent || '').replace(/\s+/g, ' ').trim();
            if (!episodeLabel) episodeLabel = 'Серія ' + (result.length + 1);

            var url = absolute(file, BASE);
            if (!url) continue;

            result.push({
                url: url,
                label: episodeLabel,
                category: category || 'ОЗВУЧЕННЯ',
                voice: voice,
                provider: provider || '',
                kind: /субтитр/i.test(category) ? 'subtitles' : 'audio'
            });
        }
        return result;
    }

    function parseLegacyPlaylist(html) {
        var result = [];

        function parseCall(code) {
            var marker = code.indexOf('RalodePlayer.init(');
            if (marker < 0) return [];
            var open = marker + 'RalodePlayer.init('.length;
            var depth = 1;
            var quote = '';
            var escaped = false;
            var end = -1;
            for (var i = open; i < code.length; i++) {
                var ch = code.charAt(i);
                if (quote) {
                    if (escaped) escaped = false;
                    else if (ch === '\\') escaped = true;
                    else if (ch === quote) quote = '';
                    continue;
                }
                if (ch === '"' || ch === "'") { quote = ch; continue; }
                if (ch === '(') depth++;
                else if (ch === ')') {
                    depth--;
                    if (depth === 0) { end = i; break; }
                }
            }
            if (end < 0) return [];
            var args;
            try { args = JSON.parse('[' + code.slice(open, end) + ']'); }
            catch (e) { return []; }
            var names = args[0] || [];
            var groups = args[1] || [];
            var items = [];
            for (var p = 0; p < groups.length; p++) {
                for (var e = 0; e < (groups[p] || []).length; e++) {
                    var item = groups[p][e] || {};
                    var codeValue = String(item.code || '').replace(/\\\//g, '/').replace(/&amp;/g, '&');
                    var match = codeValue.match(/https?:\/\/[^"'\s<>]+/i);
                    if (!match) continue;
                    var candidate = match[0].replace(/[),;]+$/, '');
                    items.push({
                        url: absolute(candidate, BASE),
                        label: cleanTitle((names[p] || '') + (names[p] ? ' · ' : '') + (item.name || ('Серія ' + (e + 1))))
                    });
                }
            }
            return items;
        }

        var doc = document.createElement('div');
        doc.innerHTML = html;
        var scripts = doc.querySelectorAll('script');
        for (var i = 0; i < scripts.length; i++) {
            var parsed = parseCall(scripts[i].textContent || scripts[i].text || '');
            if (parsed.length) return parsed;
        }
        // Деякі шаблони віддають ініціалізацію програвача в сирому HTML поза звичайним script-вузлом.
        var rawParsed = parseCall(String(html || '').replace(/&quot;/g, '"').replace(/&#39;/g, "'"));
        if (rawParsed.length) return rawParsed;
        return result;
    }
    function parseEmbeddedPlaylist(html) {
        var doc = document.createElement('div'); doc.innerHTML = html;
        var result = [], seen = {};
        function add(url, label) {
            var value = absolute(String(url || '').replace(/&amp;/g, '&'), BASE);
            if (!value || seen[value]) return;
            if (value.indexOf('fenixplay.xyz/vod/') < 0 && !/\.(m3u8|mp4)(\?|$)/i.test(value)) return;
            seen[value] = true; result.push({ url: value, label: cleanTitle(label || ('Серія ' + (result.length + 1))) });
        }
        var nodes = doc.querySelectorAll('[data-file], [data-src], [data-url], iframe[src], source[src], a[href]');
        for (var i = 0; i < nodes.length; i++) {
            var node = nodes[i], value = node.getAttribute('data-file') || node.getAttribute('data-src') || node.getAttribute('data-url') || node.getAttribute('src') || node.getAttribute('href') || '';
            add(value, node.getAttribute('title') || node.getAttribute('aria-label') || (node.textContent || '').replace(/\s+/g, ' ').trim());
        }
        var scripts = doc.querySelectorAll('script');
        for (var j = 0; j < scripts.length; j++) {
            var re = /https?:\/\/fenixplay\.xyz\/vod\/[A-Za-z0-9._%-]+/ig, match, code = scripts[j].textContent || '';
            while ((match = re.exec(code))) add(match[0], 'Серія ' + (result.length + 1));
        }
        // Перевіряємо весь HTML: URL може бути в JSON або data-атрибуті поза script.
        var source = String(html || '').replace(/\\\//g, '/').replace(/&amp;/g, '&');
        var rawRe = /https?:\/\/fenixplay\.xyz\/vod\/[A-Za-z0-9._%-]+/ig, rawMatch;
        while ((rawMatch = rawRe.exec(source))) add(rawMatch[0], 'Серія ' + (result.length + 1));
        return result;
    }

    function parseNext(html, currentUrl) {
        var doc = document.createElement('div');
        doc.innerHTML = html;
        var links = doc.querySelectorAll('a[href]');
        for (var i = 0; i < links.length; i++) {
            var label = (links[i].textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
            var rel = (links[i].getAttribute('rel') || '').toLowerCase();
            if (rel === 'next' || label === 'наступна' || label === 'next' || label === '»') {
                var next = absolute(links[i].getAttribute('href'));
                if (next && next !== currentUrl) return next;
            }
        }
        return '';
    }

    function decodeJwtPayload(url) {
        var match = String(url || '').match(/\/vod\/([^/?#]+)/);
        if (!match) return null;
        var parts = match[1].split('.');
        if (parts.length < 2) return null;
        try {
            var raw = parts[0].replace(/-/g, '+').replace(/_/g, '/');
            while (raw.length % 4) raw += '=';
            var binary = atob(raw);
            var bytes = [];
            for (var i = 0; i < binary.length; i++) bytes.push('%' + ('00' + binary.charCodeAt(i).toString(16)).slice(-2));
            return JSON.parse(decodeURIComponent(bytes.join('')));
        } catch (e) { return null; }
    }

    function extractVod(html) {
        var doc = document.createElement('div');
        doc.innerHTML = html;
        var nodes = doc.querySelectorAll('iframe[src], source[src], a[href], [data-src], [data-file], [data-url]');
        for (var i = 0; i < nodes.length; i++) {
            var value = nodes[i].getAttribute('src') || nodes[i].getAttribute('href') ||
                nodes[i].getAttribute('data-src') || nodes[i].getAttribute('data-file') ||
                nodes[i].getAttribute('data-url') || '';
            value = absolute(value, BASE).replace(/&amp;/g, '&');
            if (/fenixplay\.xyz\/vod\//i.test(value)) return value;
        }
        var match = html.match(/https?:\\?\/\\?\/fenixplay\.xyz\\?\/vod\\?\/[A-Za-z0-9._%-]+/i) ||
            html.match(/https?:\/\/fenixplay\.xyz\/vod\/[A-Za-z0-9._%-]+/i);
        return match ? match[0].replace(/\\\//g, '/').replace(/&amp;/g, '&') : '';
    }

    function extractPlaybackToken(html) {
        var patterns = [
            /(?:X-Fenix-Playback|playback_token|playbackToken|index_token|indexToken|fenixPlaybackToken)\s*["']?\s*[:=]\s*["']([A-Za-z0-9._-]{80,})["']/i,
            /["'](?:X-Fenix-Playback|playback_token|playbackToken|index_token|indexToken)["']\s*:\s*["']([A-Za-z0-9._-]{80,})["']/i
        ];
        for (var i = 0; i < patterns.length; i++) {
            var match = html.match(patterns[i]);
            if (match && match[1]) return match[1];
        }
        return '';
    }

    function decodeBase64UrlJson(value) {
        try {
            var raw = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
            while (raw.length % 4) raw += '=';
            var binary = atob(raw);
            var bytes = [];
            for (var i = 0; i < binary.length; i++) bytes.push('%' + ('00' + binary.charCodeAt(i).toString(16)).slice(-2));
            return JSON.parse(decodeURIComponent(bytes.join('')));
        } catch (e) { return null; }
    }

    function extractJsonAssignment(html, marker) {
        var at = String(html || '').indexOf(marker);
        if (at < 0) return null;
        var start = html.indexOf('{', at);
        if (start < 0) return null;
        var depth = 0, inString = false, escaped = false;
        for (var i = start; i < html.length; i++) {
            var ch = html.charAt(i);
            if (inString) {
                if (escaped) escaped = false;
                else if (ch === '\\') escaped = true;
                else if (ch === '"') inString = false;
                continue;
            }
            if (ch === '"') inString = true;
            else if (ch === '{') depth++;
            else if (ch === '}') {
                depth--;
                if (depth === 0) {
                    try { return JSON.parse(html.slice(start, i + 1)); }
                    catch (e) { return null; }
                }
            }
        }
        return null;
    }

    function normalizeFenixMediaUrl(url) {
        // HAR підтверджує два різні вузли Fenix: media.fenixplay.xyz віддає
        // playlist.m3u8, а media-vie.fenixplay.xyz — підписані init/segment.
        // Не переписуємо хост: media.fanixplay.xyz у цьому потоці не підтверджений.
        return String(url || '');
    }

    function fenixSignedUrl(url, token) {
        url = normalizeFenixMediaUrl(url);
        if (!url) return '';
        if (!/^https?:\/\//i.test(url)) url = absolute(url, 'https://media.fenixplay.xyz/');
        if (token && !/[?&](?:token|grant)=/i.test(url)) {
            var hash = '', hashAt = url.indexOf('#');
            if (hashAt > -1) { hash = url.slice(hashAt); url = url.slice(0, hashAt); }
            url = url + (url.indexOf('?') > -1 ? '&' : '?') + 'token=' + encodeURIComponent(token) + hash;
        }
        return url;
    }

    function fenixWithToken(url, token) {
        url = fenixSignedUrl(url, token);
        if (!url) return '';
        // У HAR маніфести media.fenixplay.xyz дозволяють CORS лише для fenixplay.xyz.
        if (/^https:\/\/(?:media|media-vie|media-a1)\.fenixplay\.xyz\//i.test(url)) return FENIX_PROXY + encodeURIComponent(url);
        return url;
    }

    function normalizeFenixEpisode(episode, source, token) {
        episode = episode && typeof episode === 'object' ? episode : {};
        source = source && typeof source === 'object' ? source : episode;
        var tracks = [];
        var audioTracks = [];
        var subtitles = [];
        var seenTracks = {};
        var seenAudio = {};
        var seenSubs = {};

        function addTrack(url, item, key, keyHint) {
            url = String(url || '');
            if (!/^https?:\/\//i.test(url)) url = absolute(url, 'https://media.fenixplay.xyz/');
            if (!/\.m3u8(?:[?#]|$)/i.test(url)) return;
            item = item && typeof item === 'object' ? item : {};
            var audio = /\/audio\//i.test(url) || /audio/i.test(String(keyHint || '') + ' ' + key + ' ' + (item.track_type || '') + ' ' + (item.type || '') + ' ' + (item.kind || ''));
            if (audio) {
                if (seenAudio[url]) return;
                seenAudio[url] = true;
                audioTracks.push({
                    url: url,
                    label: item.label || item.name || item.title || item.language || 'Аудіодоріжка',
                    language: item.language || item.lang || ''
                });
                return;
            }
            if (seenTracks[url]) return;
            seenTracks[url] = true;
            tracks.push({
                hls_url: url,
                label: item.label || item.name || item.title || item.language || (key ? String(key) : 'Відеопотік'),
                language: item.language || item.lang || '',
                track_type: item.track_type || item.type || 'video'
            });
        }
        function addSubtitle(url, item) {
            url = String(url || '');
            if (!/^https?:\/\//i.test(url)) url = absolute(url, 'https://media-vie.fenixplay.xyz/');
            if (!/\.(?:vtt|srt|ass)(?:[?#]|$)/i.test(url) || seenSubs[url]) return;
            seenSubs[url] = true;
            item = item && typeof item === 'object' ? item : {};
            subtitles.push({
                url: url,
                label: item.label || item.name || item.title || item.language || 'Субтитри',
                language: item.language || item.lang || 'uk',
                kind: item.kind || item.type || ''
            });
        }
        function walk(value, depth, keyHint) {
            if (!value || depth > 8) return;
            if (Array.isArray(value)) {
                value.forEach(function (item) { walk(item, depth + 1, keyHint); });
                return;
            }
            if (typeof value !== 'object') return;
            Object.keys(value).forEach(function (key) {
                var item = value[key];
                if (typeof item === 'string') {
                    if (/\.(?:vtt|srt|ass)(?:[?#]|$)/i.test(item)) addSubtitle(item, value);
                    else if (/\.m3u8(?:[?#]|$)/i.test(item) &&
                        /(?:hls|playlist|master|video|audio|cast|stream|url|src|file)/i.test(key + ' ' + keyHint)) {
                        addTrack(item, value, key, keyHint);
                    }
                } else if (item && typeof item === 'object') {
                    walk(item, depth + 1, key);
                }
            });
        }
        walk(source, 0, '');
        tracks = tracks.filter(function (track, index, all) {
            return all.findIndex(function (other) { return other && other.hls_url === track.hls_url; }) === index;
        });
        audioTracks = audioTracks.filter(function (track, index, all) {
            return all.findIndex(function (other) { return other && other.url === track.url; }) === index;
        });
        subtitles = subtitles.filter(function (sub, index, all) {
            return all.findIndex(function (other) { return other && other.url === sub.url; }) === index;
        });
        episode.tracks = tracks;
        episode.audio_tracks = audioTracks;
        episode.subtitles = subtitles;
        if (!episode.hls_master_url && tracks.length) episode.hls_master_url = tracks[0].hls_url;
        return { episode: episode, token: token || '' };
    }

    function resolveFenixVod(vodUrl, network, success, failure) {
        var meta = decodeJwtPayload(vodUrl);
        if (!meta || !meta.s || !meta.e) {
            failure('Не вдалося прочитати ідентифікатор серії з Fenix URL');
            return;
        }

        requestText(network, vodUrl, function (html) {
            var playlist = extractJsonAssignment(html, 'window.FENIX_PLAYLIST');
            var access = extractJsonAssignment(html, 'window.FENIX_MEDIA_ACCESS');
            var mediaToken = access && access.token;
            var list = playlist && (playlist.episodes || []).concat(playlist.mini_episodes || []);
            if (list && list.length && mediaToken) {
                var episode = null;
                for (var i = 0; i < list.length; i++) {
                    if (Number(list[i].number || list[i].episode_number || list[i].episode) === Number(meta.e)) {
                        episode = list[i]; break;
                    }
                }
                success(normalizeFenixEpisode(episode || list[0], episode || list[0], mediaToken));
                return;
            }

            var jwtList = html.match(/eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+/g) || [];
            var playback = '', media = '';
            jwtList.forEach(function (jwt) {
                var payload = decodeBase64UrlJson(jwt.split('.')[1]);
                if (!payload) return;
                if (payload.iss === 'fenix-playback' && payload.k === 'index' && !playback) playback = jwt;
                else if (payload.role === 'media' && !media) media = jwt;
            });

            var api = FENIX + 'api/playback/' + encodeURIComponent(meta.s) +
                '/episodes/' + encodeURIComponent(meta.v || 'tv') + '/' + encodeURIComponent(meta.e);
            if (!playback) {
                failure('На сторінці Fenix немає токена доступу до playback API');
                return;
            }
            requestText(network, api, function (raw) {
                var json;
                try { json = JSON.parse(raw); } catch (e) { failure('Fenix API повернув не JSON'); return; }
                var episode = json && (json.episode || (json.data && json.data.episode) || json.data || json);
                if (!episode || typeof episode !== 'object') { failure('У відповіді Fenix API немає об’єкта серії'); return; }
                var token = media || json.token || json.media_token ||
                    (json.media_access && json.media_access.token) ||
                    (json.data && (json.data.token || json.data.media_token)) || '';
                var normalized = normalizeFenixEpisode(episode, json, token);
                if (!normalized.episode.tracks.length && !normalized.episode.hls_master_url) {
                    var apiKeys = Object.keys(json || {}).join(', ');
                    var episodeKeys = Object.keys(episode || {}).join(', ');
                    failure('Fenix API відповів, але не знайдено відео HLS. Поля відповіді: ' + apiKeys +
                        '; поля серії: ' + episodeKeys + '. Потрібно уточнити структуру потоку.');
                    return;
                }
                success(normalized);
            }, function (message) {
                failure('Не вдалося звернутися до Fenix API: ' + message +
                    '. Імовірна причина — CORS або перевірка Referer/X-Fenix-Playback.');
            }, { 'Accept': 'application/json', 'X-Fenix-Playback': playback });
        }, function (message) {
            failure('Не вдалося прочитати сторінку Fenix: ' + message +
                '. Якщо це CORS, потрібен серверний резолвер.');
        });
    }

    function resolveAshdiVod(vodUrl, network, success, failure) {
        // Сторінку ASHDI та HLS запитує серверний Worker: браузер не читає
        // ashdi.vip напряму через відсутній дозвіл CORS.
        requestText(network, ASHDI_RESOLVER + encodeURIComponent(vodUrl), function (raw) {
            var result;
            try { result = JSON.parse(raw); } catch (e) {
                failure('Серверний резолвер ASHDI повернув некоректну відповідь.');
                return;
            }
            if (!result || !result.streamUrl) {
                failure(result && result.error ? result.error : 'Не вдалося отримати HLS-посилання ASHDI.');
                return;
            }
            success({ streamUrl: result.streamUrl, poster: result.poster || '' });
        }, function (message, xhr) {
            var details = '';
            if (xhr) {
                var status = Number(xhr.status || 0);
                var body = '';
                try { body = String(xhr.responseText || '').replace(/\\s+/g, ' ').slice(0, 350); } catch (e) {}
                details = ' (HTTP ' + status + (body ? ': ' + body : '') + ')';
            }
            failure('Не вдалося звернутися до серверного резолвера ASHDI: ' + message + details);
        }, { 'Accept': 'application/json' });
    }

    function resolveMoonVod(vodUrl, network, success, failure) {
        requestText(network, MOON_RESOLVER + encodeURIComponent(vodUrl), function (raw) {
            var result;
            try { result = JSON.parse(raw); } catch (e) {
                failure('Серверний резолвер MOON повернув некоректну відповідь.');
                return;
            }
            if (!result || !result.streamUrl) {
                failure(result && result.error ? result.error : 'Не вдалося отримати HLS-посилання MOON.');
                return;
            }
            success({ streamUrl: result.streamUrl, subtitles: result.subtitles || [] });
        }, function (message, xhr) {
            var status = xhr && xhr.status ? ' (HTTP ' + xhr.status + ')' : '';
            failure('Не вдалося звернутися до серверного резолвера MOON: ' + message + status);
        }, { 'Accept': 'application/json' });
    }

    function resolveMp4UploadVod(vodUrl, network, success, failure) {
        requestText(network, MP4UPLOAD_RESOLVER + encodeURIComponent(vodUrl), function (raw) {
            var result;
            try { result = JSON.parse(raw); } catch (e) {
                failure('Серверний резолвер MP4Upload повернув некоректну відповідь.');
                return;
            }
            if (!result || !result.streamUrl) {
                failure(result && result.error ? result.error : 'MP4Upload не повернув пряме посилання на відео.');
                return;
            }
            success({ streamUrl: result.streamUrl, poster: result.poster || '' });
        }, function (message, xhr) {
            var status = xhr && xhr.status ? ' (HTTP ' + xhr.status + ')' : '';
            failure('Не вдалося звернутися до серверного резолвера MP4Upload: ' + message + status);
        }, { 'Accept': 'application/json' });
    }

    function showNotice(message) {
        if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show(message, { time: 5000 });
    }

    function ListScreen(object) {
        var self = this;
        var net = new Lampa.Reguest();
         var scroll = new Lampa.Scroll({ mask: true, over: true });
        var root = $('<div class="atl-wrap"><div class="atl-head"><div class="atl-title">AniTube</div><button type="button" class="atl-button selector atl-refresh">Оновити</button></div><form class="atl-search"><input class="atl-query selector" type="text" placeholder="Знайти аніме…"><button class="atl-button selector atl-search-submit" type="submit">Пошук</button></form><div class="atl-status">Завантаження каталогу AniTube…</div><div class="atl-grid"></div><div class="atl-actions"></div></div>');
        var grid = root.find('.atl-grid');
        var status = root.find('.atl-status');
        var query = object.search || '';
        // На телевізорі використовуємо штатну клавіатуру Lampa; у браузері ПК — звичайне поле вводу.
        var isTv = !!(Lampa.Platform && typeof Lampa.Platform.tv === 'function' && Lampa.Platform.tv());
        if (isTv) root.find('.atl-query').attr('readonly', 'readonly');
        var useNativeKeyboard = !isTv && Lampa.Platform && (Lampa.Platform.is('browser') || Lampa.Platform.desktop() || Lampa.Platform.macOS());
        if (query) root.find('.atl-query').val(query);
        var currentUrl = object.sourceUrl || (BASE + 'f/sort=date/order=desc/page/1/');
        var nextUrl = '';
        var alive = true;
        var loadSequence = 0;

        scroll.append(root[0]);
        scroll.minus();

        function syncNavigation(focusFirst) {
            if (!alive) return;
            var collection = scroll.render();
            Lampa.Controller.collectionSet(collection);
            if (focusFirst) Lampa.Controller.collectionFocus(false, collection);
        }

        function focusScroll(element) {
            scroll.update($(element), true);
        }

        // Резервна навігація каталогу напряму через Controller.focus.
        // Вона не залежить від Navigator.canmove(), який на деяких збірках
        // Lampa не переводить фокус між динамічно доданими картками.
        function moveCatalogFocus(direction) {
            var nodes = root.find('.selector:visible').toArray();
            if (!nodes.length) return false;

            var current = root.find('.selector.focus:visible').get(0);
            if (!current) {
                Lampa.Controller.focus(nodes[0]);
                return true;
            }

            var from = current.getBoundingClientRect();
            var fx = from.left + from.width / 2;
            var fy = from.top + from.height / 2;
            var best = null;
            var bestScore = Infinity;

            nodes.forEach(function (node) {
                if (node === current) return;
                var rect = node.getBoundingClientRect();
                var dx = rect.left + rect.width / 2 - fx;
                var dy = rect.top + rect.height / 2 - fy;
                var primary = direction === 'left' ? -dx : direction === 'right' ? dx : direction === 'up' ? -dy : dy;
                var secondary = direction === 'left' || direction === 'right' ? Math.abs(dy) : Math.abs(dx);
                if (primary <= 2) return;
                var score = primary + secondary * 2.2;
                if (score < bestScore) { bestScore = score; best = node; }
            });

            if (!best) return false;
            Lampa.Controller.focus(best);
            scroll.update($(best), true);
            return true;
        }

        function showError(message) {
            status.text('Не вдалося завантажити каталог: ' + message + '. Перевірте інтернет і спробуйте ще раз.');
            syncNavigation(false);
        }

        function openItem(item) {
            Lampa.Activity.push({ url: item.url, title: item.title, component: DETAIL, page: 1, item: item });
        }

        function render(items) {
            grid.empty();
            if (!items.length) { status.text('На цій сторінці не знайдено карток аніме. Можливо, змінилася структура сайту.'); syncNavigation(false); return; }
            status.text('Каталог');
            items.forEach(function (item) {
                var card = $('<div tabindex="0" class="atl-card selector"><img class="atl-poster atl-missing" alt=""><div class="atl-name"></div></div>');
                var poster = card.find('img');
                card.find('.atl-name').text(item.title);
                if (item.image) poster.attr('src', item.image).removeClass('atl-missing').on('error', function () { $(this).addClass('atl-missing'); });
                card.data('atl-item-url', item.url); card.data('atl-poster', poster);
                card.on('hover:focus', function () { focusScroll(this); });
                card.on('hover:enter click', function () { openItem(item); });
                grid.append(card);
            });
            syncNavigation(false);
        }
        function applyPoster(item, url) {
            if (!url || !alive || !item) return;
            item.image = url;
            grid.children('.atl-card').each(function () {
                if ($(this).data('atl-item-url') === item.url) {
                    var img = $(this).data('atl-poster');
                    if (img) img.attr('src', url).removeClass('atl-missing');
                }
            });
        }
                 function load(url, homeFallbackTried) {
            currentUrl = url;
            nextUrl = '';
            var sequence = ++loadSequence;
             status.text('Завантаження каталогу AniTube…');
            grid.empty();
            root.find('.atl-actions').empty();
            var searchHeaders = query ? { 'Referer': BASE + 'anime/', 'X-Requested-With': 'XMLHttpRequest' } : {};
            var requestUrl = query && url === BASE + 'anime/'
                ? BASE + 'anime/?do=search&subaction=search&story=' + encodeURIComponent(query)
                : url;
            var searchFallbackUsed = false;
            function handleLoadedCatalog(html) {
                if (!alive || sequence !== loadSequence) return;
                var items = parseCards(html);
                // Деякі версії Lampa на телевізорах нестабільно виконують POST через Reguest.native.
                // Якщо POST не повернув карток, нижче буде одна спроба GET з тим самим запитом.
                if (query && !items.length && !searchFallbackUsed) {
                    searchFallbackUsed = true;
                    requestText(net, requestUrl, function (fallbackHtml) {
                        if (!alive || sequence !== loadSequence) return;
                        var fallbackItems = parseCards(fallbackHtml);
                        if (fallbackItems.length) {
                            nextUrl = parseNext(fallbackHtml, requestUrl);
                            render(fallbackItems);
                            status.text('Тайтлів: ' + fallbackItems.length);
                            syncNavigation(true);
                        } else {
                            render(items);
                        }
                    }, function (fallbackError) {
                        if (!alive || sequence !== loadSequence) return;
                        showError('пошук не спрацював ані через POST, ані через GET (' + fallbackError + ')');
                    }, {}, null, null);
                    return;
                }
                if (!query && !items.length && url !== BASE && !homeFallbackTried) {
                    load(BASE, true);
                    return;
                }
                nextUrl = parseNext(html, url);
                if (!items.length) { render(items); return; }
                render(items);
                status.text('Тайтлів: ' + items.length);
                if (nextUrl) {
                    var more = $('<button type="button" class="atl-button selector">Наступна сторінка</button>');
                    more.on('hover:focus', function () { focusScroll(this); });
                    more.on('hover:enter click', function () { load(nextUrl); });
                    root.find('.atl-actions').append(more);
                } else if (!query && (url === BASE || /\/page\/(\d+)\//.test(url))) {
                    var pageMatch = url.match(/\/page\/(\d+)\//);
                    var nextPageUrl = url === BASE
                        ? BASE + 'f/sort=date/order=desc/page/2/'
                        : url.replace(/\/page\/\d+\//, '/page/' + (Number(pageMatch[1]) + 1) + '/');
                    var moreFallback = $('<button type="button" class="atl-button selector">Наступна сторінка</button>');
                    moreFallback.on('hover:focus', function () { focusScroll(this); });
                    moreFallback.on('hover:enter click', function () { load(nextPageUrl); });
                    root.find('.atl-actions').append(moreFallback);
                }
                    syncNavigation(true);
            }
            requestText(net, requestUrl, handleLoadedCatalog, function (message) {
                if (!alive || sequence !== loadSequence) return;
                if (query && !searchFallbackUsed) {
                    searchFallbackUsed = true;
                    requestText(net, requestUrl, function (fallbackHtml) {
                        if (!alive || sequence !== loadSequence) return;
                        var fallbackItems = parseCards(fallbackHtml);
                        if (!fallbackItems.length) {
                            showError('пошук не спрацював через POST (' + message + ') і GET не повернув результатів');
                            return;
                        }
                        nextUrl = parseNext(fallbackHtml, requestUrl);
                        render(fallbackItems);
                        status.text('Тайтлів: ' + fallbackItems.length);
                        syncNavigation(true);
                    }, function (fallbackError) {
                        if (!alive || sequence !== loadSequence) return;
                        showError('помилка POST: ' + message + '; резервний GET: ' + fallbackError);
                    }, {}, null, null);
                    return;
                }
                if (!query && !homeFallbackTried && url !== BASE && /404|не знайдено|not found/i.test(String(message))) {
                    load(BASE, true);
                    return;
                }
                showError(message);
            }, searchHeaders, null, query && url.indexOf('/anime/') >= 0 ? { type: 'POST' } : null);
        }

        function doSearch(event) {
            if (event && event.preventDefault) event.preventDefault();
            var input = root.find('.atl-query');
            var value = String(input.val() || '').trim();

            // Очищаємо поле після підтвердження пошуку, але зберігаємо запит
            // у внутрішній змінній query для завантаження та обробки результатів.
            input.val('');

            if (!value) {
                query = '';
                load(BASE + 'f/sort=date/order=desc/page/1/');
                return;
            }
            var aliases = {
                'ван піс': 'One Piece',
                'ван пісс': 'One Piece',
                'наруто': 'Naruto',
                'атака титанів': 'Attack on Titan',
                'клинок що знищує демонів': 'Demon Slayer'
            };
            var normalized = value.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
            query = aliases[normalized] || value;
            load(BASE + 'anime/');
        }

        root.find('.atl-query').on('focus', function () {
            if (useNativeKeyboard && Lampa.Keypad) Lampa.Keypad.disable();
        }).on('blur', function () {
            if (useNativeKeyboard && Lampa.Keypad) Lampa.Keypad.enable();
        });
        root.find('.atl-search').on('submit', doSearch);
        root.find('.atl-search-submit').on('hover:focus', function () { focusScroll(this); }).on('hover:enter click', doSearch);
        root.find('.atl-query').on('hover:focus', function () { focusScroll(this); }).on('hover:enter click', function () {
            var input = $(this);
            if (!isTv) {
                // На ПК не відкриваємо окремий редактор: фокусуємо звичайне поле.
                input.trigger('focus');
                return;
            }
            if (Lampa.Input && Lampa.Input.edit) {
                Lampa.Input.edit({ title: 'Пошук аніме', value: input.val(), free: true, nomic: true }, function (value) {
                    input.val(value || '');
                    // Після закриття екранної клавіатури повертаємо активний контролер каталогу.
                    // Інакше Lampa може залишити фокус на контролері клавіатури: стрілки й Back не доходять до ListScreen.
                    Lampa.Controller.toggle('content');
                    doSearch();
                });
            }
        });
        root.find('.atl-refresh').on('hover:focus', function () { focusScroll(this); }).on('hover:enter click', function () { load(currentUrl); });

        this.create = function () { load(currentUrl); return scroll.render(); };
        this.start = function () {
            Lampa.Controller.add('content', {
                toggle: function () { syncNavigation(true); },
                left: function () {
                    if (!moveCatalogFocus('left')) Lampa.Controller.toggle('menu');
                },
                right: function () { moveCatalogFocus('right'); },
                up: function () {
                    if (!moveCatalogFocus('up')) Lampa.Controller.toggle('head');
                },
                down: function () { moveCatalogFocus('down'); },
                back: function () { Lampa.Activity.backward(); }
            });
            Lampa.Controller.toggle('content');
            syncNavigation(false);
        };
        this.stop = function () {};
        this.render = function () { return scroll.render(); };
        this.destroy = function () {
            alive = false;
            if (useNativeKeyboard && Lampa.Keypad) Lampa.Keypad.enable();
            net.clear(); scroll.destroy(); root.remove();
        };
    }

    function DetailScreen(object) {
        var net = new Lampa.Reguest();
         var item = object.item || { title: object.title, url: object.url };
        var scroll = new Lampa.Scroll({ mask: true, over: true });
        var root = $('<div class="atl-wrap atl-detail"><div class="atl-detail-head"><img class="atl-detail-poster atl-missing" alt=""><div class="atl-detail-intro"><div class="atl-title"></div><div class="atl-detail-facts"></div></div></div><div class="atl-status">Завантаження інформації…</div><div class="atl-section-title">Про тайтл</div><div class="atl-meta"></div><div class="atl-section-title atl-seasons-heading" style="display:none">Інші сезони</div><div class="atl-actions"></div><div class="atl-section-title">Серії та озвучення</div><div class="atl-player-status">Завантаження списку серій…</div><div class="atl-player-screen"></div><div class="atl-clear"></div></div>');
        var status = root.find('.atl-status');
        var actions = root.find('.atl-actions');
        var alive = true;
        var relatedSeasons = [];
        var playerStatus = root.find('.atl-player-status');
        var playerScreen = root.find('.atl-player-screen');
        var title = item.title || 'AniTube';
        root.find('.atl-title').text(title);
        scroll.append(root[0]);
        scroll.minus();

        function syncNavigation(focusFirst) {
            if (!alive) return;
            Lampa.Controller.collectionSet(scroll.render());
            if (focusFirst) Lampa.Controller.collectionFocus(false, scroll.render());
        }

        function focusScroll(element) { scroll.update($(element), true); }

        var backButton = $('<button type="button" class="atl-button selector atl-back">Повернутися до каталогу</button>');
        backButton.on('hover:focus', function () { focusScroll(this); });
        backButton.on('hover:enter click', function () { Lampa.Activity.backward(); });
        actions.append(backButton);

        function showFenixPlayer() {
            playerScreen.empty().css({ display: 'block', padding: 0 });

            var episodes = parseEmbeddedPlaylist(htmlCache).concat(parseLegacyPlaylist(htmlCache), playlistEpisodes);
            var seenEpisodeUrls = {};
            episodes = episodes.filter(function (episode) {
                if (!episode.url || seenEpisodeUrls[episode.url]) return false;
                seenEpisodeUrls[episode.url] = true;
                return true;
            });

            var vodUrl = extractVod(htmlCache);
            if (!episodes.length && vodUrl) {
                episodes.push({ url: vodUrl, label: 'Відкрити серію', category: 'ОЗВУЧЕННЯ', voice: 'Основне озвучення', provider: '' });
            }

            if (!episodes.length) {
                playerStatus.text(playlistDiagnostic || 'Не вдалося розібрати список серій. Перевірте відповідь AniTube AJAX у журналі.');
                return;
            }

            // Старі/вбудовані посилання не мають ієрархії плейлиста — визначаємо плеєр за адресою.
            episodes.forEach(function (episode) {
                if (!episode.category) episode.category = 'ОЗВУЧЕННЯ';
                if (!episode.voice) episode.voice = 'Основне озвучення';
                if (!episode.provider) {
                    if (/ashdi\.vip/i.test(episode.url)) episode.provider = 'ПЛЕЄР ASHDI';
                    else if (/fenixplay\.xyz/i.test(episode.url)) episode.provider = 'ПЛЕЄР FENIX';
                    else if (/moonanime\.net/i.test(episode.url)) episode.provider = 'ПЛЕЄР MOON';
                    else if (/tortuga\.tw/i.test(episode.url)) episode.provider = 'ПЛЕЄР TRG';
                    else episode.provider = 'Інше джерело';
                }
            });

            var categories = [];
            episodes.forEach(function (episode) {
                if (categories.indexOf(episode.category) < 0) categories.push(episode.category);
            });
            categories.sort(function (a, b) {
                if (/озвуч/i.test(a)) return -1;
                if (/озвуч/i.test(b)) return 1;
                return a.localeCompare(b);
            });

            var selectedCategory = categories.indexOf('ОЗВУЧЕННЯ') >= 0 ? 'ОЗВУЧЕННЯ' : categories[0];
            var selectedVoice = '';
            var selectedProvider = '';

            function addHeading(text) {
                playerScreen.append($('<div class="atl-player-heading"></div>').text(text));
            }

            function addChoice(text, active, key, callback) {
                var button = $('<button type="button" class="atl-button selector"></button>').text(text);
                button.attr('data-atl-choice', key);
                if (active) button.addClass('active');
                button.on('hover:focus', function () { focusScroll(this); });
                button.on('hover:enter click', callback);
                playerScreen.append(button);
                return button;
            }

            function restoreChoiceFocus(key) {
                var target = playerScreen.find('button[data-atl-choice]').filter(function () {
                    return $(this).attr('data-atl-choice') === key;
                }).first();
                if (target.length) {
                    Lampa.Controller.clear();
                    Lampa.Controller.collectionSet(scroll.render());
                    Lampa.Controller.collectionFocus(target[0], scroll.render());
                    focusScroll(target[0]);
                }
            }

            function availableVoices() {
                var names = [];
                episodes.forEach(function (episode) {
                    if (episode.category === selectedCategory && names.indexOf(episode.voice) < 0) names.push(episode.voice);
                });
                return names;
            }

            function availableProviders() {
                var names = [];
                episodes.forEach(function (episode) {
                    if (episode.category === selectedCategory && episode.voice === selectedVoice &&
                        names.indexOf(episode.provider) < 0) names.push(episode.provider);
                });
                names.sort(function (a, b) {
                    function rank(name) {
                        if (/ASHDI/i.test(name)) return 0;
                        if (/FENIX/i.test(name)) return 1;
                        if (/MOON/i.test(name)) return 2;
                        if (/TRG|TORTUGA/i.test(name)) return 3;
                        return 4;
                    }
                    return rank(a) - rank(b) || a.localeCompare(b);
                });
                return names;
            }

            function launchEpisode(episode) {
                var label = episode.label || 'Серія';
                var host = '';
                try { host = new URL(episode.url).hostname.toLowerCase(); } catch (e) {}

                if (/\.m3u8(?:[?#]|$)|\.mp4(?:[?#]|$)/i.test(episode.url)) {
                    playDirect(episode.url, label, '');
                    return;
                }

                if (host === 'ashdi.vip' || /\.ashdi\.vip$/.test(host)) {
                    // Спершу пробуємо отримати HLS через Worker і запустити його у штатному плеєрі Lampa.
                    // Iframe залишаємо лише як запасний варіант, якщо серверний резолвер недоступний.
                    playerStatus.text('Отримання відеопотоку ASHDI для «' + label + '»…');
                    resolveAshdiVod(episode.url, net, function (result) {
                        if (!alive) return;
                        playDirect(result.streamUrl, label, result.poster);
                    }, function (message) {
                        if (!alive) return;
                        playerStatus.text('Не вдалося отримати прямий потік ASHDI: ' + message);
                        showNotice('ASHDI: ' + message + '. Відкриваємо сторінку плеєра як резервний варіант.');
                        openProviderFrame(episode, label, 'ASHDI');
                    });
                    return;
                }

                if (host === 'fenixplay.xyz' || /\.fenixplay\.xyz$/.test(host)) {
                    playerStatus.text('Отримання потоку FENIX для «' + label + '»…');
                    resolveFenixVod(episode.url, net, function (result) {
                        if (!alive) return;
                        playFenix(result, label);
                    }, function (message) {
                        if (!alive) return;
                        playerStatus.text(message + ' Спробуйте відкрити сторінку FENIX окремим вікном.');
                        showNotice(message + ' Перевіримо також вбудовану сторінку FENIX.');
                        openProviderFrame(episode, label, 'FENIX');
                    });
                    return;
                }

                if (host === 'moonanime.net' || /\.moonanime\.net$/.test(host)) {
                    playerStatus.text('Отримання відеопотоку MOON для «' + label + '»…');
                    resolveMoonVod(episode.url, net, function (result) {
                        if (!alive) return;
                        playDirect(result.streamUrl, label, '', result.subtitles);
                    }, function (message) {
                        if (!alive) return;
                        playerStatus.text('Не вдалося отримати прямий потік MOON: ' + message);
                        showNotice('MOON: ' + message + '. Iframe не відкриваємо, оскільки він не забезпечує потрібне відтворення.');
                    });
                    return;
                }

                if (host === 'mp4upload.com' || /\.mp4upload\.com$/.test(host)) {
                    playerStatus.text('Отримання прямого відео MP4Upload для «' + label + '»…');
                    resolveMp4UploadVod(episode.url, net, function (result) {
                        if (!alive) return;
                        playDirect(result.streamUrl, label, result.poster);
                    }, function (message) {
                        if (!alive) return;
                        playerStatus.text('Не вдалося отримати прямий потік MP4Upload: ' + message);
                        showNotice('MP4Upload: ' + message);
                    });
                    return;
                }

                var provider = episode.provider || host || 'невідомий плеєр';
                var message = provider + ': пряме відтворення ще не підключене. Для цього варіанта потрібен окремий розбір сторінки плеєра.';
                playerStatus.text(message);
                showNotice(message);
            }

            function openProviderFrame(episode, label, provider) {
                Lampa.Activity.push({
                    url: episode.url,
                    title: title + ' — ' + label + ' (' + provider + ')',
                    component: PLAYER,
                    page: 1,
                    playerType: provider.toLowerCase()
                });
            }

            function playDirect(url, label, poster, subtitles) {
                try {
                    Lampa.Player.play({
                        url: url,
                        title: title + ' — ' + label + (selectedVoice ? ' [' + selectedVoice + ']' : ''),
                        poster: poster || root.find('.atl-detail-poster').attr('src') || '',
                        subtitles: subtitles || []
                    });
                } catch (e) {
                    console.log('[AniTube] direct player error', e);
                    showNotice('Lampa не змогла запустити HLS-потік. Перевірте журнал.');
                }
            }

            function playFenix(result, label) {
                var episode = result.episode || {};
                var token = result.token || '';
                var tracks = (episode.tracks || []).filter(function (track) {
                    return track && track.track_type !== 'sub' && (track.hls_url || track.cast_avc_url);
                });
                var audioTracks = episode.audio_tracks || [];
                var subtitles = (episode.subtitles || []).filter(function (sub) {
                    return sub && sub.url;
                }).map(function (sub) {
                    return {
                        lang: sub.language || 'uk',
                        label: sub.label || 'Субтитри',
                        url: fenixWithToken(sub.url, token)
                    };
                });

                function startVideo(track, audioTrack) {
                    var codec = Lampa.Storage.get('anitube_codec', 'avc');
                    var videoUrl = '';
                    if (track) videoUrl = (codec === 'avc' && track.cast_avc_url) ? track.cast_avc_url : (track.hls_url || track.cast_avc_url || '');
                    if (!videoUrl) videoUrl = (codec === 'avc' && episode.cast_avc_url) ? episode.cast_avc_url : (episode.hls_master_url || '');
                    if (!videoUrl) {
                        showNotice('Fenix API не повернув відеоплейлист HLS.');
                        return;
                    }
                    var streamUrl;
                    if (audioTrack && audioTrack.url) {
                        var signedVideo = fenixSignedUrl(videoUrl, token);
                        var signedAudio = fenixSignedUrl(audioTrack.url, token);
                        streamUrl = FENIX_MASTER + encodeURIComponent(signedVideo) + '&audio=' + encodeURIComponent(signedAudio);
                    } else {
                        streamUrl = fenixWithToken(videoUrl, token);
                    }
                    if (!streamUrl) {
                        showNotice('Fenix не повернув адресу HLS-потоку.');
                        return;
                    }
                    try {
                        Lampa.Player.play({
                            url: streamUrl,
                            title: title + ' — ' + label + (selectedVoice ? ' [' + selectedVoice + ']' : ''),
                            poster: episode.thumbnail_url || '',
                            subtitles: subtitles
                        });
                    } catch (e) {
                        console.log('[AniTube] Fenix player error', e);
                        showNotice('Помилка запуску HLS у Lampa. Відкрийте журнал AniTube.');
                    }
                }

                function playTrack(track) {
                    if (audioTracks.length > 1) {
                        var audioItems = audioTracks.map(function (audio, index) {
                            return {
                                title: (audio.label || ('Аудіодоріжка ' + (index + 1))) +
                                    (audio.language ? ' · ' + audio.language : ''),
                                index: index,
                                selected: /^(uk|ua|ukr)$/i.test(audio.language || '') ||
                                    /укр|ukr|україн/i.test(audio.label || '')
                            };
                        });
                        Lampa.Select.show({
                            title: 'Оберіть аудіодоріжку',
                            items: audioItems,
                            onSelect: function (choice) {
                                Lampa.Controller.toggle('content');
                                startVideo(track, audioTracks[choice.index]);
                            },
                            onBack: function () { Lampa.Controller.toggle('content'); }
                        });
                    } else {
                        startVideo(track, audioTracks[0]);
                    }
                }

                if (tracks.length > 1) {
                    var items = tracks.map(function (track, index) {
                        return {
                            title: (track.label || ('Відеоваріант ' + (index + 1))) +
                                (track.language ? ' · ' + track.language : ''),
                            index: index,
                            selected: /^(uk|ua|ukr)$/i.test(track.language || '') ||
                                /укр|ukr|україн/i.test(track.label || '')
                        };
                    });
                    Lampa.Select.show({
                        title: 'Оберіть відеоваріант',
                        items: items,
                        onSelect: function (choice) {
                            Lampa.Controller.toggle('content');
                            playTrack(tracks[choice.index]);
                        },
                        onBack: function () { Lampa.Controller.toggle('content'); }
                    });
                } else {
                    playTrack(tracks[0]);
                }
            }

            function render() {
                playerScreen.empty();
                var voices = availableVoices();
                if (!voices.length) {
                    playerStatus.text('Для цієї категорії немає доступних озвучень.');
                    return;
                }
                if (voices.indexOf(selectedVoice) < 0) selectedVoice = voices[0];

                addHeading('Тип доріжки');
                categories.forEach(function (category) {
                    addChoice(category, category === selectedCategory, 'category:' + category, function () {
                        selectedCategory = category;
                        selectedVoice = '';
                        selectedProvider = '';
                        render();
                        syncNavigation(false);
                        restoreChoiceFocus('category:' + selectedCategory);
                    });
                });

                addHeading(/субтитр/i.test(selectedCategory) ? 'Варіант субтитрів' : 'Озвучення');
                voices.forEach(function (voice) {
                    addChoice(voice, voice === selectedVoice, 'voice:' + voice, function () {
                        selectedVoice = voice;
                        selectedProvider = '';
                        render();
                        syncNavigation(false);
                        restoreChoiceFocus('voice:' + selectedVoice);
                    });
                });

                var providers = availableProviders();
                if (!providers.length) {
                    playerStatus.text('Для цього варіанта немає доступних плеєрів.');
                    return;
                }
                if (providers.indexOf(selectedProvider) < 0) selectedProvider = providers[0];

                addHeading('Плеєр');
                providers.forEach(function (provider) {
                    addChoice(provider.replace(/^ПЛЕЄР\s*/i, ''), provider === selectedProvider, 'provider:' + provider, function () {
                        selectedProvider = provider;
                        render();
                        syncNavigation(false);
                        restoreChoiceFocus('provider:' + selectedProvider);
                    });
                });

                var selectedEpisodes = episodes.filter(function (episode) {
                    return episode.category === selectedCategory &&
                        episode.voice === selectedVoice &&
                        episode.provider === selectedProvider;
                });
                playerStatus.text(
                    'Знайдено серій: ' + selectedEpisodes.length +
                    ' · ' + selectedVoice + ' · ' + selectedProvider.replace(/^ПЛЕЄР\s*/i, '') +
                    '. Оберіть серію.'
                );

                addHeading('Серії');
                selectedEpisodes.forEach(function (episode, index) {
                    var button = $('<button type="button" class="atl-open-player selector"></button>')
                        .attr('data-atl-episode-index', index)
                        .text(episode.label || ('Серія ' + (index + 1)));
                    button.on('hover:focus', function () { focusScroll(this); });
                    button.on('hover:enter click', function () { launchEpisode(episode); });
                    playerScreen.append(button);
                });
            }

            selectedVoice = availableVoices()[0] || '';
            selectedProvider = availableProviders()[0] || '';
            render();
            syncNavigation(false);
            restoreChoiceFocus('category:' + selectedCategory);
        }

        function addRelatedSeasons(html) {
            var doc = document.createElement('div');
            doc.innerHTML = html;
            var baseTitle = relatedBaseTitle(title);

            var candidates = [];
            relatedSeasons = [];
            var containers = doc.querySelectorAll(
                '.related, .related-news, .related_news, .related-posts, .related_posts, .related-anime, .related_anime, #related, .news-related'
            );
            for (var c = 0; c < containers.length; c++) {
                var inside = containers[c].querySelectorAll('a[href]');
                for (var n = 0; n < inside.length; n++) {
                    candidates.push({ link: inside[n], trusted: true });
                }
            }

            var contentLinks = doc.querySelectorAll('#dle-content a[href]');
            for (var p = 0; p < contentLinks.length; p++) {
                candidates.push({ link: contentLinks[p], trusted: false });
            }

            var seen = {};
            var added = 0;
            for (var i = 0; i < candidates.length; i++) {
                var link = candidates[i].link;
                var href = absolute(link.getAttribute('href'), item.url);
                if (!href || href === item.url || !/\.html(?:$|[?#])/i.test(href) ||
                    !/^https?:\/\/anitube\.in\.ua\//i.test(href) || seen[href]) continue;

                var heading = link.querySelector('h2,h3,h4,.title,[itemprop="name"]');
                var image = link.querySelector('img');
                var label = cleanTitle(
                    (heading && heading.textContent) ||
                    (image && (image.getAttribute('alt') || image.getAttribute('title'))) ||
                    link.getAttribute('title') ||
                    link.textContent || ''
                );
                if (!label || label.length > 100) continue;
                if (!candidates[i].trusted && baseTitle && label.toLowerCase().indexOf(baseTitle) !== 0) continue;
                if (/^(?:попередня|наступна) серія$/i.test(label)) continue;

                seen[href] = true;
                relatedSeasons.push({ title: label, url: href });
                var button = $('<button type="button" class="atl-button selector"></button>').text(label);
                button.on('hover:focus', function () { focusScroll(this); });
                button.on('hover:enter click', (function (seasonUrl, seasonTitle) {
                    return function () {
                        Lampa.Activity.push({
                            url: seasonUrl,
                            title: seasonTitle,
                            component: DETAIL,
                            page: 1,
                            item: { title: seasonTitle, url: seasonUrl },
                            movie: object.movie || null
                        });
                    };
                }(href, label)));
                actions.append(button);
                added++;
            }
            if (added) {
                root.find('.atl-seasons-heading').show();
            }
        }
        var htmlCache = '';
        var playlistEpisodes = [];
        var playlistDiagnostic = '';

        function setDetailPoster(url) {
            if (!alive || !url) return;
            var image = root.find('.atl-detail-poster');
            if (!image.length) {
                image = root.find('.atl-detail-poster');
                if (!image.length) return;
            }
            image.attr('src', url).removeClass('atl-missing').off('error').on('error', function () { $(this).addClass('atl-missing'); });
        }
        this.create = function () {
            requestText(net, item.url, function (html) {
                if (!alive) return;
                htmlCache = html;
                var doc = document.createElement('div');
                doc.innerHTML = html;
                var pageTitle = doc.querySelector('#dle-content h1, #dle-content h2[itemprop="name"], h1[itemprop="name"], h1');
                var detailPosterUrl = detailPoster(html, item.url);
                if (detailPosterUrl) setDetailPoster(detailPosterUrl);
                var text = doc.querySelector('#dle-content .story_c_text, #dle-content .fullstory, #dle-content .full-story');
                if (pageTitle && pageTitle.textContent.trim()) {
                    title = cleanTitle(pageTitle.getAttribute('title') || pageTitle.textContent);
                    root.find('.atl-title').text(title);
                }
                var description = '';
                var metaDescription = doc.querySelector('meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]');
                if (metaDescription) description = (metaDescription.getAttribute('content') || '').replace(/\s+/g, ' ').trim();
                var headings = doc.querySelectorAll('#dle-content h1, #dle-content h2, #dle-content h3');
                for (var h = 0; h < headings.length && !description; h++) {
                    if (!/^дивитися\s+/i.test((headings[h].textContent || '').replace(/\s+/g, ' ').trim())) continue;
                    var scope = headings[h].parentNode;
                    for (var depth = 0; depth < 3 && scope && !description; depth++, scope = scope.parentNode) {
                        if (!scope.querySelectorAll) continue;
                        var paragraphs = scope.querySelectorAll('p'), parts = [];
                        for (var p = 0; p < paragraphs.length; p++) {
                            var value = (paragraphs[p].textContent || '').replace(/\s+/g, ' ').trim();
                            if (value.length < 35 || value.length > 1600) continue;
                            if (/(?:function\s*\(|var\s+[A-Za-z_$]|const\s+[A-Za-z_$]|<script|document\.|window\.)/i.test(value)) continue;
                            if (parts.indexOf(value) < 0) parts.push(value);
                        }
                        if (parts.length) description = parts.join(' ');
                    }
                }
                if (!description) {
                    var descriptionNode = text || doc.querySelector('#dle-content .story_post, #dle-content .fullstory, #dle-content .full-story, #dle-content [itemprop="description"], #dle-content .description');
                    if (descriptionNode) {
                    var clean = descriptionNode.cloneNode(true);
                    var junk = clean.querySelectorAll('script,style,noscript,iframe,video,source,svg,form,button,pre,code,.story_infa,.rating,.rate,.comments,.related,.related-news,.similar,.playlists-videos');
                    for (var j = 0; j < junk.length; j++) if (junk[j].parentNode) junk[j].parentNode.removeChild(junk[j]);
                    var paragraphsFallback = clean.querySelectorAll('p'), fallbackParts = [];
                    for (var q = 0; q < paragraphsFallback.length; q++) {
                        var fallbackText = (paragraphsFallback[q].textContent || '').replace(/\s+/g, ' ').trim();
                        if (fallbackText.length >= 35 && fallbackText.length <= 1600 &&
                            !/(?:function\s*\(|var\s+[A-Za-z_$]|const\s+[A-Za-z_$]|document\.|window\.)/i.test(fallbackText)) {
                            fallbackParts.push(fallbackText);
                        }
                    }
                    description = fallbackParts.join(' ');
                    if (!description) {
                        var plain = (clean.textContent || '').replace(/\s+/g, ' ').trim();
                        if (plain.length >= 35 && !/(?:function\s*\(|var\s+[A-Za-z_$]|const\s+[A-Za-z_$]|document\.|window\.)/i.test(plain)) description = plain;
                    }
                    }
                }
                root.find('.atl-meta').text(description ? description.slice(0, 2200) : 'Опис на сторінці AniTube не знайдено.');

                var facts = [];
                var infoNodes = doc.querySelectorAll('#dle-content .story_infa, #dle-content .story_info, #dle-content .story-info, #dle-content .shortstory-info, #dle-content [itemprop="genre"], #dle-content [itemprop="datePublished"]');
                for (var fi = 0; fi < infoNodes.length; fi++) {
                    var fact = (infoNodes[fi].textContent || '').replace(/\s+/g, ' ').trim();
                    if (fact && fact.length < 500 && facts.indexOf(fact) < 0) facts.push(fact);
                }
                if (!facts.length) {
                    var bodyText = (doc.querySelector('#dle-content') || doc.body || doc).textContent || '';
                    var factPatterns = [/Рік(?:\s+виходу)?\s+аніме\s*:[^\n|]{1,40}/ig,/Серій\s*:[^\n|]{1,40}/ig,/Категорія\s*:[^\n|]{1,120}/ig,/Переклад\s*:[^\n|]{1,180}/ig];
                    factPatterns.forEach(function (pattern) { var match; while ((match = pattern.exec(bodyText))) facts.push(match[0].replace(/\s+/g, ' ').trim()); });
                }
                root.find('.atl-detail-facts').text(facts.join(' · '));
                status.text('Інформацію про тайтл завантажено');

                addRelatedSeasons(html);

                // Якщо посилання на серії не вбудовані у сторінку, один раз перевіряємо DLE AJAX-плейлист.
                // Це той самий endpoint, який використовує штатний playlist.js на AniTube.
                var inlineFound = parseEmbeddedPlaylist(html).length || parseLegacyPlaylist(html).length || extractVod(html);
                if (!inlineFound) {
                    var newsId = (item.url.match(/\/(\d+)-/) || [])[1];
                    var userHash = (html.match(/dle_login_hash\s*=\s*['"]([^'"]*)['"]/) || [])[1] || '';
                    if (newsId) {
                        var playlistApi = BASE + 'engine/ajax/playlists.php?news_id=' + newsId +
                            '&xfield=playlist&user_hash=' + encodeURIComponent(userHash);
                        requestText(net, playlistApi, function (rawPlaylist) {
                            if (!alive) return;
                            playlistEpisodes = parsePlaylist(rawPlaylist);
                            if (!playlistEpisodes.length) playlistEpisodes = parseLegacyPlaylist(rawPlaylist);
                            if (!playlistEpisodes.length) playlistEpisodes = parseEmbeddedPlaylist(rawPlaylist);
                            if (!playlistEpisodes.length) {
                                var rawType = typeof rawPlaylist;
                                var rawKeys = rawPlaylist && typeof rawPlaylist === 'object' ? Object.keys(rawPlaylist).join(',') : '';
                                var rawText = '';
                                try {
                                    rawText = typeof rawPlaylist === 'string' ? rawPlaylist :
                                        rawPlaylist && typeof rawPlaylist === 'object' ? JSON.stringify(rawPlaylist) : String(rawPlaylist || '');
                                } catch (debugError) { rawText = '[відповідь не вдалося перетворити на текст]'; }
                                var rawPreview = rawText.replace(/\s+/g, ' ').slice(0, 500);
                                var hasSuccess = /"success"\s*:\s*true/i.test(rawText);
                                var hasDataFile = /data-file/i.test(rawText);
                                var hasFenix = /fenixplay\.xyz\/vod/i.test(rawText);
                                console.log('[AniTube] AJAX playlist parse failed', {
                                    type: rawType, keys: rawKeys, length: rawText.length,
                                    hasSuccess: hasSuccess, hasDataFile: hasDataFile, hasFenix: hasFenix,
                                    preview: rawPreview
                                });
                                playlistDiagnostic = 'Відповідь AJAX не розібрана: тип ' + rawType +
                                    '; довжина ' + rawText.length +
                                    '; success:true — ' + (hasSuccess ? 'так' : 'ні') +
                                    '; data-file — ' + (hasDataFile ? 'є' : 'немає') +
                                    '; Fenix URL — ' + (hasFenix ? 'є' : 'немає') +
                                    (rawKeys ? '; поля: ' + rawKeys.slice(0, 100) : '') +
                                    '; початок: ' + (rawPreview || '[порожньо]');
                            }
                            showFenixPlayer();
                        }, function (playlistError) {
                            console.log('[AniTube] playlist AJAX unavailable:', playlistError);
                            if (alive) {
                                playerStatus.text('AniTube не віддав список серій через AJAX (' + playlistError + ').');
                                showFenixPlayer();
                            }
                        }, { 'X-Requested-With': 'XMLHttpRequest', 'Referer': item.url, 'Accept': 'application/json, text/javascript, */*; q=0.01' });
                    } else showFenixPlayer();
                } else showFenixPlayer();

                // Каталог і постери не змінюються; цей запит стосується лише плейлиста відкритого тайтлу.
            }, function (message) {
                if (alive) { status.text('Не вдалося завантажити сторінку аніме: ' + message); playerStatus.text('Не вдалося отримати дані тайтлу.'); }
            });
            return scroll.render();
        };

        this.start = function () {
            Lampa.Controller.add('content', {
                toggle: function () { syncNavigation(true); },
                left: function () {
                    if (Navigator.canmove('left')) Navigator.move('left');
                    else Lampa.Controller.toggle('menu');
                },
                right: function () { if (Navigator.canmove('right')) Navigator.move('right'); },
                up: function () { if (Navigator.canmove('up')) Navigator.move('up'); else Lampa.Controller.toggle('head'); },
                down: function () { if (Navigator.canmove('down')) Navigator.move('down'); },
                back: function () { Lampa.Activity.backward(); }
            });
            Lampa.Controller.toggle('content');
            syncNavigation(true);
        };
        this.stop = function () {};
        this.render = function () { return scroll.render(); };
        this.destroy = function () { alive = false; net.clear(); scroll.destroy(); root.remove(); };
    }

    function PlayerScreen(object) {
        var pageUrl = '';
        try {
            var parsed = new URL(object.url || '');
            var host = parsed.hostname.toLowerCase();
            var allowed = host === 'ashdi.vip' || /\.ashdi\.vip$/.test(host) ||
                host === 'fenixplay.xyz' || /\.fenixplay\.xyz$/.test(host) ||
                host === 'moonanime.net' || /\.moonanime\.net$/.test(host);
            if (parsed.protocol === 'https:' && allowed) pageUrl = parsed.href;
        } catch (e) {}

        var provider = String(object.playerType || 'ashdi').toUpperCase();
        var root = $('<div class="atl-full-player"><div class="atl-player-toolbar"><button type="button" class="atl-player-back selector">← Назад до тайтлу</button></div><div class="atl-full-player-status"></div></div>');
        root.find('.atl-full-player-status').text('Завантаження плеєра ' + provider + '…');
        var back = root.find('.atl-player-back');
        var status = root.find('.atl-full-player-status');
        var frame = null;
        var stopped = false;

        function stopPlayback() {
            if (stopped) return;
            stopped = true;
            if (frame) {
                // Спочатку від'єднуємо сторінку плеєра, щоб негайно припинити звук і відео.
                frame.onload = null;
                frame.src = 'about:blank';
                if (frame.parentNode) frame.parentNode.removeChild(frame);
                frame = null;
            }
        }

        if (pageUrl) {
            frame = document.createElement('iframe');
            frame.className = 'atl-ashdi-frame';
            frame.setAttribute('title', 'Плеєр ' + provider);
            frame.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture; encrypted-media');
            frame.setAttribute('allowfullscreen', 'allowfullscreen');
            frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
            frame.src = pageUrl;
            frame.addEventListener('load', function () {
                if (stopped) return;
                status.text('Якщо відео не почалося, натисніть Play у плеєрі ' + provider + '.');
                setTimeout(function () { if (status[0] && status[0].parentNode) status.remove(); }, 3500);
            });
            root.append(frame);
        } else {
            status.text('Некоректна або недозволена адреса плеєра ' + provider + '. Поверніться до тайтлу.');
        }

        function goBack() {
            stopPlayback();
            if (Lampa.Activity && Lampa.Activity.backward) Lampa.Activity.backward();
        }
        back.on('hover:enter', goBack);
        back.on('click', function (event) {
            if (event && event.preventDefault) event.preventDefault();
            if (event && event.stopPropagation) event.stopPropagation();
            goBack();
        });
        this.create = function () { return root; };
        this.start = function () {
            Lampa.Controller.add('content', {
                toggle: function () {
                    Lampa.Controller.collectionSet(root);
                    Lampa.Controller.collectionFocus(back[0], root);
                },
                left: function () {},
                right: function () {},
                up: function () {},
                down: function () {},
                back: goBack
            });
            Lampa.Controller.toggle('content');
            Lampa.Controller.collectionSet(root);
            Lampa.Controller.collectionFocus(back[0], root);
        };
        this.stop = function () {
            // Lampa може залишити Activity у стеку під час переходу до каталогу/меню.
            // Не покладаємося лише на destroy: зупиняємо iframe вже при втраті активності.
            stopPlayback();
        };
        this.render = function () { return root; };
        this.destroy = function () {
            stopPlayback();
            root.remove();
        };
    }

    function addMenu() {
        if ($('.atl-menu-item').length) return;
        var item = $('<li class="menu__item selector atl-menu-item"><div class="menu__ico"><img src="https://romanlychov.github.io/anitube-lampa/anitube-icon.svg" alt="" style="width:2.5em;height:2.5em;object-fit:contain"></div><div class="menu__text">AniTube <span class="atl-menu-version" style="font-size:.68em;opacity:.72;font-weight:400;white-space:nowrap">(' + VERSION + ')</span></div></li>');
        item.on('hover:enter', function () {
            Lampa.Activity.push({ url: '', title: 'AniTube', component: LIST, page: 1, sourceUrl: BASE + 'f/sort=date/order=desc/page/1/' });
        });
        $('.menu .menu__list').eq(0).append(item);
    }

    function registerManifest() {
        if (!Lampa.Manifest) return;
        Lampa.Manifest.plugins = {
            type: 'video',
            name: 'AniTube',
            description: 'Українське джерело аніме з AniTube',
            onContextMenu: function () {
                return { title: 'Знайти на AniTube' };
            },
            onContextLauch: function (card) {
                var search = card.title || card.name || card.original_title || card.original_name || '';
                Lampa.Activity.push({
                    url: '',
                    title: 'AniTube — ' + search,
                    component: LIST,
                    page: 1,
                    sourceUrl: BASE + 'anime/',
                    search: search,
                    movie: card
                });
            }
        };
    }

    function init() {
        if (!window.Lampa || !Lampa.Component || !Lampa.Activity || !Lampa.Reguest) return;
        addStyle();
        if (!Lampa.Component.get(LIST)) Lampa.Component.add(LIST, ListScreen);
        if (!Lampa.Component.get(DETAIL)) Lampa.Component.add(DETAIL, DetailScreen);
        if (!Lampa.Component.get(PLAYER)) Lampa.Component.add(PLAYER, PlayerScreen);
        registerManifest();
        addMenu();
        Lampa.Listener.follow('menu', function (event) { if (event.type === 'open') addMenu(); });
        console.log('[AniTube Lampa] version ' + VERSION + ' initialized');
    }

    if (window.appready) init();
    else if (window.Lampa && Lampa.Listener) Lampa.Listener.follow('app', function (event) {
        if (event.type === 'ready') init();
    });
}());