(()=>{
'use strict';
const REPO='naprawapclaptop1-dev/serwis-nawigacja';
const CACHE_KEY='drp.portal.metrics.v3';
const CACHE_TTL=15*60*1000;
const byId=id=>document.getElementById(id);
const number=value=>new Intl.NumberFormat('pl-PL').format(value);
const set=(id,text)=>{const el=byId(id);if(el)el.textContent=text;};
const stableTag=tag=>/^v?\d+\.\d+\.\d+(?:\.\d+)?$/.test(String(tag||''));
function compareTags(a,b){
  const pa=String(a).replace(/^v/i,'').split('.').map(x=>Number(x)||0);
  const pb=String(b).replace(/^v/i,'').split('.').map(x=>Number(x)||0);
  for(let i=0;i<Math.max(pa.length,pb.length);i++){const d=(pa[i]||0)-(pb[i]||0);if(d)return d;}
  return 0;
}
// FIX744: accept only the canonical asset path of the declared stable release.
const releaseBase=tag=>typeof tag==='string'&&/^v\d+\.\d+\.\d+$/.test(tag)?'https://github.com/'+REPO+'/releases/download/'+tag+'/':'';
const exactAsset=(tag,url,name)=>!!releaseBase(tag)&&url===releaseBase(tag)+name;
function installerAsset(release){
  return (release.assets||[]).find(asset=>String(asset.name||'').toLowerCase()==='diskrecoverypro_setup.exe' && (/^https:\/\/github\.com\//i.test(asset.browser_download_url||'') && exactAsset(release.tag_name,asset.browser_download_url,'DiskRecoveryPRO_Setup.exe')));
}
function installerHashAsset(release){
  return (release.assets||[]).find(asset=>String(asset.name||'').toLowerCase()==='diskrecoverypro_setup.sha256.txt' && (/^https:\/\/github\.com\//i.test(asset.browser_download_url||'') && exactAsset(release.tag_name,asset.browser_download_url,'DiskRecoveryPRO_Setup.sha256.txt')));
}
// FIX743: expose a checksum only when both asset URLs belong to the same exact release.
function showVerifiedHash(latest){
  const tag=latest&&latest.tag;
  const base=typeof tag==='string'&&/^v\d+\.\d+\.\d+$/.test(tag)?'https://github.com/'+REPO+'/releases/download/'+tag+'/':'';
  const valid=!!base&&latest.url===base+'DiskRecoveryPRO_Setup.exe'&&latest.shaUrl===base+'DiskRecoveryPRO_Setup.sha256.txt';
  for(const link of document.querySelectorAll('[data-verified-sha256]')){
    link.hidden=!valid;
    if(valid){link.href=latest.shaUrl;link.textContent='Pobierz sumę SHA-256 · '+tag;}
    else{link.removeAttribute('href');link.textContent='Pobierz sumę SHA-256';}
  }
  set('installerHashStatus',valid?'Suma kontrolna i instalator dotyczą wydania '+tag+'.':'Nie potwierdzono sumy dla tego samego wydania. Sprawdź oficjalną stronę wydania.');
}
function showMetrics(data,stale=false){
  const latest=data.latest;
  const valid=!!latest&&exactAsset(latest.tag,latest.url,'DiskRecoveryPRO_Setup.exe');
  const hashValid=valid&&exactAsset(latest.tag,latest.shaUrl,'DiskRecoveryPRO_Setup.sha256.txt');
  showVerifiedHash(valid?latest:null);
  set('installerDownloads',Number.isFinite(data.total)?number(data.total):'Niedostępne');
  set('latestDownloads',valid?number(latest.count)+' · '+latest.tag:'Brak potwierdzonego publicznego instalatora');
  set('downloadCounterStatus',stale?'Dane z ostatniego zapisu · wersja może nie być aktualna.':'Dane z GitHub Releases · liczba pobrań, nie liczba unikalnych instalacji.');
  for(const link of document.querySelectorAll('[data-download-installer]')){
    link.href=valid?latest.url:'https://github.com/'+REPO+'/releases/latest';
    if(valid)link.setAttribute('data-release-tag',latest.tag);else link.removeAttribute('data-release-tag');
    link.setAttribute('aria-label',valid?'Pobierz oficjalny instalator Disk Recovery PRO '+latest.tag:'Otwórz oficjalną stronę najnowszego wydania Disk Recovery PRO');
  }
  for(const link of document.querySelectorAll('[data-download-sha256]')){
    link.hidden=!hashValid;
    if(hashValid){link.href=latest.shaUrl;link.setAttribute('data-release-tag',latest.tag);link.setAttribute('aria-label','Sprawdź SHA-256 instalatora Disk Recovery PRO '+latest.tag);}
    else{link.removeAttribute('href');link.removeAttribute('data-release-tag');link.removeAttribute('aria-label');}
  }
}
function loadCached(){
  try{const cached=JSON.parse(localStorage.getItem(CACHE_KEY)||'null');if(cached&&Number.isFinite(cached.savedAt)&&cached.savedAt>0&&Date.now()>=cached.savedAt&&Date.now()-cached.savedAt<7*24*60*60*1000&&Number.isSafeInteger(cached.total)&&cached.total>=0&&Object.prototype.hasOwnProperty.call(cached,'latest')){showMetrics(cached,Date.now()-cached.savedAt>=CACHE_TTL);return cached;} }catch(_){}
  return null;
}
async function fetchReleases(){
  const all=[];
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),12000);
  try{for(let page=1;page<=10;page++){
    const response=await fetch('https://api.github.com/repos/'+REPO+'/releases?per_page=100&page='+page,{
      headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},
      cache:'default',signal:controller.signal,credentials:'omit',redirect:'error'
    });
    if(!response.ok)throw new Error('GitHub HTTP '+response.status);
    const rows=await response.json();if(!Array.isArray(rows))throw new Error('Nieprawidłowa odpowiedź GitHub API');
    all.push(...rows);if(rows.length<100)break;
  }
  return all;
  }finally{clearTimeout(timer);}
}
async function loadDownloads(){
  const old=loadCached();
  if(old&&Date.now()-old.savedAt<CACHE_TTL)return;
  try{
    const releases=await fetchReleases();
    const stable=releases.filter(r=>!r.draft&&!r.prerelease&&stableTag(r.tag_name)&&installerAsset(r));
    stable.sort((a,b)=>compareTags(b.tag_name,a.tag_name));
    let total=0;
    for(const release of stable){const asset=installerAsset(release);total+=Math.max(0,Number(asset.download_count)||0);}
    const latestRelease=stable[0]||null;const latestAsset=latestRelease?installerAsset(latestRelease):null;const latestHash=latestRelease?installerHashAsset(latestRelease):null;
    const data={total,latest:latestRelease&&latestAsset?{tag:latestRelease.tag_name,count:Math.max(0,Number(latestAsset.download_count)||0),url:latestAsset.browser_download_url,shaUrl:latestHash?latestHash.browser_download_url:''}:null,savedAt:Date.now()};
    showMetrics(data,false);try{localStorage.setItem(CACHE_KEY,JSON.stringify(data));}catch(_){}
  }catch(_){
    if(old){showMetrics(old,true);return;}
    showMetrics({total:null,latest:null});
    set('installerDownloads','Niedostępne');set('latestDownloads','Statystyka chwilowo niedostępna');
    set('downloadCounterStatus','Nie udało się pobrać danych z GitHub Releases. Spróbuj ponownie później.');
  }
}
function renderReview(review){
  const article=document.createElement('article');article.className='review-item';
  const heading=document.createElement('div');heading.className='review-heading';
  const name=document.createElement('strong');name.textContent=String(review.nickname||'Użytkownik').slice(0,40);
  const rating=document.createElement('span');const n=Math.min(5,Math.max(1,Number(review.rating)||1));rating.textContent='★'.repeat(n)+'☆'.repeat(5-n);rating.setAttribute('aria-label','Ocena '+n+' na 5');
  heading.append(name,rating);const body=document.createElement('p');body.textContent=String(review.text||'').slice(0,1000);
  const date=document.createElement('small');date.textContent=review.createdUtc?new Date(review.createdUtc).toLocaleDateString('pl-PL'):'';
  article.append(heading,body,date);return article;
}
function reviewFallback(summary,message){
  set('reviewSummary',summary);set('reviewStatus',message);
  const submit=byId('reviewSubmit');if(submit)submit.disabled=true;
  const list=byId('appReviewList');if(list)list.replaceChildren();
  const fallback=byId('reviewFallback');if(fallback)fallback.hidden=false;
  return false;
}
async function loadReviews(api,state,quiet=false){
  const list=byId('appReviewList');if(!list)return;
  const submit=byId('reviewSubmit');
  if(!api)return reviewFallback('Ocena niedostępna',state==='not-enabled'?'Publikacja opinii nie została jeszcze włączona przez administratora.':state==='not-ready'?'Serwer opinii nie jest jeszcze gotowy.':'Nie udało się potwierdzić konfiguracji lub połączenia z serwerem opinii. Możesz napisać e-mail lub ponowić próbę.');
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),8000);
  try{
    const response=await fetch(api+'/api/app-reviews?appId=disk-recovery-pro',{headers:{Accept:'application/json'},cache:'no-store',signal:controller.signal,credentials:'omit',redirect:'error'});
    if(!response.ok)throw new Error('HTTP '+response.status);const result=await response.json();
    if(!result||!Number.isInteger(result.count)||result.count<0||!Array.isArray(result.reviews)||typeof result.average!=='number'||!Number.isFinite(result.average)||result.average<0||result.average>5||(result.count>0&&result.average<1))throw new Error('Nieprawidłowa odpowiedź');
    const average=Number(result.average)||0;const filled=Math.max(0,Math.min(5,Math.round(average)));const stars='★'.repeat(filled)+'☆'.repeat(5-filled);
    set('reviewSummary',result.count?(stars+' '+average.toFixed(2).replace('.',',')+'/5 · '+number(result.count)+(result.count===1?' zatwierdzona opinia':' zatwierdzonych opinii')):'Brak zatwierdzonych opinii');
    list.replaceChildren();for(const review of (result.reviews||[]).slice(0,30))list.append(renderReview(review));
    if(!list.childElementCount){const empty=document.createElement('p');empty.className='note';empty.textContent='Nie ma jeszcze zatwierdzonych opinii. Możesz dodać pierwszą ocenę.';list.append(empty);}
    if(!quiet)set('reviewStatus','Opinie 4–5 bez wykrytych naruszeń mogą być publikowane automatycznie. Oceny 1–3 i treści wymagające sprawdzenia czekają na moderatora.');if(submit)submit.disabled=false;
    const fallback=byId('reviewFallback');if(fallback)fallback.hidden=true;return true;
  }catch(_){return reviewFallback('Opinie chwilowo niedostępne.','Serwer opinii nie odpowiedział prawidłowo. Możesz napisać e-mail lub ponowić próbę.');}
  finally{clearTimeout(timer);}
}
function initStarPicker(){
  const group=byId('reviewRatingStars');const hidden=byId('reviewRating');const valueLabel=byId('reviewRatingValue');
  if(!group||!hidden)return {reset:()=>{}};
  const buttons=Array.from(group.querySelectorAll('button[data-rating]'));
  let selected=Math.max(1,Math.min(5,Number(hidden.value)||5));
  function update(next,focus=false){
    selected=Math.max(1,Math.min(5,Number(next)||5));hidden.value=String(selected);
    for(const button of buttons){const score=Number(button.dataset.rating)||0;const active=score<=selected;button.textContent=active?'★':'☆';button.classList.toggle('selected',active);button.setAttribute('aria-checked',String(score===selected));button.setAttribute('aria-label',score===1?'1 gwiazdka':score<5?score+' gwiazdki':'5 gwiazdek');button.tabIndex=score===selected?0:-1;}
    if(valueLabel)valueLabel.textContent='Wybrano '+selected+' z 5 gwiazdek';
    if(focus){const target=buttons.find(x=>Number(x.dataset.rating)===selected);if(target)target.focus();}
  }
  for(const button of buttons){
    button.addEventListener('click',()=>update(Number(button.dataset.rating)));
    button.addEventListener('keydown',event=>{
      let next=selected;
      if(event.key==='ArrowRight'||event.key==='ArrowUp')next=Math.min(5,selected+1);
      else if(event.key==='ArrowLeft'||event.key==='ArrowDown')next=Math.max(1,selected-1);
      else if(event.key==='Home')next=1;else if(event.key==='End')next=5;else return;
      event.preventDefault();update(next,true);
    });
  }
  update(selected);return {reset:()=>update(5)};
}

// FIX745: local checksum comparison. No network request or file upload.
function parseLocalExpectedSha(value){
  const match=String(value||'').trim().match(/^([a-fA-F0-9]{64})$/);
  return match?match[1].toLowerCase():null;
}
async function checkLocalInstaller(file,expected,subtle){
  const wanted=parseLocalExpectedSha(expected);
  if(!wanted)throw new Error('Wklej dokładnie 64 znaki SHA-256 z właściwego wydania.');
  if(!file||!Number.isSafeInteger(file.size)||file.size<=0)throw new Error('Wybierz niepusty plik.');
  if(file.size>256*1024*1024)throw new Error('Limit przeglądarki: 256 MiB. Użyj PowerShell.');
  if(!subtle||typeof subtle.digest!=='function')throw new Error('Brak Web Crypto. Użyj PowerShell.');
  const buffer=await file.arrayBuffer();
  if(buffer.byteLength!==file.size)throw new Error('Niepełny odczyt pliku.');
  const actual=Array.from(new Uint8Array(await subtle.digest('SHA-256',buffer)),b=>b.toString(16).padStart(2,'0')).join('');
  return {actual,match:actual===wanted};
}
// FIX746: import exactly one publisher checksum record. No remote request.
function parseInstallerChecksumRecord(value){
  const text=String(value??'').replace(/^\uFEFF/,'');
  const match=text.match(/^([a-fA-F0-9]{64}) (?: |\*)DiskRecoveryPRO_Setup\.exe(?:\r?\n)?$/);
  return match&&match[0]===text?match[1].toLowerCase():null;
}
async function readInstallerChecksumFile(file){
  if(!file||!Number.isSafeInteger(file.size)||file.size<=0||file.size>4096)
    throw new Error('Wybierz niepusty plik sumy do 4 KiB.');
  const bytes=await file.arrayBuffer();
  if(bytes.byteLength!==file.size)throw new Error('Niepełny odczyt pliku sumy.');
  const sha=parseInstallerChecksumRecord(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  if(!sha)throw new Error('Plik musi zawierać jedną sumę SHA-256 dla DiskRecoveryPRO_Setup.exe.');
  return sha;
}
// FIX747: local plain-text evidence of the comparison, not a proof of authenticity.
function formatLocalShaReport(fileName,size,expected,actual,checkedAt){
  const wanted=parseLocalExpectedSha(expected),computed=parseLocalExpectedSha(actual);
  if(!wanted||!computed||!Number.isSafeInteger(size)||size<=0||size>256*1024*1024)
    throw new Error('Nieprawidłowe dane raportu.');
  const time=new Date(checkedAt);
  if(!Number.isFinite(time.getTime()))throw new Error('Nieprawidłowa data raportu.');
  const base=String(fileName||'').split(/[\\/]/).pop()||'';
  const safeName=Array.from(base.replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069]/g,'_').trim()).slice(0,240).join('')||'(bez nazwy)';
  return [
    'DISK RECOVERY PRO — RAPORT LOKALNEJ WERYFIKACJI SHA-256',
    'Data UTC: '+time.toISOString(),
    'Plik: '+safeName,
    'Rozmiar (bajty): '+size,
    'Oczekiwana suma SHA-256: '+wanted,
    'Obliczona suma SHA-256: '+computed,
    'Wynik: '+(wanted===computed?'ZGODNA Z PODANĄ SUMĄ':'NIEZGODNA — NIE URUCHAMIAJ PLIKU'),
    'Raport porównuje wartości. Nie potwierdza samodzielnie autentyczności źródła, podpisu cyfrowego ani bezpieczeństwa pliku.',
    'Plik i raport przetwarzane lokalnie; nie zostały przesłane przez ten panel.',
    ''
  ].join('\r\n');
}
function downloadLocalShaReport(report){
  const blob=new Blob(['\uFEFF',report],{type:'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  let link;
  try{
    link=document.createElement('a');
    link.href=url;link.download='DiskRecoveryPRO_Raport_SHA256.txt';
    document.body.appendChild(link);link.click();
  }finally{
    try{if(link)link.remove();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }
}
function initLocalInstallerCheck(){
  const form=byId('localShaForm'),file=byId('localShaFile'),expected=byId('localShaExpected'),button=byId('localShaButton'),result=byId('localShaResult');
  if(!form||!file||!expected||!button||!result)return;
  const checksum=byId('localShaChecksumFile'),importStatus=byId('localShaImportStatus');
  const reportButton=byId('localShaReportButton'),reportStatus=byId('localShaReportStatus');
  let revision=0,busy=false,importRevision=0,importBusy=false,report='';
  function refreshButton(){button.disabled=busy||importBusy;}
  function clearReport(){
    report='';if(reportButton)reportButton.disabled=true;if(reportStatus)reportStatus.textContent='';
  }
  function reset(){revision++;clearReport();result.textContent='Wybierz plik i sumę z tego samego wydania.';}
  clearReport();
  if(reportButton)reportButton.addEventListener('click',()=>{
    if(!report||busy||importBusy)return;
    try{downloadLocalShaReport(report);if(reportStatus)reportStatus.textContent='Przekazano raport do pobrania przez przeglądarkę.';}
    catch(error){if(reportStatus)reportStatus.textContent='Nie można pobrać raportu: '+error.message;}
  });
  file.addEventListener('change',reset);
  expected.addEventListener('input',()=>{
    importRevision++;importBusy=false;refreshButton();reset();
    if(checksum)checksum.value='';
    if(importStatus)importStatus.textContent='Suma wprowadzona ręcznie.';
  });
  if(checksum&&importStatus)checksum.addEventListener('change',async()=>{
    const chosen=checksum.files[0],run=++importRevision;
    expected.value='';reset();importBusy=!!chosen;refreshButton();
    if(!chosen){importStatus.textContent='Nie wybrano pliku sumy.';return;}
    importStatus.textContent='Odczytuję plik sumy lokalnie…';
    try{
      const sha=await readInstallerChecksumFile(chosen);
      if(run!==importRevision)return;
      expected.value=sha;reset();
      importStatus.textContent='Wczytano sumę instalatora. Upewnij się, że plik TXT pochodzi z tego samego oficjalnego wydania.';
    }catch(error){
      if(run===importRevision)importStatus.textContent='Odrzucono plik sumy: '+error.message;
    }finally{
      if(run===importRevision){importBusy=false;refreshButton();checksum.value='';}
    }
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(busy||importBusy)return;
    const run=++revision;busy=true;clearReport();refreshButton();
    const selectedFile=file.files[0],expectedSnapshot=expected.value;
    result.textContent='Obliczam SHA-256 lokalnie…';
    try{
      const data=await checkLocalInstaller(selectedFile,expectedSnapshot,globalThis.crypto?.subtle);
      if(run===revision){
        report=formatLocalShaReport(selectedFile.name,selectedFile.size,expectedSnapshot,data.actual,new Date());
        result.textContent=(data.match?'ZGODNA suma z podaną wartością.':'NIEZGODNA suma – nie uruchamiaj pliku.')+' SHA-256: '+data.actual;
        if(reportButton)reportButton.disabled=false;
      }
    }catch(error){if(run===revision){clearReport();result.textContent='Nie można sprawdzić: '+error.message;}}
    finally{busy=false;refreshButton();}
  });
}

async function init(){
  initLocalInstallerCheck();
  const starPicker=initStarPicker();
  loadDownloads();
  let api='', refreshing=false, submitting=false;
  const retry=byId('reviewRetry'), submit=byId('reviewSubmit');
  async function connect(reload=false){
    if(refreshing||submitting)return;
    refreshing=true;api='';if(retry)retry.disabled=true;if(submit)submit.disabled=true;
    set('reviewStatus','Sprawdzam połączenie z serwerem opinii…');
    try{
      const live=await (reload&&window.DRPRefreshServiceConfig?window.DRPRefreshServiceConfig():(window.DRPServiceConfig||Promise.resolve({})));
      const candidate=String(live.reviewsApiUrl||'').trim().replace(/\/+$/,'');
      const verified=/^https:\/\//i.test(candidate)?candidate:'';
      if(await loadReviews(verified,live.reviewsState))api=verified;
    }catch(_){reviewFallback('Ocena niedostępna','Nie udało się sprawdzić usługi opinii. Ponów próbę.');}
    finally{refreshing=false;if(retry)retry.disabled=false;}
  }
  if(retry)retry.addEventListener('click',()=>connect(true));
  await connect();
  // Reconnect automatically while a visible page is waiting for its service.
  setInterval(async()=>{
    if(document.hidden||refreshing||submitting)return;
    if(!api){await connect(true);return;}
    refreshing=true;
    try{if(!await loadReviews(api,'ready',true))api='';}
    finally{refreshing=false;}
  },15000);
  const form=byId('appReviewForm');if(form){form.dataset.openedAt=String(Date.now());form.addEventListener('submit',async event=>{
    event.preventDefault();if(refreshing||submitting)return;if(!api){set('reviewStatus','Publiczny serwer opinii nie jest skonfigurowany.');return;}
    const nickname=String(byId('reviewNickname')?.value||'').trim();const rating=Number(byId('reviewRating')?.value||5);const text=String(byId('reviewText')?.value||'').trim();
    const website=String(byId('reviewWebsite')?.value||'').trim();const consent=!!byId('reviewConsent')?.checked;
    if(website){set('reviewStatus','Dziękujemy za wiadomość.');return;}
    if(Date.now()-Number(form.dataset.openedAt||Date.now())<3000){set('reviewStatus','Odczekaj chwilę i sprawdź treść opinii przed wysłaniem.');return;}
    if(text.length<20||text.length>1000){set('reviewStatus','Opinia musi mieć od 20 do 1000 znaków.');return;}
    if(!consent){set('reviewStatus','Zaznacz zgodę na publikację nazwy wyświetlanej i treści po zatwierdzeniu.');return;}
    const button=byId('reviewSubmit');submitting=true;if(retry)retry.disabled=true;if(button)button.disabled=true;set('reviewStatus','Wysyłam opinię do moderacji…');
    try{
      const response=await fetch(api+'/api/app-reviews',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({appId:'disk-recovery-pro',nickname,rating,text,publicConsent:consent,website})});
      const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||data.detail||('HTTP '+response.status));
      form.reset();starPicker.reset();form.dataset.openedAt=String(Date.now());if(data.status==='approved'&&!await loadReviews(api,'ready',true))api='';set('reviewStatus',data.status==='approved'?'Dziękujemy. Opinia została opublikowana.':'Dziękujemy. Opinia została przyjęta i oczekuje na moderację.');
    }catch(error){set('reviewStatus','Nie udało się wysłać opinii: '+error.message);}
    finally{submitting=false;if(retry)retry.disabled=false;if(button)button.disabled=!api;}
  });}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
