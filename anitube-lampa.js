(function () {
    'use strict';

    var ID = 'anitube_lampa_plugin';
    var VERSION = '0.3.0';
    var BASE = 'https://anitube.in.ua/';
    var FENIX = 'https://fenixplay.xyz/';
    var LIST = 'anitube_lampa_list';
    var DETAIL = 'anitube_lampa_detail';
    var PLAYER = 'anitube_lampa_player';
    var STYLE = 'anitube-lampa-v0300-style';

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
    var posterCache = {};
    function cachePoster(url, value) {
        posterCache[url] = value || '';
        var keys = Object.keys(posterCache);
        if (keys.length > 120) delete posterCache[keys[0]];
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
            + '.atl-grid{display:flex;flex-wrap:wrap;gap:1em;}'
            + '.atl-card{flex:0 0 10em;max-width:14em;min-width:0;background:#1b222c;border-radius:.45em;overflow:hidden;}'
            + '.atl-card .atl-poster{width:100%;height:14em;object-fit:cover;background:#303844;display:block;}'
            + '.atl-card .atl-poster.atl-missing{visibility:hidden;}'
            + '.atl-card .atl-name{padding:.7em;font-size:1em;line-height:1.35;min-height:3.8em;}'
            + '.atl-card.selector.focus,.atl-button.selector.focus,.atl-query.selector.focus{outline:3px solid #20c6bd;outline-offset:2px;}'
            + '.atl-card.selector.focus{transform:scale(1.025);}'
            + '.atl-status{padding:1em 0;color:#c8d0da;line-height:1.5;}'
            + '.atl-meta{color:#b9c4d0;line-height:1.6;margin:.8em 0;white-space:normal;}'
            + '.atl-detail img{max-width:13em;max-height:19em;object-fit:contain;float:left;margin:0 1em 1em 0;}'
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
            + '.atl-full-player iframe{display:block;width:100%;height:100%;min-height:100vh;border:0;background:#000;}'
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
        var options = { dataType: 'text', timeout: 25000, headers: headers || {} };
        if (requestOptions) Object.keys(requestOptions).forEach(function (key) { options[key] = requestOptions[key]; });
        network.native(url, function (data) {
            success(String(data || ''));
        }, function (xhr, error) {
            var message = network.errorDecode ? network.errorDecode(xhr, error) : 'Помилка мережі';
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
            var title = cleanTitle((heading && heading.textContent) || link.getAttribute('title') || link.getAttribute('aria-label') || link.textContent || '');
            if (!title || title.length < 2 || title.length > 180) return;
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
    function preloadPosters(items, callback) { if (callback) callback(); }

    function parsePlaylist(raw) {
        var data;
        try { data = JSON.parse(raw); } catch (e) { data = null; }
        if (!data || !data.success || !data.response) return [];
        var doc = document.createElement('div');
        doc.innerHTML = data.response;
        var entries = doc.querySelectorAll('.playlists-videos li[data-file], li[data-id][data-file], li[data-file]');
        var labels = {};
        for (var i = 0; i < entries.length; i++) {
            var id = entries[i].getAttribute('data-id');
            labels[id] = (entries[i].textContent || '').split(/\s+/).join(' ').trim();
        }
        var result = [];
        for (var j = 0; j < entries.length; j++) {
            var node = entries[j];
            var file = node.getAttribute('data-file');
            if (!file || file === 'false' || file === '0') continue;
            var idParts = (node.getAttribute('data-id') || '').split('_');
            var path = [];
            for (var k = 1; k <= idParts.length; k++) {
                var prefix = idParts.slice(0, k).join('_');
                if (labels[prefix]) path.push(labels[prefix]);
            }
            var voice = node.getAttribute('data-voice') || '';
            var label = path.join(' · ') || (node.textContent || '').trim() || ('Серія ' + (result.length + 1));
            if (voice && label.toLowerCase().indexOf(voice.toLowerCase()) < 0) label += ' · ' + voice;
            result.push({ url: absolute(file, BASE).replace(/&amp;/g, '&'), label: label });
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

    function showNotice(message) {
        if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show(message, { time: 5000 });
    }

    function ListScreen(object) {
        var self = this;
        var net = new Lampa.Reguest();
        var posterNet = new Lampa.Reguest();
        var scroll = new Lampa.Scroll({ mask: true, over: true });
        var root = $('<div class="atl-wrap"><div class="atl-head"><div class="atl-title">AniTube</div><button type="button" class="atl-button selector atl-refresh">Оновити</button></div><form class="atl-search"><input class="atl-query selector" type="text" placeholder="Знайти аніме…" readonly><button class="atl-button selector atl-search-submit" type="submit">Пошук</button></form><div class="atl-status">Завантаження каталогу AniTube…</div><div class="atl-grid"></div><div class="atl-actions"></div></div>');
        var grid = root.find('.atl-grid');
        var status = root.find('.atl-status');
        var query = object.search || '';
        var currentUrl = object.sourceUrl || (BASE + 'f/sort=date/order=desc/page/1/');
        var nextUrl = '';
        var alive = true;
        var loadSequence = 0;

        scroll.append(root[0]);
        scroll.minus();

        function syncNavigation(focusFirst) {
            if (!alive) return;
            Lampa.Controller.collectionSet(scroll.render(true));
            if (focusFirst) Lampa.Controller.collectionFocus(false, scroll.render(true));
        }

        function focusScroll(element) {
            scroll.update(element);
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
            status.text('Знайдено елементів: ' + items.length);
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
        function recoverMissingPosters(items, sequence, done) {
            var queue = items.filter(function (item) { return !item.image; });
            var running = 0, completed = 0, total = queue.length;
            function pump() {
                if (!alive || sequence !== loadSequence) return;
                while (running < 2 && queue.length) (function (item) {
                    running++;
                    requestText(posterNet, item.url, function (html) {
                        if (alive && sequence === loadSequence) {
                            var url = detailPoster(html, item.url);
                            if (url) applyPoster(item, url);
                            else cachePoster(item.url, '');
                        }
                        running--; completed++; pump();
                    }, function () { running--; completed++; pump(); });
                }(queue.shift()));
                if (!running && !queue.length && done) done({total:total,completed:completed});
            }
            if (!total) { if (done) done({total:0,completed:0}); } else pump();
        }

                function load(url, homeFallbackTried) {
            currentUrl = url;
            nextUrl = '';
            var sequence = ++loadSequence;
            posterNet.clear();
            status.text('Завантаження каталогу AniTube…');
            grid.empty();
            root.find('.atl-actions').empty();
            var searchHeaders = query ? { 'Referer': BASE + 'anime/', 'X-Requested-With': 'XMLHttpRequest' } : {};
            var requestUrl = query && url === BASE + 'anime/'
                ? BASE + 'anime/?do=search&subaction=search&story=' + encodeURIComponent(query)
                : url;
            requestText(net, requestUrl, function (html) {
                if (!alive || sequence !== loadSequence) return;
                var items = parseCards(html);
                if (!query && !items.length && url !== BASE && !homeFallbackTried) {
                    load(BASE, true);
                    return;
                }
                nextUrl = parseNext(html, url);
                if (!items.length) { render(items); return; }
                render(items);
                status.text('Знайдено ' + items.length + ' тайтлів. Перевіряю обкладинки на сторінках AniTube…');
                recoverMissingPosters(items, sequence, function (result) {
                    if (alive && sequence === loadSequence) status.text('Знайдено ' + items.length + ' тайтлів. Додатково перевірено сторінок: ' + result.completed + '.');
                });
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
            }, function (message) {
                if (!alive || sequence !== loadSequence) return;
                if (!query && !homeFallbackTried && url !== BASE && /404|не знайдено|not found/i.test(String(message))) {
                    load(BASE, true);
                    return;
                }
                showError(message);
            }, searchHeaders, null, query && url.indexOf('/anime/') >= 0 ? { type: 'POST' } : null);
        }

        function doSearch(event) {
            if (event && event.preventDefault) event.preventDefault();
            var value = root.find('.atl-query').val().trim();
            if (!value) { load(BASE + 'f/sort=date/order=desc/page/1/'); return; }
            // Пошук AniTube: POST на /anime/ з параметрами do/subaction/story у query string.
            var aliases = {
                'ван піс': 'One Piece',
                'ван пісс': 'One Piece',
                'наруто': 'Naruto',
                'атака титанів': 'Attack on Titan',
                'клинок що знищує демонів': 'Demon Slayer'
            };
            var normalized = value.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
            var searchValue = aliases[normalized] || value;
            var url = BASE + 'anime/';
            Lampa.Activity.push({ url: url, title: 'Пошук: ' + value, component: LIST, page: 1, sourceUrl: url, search: searchValue });
        }

        root.find('.atl-search').on('submit', doSearch);
        root.find('.atl-search-submit').on('hover:focus', function () { focusScroll(this); }).on('hover:enter click', doSearch);
        root.find('.atl-query').on('hover:focus', function () { focusScroll(this); }).on('hover:enter click', function () {
            var input = $(this);
            if (Lampa.Input && Lampa.Input.edit) {
                Lampa.Input.edit({ title: 'Пошук аніме', value: input.val(), free: true, nomic: true }, function (value) {
                    input.val(value || '');
                    doSearch();
                });
            }
        });
        root.find('.atl-refresh').on('hover:focus', function () { focusScroll(this); }).on('hover:enter click', function () { load(currentUrl); });

        this.create = function () { load(currentUrl); return scroll.render(true); };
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
            syncNavigation(false);
        };
        this.stop = function () {};
        this.render = function () { return scroll.render(true); };
        this.destroy = function () { alive = false; net.clear(); posterNet.clear(); scroll.destroy(); root.remove(); };
    }

    function DetailScreen(object) {
        var net = new Lampa.Reguest();
        var relatedNet = new Lampa.Reguest();
        var item = object.item || { title: object.title, url: object.url };
        var scroll = new Lampa.Scroll({ mask: true, over: true });
        var root = $('<div class="atl-wrap atl-detail"><div class="atl-title"></div><div class="atl-status">Завантаження інформації…</div><div class="atl-meta"></div><div class="atl-player"><div class="atl-player-heading">Плеєр FenixPlay</div><div class="atl-player-status">Підготовка оригінального плеєра FenixPlay.</div><div class="atl-player-screen"></div></div><div class="atl-actions"></div><div class="atl-clear"></div></div>');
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
            Lampa.Controller.collectionSet(scroll.render(true));
            if (focusFirst) Lampa.Controller.collectionFocus(false, scroll.render(true));
        }

        function focusScroll(element) { scroll.update(element); }

        function showFenixPlayer() {
            playerScreen.empty().css({display:'block',padding:0});
            var vodUrl = extractVod(htmlCache);
            if (!vodUrl) {
                playerStatus.text('На цій сторінці не вдалося знайти адресу плеєра FenixPlay. Пряме відтворення для цього тайтлу поки недоступне.');
                return;
            }
            var button = $('<button type="button" class="atl-open-player selector">Відкрити плеєр FenixPlay на весь екран</button>');
            button.on('hover:focus', function () { focusScroll(this); });
            button.on('hover:enter click', function () {
                Lampa.Activity.push({
                    url: vodUrl,
                    title: title + ' · Плеєр FenixPlay',
                    component: PLAYER,
                    iframeUrl: vodUrl,
                    movie: object.movie || null
                });
            });
            playerScreen.append(button);
            playerStatus.text('Відкривається безпосередньо сторінка FenixPlay, а не вкладена сторінка AniTube. Це перевірка сумісності вбудованого плеєра з телевізором.');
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
                var heading = $('<div class="atl-meta"></div>').text('Інші сезони та пов’язані частини');
                actions.prepend(heading);
            } else if (baseTitle.length >= 3) {
                // Якщо сторінка не містить явного блоку пов'язаних публікацій,
                // шукаємо інші публікації з тією самою назвою через пошук AniTube.
                var relatedQuery = baseTitle === 'one piece' ? 'Ван Піс' : (baseTitle === 'naruto' ? 'Наруто' : baseTitle);
                var searchUrl = BASE + 'anime/?do=search&subaction=search&story=' + encodeURIComponent(relatedQuery);
                requestText(relatedNet, searchUrl, function (searchHtml) {
                    if (!alive) return;
                    var matches = parseCards(searchHtml);
                    var searchBase = baseTitle;
                    var count = 0;
                    matches.forEach(function (match) {
                        if (!match.url || match.url === item.url) return;
                        var candidate = relatedBaseTitle(match.title);
                        if (!candidate || candidate !== searchBase) return;
                        if (seen[match.url]) return;
                        seen[match.url] = true;
                        relatedSeasons.push({ title: cleanTitle(match.title), url: match.url });
                        var button = $('<button type="button" class="atl-button selector"></button>').text(cleanTitle(match.title));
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
                        }(match.url, cleanTitle(match.title))));
                        actions.append(button);
                        count++;
                    });
                    if (count) {
                        actions.prepend($('<div class="atl-meta"></div>').text('Інші сезони та пов’язані частини'));
                        syncNavigation(true);
                    }
                }, function () {}, { 'Referer': BASE + 'anime/', 'X-Requested-With': 'XMLHttpRequest' }, null, { type: 'POST' });
            }
        }
        var htmlCache = '';
        var detailPosterChecked = false;

        function setDetailPoster(url) {
            if (!alive || !url) return;
            var image = root.find('.atl-detail-poster');
            if (!image.length) {
                image = $('<img class="atl-detail-poster">');
                root.find('.atl-title').before(image);
            }
            image.attr('src', url).off('error').on('error', function () { $(this).addClass('atl-missing'); });
        }
        function recoverDetailPoster() { detailPosterChecked = true; }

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
                if (!detailPosterUrl) recoverDetailPoster();
                var description = '';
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
                if (!description && text) {
                    var clean = text.cloneNode(true);
                    var junk = clean.querySelectorAll('script,style,noscript,iframe,video,source,svg,form,button,pre,code,.story_infa,.rating,.rate,.comments,.related,.related-news,.similar');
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
                }
                root.find('.atl-meta').text(description.slice(0, 1800));

                addRelatedSeasons(html);
                showFenixPlayer();

                // Не створюємо власних селекторів без реального плейлиста: працює оригінальний плеєр AniTube.
            }, function (message) {
                if (alive) status.text('Не вдалося завантажити сторінку аніме: ' + message);
            });
            return scroll.render(true);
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
            syncNavigation(false);
        };
        this.stop = function () {};
        this.render = function () { return scroll.render(true); };
        this.destroy = function () { alive = false; net.clear(); relatedNet.clear(); scroll.destroy(); root.remove(); };
    }

    function PlayerScreen(object) {
        var root = $('<div class="atl-full-player"><div class="atl-full-player-status">Завантаження плеєра FenixPlay…</div><iframe class="selector" tabindex="0" title="Плеєр FenixPlay" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen scrolling="yes"></iframe></div>');
        var frame = root.find('iframe');
        var url = String(object.iframeUrl || object.url || '');
        this.create = function () {
            frame.on('load', function () { root.find('.atl-full-player-status').remove(); });
            frame.attr('src', url);
            return root;
        };
        this.start = function () {
            Lampa.Controller.collectionSet(root);
            try { frame[0].contentWindow.focus(); } catch (e) {}
            frame.trigger('hover:focus');
        };
        this.stop = function () {};
        this.render = function () { return root; };
        this.destroy = function () { frame.attr('src', 'about:blank'); root.remove(); };
    }

    function addMenu() {
        if ($('.atl-menu-item').length) return;
        var item = $('<li class="menu__item selector atl-menu-item"><div class="menu__ico"><img src="https://romanlychov.github.io/anitube-lampa/anitube-icon.svg" alt="" style="width:2.5em;height:2.5em;border-radius:50%;object-fit:cover;box-shadow:0 0 .45em #13d9e8"></div><div class="menu__text">AniTube</div></li>');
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