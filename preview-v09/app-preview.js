'use strict';
const APP_VERSION='v0.9-preview-isolated'
const HOME='https://fixturessat.blogspot.com';
const DAILY=['/p/match1.html','/p/match2.html','/p/match3.html'];
const SATELLITES=[['Hotbird 13°E','/p/hotbird13e.html'],['BulgariaSat 1.9°E','/p/bulgariasat1e.html'],['Eutelsat 9°E','/p/eutelsat9e.html'],['Eutelsat 16°E','/p/eutelsat16e.html'],['Badr 26°E','/p/badr26e.html'],['Amos 4°W','/p/amos.html'],['Nilesat 7°W','/p/nilesat.html'],['Hispasat 30°W','/p/hispasat.html']];
const DB_NAME='fixtures-onsat-local-v1',STORE='kv',DEFAULT_PREFS={favorites:[],satellites:[],hiddenPairs:[],favoritesOnly:false,defaultsApplied:false,dailyCompetitionFilter:null};
let prefs={...DEFAULT_PREFS},cache={fixtures:[],catalog:{},lastUpdated:null},busy=false;
const expandedMatchKeys=new Set();
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
function openDB(){return new Promise((resolve,reject)=>{if(!('indexedDB'in window)){resolve(null);return}const r=indexedDB.open(DB_NAME,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}let dbPromise=openDB().catch(()=>null);
async function getKV(k,fb){const db=await dbPromise;if(!db){try{return JSON.parse(localStorage.getItem('onsat:'+k))??fb}catch{return fb}}return new Promise(ok=>{const r=db.transaction(STORE).objectStore(STORE).get(k);r.onsuccess=()=>ok(r.result??fb);r.onerror=()=>ok(fb)})}
async function setKV(k,v){const db=await dbPromise;if(!db){localStorage.setItem('onsat:'+k,JSON.stringify(v));return}return new Promise((ok,no)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(v,k);tx.oncomplete=ok;tx.onerror=()=>no(tx.error)})}
function clean(s){return String(s||'').replace(/\s+/g,' ').trim()}function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function cairoDate(d=new Date()){const a=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d),o=Object.fromEntries(a.map(x=>[x.type,x.value]));return `${o.year}-${o.month}-${o.day}`}
function cairoTime(s){if(!s)return '';const d=new Date(s);return Number.isNaN(+d)?'':new Intl.DateTimeFormat('en-US',{timeZone:'Africa/Cairo',hour:'numeric',minute:'2-digit',hour12:true}).format(d)}
function jsonp(url,timeout=20000){return new Promise((resolve,reject)=>{const cb='__onsat_'+Date.now()+'_'+Math.random().toString(36).slice(2),script=document.createElement('script');let done=false;const timer=setTimeout(()=>finish(new Error('انتهت مهلة الاتصال بمصدر البيانات')),timeout);function finish(err,data){if(done)return;done=true;clearTimeout(timer);delete window[cb];script.remove();err?reject(err):resolve(data)}window[cb]=d=>finish(null,d);script.onerror=()=>finish(new Error('تعذر تحميل موجز Blogger'));script.src=url+(url.includes('?')?'&':'?')+'alt=json-in-script&callback='+cb;document.head.appendChild(script)})}
const feed=kind=>jsonp(`${HOME}/feeds/${kind}/default?max-results=250`),entries=x=>{const v=x?.feed?.entry??x?.entry??[];return Array.isArray(v)?v:(v?[v]:[])},content=e=>e?.content?.$t||e?.content||e?.summary?.$t||e?.summary||'',alt=e=>(entryLinks(e).find(x=>String(x.rel||'').toLowerCase()==='alternate')?.href||entryLinks(e).find(x=>x.href)?.href||e?.url||'');
async function proxyHtml(url,timeout=30000){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 const attempts=[
  {name:'cors.dev',url:'https://proxy.cors.dev/'+url},
  {name:'AllOrigins',url:'https://api.allorigins.win/get?url='+encodeURIComponent(url),wrapped:true}
 ];
 let errors=[];
 try{
  for(const item of attempts){
   try{
    const response=await fetch(item.url,{signal:controller.signal,cache:'no-store'});
    if(!response.ok)throw new Error(item.name+' HTTP '+response.status);
    let html='',httpCode=response.status;
    if(item.wrapped){
     const payload=await response.json();
     httpCode=Number(payload?.status?.http_code||200);
     if(httpCode>=400)throw new Error('Blogger HTTP '+httpCode);
     html=payload?.contents||'';
    }else{
     html=await response.text();
     if(httpCode>=400)throw new Error('Upstream HTTP '+httpCode);
    }
    if(typeof html!=='string'||!html.trim()||!/<html|<!doctype|class=["'][^"']*(match-row|broadcast-card)/i.test(html))throw new Error(item.name+' returned no usable HTML');
    return {html,proxy:item.name,httpCode,url};
   }catch(e){errors.push(e?.message||String(e));}
  }
  throw new Error(errors.join(' | ')||'No CORS proxy succeeded');
 }finally{clearTimeout(timer)}
}
async function mapLimit(items,limit,worker){
 const out=new Array(items.length);let next=0;
 const runners=Array.from({length:Math.min(limit,items.length)},async()=>{while(true){const i=next++;if(i>=items.length)return;try{out[i]=await worker(items[i],i)}catch(e){out[i]={error:e?.message||String(e)}}}});
 await Promise.all(runners);return out;
}

function pathOf(u){try{return decodeURIComponent(new URL(u,HOME).pathname).toLowerCase().replace(/\/+$/,'')}catch{return ''}}
function normalizePath(p){try{return decodeURIComponent(new URL(p,HOME).pathname).toLowerCase().replace(/\/+$/,'')}catch{return String(p||'').toLowerCase().replace(/\/+$/,'')}}
function entryTitle(e){return clean(e?.title?.$t||e?.title||'')}
function entryLinks(e){return Array.isArray(e?.link)?e.link:(e?.link?[e.link]:[])}
function byPath(list,p){const target=normalizePath(p);let found=list.find(e=>normalizePath(entryLinks(e).find(x=>x.rel==='alternate')?.href||e?.url||'')===target);if(found)return found;const slug=target.split('/').pop().replace(/\.html$/,'').replace(/[^a-z0-9]+/g,'');return list.find(e=>normalizePath(entryLinks(e).find(x=>x.rel==='alternate')?.href||e?.url||'').endsWith('/'+target.split('/').pop())||entryTitle(e).toLowerCase().replace(/[^a-z0-9]+/g,'')===slug)||null}
function parseDaily(html,url,day){const d=new DOMParser().parseFromString(html,'text/html'),rows=[...d.querySelectorAll('a.match-row[href]')],out=[],seen=new Set();for(const row of rows){let link;try{link=new URL(row.getAttribute('href'),url).href}catch{continue}const teams=[...row.querySelectorAll('.m-team-line span')].map(x=>clean(x.textContent)).filter(Boolean),title=teams.length>=2?teams.slice(0,2).join(' × '):clean(row.textContent);if(!title||seen.has(link+'|'+title))continue;seen.add(link+'|'+title);let league='',n=row.previousElementSibling;while(n&&!league){if(n.matches?.('a.league-row'))league=clean(n.textContent);n=n.previousElementSibling}const utc=row.querySelector('.match-time-display[data-utc], [data-utc]')?.getAttribute('data-utc')||'',date=utc?new Date(utc):null;out.push({title,competition:league,url:link,kickoff:cairoTime(utc),kickoffRaw:utc,matchDate:date&&!Number.isNaN(+date)?cairoDate(date):'',day,channels:[],aliases:[]})}return out}
function parseChannels(html){const d=new DOMParser().parseFromString(html,'text/html'),w=d.createTreeWalker(d.body,NodeFilter.SHOW_TEXT),lines=[];let n;while(n=w.nextNode()){const v=clean(n.nodeValue);if(v)lines.push(v)}const pattern=/^.{2,90}?\b\d{4,5}\s*[HVLR]\s*\d{4,6}\b/i,quality=/^(HD|SD|FHD|UHD|4K|8K|HEVC|H\.264|H\.265|MPEG[ -]?4?)$/i,noise=/^(القنوات الناقلة|القنوات|Channels?|Broadcast|Watch|Live|مشاهدة|البث المباشر)$/i;let pending=[],out=[];for(const line of lines){if(pattern.test(line)){const channel=[...pending].reverse().find(x=>x.length>=2&&!quality.test(x)&&!noise.test(x)&&!pattern.test(x));if(channel)out.push({channel,satellite:line});pending=[]}else{pending.push(line);if(pending.length>20)pending=pending.slice(-20)}}return out}
function parseCatalog(html,expected){const d=new DOMParser().parseFromString(html,'text/html'),m=new Map();for(const c of d.querySelectorAll('.broadcast-card')){const name=clean(c.querySelector('.broadcast-name')?.textContent),freq=clean(c.querySelector('.broadcast-frequency')?.textContent);if(!name||!freq)continue;const p=freq.split(' - '),sat=clean(p.shift())||expected,transponder=clean(p.join(' - '));m.set(name,{name,satellite:sat,transponder})}return [...m.values()].sort((a,b)=>a.name.localeCompare(b.name))}
function satelliteSeparator(value){return String(value||'').match(/\s*[-–—|]\s*(?=\d{4,5}\s*[HVLR]\s*\d{4,6}\b)/i)}
function satFromLine(s){const value=clean(String(s||''));const match=value.match(/^(.*?)\s*[-–—|]\s*(?=\d{4,5}\s*[HVLR]\s*\d{4,6}\b)/i);return clean(match?match[1]:value)}
function tpFromLine(s){const value=clean(String(s||''));const match=satelliteSeparator(value);return match?clean(value.slice(match.index+match[0].length)):''}
function normalizeSatelliteName(s){return clean(s).normalize('NFKD').toLowerCase().replace(/[°º˚]/g,'').replace(/\s+/g,'').replace(/(\d+)\.0(?=[ew])/g,'$1').replace(/[^a-z0-9]/g,'')}
function isFavoriteSatellite(s){if(!prefs.satellites.length)return true;const candidate=normalizeSatelliteName(satFromLine(s));return !!candidate&&prefs.satellites.some(x=>normalizeSatelliteName(x)===candidate)}
function key(s,c){return s+'\\u001f'+c}
function hidden(s,c){return prefs.hiddenPairs.includes(key(s,c))}
function channelLabel(x){const sat=satFromLine(x.satellite||x.satelliteName||''),tp=x.transponder||tpFromLine(x.satellite||'');return `${x.channel||x.name}: ${sat}${tp?' ('+tp+')':''}`}
function normalizeCompetition(s){return clean(s||'بطولة غير محددة').toLocaleLowerCase('en-US')}
function competitionName(f){return clean(f?.competition)||'بطولة غير محددة'}
function ensureDailyCompetitionFilter(today=cairoDate()){
 const state=prefs.dailyCompetitionFilter;
 if(!state||state.date!==today||!Array.isArray(state.hidden)){
  prefs.dailyCompetitionFilter={date:today,hidden:[]};
  if(typeof expandedMatchKeys!=='undefined')expandedMatchKeys.clear();
  return true;
 }
 return false;
}
function isCompetitionHidden(name,today=cairoDate()){
 ensureDailyCompetitionFilter(today);
 const value=normalizeCompetition(name);
 return prefs.dailyCompetitionFilter.hidden.some(x=>normalizeCompetition(x)===value);
}
function visibleFixturesForToday(fixtures,today=cairoDate()){
 ensureDailyCompetitionFilter(today);
 return fixtures.filter(f=>f.matchDate===today&&!isCompetitionHidden(competitionName(f),today));
}
function setCompetitionHidden(name,hide){
 ensureDailyCompetitionFilter();
 const hidden=prefs.dailyCompetitionFilter.hidden;
 const value=normalizeCompetition(name);
 const exists=hidden.some(x=>normalizeCompetition(x)===value);
 if(hide&&!exists)hidden.push(clean(name)||'بطولة غير محددة');
 if(!hide&&exists)prefs.dailyCompetitionFilter.hidden=hidden.filter(x=>normalizeCompetition(x)!==value);
}
function matchKey(f){return String(f?.url||[f?.title,f?.kickoffRaw,f?.competition].join('|'))}
function isFavorite(f){const s=[f.title,...(f.aliases||[])].join(' ').toLowerCase();return prefs.favorites.some(t=>s.includes(t.toLowerCase()))}
function showView(v){$$('[id^="view-"]').forEach(x=>x.classList.toggle('hidden',x.id!=='view-'+v));$$('.tab').forEach(x=>x.classList.toggle('active',x.dataset.view===v));$$('.bottom button').forEach(x=>x.classList.toggle('active',x.dataset.view===v));if(v==='catalog')renderCatalog();if(v==='settings')renderSettings()}
function renderCompetitionFilters(fixtures){
 const panel=$('#competitionFilterPanel');
 ensureDailyCompetitionFilter();
 const counts=new Map();
 for(const f of fixtures){const name=competitionName(f);counts.set(name,(counts.get(name)||0)+1);}
 const names=[...counts.keys()].sort((a,b)=>a.localeCompare(b,'ar'));
 if(!names.length){panel.classList.add('hidden');$('#competitionFilters').innerHTML='';return;}
 panel.classList.remove('hidden');
 $('#competitionFilterCount').textContent=names.length+' بطولة';
 $('#competitionFilters').innerHTML=names.map((name,i)=>{
  const checked=!isCompetitionHidden(name);
  return `<label class="competition-check"><input type="checkbox" data-competition-index="${i}" ${checked?'checked':''}><span class="competition-name">${esc(name)}</span><span class="competition-count">${counts.get(name)} مباراة</span></label>`;
 }).join('');
 $$('[data-competition-index]').forEach(box=>box.onchange=async()=>{
  const name=names[Number(box.dataset.competitionIndex)];
  if(!name)return;
  setCompetitionHidden(name,!box.checked);
  await savePrefs();
  renderCompetitionFilters(fixtures);
  renderMatches();
 });
}
function setAllCompetitionsVisible(visible){
 const today=cairoDate();
 const fixtures=cache.fixtures.filter(f=>f.matchDate===today);
 const names=[...new Set(fixtures.map(competitionName))];
 ensureDailyCompetitionFilter(today);
 prefs.dailyCompetitionFilter.hidden=visible?[]:names;
}
function renderMatches(){
 const today=cairoDate();
 $('#todayLabel').textContent=new Intl.DateTimeFormat('ar-EG',{timeZone:'Africa/Cairo',weekday:'long',day:'numeric',month:'long'}).format(new Date());
 if(ensureDailyCompetitionFilter())savePrefs().catch(()=>{});
 const allToday=cache.fixtures.filter(f=>f.matchDate===today);
 renderCompetitionFilters(allToday);
 let list=visibleFixturesForToday(allToday,today);
 if(prefs.favoritesOnly)list=list.filter(isFavorite);
 list.sort((a,b)=>(a.kickoffRaw||'').localeCompare(b.kickoffRaw||''));
 if(!list.length){
  const message=!allToday.length?'اضغط «تحديث البيانات» لجلب المباريات.':allToday.every(f=>isCompetitionHidden(competitionName(f)))?'كل البطولات مخفية حاليًا. أعد تحديد بطولة واحدة على الأقل.':'لا توجد مباريات مطابقة لاختياراتك الحالية.';
  $('#matchList').innerHTML=`<div class="empty">${message}</div>`;
  return;
 }
 $('#matchList').innerHTML=list.map((f,i)=>{
  const id=matchKey(f),expanded=expandedMatchKeys.has(id);
  const ch=(f.channels||[]).filter(x=>{
   const satellite=satFromLine(x.satellite||x.satelliteName||'');
   return isFavoriteSatellite(satellite)&&!hidden(satellite,x.channel||x.name);
  });
  const noChannels=prefs.satellites.length
   ?'لا توجد قنوات لهذه المباراة على الأقمار المفضلة المختارة أو أن قنواتها مخفية.'
   :'لا توجد قنوات متاحة لهذه المباراة.';
  const channelsHtml=ch.length?ch.map(x=>`<div class="channel"><strong>${esc(channelLabel(x))}</strong></div>`).join(''):`<div class="meta" style="margin-top:8px">${noChannels}</div>`;
  return `<article class="match-item">
   <div class="match-summary">
    <div class="match-info">
     <div class="match-topline"><div class="match-title">${isFavorite(f)?'⭐ ':''}${esc(f.title)}</div><span class="time">${esc(f.kickoff||'—')}</span></div>
     <div class="match-competition">${esc(competitionName(f))}</div>
    </div>
    <button class="match-toggle ${expanded?'expanded':''}" type="button" data-match-index="${i}" aria-expanded="${expanded?'true':'false'}" aria-label="${expanded?'إخفاء القنوات':'عرض القنوات'}"><span>${expanded?'⌃':'⌄'}</span></button>
   </div>
   <div class="match-channels ${expanded?'':'hidden'}">${channelsHtml}<div class="meta match-link"><a href="${esc(f.url)}" target="_blank" rel="noopener">صفحة المباراة ↗</a></div></div>
  </article>`;
 }).join('');
 $$('[data-match-index]').forEach(button=>button.onclick=()=>{
  const item=list[Number(button.dataset.matchIndex)];
  if(!item)return;
  const id=matchKey(item);
  if(expandedMatchKeys.has(id))expandedMatchKeys.delete(id);else expandedMatchKeys.add(id);
  renderMatches();
 });
}
function renderCatalog(){const q=clean($('#channelSearch').value).toLowerCase(),items=prefs.satellites.flatMap(s=>cache.catalog[s]||[]).filter(x=>(x.name+' '+x.satellite+' '+x.transponder).toLowerCase().includes(q));$('#catalogCount').textContent=items.length+' قناة';if(!items.length){$('#catalogList').innerHTML='<div class="empty">لا توجد قنوات مطابقة. اختر الأقمار من الإعدادات ثم حدّث دليل الأقمار.</div>';return}$('#catalogList').innerHTML=items.map(x=>`<div class="card row"><div class="grow"><div class="match-title" style="font-size:13px">${esc(x.name)}</div><div class="meta">${esc(x.satellite)} · ${esc(x.transponder)}</div></div><button class="btn small ${hidden(x.satellite,x.name)?'primary':'ghost'}" data-hide="${esc(x.satellite)}|${esc(x.name)}">${hidden(x.satellite,x.name)?'مخفية':'إخفاء'}</button></div>`).join('');$$('#catalogList [data-hide]').forEach(b=>b.onclick=()=>toggleHidden(...b.dataset.hide.split('|')))}
function renderSettings(){const f=$('#favoritesList');f.innerHTML=prefs.favorites.length?prefs.favorites.map((t,i)=>`<span class="badge" style="display:inline-flex;gap:7px;margin:3px">${esc(t)} <button data-fav="${i}" style="border:0;background:none;color:#ffd7d8">×</button></span>`).join(''):'لم تتم إضافة فرق مفضلة بعد.';$$('[data-fav]').forEach(b=>b.onclick=async()=>{prefs.favorites.splice(+b.dataset.fav,1);await savePrefs();renderSettings();renderMatches()});$('#favoritesOnly').checked=prefs.favoritesOnly;$('#satelliteChoices').innerHTML=SATELLITES.map(([s])=>`<label class="sat"><input type="checkbox" data-sat="${esc(s)}" ${prefs.satellites.includes(s)?'checked':''}><span>${esc(s)}</span><span class="badge">${(cache.catalog[s]||[]).length}</span></label>`).join('');$$('[data-sat]').forEach(c=>c.onchange=async()=>{prefs.satellites=c.checked?[...new Set([...prefs.satellites,c.dataset.sat])]:prefs.satellites.filter(x=>x!==c.dataset.sat);await savePrefs();renderSettings();renderCatalog();renderMatches()});renderHidden()}
function renderHidden(){const q=clean($('#hiddenSearch').value).toLowerCase(),items=prefs.satellites.flatMap(s=>cache.catalog[s]||[]).filter(x=>(x.name+' '+x.satellite+' '+x.transponder).toLowerCase().includes(q));$('#hiddenCount').textContent=items.filter(x=>hidden(x.satellite,x.name)).length+' مخفية';if(!prefs.satellites.length){$('#hiddenList').innerHTML='<div class="empty">اختر قمرًا مفضلًا أولًا.</div>';return}if(!items.length){$('#hiddenList').innerHTML='<div class="empty">لم يتم تحميل قنوات الأقمار المختارة.</div>';return}$('#hiddenList').innerHTML=items.map(x=>`<div class="card row"><div class="grow"><b>${esc(x.name)}</b><div class="meta">${esc(x.satellite)} (${esc(x.transponder)})</div></div><button class="btn small ${hidden(x.satellite,x.name)?'primary':'ghost'}" data-hide="${esc(x.satellite)}|${esc(x.name)}">${hidden(x.satellite,x.name)?'إظهار':'إخفاء'}</button></div>`).join('');$$('#hiddenList [data-hide]').forEach(b=>b.onclick=()=>toggleHidden(...b.dataset.hide.split('|')))}
async function savePrefs(){await setKV('prefs',prefs)}async function toggleHidden(s,c){const k=key(s,c);prefs.hiddenPairs=prefs.hiddenPairs.includes(k)?prefs.hiddenPairs.filter(x=>x!==k):[...prefs.hiddenPairs,k];await savePrefs();renderCatalog();renderHidden();renderMatches()}
async function addFavorites(){const lines=$('#favoritesInput').value.split(/\r?\n/).map(clean).filter(Boolean),added=[];for(const t of lines)if(!prefs.favorites.some(x=>x.toLowerCase()===t.toLowerCase())){prefs.favorites.push(t);added.push(t)}await savePrefs();$('#favoritesInput').value='';renderSettings();renderMatches();alert(added.length?`تمت إضافة ${added.length} فريق: ${added.join('، ')}`:'لم تتم إضافة فرق جديدة؛ الأسماء موجودة بالفعل أو الحقل فارغ.')}
async function loadCatalog(){
 const fallback=await fetch('./catalog-fallback.json',{cache:'no-store'}).then(r=>r.ok?r.json():{}).catch(()=>({}));
 cache.catalogSource=cache.catalogSource||{};
 const report=await mapLimit(SATELLITES,3,async([sat,path])=>{
  const url=HOME+path+'?m=1';let items=[],source='missing',httpCode=null,error='';
  try{const result=await proxyHtml(url);httpCode=result.httpCode;items=parseCatalog(result.html,sat);if(items.length)source=result.proxy+' live';}
  catch(e){error=e.message;}
  if(!items.length&&(fallback[sat]||[]).length){items=fallback[sat].map(([name,transponder])=>({name,satellite:sat,transponder}));source='bundled fallback';}
  if(!items.length&&Array.isArray(cache.catalog[sat])&&cache.catalog[sat].length){items=cache.catalog[sat];source='previously cached';}
  if(items.length)cache.catalog[sat]=items;
  cache.catalogSource[sat]=source;
  return {satellite:sat,count:items.length,ok:items.length>0,source,httpCode,error,url};
 });
 if(!prefs.defaultsApplied&&cache.catalog['Badr 26°E']?.length){
  for(const x of cache.catalog['Badr 26°E'])if(/bein/i.test(x.name)){const k=key(x.satellite,x.name);if(!prefs.hiddenPairs.includes(k))prefs.hiddenPairs.push(k);}
  prefs.defaultsApplied=true;await savePrefs();
 }
 return report;
}
async function refreshAll(){
 if(busy)return;
 busy=true;const btn=$('#refreshBtn');btn.disabled=true;btn.textContent='جارٍ التحديث…';
 $('#connectionStatus').innerHTML='متصل<b>جارٍ التحديث…</b>';
 try{
  let posts=[],feedError='';
  try{posts=entries(await feed('posts'));}catch(e){feedError=e.message;}
  const dailyResults=await Promise.all(DAILY.map(async path=>{
   const url=HOME+path+'?m=1';
   try{const r=await proxyHtml(url);return {path,url,html:r.html,source:r.proxy,httpCode:r.httpCode};}
   catch(e){return {path,url,error:e.message};}
  }));
  let allFixtures=[],dailyReport=[];
  for(const result of dailyResults){
   if(!result.html){dailyReport.push({path:result.path,found:false,rows:0,error:result.error});continue;}
   const parsed=parseDaily(result.html,result.url,result.path.split('/').pop());
   allFixtures.push(...parsed);
   dailyReport.push({path:result.path,found:true,rows:parsed.length,source:result.source,httpCode:result.httpCode});
  }
  const today=cairoDate(),todays=allFixtures.filter(f=>f.matchDate===today);
  let linkedPosts=0,detailProxyLoads=0,detailFailures=0,detailChannelRows=0;
  const detailResults=await mapLimit(todays,4,async f=>{
   const post=posts.find(e=>normalizePath(alt(e))===normalizePath(f.url));
   let html='';
   if(post){html=content(post);if(html)linkedPosts++;}
   if(!html){const r=await proxyHtml(f.url+(f.url.includes('?')?'&':'?')+'m=1');html=r.html;detailProxyLoads++;}
   f.channels=parseChannels(html);detailChannelRows+=f.channels.length;
   const d=new DOMParser().parseFromString(html,'text/html');
   f.aliases=[d.querySelector('h1')?.textContent,d.querySelector('.post-title')?.textContent,d.title].map(x=>clean(x).replace(/\\s*[|–-]\\s*Fixtures\\s*OnSAT.*$/i,'')).filter(Boolean);
   return {url:f.url,channels:f.channels.length};
  });
  for(const item of detailResults)if(item?.error)detailFailures++;
  cache.fixtures=todays;
  const rep=await loadCatalog();
  cache.lastUpdated=new Date().toISOString();
  await setKV('cache',cache);await setKV('prefs',prefs);
  renderMatches();renderCatalog();renderSettings();
  const live=rep.filter(x=>x.source.endsWith(' live')).length;
  const withData=rep.filter(x=>x.ok).length;
  const totalChannels=rep.reduce((n,x)=>n+x.count,0);
  $('#connectionStatus').innerHTML='محدّث<b>'+new Date().toLocaleTimeString('ar-EG',{hour:'numeric',minute:'2-digit'})+'</b>';
  const dailyLines=dailyReport.map(x=>x.path+': '+(x.found?'نجاح':'فشل')+' — '+x.rows+' مباراة'+(x.error?' — '+x.error:'')).join('\\n');
  const satLines=rep.map(x=>x.satellite+': '+x.count+' ('+x.source+')'+(x.httpCode?' HTTP '+x.httpCode:'')+(x.error?' — '+x.error:'')).join('\\n');
  $('#diagnostics').textContent='إصدار التطبيق: '+APP_VERSION+'\\nطريقة جلب HTML: cors.dev / AllOrigins CORS proxy\\nموجز منشورات Blogger: '+posts.length+(feedError?' — '+feedError:'')+'\\nالمباريات المكتشفة: '+allFixtures.length+' | مباريات اليوم بالقاهرة: '+todays.length+'\\nتفاصيل المباريات من Feed: '+linkedPosts+' | تفاصيل عبر Proxy: '+detailProxyLoads+' | فشل تفاصيل: '+detailFailures+' | قنوات في تفاصيل المباريات: '+detailChannelRows+'\\n\\nصفحات المباريات:\\n'+dailyLines+'\\n\\nالأقمار: بيانات حية '+live+'/8 | بها بيانات '+withData+'/8 | إجمالي القنوات '+totalChannels+'\\n'+satLines+'\\n\\nتوقيت القاهرة: '+today;
  if(!allFixtures.length||withData<8)alert('تم تحديث المصدر جزئيًا. اكتشف التطبيق '+allFixtures.length+' مباراة، و'+totalChannels+' قناة على '+withData+'/8 أقمار. افتح «حول التطبيق» لمراجعة التقرير.');
 }catch(e){$('#connectionStatus').innerHTML='غير متصل<b>تعذر التحديث</b>';$('#diagnostics').textContent='فشل التحديث: '+e.message;alert('تعذر تحديث البيانات: '+e.message+'\\n\\nسيظل آخر محتوى محفوظ متاحًا إن وُجد.');}
 finally{busy=false;btn.disabled=false;btn.textContent='↻ تحديث البيانات';}
}
function exportPrefs(){const data={app:'Fixtures OnSAT Local',version:1,exportedAt:new Date().toISOString(),prefs},blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Fixtures_OnSAT_Settings.json';a.click();URL.revokeObjectURL(a.href)}
function importPrefs(file){const r=new FileReader();r.onload=async()=>{try{const o=JSON.parse(r.result);if(!o.prefs||!Array.isArray(o.prefs.favorites)||!Array.isArray(o.prefs.satellites)||!Array.isArray(o.prefs.hiddenPairs))throw Error('ملف إعدادات غير صالح');prefs={...DEFAULT_PREFS,...o.prefs};await savePrefs();renderSettings();renderCatalog();renderMatches();alert('تم استيراد الإعدادات بنجاح.')}catch(e){alert('تعذر استيراد الملف: '+e.message)}};r.readAsText(file)}
async function init(){prefs={...DEFAULT_PREFS,...await getKV('prefs',DEFAULT_PREFS)};cache={...cache,...await getKV('cache',cache)};renderMatches();renderCatalog();renderSettings();$('#buildVersion').textContent=APP_VERSION;if(cache.lastUpdated)$('#connectionStatus').innerHTML='بيانات محفوظة<b>'+new Date(cache.lastUpdated).toLocaleDateString('ar-EG')+'</b>';if('serviceWorker'in navigator&&location.protocol.startsWith('https:')){const reloadKey='onsat-controller-reload-'+APP_VERSION;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(sessionStorage.getItem(reloadKey)!=='1'){sessionStorage.setItem(reloadKey,'1');location.reload()}});try{const registration=await navigator.serviceWorker.register('./sw-preview.js',{updateViaCache:'none'});registration.update().catch(e=>console.warn('SW update:',e))}catch(e){console.warn('SW register:',e)}}}
$('#showAllCompetitions').onclick=async()=>{setAllCompetitionsVisible(true);await savePrefs();renderMatches()};
$('#hideAllCompetitions').onclick=async()=>{setAllCompetitionsVisible(false);await savePrefs();renderMatches()};
$('[data-view]').forEach(b=>b.addEventListener('click',()=>showView(b.dataset.view)));$('#refreshBtn').onclick=refreshAll;$('#addFavorites').onclick=addFavorites;$('#clearFavoritesInput').onclick=()=>$('#favoritesInput').value='';$('#favoritesOnly').onchange=async e=>{prefs.favoritesOnly=e.target.checked;await savePrefs();renderMatches()};$('#channelSearch').oninput=renderCatalog;$('#hiddenSearch').oninput=renderHidden;$('#exportBtn').onclick=exportPrefs;$('#backupBtn').onclick=exportPrefs;$('#importBtn').onclick=()=>$('#importFile').click();$('#importFile').onchange=e=>e.target.files[0]&&importPrefs(e.target.files[0]);$('#testSource').onclick=refreshAll;$('#copyDiagnostics').onclick=async()=>{const t=$('#diagnostics').textContent||'لا توجد تفاصيل بعد. اضغط اختبار مصدر البيانات أولًا.';try{await navigator.clipboard.writeText(t);alert('تم نسخ تفاصيل الاختبار.')}catch{alert(t)}};init();
