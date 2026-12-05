(function () {
'use strict';
var ID='anitube_lampa_plugin', VERSION='0.4.0';
var BASE='https://anitube.in.ua/', WORKER='https://anitube-lampa-proxy.romanlychov.workers.dev';
var LIST='anitube040_list', DETAIL='anitube040_detail';
if(window[ID]) return;
window[ID]=true;

function abs(value,base){try{return new URL(String(value||'').replace(/&amp;/g,'&').trim(),base||BASE).href;}catch(e){return '';}}
function allowed(url){try{var u=new URL(url);return u.protocol==='https:'&&(u.hostname==='anitube.in.ua'||u.hostname==='www.anitube.in.ua');}catch(e){return false;}}
function request(net,url,ok,bad,method,body,referer){
 if(!allowed(url)){bad('Недозволена адреса AniTube');return;}
 var headers={}; if(referer) headers['X-AniTube-Referer']=referer;
 if(method==='POST'){headers['Content-Type']='application/x-www-form-urlencoded; charset=UTF-8';headers['X-Requested-With']='XMLHttpRequest';}
 net.native(WORKER+'/proxy?url='+encodeURIComponent(url),function(data){
  var raw=typeof data==='string'?data:(data&&(data.responseText||data.response||data.data||data.body||data.text))||'';
  raw=String(raw||'');
  if(/Error\s*1015|You are being rate limited|Access denied\s*\|/i.test(raw)){bad('AniTube тимчасово обмежив запити. Спробуйте пізніше.');return;}
  ok(raw);
 },function(xhr,error){
  var message=net.errorDecode?net.errorDecode(xhr,error):String(error||'Помилка мережі');
  bad(message+(xhr&&xhr.status?' (HTTP '+xhr.status+')':''));
 },body||null,{type:method||'GET',dataType:'text',timeout:25000,headers:headers});
}
function norm(v){return String(v||'').toLowerCase().replace(/ё/g,'е').replace(/і/g,'и').replace(/ї/g,'и').replace(/ґ/g,'г').replace(/[^a-zа-яіїєґ0-9]+/g,' ').replace(/\s+/g,' ').trim();}
function clean(v){return String(v||'').replace(/\s+/g,' ').replace(/\s+(?:Рік виходу аніме:|Рік випуску аніме:|Серій:|Жанр:|Категорія:|Переклад:|Ролі озвучували:|Опис:)[\s\S]*$/i,'').replace(/\s*(?:українською онлайн|дивитися онлайн).*$/i,'').trim();}
function poster(v,base){var u=abs(v,base);return u&&allowed(u)&&/\/uploads\//i.test(u)&&/\.(?:jpe?g|png|webp|gif)(?:[?#]|$)/i.test(u)?u:'';}
function posterIn(scope,base){
 if(!scope||!scope.querySelectorAll)return '';
 var nodes=scope.querySelectorAll('img,source,a[href*="/uploads/"],[style*="background-image"]');
 for(var i=0;i<nodes.length;i++){
  var n=nodes[i],attrs=['data-original','data-src','data-lazy-src','src','srcset','href'];
  for(var a=0;a<attrs.length;a++){var v=n.getAttribute(attrs[a])||'';if(attrs[a]==='srcset')v=v.split(',').pop().trim().split(/\s+/)[0];var p=poster(v,base);if(p)return p;}
  var m=(n.getAttribute('style')||'').match(/background-image\s*:\s*url\(["']?([^"')]+)["']?\)/i);if(m){var q=poster(m[1],base);if(q)return q;}
 }
 return '';
}
function parseCards(html,base){
 var doc=document.createElement('div');doc.innerHTML=html;
 var root=doc.querySelector('#dle-content')||doc,links=root.querySelectorAll('a[href]'),out=[],seen={};
 function article(link){var u=abs(link.getAttribute('href'),base||BASE);return allowed(u)&&/\/\d+-[^/]+\.html(?:$|[?#])/i.test(u)?u:'';}
 function scope(link){var n=link;for(var d=0;d<8&&n&&n.parentNode;d++){n=n.parentNode;if(!n.querySelectorAll)continue;var c=String(n.className||'');if(n.tagName==='ARTICLE'||/(?:^|\s)(?:story|shortstory|catalog-item|item|card|news-item)(?:\s|$)/i.test(c))return n;}return link.parentNode||link;}
 for(var i=0;i<links.length;i++){
  var url=article(links[i]);if(!url||seen[url])continue;
  var box=scope(links[i]),h=box.querySelector&&box.querySelector('h1,h2,h3,h4,[itemprop="name"]'),img=box.querySelector&&box.querySelector('img[alt],img[title]');
  var title=clean((h&&h.textContent)||links[i].getAttribute('title')||links[i].getAttribute('aria-label')||(img&&(img.getAttribute('alt')||img.getAttribute('title')))||links[i].textContent);
  if(!title||title.length<2||title.length>140||/(?:жанр:|рік виходу|серій:|озвучення|субтитри|дивитися онлайн)/i.test(title))continue;
  seen[url]=true;out.push({title:title,url:url,image:posterIn(box,url)});
 }
 return out;
}
function parseNext(html,url){var d=document.createElement('div');d.innerHTML=html;var a=d.querySelector('a[rel="next"],.navigation a.next,.pagination a.next');var u=a&&abs(a.getAttribute('href'),url);return u&&allowed(u)?u:'';}
function parsePage(html,url){
 var d=document.createElement('div');d.innerHTML=html;
 function meta(n){var e=d.querySelector('meta[property="'+n+'"],meta[name="'+n+'"]');return e?(e.getAttribute('content')||'').trim():'';}
 var h=d.querySelector('h1'),id=url.match(/\/(\d+)-[^/]+\.html/i),hash=html.match(/(?:dle_login_hash|user_hash)\s*[:=]\s*['"]([^'"]+)['"]/i);
 return {title:clean(meta('og:title')||meta('twitter:title')||(h&&h.textContent)||''),poster:poster(meta('og:image')||meta('twitter:image'),url)||posterIn(d,url),description:meta('og:description')||meta('description'),id:id?id[1]:'',hash:hash?hash[1]:''};
}
function unwrapPlaylist(value,depth){
 if(depth>4||value===null||value===undefined)return '';
 if(typeof value==='string'){var t=value.replace(/^\\uFEFF/,'').trim();if(!t)return '';if(t.charAt(0)==='{'||t.charAt(0)==='['){try{return unwrapPlaylist(JSON.parse(t),depth+1);}catch(e){}}return /<li[\\s>]|data-file|playlists-player/i.test(t)?t:'';}
 if(typeof value!=='object'||value.success===false)return '';
 var keys=['response','responseText','data','body','text','result'];
 for(var i=0;i<keys.length;i++){if(value[keys[i]]!==undefined){var found=unwrapPlaylist(value[keys[i]],depth+1);if(found)return found;}}
 return '';
}
function parsePlaylist(raw){
 raw=unwrapPlaylist(raw,0);
 var d=document.createElement('div');d.innerHTML=raw||'';var labels={},nodes=d.querySelectorAll('li[data-id]'),out=[];
 for(var i=0;i<nodes.length;i++){var id=nodes[i].getAttribute('data-id');if(id&&!nodes[i].hasAttribute('data-file'))labels[id]=(nodes[i].textContent||'').replace(/\s+/g,' ').trim();}
 var entries=d.querySelectorAll('li[data-file]');
 for(var j=0;j<entries.length;j++){
  var n=entries[j],file=String(n.getAttribute('data-file')||'').replace(/&amp;/g,'&').trim();if(!file||file==='false'||file==='0')continue;
  var parts=String(n.getAttribute('data-id')||'').split('_'),cat=parts.length>=2?labels[parts.slice(0,2).join('_')]:''; 
  out.push({url:abs(file,BASE),category:cat||'ОЗВУЧЕННЯ',voice:(parts.length>=3?labels[parts.slice(0,3).join('_')]: '')||n.getAttribute('data-voice')||n.getAttribute('data-dub')||'Основне озвучення',player:(parts.length>=4?labels[parts.slice(0,4).join('_')]: '')||'Плеєр не визначено',episode:(n.textContent||'').replace(/\s+/g,' ').trim()||('Серія '+(out.length+1))});
 }
 return out.filter(function(e){return !!e.url;});
}
function unique(items,key){var a=[];items.forEach(function(x){if(x[key]&&a.indexOf(x[key])<0)a.push(x[key]);});return a;}
function style(){
 if(document.getElementById('atl040-style'))return;
 var s=document.createElement('style');s.id='atl040-style';s.textContent='.atl040{padding:1.2em 1.5em 3em;box-sizing:border-box;color:#fff;min-height:70vh}.atl040__title{font-size:1.55em;font-weight:600;margin-bottom:1em}.atl040__status{padding:1em 0;color:#c7d2dc;line-height:1.55}.atl040__grid{display:flex;flex-wrap:wrap;gap:1em}.atl040__card{flex:0 0 10em;max-width:13em;min-width:0;background:#1b2530;border-radius:.45em;overflow:hidden}.atl040__poster{display:block;width:100%;height:14em;object-fit:cover;background:#303b47}.atl040__poster--empty{visibility:hidden}.atl040__name{padding:.7em;line-height:1.35;min-height:3.8em}.atl040__detail{display:flex;gap:1.2em;align-items:flex-start}.atl040__detail-poster{width:10em;max-height:14em;object-fit:contain;border-radius:.35em;background:#202a35}.atl040__description{color:#d0d9e2;line-height:1.6;white-space:pre-line;margin:1em 0}.atl040__button{display:block;width:100%;text-align:left;margin:.35em 0;padding:.85em;background:#202a35;color:#fff;border:1px solid #465565;border-radius:.35em}.atl040 .selector.focus{outline:3px solid #20c6bd;outline-offset:2px}.atl040__card.selector.focus{transform:scale(1.02)}@media(max-width:600px){.atl040__card{flex-basis:8em}.atl040__poster{height:11em}.atl040__detail-poster{width:7em}}';document.head.appendChild(s);
}
function select(title,values,done){Lampa.Select.show({title:title,items:values.map(function(v){return {title:v,value:v};}),onSelect:function(x){Lampa.Select.close();done(x.value);},onBack:function(){Lampa.Controller.toggle('content');}});}
function List(object){
 var net=new Lampa.Reguest(),scroll=new Lampa.Scroll({mask:true,over:true}),root=$('<div class="atl040"><div class="atl040__title">AniTube</div><div class="atl040__status">Завантаження…</div><div class="atl040__grid"></div><div class="atl040__more"></div></div>');
 var status=root.find('.atl040__status'),grid=root.find('.atl040__grid'),more=root.find('.atl040__more'),alive=true,seq=0,query=String(object.search||'').trim(),movie=object.movie||{};
 scroll.append(root[0]);scroll.minus();
 function sync(f){if(!alive)return;Lampa.Controller.collectionSet(scroll.render());if(f)Lampa.Controller.collectionFocus(false,scroll.render());}
 function open(item){Lampa.Activity.push({url:item.url,title:item.title,component:DETAIL,page:1,item:item});}
 function render(items,msg){
  grid.empty();more.empty();
  if(!items.length){status.text(msg||'AniTube не знайшов відповідних тайтлів.');sync(false);return;}
  status.text('Знайдено тайтлів: '+items.length+'. Виберіть потрібний сезон або версію.');
  items.forEach(function(item){var card=$('<div class="atl040__card selector"><img class="atl040__poster atl040__poster--empty" alt=""><div class="atl040__name"></div></div>'),img=card.find('img');card.find('.atl040__name').text(item.title);if(item.image)img.attr('src',item.image).removeClass('atl040__poster--empty').on('error',function(){$(this).addClass('atl040__poster--empty');});card.on('hover:focus',function(){scroll.update($(this),true);});card.on('hover:enter click',function(){open(item);});grid.append(card);});
  sync(true);
 }
 function candidates(){var out=[];[query,movie.title,movie.name,movie.original_title,movie.original_name].forEach(function(v){v=String(v||'').trim();if(v&&out.indexOf(v)<0)out.push(v);});return out;}
 function search(){
  var terms=candidates(),index=0;
  if(!terms.length){catalog(BASE+'anime/');return;}
  function next(){
   if(!alive)return;
   if(index>=terms.length){render([],'Не знайдено тайтлів AniTube за назвами з картки Lampa.');return;}
   var term=terms[index++],id=++seq;status.text('Пошук AniTube: '+term);
   request(net,BASE+'anime/',function(html){
    if(!alive||id!==seq)return;var items=parseCards(html,BASE+'anime/');
    if(!items.length){next();return;}
    var q=norm(term);items.sort(function(a,b){function score(x){var n=norm(x.title);return n===q?0:n.indexOf(q)===0?1:n.indexOf(q)>=0?2:3;}return score(a)-score(b);});render(items);
   },function(){if(alive&&id===seq)next();},'POST','do=search&subaction=search&story='+encodeURIComponent(term),BASE+'anime/');
  }
  next();
 }
 function catalog(url){
  var id=++seq;status.text('Завантаження каталогу AniTube…');
  request(net,url,function(html){if(!alive||id!==seq)return;render(parseCards(html,url),'На цій сторінці не знайдено карток аніме.');var n=parseNext(html,url);if(n){var b=$('<button class="atl040__button selector">Наступна сторінка</button>');b.on('hover:focus',function(){scroll.update($(this),true);});b.on('hover:enter click',function(){catalog(n);});more.append(b);}},function(e){if(alive&&id===seq)status.text('Помилка завантаження AniTube: '+e);},'GET',null,BASE);
 }
 this.create=function(){if(query)search();else catalog(object.sourceUrl||BASE+'anime/');return scroll.render();};
 this.start=function(){Lampa.Controller.toggle('content');sync(false);};this.stop=function(){};this.render=function(){return scroll.render();};
 this.destroy=function(){alive=false;seq++;net.clear();scroll.destroy();root.remove();};
}
function Detail(object){
 var net=new Lampa.Reguest(),scroll=new Lampa.Scroll({mask:true,over:true}),item=object.item||{title:object.title,url:object.url};
 var root=$('<div class="atl040"><div class="atl040__title"></div><div class="atl040__detail"><img class="atl040__detail-poster" alt=""><div class="atl040__status">Завантаження сторінки AniTube…</div></div><div class="atl040__description"></div><div class="atl040__status atl040__playlist-status"></div><div class="atl040__choices"></div></div>');
 var alive=true,title=root.find('.atl040__title'),posterNode=root.find('.atl040__detail-poster'),status=root.find('.atl040__detail .atl040__status'),playlistStatus=root.find('.atl040__playlist-status'),choices=root.find('.atl040__choices');
 title.text(item.title||'AniTube');scroll.append(root[0]);scroll.minus();
 function sync(){if(alive)Lampa.Controller.collectionSet(scroll.render());}
 function chooseEpisode(list){select('Оберіть серію',list.map(function(e){return e.episode;}),function(v){Lampa.Noty.show('Серію знайдено. Підключення відтворення буде наступним етапом 0.4.x.');});}
 function choosePlayer(list){select('Оберіть плеєр',unique(list,'player'),function(v){chooseEpisode(list.filter(function(e){return e.player===v;}));});}
 function chooseVoice(list){select('Оберіть озвучення',unique(list,'voice'),function(v){choosePlayer(list.filter(function(e){return e.voice===v;}));});}
 function chooseCategory(list){select('Оберіть тип доріжки',unique(list,'category'),function(v){chooseVoice(list.filter(function(e){return e.category===v;}));});}
 function renderPlaylist(list){
  if(!list.length){playlistStatus.text('Сторінку тайтлу відкрито, але список серій не знайдено.');sync();return;}
  playlistStatus.text('Знайдено варіантів: '+list.length+'. Вибір доріжки, озвучення, плеєра та серії доступний.');
  var b=$('<button class="atl040__button selector">Обрати доріжку, озвучення, плеєр і серію</button>');
  b.on('hover:focus',function(){scroll.update($(this),true);});b.on('hover:enter click',function(){chooseCategory(list);});choices.append(b);sync();
 }
 function playlist(page,html){
  var list=parsePlaylist(html);if(list.length){renderPlaylist(list);return;}
  if(!page.id){playlistStatus.text('Не вдалося визначити ID тайтлу для отримання серій.');return;}
  var url=BASE+'engine/ajax/playlists.php?news_id='+encodeURIComponent(page.id)+'&xfield=playlist&user_hash='+encodeURIComponent(page.hash||'');
  request(net,url,function(raw){if(alive)renderPlaylist(parsePlaylist(raw));},function(e){if(alive)playlistStatus.text('Не вдалося отримати список серій: '+e);},'GET',null,item.url);
 }
 this.create=function(){
  request(net,item.url,function(html){if(!alive)return;var p=parsePage(html,item.url);if(p.title)title.text(p.title);if(p.poster)posterNode.attr('src',p.poster);root.find('.atl040__description').text(p.description||'Опис відсутній.');status.text('Сторінку тайтлу успішно відкрито.');playlist(p,html);},function(e){if(alive)status.text('Не вдалося відкрити сторінку тайтлу: '+e);},'GET',null,BASE);
  return scroll.render();
 };
 this.start=function(){Lampa.Controller.toggle('content');sync();};this.stop=function(){};this.render=function(){return scroll.render();};
 this.destroy=function(){alive=false;net.clear();scroll.destroy();root.remove();};
}
function openFromCard(card){
 var title=card.title||card.name||card.original_title||card.original_name||'Аніме';
 Lampa.Activity.push({url:'',title:'AniTube — '+title,component:LIST,page:1,search:title,movie:card});
}
function init(){
 if(!window.Lampa||!Lampa.Component||!Lampa.Activity||!Lampa.Reguest)return;
 style();
 if(!Lampa.Component.get(LIST))Lampa.Component.add(LIST,List);
 if(!Lampa.Component.get(DETAIL))Lampa.Component.add(DETAIL,Detail);
 if(Lampa.Manifest)Lampa.Manifest.plugins={type:'video',name:'AniTube',description:'Українське аніме з AniTube',onContextMenu:function(){return {title:'AniTube'};},onContextLauch:function(card){openFromCard(card||{});}};
 if(!$('.atl040-menu').length){var menu=$('<li class="menu__item selector atl040-menu"><div class="menu__ico"><img src="https://romanlychov.github.io/anitube-lampa/anitube-icon.svg" alt="" style="width:2.5em;height:2.5em;object-fit:contain"></div><div class="menu__text">AniTube <span style="font-size:.68em;opacity:.72;font-weight:400">('+VERSION+')</span></div></li>');menu.on('hover:enter',function(){Lampa.Activity.push({url:'',title:'AniTube',component:LIST,page:1,sourceUrl:BASE+'anime/'});});$('.menu .menu__list').eq(0).append(menu);}
 Lampa.Listener.follow('menu',function(e){if(e.type==='open'&&!$('.atl040-menu').length){var m=$('<li class="menu__item selector atl040-menu"><div class="menu__ico"></div><div class="menu__text">AniTube ('+VERSION+')</div></li>');m.on('hover:enter',function(){Lampa.Activity.push({url:'',title:'AniTube',component:LIST,page:1,sourceUrl:BASE+'anime/'});});$('.menu .menu__list').eq(0).append(m);}});
 console.log('[AniTube Lampa] version '+VERSION+' initialized');
}
if(window.appready)init();else if(window.Lampa&&Lampa.Listener)Lampa.Listener.follow('app',function(e){if(e.type==='ready')init();});
}());