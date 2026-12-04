(() => {
"use strict";
const E=window.WeddingEngine;
const config=window.WEDDING_CONFIG||{};
const regions=["강남·서초","여의도·영등포","종로·중구","성수·송파·잠실","수원·경기남부","분당·판교"];
const rounds=[
  {name:"조명 & 무드",prompt:"두 홀 중 어떤 분위기가 더 끌려요?",choices:[
    ["dark","어두운 홀","객석은 어둡고 스포트라이트가 두 사람에게 모여요. 명암이 뚜렷해요.","어두운홀","🌙"],
    ["bright","밝은 홀","큰 창이나 고른 조명 덕분에 두 사람과 객석이 함께 환하게 보여요.","밝은홀","☀️"]]},
  {name:"식사",prompt:"어떤 식사가 더 좋아요?",choices:[
    ["buffet","뷔페 · 다양하고 든든하게","하객이 각자 좋아하는 음식을 골라 즐기는 식사","뷔페","🍽️"],
    ["course","코스 요리 · 여유 있게","자리에서 한 접시씩 받는 깔끔한 다이닝","코스요리","🥂"]]},
  {name:"예식 형태",prompt:"식사 시간은 어떻게 나누면 좋을까요?",choices:[
    ["separate","분리예식","예식이 끝나면 별도 연회장에서 식사","분리예식","🚪"],
    ["simultaneous","동시예식","한 공간에서 식사와 예식을 함께","동시예식","🕯️"]]},
  {name:"홀 분위기",prompt:"어떤 공간을 오래 기억하고 싶어요?",choices:[
    ["grand","웅장한 볼룸","높은 천장과 샹들리에가 만드는 존재감","웅장한볼룸","✨"],
    ["garden_house_modern","하우스 · 가든 · 모던","자연스럽고 가까운 분위기의 공간","하우스웨딩","🌿"]]},
  {name:"버진로드",prompt:"어떤 버진로드를 걷고 싶어요?",choices:[
    ["long_raised","길고 높은 입장 통로","단상까지 이어지는 높은 길을 걸으며 시선을 한몸에 받아요.","롱버진로드","✨"],
    ["low_close","하객 옆을 지나는 낮은 통로","좌석과 높이가 비슷해서 하객의 표정이 가까이 보여요.","가까운버진로드","🤍"]]},
  {name:"꽃장식",prompt:"꽃은 어느 쪽이 더 좋아요?",choices:[
    ["lush_fresh","풍성한 생화","입구부터 단상까지 꽃으로 가득한 공간","풍성한생화","💐"],
    ["minimal_modern","절제된 플라워","색과 양은 줄이고 공간이 돋보이게","절제된꽃장식","🌷"]]},
  {name:"동선 vs 뷰",prompt:"딱 하나 먼저 챙긴다면?",choices:[
    ["access","편한 동선","역과 가깝고 주차하기 쉬운 편안한 방문","교통과주차","🚇"],
    ["view_design","뷰와 인테리어","조금 멀어도 창밖 전망과 공간의 인상이 우선","뷰와인테리어","🌆"]]},
  {name:"핵심 가치",prompt:"하객에게 어떤 결혼식으로 기억되길 바라요?",choices:[
    ["food_value","밥 맛있고 실속 있는 날","맛과 가격, 하객 만족을 먼저 챙기는 선택","밥과실속","🍴"],
    ["photogenic","사진이 오래 남는 날","우리다운 공간과 인생 사진을 먼저 챙기는 선택","사진과공간","📸"]]}
];
const byId=(id)=>document.getElementById(id);
const app=byId("app"),dialog=byId("dialog");
const escape=(s)=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=new Intl.NumberFormat("ko-KR");
const blank=()=>({regions:[],guests:null,budget:null,budgetFloor:null,singleOnly:false,interval:null,answers:[]});
let state=blank(),partner=null,venues=[],view="filters",round=0,showExcluded=false,showReady=false,simGuests=null,
 activeVenue=null,sharedReadOnly=false,dialogMode="",returnFocus=null,toastTimer=0,hashHandled="";
const engineValid=(s)=>s&&Array.isArray(s.answers)&&s.answers.length<=8;
const rangeId=(s)=>[s.budget??"",s.budgetFloor??""].join(":");
const choicesToSegments=(answer,i)=>rounds[i]?.choices.find(v=>v[0]===answer);
const money=(n)=>Number.isFinite(n)?(n%10000===0?fmt.format(n/10000)+"만 원":fmt.format(n)+"원"):null;
function rangeMoney(r) {
 if(!r) return "확인 필요";
 const a=money(r.min),b=money(r.max);
 if(a&&b) return r.min===r.max?a:a+" ~ "+b;
 return a?a+"부터":b?b+" 이하":"확인 필요";
}
function permittedURL(value,hostCheck) {
 try {const u=new URL(value);return u.protocol==="https:"&&!u.username&&!u.password&&(!hostCheck||hostCheck(u))?u.href:null;}
 catch {return null;}
}
function candidateUrl(venue) {
 const primary=(venue.sources||[]).find(x=>x.type==="official_venue");
 return permittedURL(primary?.url);
}
function parseNumber(v,from=1,to=2000) {
 if(!/^\d+$/.test(String(v).trim())) return null;
 const x=Number(v);
 return Number.isSafeInteger(x)&&x>=from&&x<=to?x:null;
}
function toast(text){const t=byId("toast");t.textContent=text;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.textContent="",3400);}
function save(){
 try {sessionStorage.setItem("wedding-tournament-v1",JSON.stringify({token:E.encode(state),view,round}));} catch {}
}
function loadSaved(){
 try {
  const saved=JSON.parse(sessionStorage.getItem("wedding-tournament-v1")||"null");
  const s=saved&&E.decode(saved.token);
  if(engineValid(s)){
   state=s;view=["filters","quiz","results"].includes(saved.view)?saved.view:"filters";
   round=Number.isInteger(saved.round)?Math.min(7,Math.max(0,saved.round)):0;
  }
 } catch {}
}
function safeDecode(token){
 try{const result=token&&E.decode(token);return engineValid(result)?result:null;}catch{return null;}
}
function applyHash(){
 const h=location.hash.slice(1);if(!h||h===hashHandled||h==="main-content")return;
 hashHandled=h;
 const p=new URLSearchParams(h);
 if(p.has("pair")){
   const a=safeDecode(p.get("pair")),b=safeDecode(p.get("with"));
   if(!a||a.answers.length!==8||(p.has("with")&&(!b||b.answers.length!==8))){toast("비교 링크를 읽을 수 없어요. 새 링크를 받아 주세요.");return;}
   partner=a;
   if(b){state=b;view="results";sharedReadOnly=true;}
   else if(state.answers.length===8){view="results";sharedReadOnly=false;}
   else {view="filters";sharedReadOnly=false;}
 }else if(p.has("result")){
   const a=safeDecode(p.get("result"));
   if(!a||a.answers.length!==8){toast("결과 링크를 읽을 수 없어요. 새 링크를 받아 주세요.");return;}
   state=a;partner=null;view="results";sharedReadOnly=true;
 }
}
function clearHash(){if(location.hash)try{history.replaceState(null,"",location.pathname+location.search);}catch{}hashHandled="";}
function reset(keepPartner=false){
 state=blank();round=0;view="filters";simGuests=null;activeVenue=null;showExcluded=false;showReady=false;sharedReadOnly=false;
 if(!keepPartner){partner=null;clearHash();}
 render(true);
}
function chip(action,value,label,on){
 return '<button type="button" class="chip" data-action="'+action+'" data-value="'+escape(value)+'" aria-pressed="'+Boolean(on)+'">'+escape(label)+'</button>';
}
function field(label,markup,sub=""){
 return '<fieldset class="panel" aria-label="'+escape(label)+'"><div class="group-label">'+escape(label)+'</div>'+markup+(sub?'<p class="group-sub">'+escape(sub)+'</p>':'')+'</fieldset>';
}
function renderFilters(){
 const guests=[[150,"150명 이하"],[225,"200–250명"],[325,"300–350명"],[400,"400명 이상"]];
 const bands=[["15000000:","1,500만 원 이하"],["25000000:15000000","1,500–2,500만 원"],["40000000:25000000","2,500–4,000만 원"],[":40000000","4,000만 원 이상"]];
 const btns=(content)=>'<div class="chip-row">'+content+'</div>';
 const regionChoices=btns(chip("region","","상관없음",!state.regions.length)+regions.map(x=>chip("region",x,x,state.regions.includes(x))).join(""));
 const guestChoices=btns(guests.map(([n,x])=>chip("guests",n,x,state.guests===n)).join(""))+
 '<label class="inline-label">정확한 인원 <input id="guest-direct" type="number" inputmode="numeric" min="1" max="2000" placeholder="직접 입력" value="'+(state.guests??"")+'" aria-label="예상 보증인원 직접 입력"> 명</label>';
 const budgetChoices=btns(chip("budget",":","상관없음",rangeId(state)===":")+bands.map(([n,x])=>chip("budget",n,x,rangeId(state)===n)).join(""));
 const ops='<div class="group-label">단독홀</div>'+btns(chip("single","no","복수홀 무방",!state.singleOnly)+chip("single","yes","단독홀 필수",state.singleOnly))+
 '<div class="divide"></div><div class="group-label">최소 예식 간격</div>'+btns(chip("interval","","상관없음",!state.interval)+chip("interval","60","60분 이상",state.interval===60)+chip("interval","90","90분 이상",state.interval===90));
 return '<section class="flow-in filter-flow"><div class="hero"><p class="eyebrow">STEP 1 OF 3 · 현실 조건</p><h1 class="page-title" tabindex="-1">우리다운 결혼식이<br>시작되는 곳.</h1><p class="intro">지역·인원·예산부터 가볍게 골라요. 아직 정하지 않은 건 건너뛰어도 괜찮아요.</p></div>'+
 (partner?'<div class="notice">짝꿍의 결과가 도착했어요. 내 취향 8개를 고르면 어디서 겹치는지 볼 수 있어요.</div>':'')+
 '<div class="stack">'+field("희망 지역 · 복수 선택",regionChoices)+field("예상 보증인원",guestChoices,"구간은 대표값으로 계산해요. 정확한 인원은 직접 입력할 수 있어요.")+
 field("총 식장 예산",budgetChoices,"식대·대관·꽃과 공개된 필수 연출 기준. 음주류·세금은 조건에 따라 달라요.")+field("홀 운영과 예식 간격",ops)+'</div>'+
 '<div class="bar"><button class="primary wide" data-action="start" type="button">취향 토너먼트 시작하기 (8라운드) →</button>'+
 '<button type="button" class="quiet wide" data-action="skip-filters">조건 없이 시작</button></div></section>';
}
const selectionGuides=[
 [
  "이목구비를 또렷하게 살리거나 드레스 실루엣이 돋보이는, 영화 같은 사진을 원할 때.",
  "얼굴이 화사하게 보이고 사랑스럽고 부드러운 분위기의 사진을 원할 때."
 ],
 [
  "어른과 아이가 섞여 있어 메뉴 선택지가 중요한 경우. 인기 메뉴 앞 대기 줄도 확인해 보세요.",
  "하객이 자리에서 편하게 식사하는 게 중요할 때. 코스 진행 시간과 대체 메뉴도 체크해 보세요."
 ],
 [
  "입장과 축사에 시선이 집중됐으면 할 때. 식장과 식사 장소 사이 이동은 확인해 보세요.",
  "하객이 자리를 옮기지 않았으면 할 때. 식사하는 소리가 예식에 어떻게 들리는지도 체크해 보세요."
 ],
 [
  "넓은 공간과 높은 천장이 담긴 웅장한 전체 사진을 좋아할 때.",
  "집에 초대한 듯 친밀한 느낌을 원할 때. 야외라면 비 오는 날 대안도 확인해 보세요."
 ],
 [
  "입장 장면 자체가 하이라이트였으면 할 때. 긴 드레스로 걸어보기 좋은지도 체크해 보세요.",
  "하객 얼굴을 보며 가까이 축하받고 싶을 때. 뒷자리 시야도 확인해 보세요."
 ],
 [
  "장식이 사진 속에서 크게 존재감을 냈으면 할 때. 기본 견적에 포함된 범위도 보세요.",
  "꽃보다 공간의 선이나 드레스에 눈길이 가기를 원할 때."
 ],
 [
  "부모님 지인이나 타지 하객이 많다면, 역에서 걷는 길이나 주차 대기부터 확인해 보세요.",
  "공간 자체가 기억에 남았으면 할 때. 이동이 길다면 셔틀이나 택시 접근성도 보세요."
 ],
 [
  "하객 만족이 1순위라면, 후기뿐 아니라 같은 메뉴로 시식 가능한지도 확인해 보세요.",
  "사진이 1순위라면 홍보 사진보다 비슷한 시간대의 실제 예식 사진을 비교해 보세요."
 ]
];
function renderQuiz(){
 const q=rounds[round];
 const options=q.choices.map(([v,title,desc,tag,emoji],i)=>'<button class="option'+(i?' light':'')+'" type="button" data-action="answer" data-value="'+v+'" aria-pressed="'+(state.answers[round]===v)+'">'+
 '<span class="option-label">OPTION '+(i?"B":"A")+'</span><span class="option-emoji" aria-hidden="true">'+emoji+'</span>'+
 (round===0?'<span class="light-example '+(i?'daylight':'spotlight')+'" role="img" aria-label="'+(i?'채광이 홀과 하객 전체에 드는 밝은 웨딩홀 예시':'어두운 객석 가운데 두 사람에게만 조명이 모이는 웨딩홀 예시')+'"></span>':'')+'<span class="option-copy"><strong>'+escape(title)+'</strong><span>'+escape(desc)+'</span><span class="choice-guide"><b>이럴 때 추천</b> '+escape(selectionGuides[round][i])+'</span></span></button>');
 return '<section class="flow-in"><div class="hero"><div class="quiz-top"><p class="eyebrow">ROUND '+(round+1)+' / 8 · '+escape(q.name)+'</p><span class="count">취향 토너먼트</span></div>'+
 '<div class="progress" role="progressbar" aria-label="토너먼트 진행" aria-valuenow="'+(round+1)+'" aria-valuemin="0" aria-valuemax="8"><i style="width:'+((round+1)/8*100)+'%"></i></div>'+
 '<h1 class="page-title" tabindex="-1">'+escape(q.prompt)+'</h1><p class="intro">더 끌리는 카드 한 장을 골라주세요.</p></div>'+
 (round===0?'<p class="quiz-example-note">AI 예시 사진이에요. 같은 인물이어도 조명과 촬영 각도에 따라 느낌이 달라져요.</p>':'')+
 '<div class="duel">'+options.join('<span class="vs" aria-hidden="true">VS</span>')+ '</div>'+(round===0?'<p class="lighting-tip"><b>투어 팁</b> 내 예식과 비슷한 시간대의 실제 사진을 보고, 얼굴과 드레스가 어떻게 담기는지 확인해 보세요.</p>':'')+'<div class="skip-row"><button type="button" class="quiet skip-choice" data-action="skip-round">상관없어요 · 건너뛰기</button></div><div class="quiz-links"><button type="button" class="quiet" data-action="previous">← '+(round?"이전 라운드":"조건 다시 보기")+'</button>'+
 '<span class="quiet" aria-hidden="true">'+(round+1)+' / 8</span></div></section>';
}
function summary(s){
 const picked=s.answers.filter(Boolean).length;
 const title=(s.answers[0]==="dark"?"드라마틱 어두운 홀파":s.answers[0]==="bright"?"화사한 채광 홀파":picked?"내가 고른 웨딩 취향":"조건으로 찾은 웨딩홀")+(s.singleOnly?" · 단독홀":"");
 const tags=s.answers.map((a,i)=>choicesToSegments(a,i)?.[3]).filter(Boolean);
 if(s.singleOnly)tags.push("단독홀");
 if(s.guests)tags.push(fmt.format(s.guests)+"명");
 return {title,tags};
}
const term={dark:"어두운 홀",bright:"밝은 홀",both:"두 유형",buffet:"뷔페",course:"코스",separate:"분리예식",simultaneous:"동시예식"};
function chosenQuote(v,estimate){
 return estimate?.quote||(v.priceObservations||[]).find(x=>x.mealPriceRange||x.rentalFeeRange)||null;
}
function facts(v,q){
 const station=v.stationInfo?.name?(v.stationInfo.name+(Number.isInteger(v.stationInfo.walkMinutes)?" 도보 "+v.stationInfo.walkMinutes+"분":"")):null;
 const parking=v.parkingInfo?.spaces?fmt.format(v.parkingInfo.spaces)+"대 (표기)":v.parkingInfo?.notes;
 const range=v.intervalMinutes?v.intervalMinutes+"분":null;
 const fees=(value,included)=>included?"대관료에 포함":value?rangeMoney(value):null;
 return [["조명·식사", [term[v.darkOrBright],term[v.mealType]].filter(Boolean).join(" · ")],
 ["예식 형태·간격",[term[v.ceremonyType],range].filter(Boolean).join(" · ")],
 ["홀 운영",v.hallOperation==="single"?"단독홀":v.hallOperation==="multiple"?"복수홀":null],
 ["식대 (1인)",q?.mealPriceRange?rangeMoney(q.mealPriceRange):null],
 ["대관료",q?.rentalFeeRange?rangeMoney(q.rentalFeeRange):null],
 ["꽃 / 연출", [fees(q?.flowerFeeRange,q?.flowerIncludedInRental),fees(q?.productionFeeRange,q?.productionIncludedInRental)].map(x=>x||"미확인").join(" / ")],
 ["보증인원",(q?.minGuarantee||v.minGuarantee)?fmt.format(q?.minGuarantee||v.minGuarantee)+"명부터 (표기)":null],
 ["예식 착석",v.seatedCapacity?fmt.format(v.seatedCapacity)+"석 (표기)":null],
 ["역·주차",[station,parking].filter(Boolean).join(" · ")]];
}
const mediaData=window.WED_EVER_MEDIA||{};
function venueMedia(v){
 const {location,photo}=mediaData[v.id]||{};
 const source=photo&&permittedURL(photo.source), image=photo&&permittedURL(photo.image), address=location?.[2]||v.address||v.areaDetail;
 const mapUrl="https://map.naver.com/p/search/"+encodeURIComponent(v.name);
 const middle=location?.slice(0,2);
 const coords=middle?.length===2&&middle.every(Number.isFinite)?middle:null;
 const photoBody=image?'<figure class="hall-photo"><img src="'+escape(image)+'" referrerpolicy="no-referrer" alt="'+escape(v.name+' '+(photo.label||v.hallName))+'" loading="lazy" decoding="async"><p class="photo-fallback" hidden>사진을 불러오지 못했어요.</p><figcaption>'+escape(photo.label||"실제 홀 사진")+(source?' · <a href="'+escape(source)+'" rel="noreferrer">'+escape(photo.credit||"사진 출처")+'</a>':'')+'</figcaption></figure>':'';
 const mapDetails=coords?'<details class="inline-map" data-map-coords="'+escape(coords.join(","))+'" data-map-name="'+escape(v.name)+'"><summary><span aria-hidden="true">📍 </span> 지도 펼치기</summary><div class="location-frame"></div><p class="map-credit"><a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · <a href="'+escape(mapUrl)+'" rel="noreferrer">네이버 지도에서 보기</a></p></details>':'';
 return photoBody+'<div class="venue-location">'+(address?'<address>'+escape(address)+'</address>':'')+mapDetails+'</div>';
}
app.addEventListener("error",(event)=>{
 const img=event.target;if(!img?.matches?.(".hall-photo img"))return;
 img.hidden=true;const fallback=img.nextElementSibling;if(fallback)fallback.hidden=false;
},true);
app.addEventListener("toggle",(event)=>{
 const details=event.target;if(!details?.matches?.(".inline-map")||!details.open)return;
 const frame=details.querySelector(".location-frame");
 if(!frame||frame.hasChildNodes())return;
 const [lat,lon]=details.dataset.mapCoords.split(",").map(Number),zoom=16,scale=2**zoom*256;
 const cx=(lon+180)/360*scale, sin=Math.sin(lat*Math.PI/180);
 const cy=(.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*scale;
 const w=Math.max(260,Math.ceil(frame.getBoundingClientRect().width)),h=195,left=cx-w/2,top=cy-h/2;
 const map=document.createElement("div");map.className="mini-map";map.setAttribute("role","img");map.setAttribute("aria-label",details.dataset.mapName+" 주변 지도");
 const pin=document.createElement("b");pin.className="map-pin";pin.textContent="📍";pin.setAttribute("aria-hidden","true");
 let pending=0,loaded=0;
 for(let x=Math.floor(left/256);x<=Math.floor((left+w)/256);x++){
  for(let y=Math.floor(top/256);y<=Math.floor((top+h)/256);y++){
   const tile=document.createElement("img");tile.className="map-tile";tile.alt="";
   tile.style.left=(x*256-left)+"px";tile.style.top=(y*256-top)+"px";
   tile.referrerPolicy="strict-origin-when-cross-origin";pending++;
   tile.onload=()=>{pending--;loaded++;tile.dataset.loaded="true";};
   tile.onerror=()=>{tile.hidden=true;pending--;if(!pending&&!loaded){pin.hidden=true;const msg=document.createElement("span");msg.className="map-error";msg.textContent="지도를 불러오지 못했어요. 위 주소를 확인해 주세요.";map.append(msg);}};
   tile.src="https://tile.openstreetmap.org/"+zoom+"/"+x+"/"+y+".png";
   map.append(tile);
  }
 }
 map.append(pin);frame.append(map);
},true);
function venueCard(row,guests,n){
 const v=row.venue,est=E.estimate(v,guests),q=chosenQuote(v,est),link=candidateUrl(v),sourceLink=permittedURL(q?.sourceUrl);
 const human={match:"조건 충족",uncertain:"확인 필요",excluded:"조건 외"};
 const shortlist=[v.region,term[v.mealType],q?.minGuarantee?"보증 "+q.minGuarantee+"명~":null,human[row.fit]].filter(Boolean).join(" · ");
 const notes=[...(row.notes||[]),...(est?.notes||[])].filter((x,i,a)=>a.indexOf(x)===i);
 return '<article class="venue-card"><div class="venue-head"><div><h3 class="venue-name">'+(n?n+". ":"")+escape(v.name)+' <span>'+escape(v.hallName)+'</span></h3>'+
 '<p class="venue-meta">'+escape(shortlist)+'</p><p class="venue-price">1인 식대 '+(q?.mealPriceRange?escape(rangeMoney(q.mealPriceRange)):"확인 필요")+'</p></div>'+
 '<div><span class="score">'+(row.score==null?"점수 없음":row.score+"%")+'</span><div class="coverage">'+(state.answers.some(Boolean)?'비교 정보 '+row.known+'/'+state.answers.filter(Boolean).length:'조건 기준')+'</div></div></div>'+
 venueMedia(v)+'<details data-venue-detail="'+escape(v.id)+'"><summary>견적 항목과 홀 정보</summary><dl class="detail-grid">'+facts(v,q).map(([k,x])=>'<dt>'+escape(k)+'</dt><dd>'+escape(x||"확인 필요")+'</dd>').join("")+'</dl>'+
 '<div class="detail-copy">'+(v.pros?.length?'<p><b>좋은 점</b> '+escape(v.pros.join(" "))+'</p>':'')+
 (v.cons?.length?'<p><b>확인할 점</b> '+escape(v.cons.join(" "))+'</p>':'')+
 (notes.length?'<p class="muted">'+escape(notes.slice(0,5).join(" · "))+'</p>':'')+
 (link?'<a href="'+escape(link)+'" referrerpolicy="no-referrer">공식 안내 ↗</a>':'')+
 (sourceLink?' · <a href="'+escape(sourceLink)+'" referrerpolicy="no-referrer">가격 출처 ↗</a>':'')+'</div></details></article>';
}
function comparePane(mine,theirs){
 const {same,different}=E.compare(mine,theirs);
 return '<div class="panel compare-block"><h2>우리 둘의 취향 비교</h2><div class="compare-counts"><span>일치 '+same.length+'개</span><span>다름 '+different.length+'개</span></div>'+
 rounds.map((r,i)=>{
  const a=choicesToSegments(mine.answers[i],i)?.[1],b=choicesToSegments(theirs.answers[i],i)?.[1];
  return '<div class="compare-row"><b>'+escape(r.name)+'</b><span>나: '+escape(a||"상관없음")+'</span><span>짝꿍: '+escape(b||"상관없음")+'</span><small>'+((a&&b)?(same.includes(i)?"같은 취향":"다른 취향"):"비교 제외")+'</small></div>';
 }).join("")+'</div>';
}
function renderResults(){
 const s=summary(state), ranked=E.rank(venues,state), guests=simGuests??state.guests??250;
 const available=ranked.filter(x=>x.fit!=="excluded"),items=showReady?available.filter(x=>x.fit==="match"):available;
 const excluded=ranked.filter(x=>x.fit==="excluded");
 const options=items.filter(row=>E.estimate(row.venue,guests));
 const selected=options.find(x=>x.venue.id===activeVenue)||options[0];
 const estimate=selected?E.estimate(selected.venue,guests):null;
 const quoted=selected?chosenQuote(selected.venue,estimate):null;
 const simPrice=estimate&&((estimate.min??null)!==null||(estimate.max??null)!==null)?rangeMoney(estimate):"확인 필요";
 const subtitle=selected?selected.venue.name+" "+selected.venue.hallName:"조건에 맞는 견적 데이터 없음";
 const notes=(estimate?.notes||[]).slice(0,3).join(" · ");
 const fitState=available.some(x=>x.fit==="match");
 const partial=estimate?.partial?"알려진 항목 소계":"예상 총 견적";
 return '<section class="flow-in"><div class="hero"><p class="eyebrow">STEP 3 OF 3 · 결과 리포트</p></div>'+
 '<div class="result-hero"><p class="eyebrow">MY WEDDING TYPE</p><h1 class="page-title" tabindex="-1">'+escape(s.title)+'</h1>'+
 '<div class="tags">'+s.tags.map(tag=>'<span class="tag">#'+escape(tag)+'</span>').join("")+'</div></div>'+
 (sharedReadOnly?'<p class="notice">공유받은 결과예요. 아래에서 내 취향으로 새로 시작할 수 있어요.</p>':'')+
 (partner?'<section aria-label="커플 취향 비교" style="margin-bottom:12px">'+comparePane(state,partner)+'</section>':'')+
 '<section class="panel sim" aria-label="예상 견적 시뮬레이터"><div class="sim-top"><div><p class="sim-label">'+partial+' · '+escape(subtitle)+'</p><strong class="price">'+escape(simPrice)+'</strong></div>'+
 '<label class="muted">가정 인원<br><input id="sim-guests" type="number" inputmode="numeric" min="1" max="2000" value="'+guests+'" aria-label="견적 시뮬레이터 인원"> 명</label></div>'+
 (options.length>1?'<label class="dialog-label">견적 식장 선택<select id="sim-venue">'+options.map(x=>'<option value="'+escape(x.venue.id)+'"'+(selected?.venue.id===x.venue.id?' selected':'')+'>'+escape(x.venue.name+" · "+x.venue.hallName)+'</option>').join("")+'</select></label>':'')+
 '<p class="price-note">'+escape((quoted?"플랫폼 표시가("+quoted.observedOn+") · 계약가 아님. ":"")+(!state.guests&&!simGuests?"기본 비교 인원은 250명이에요. ":"")+notes)+'</p></section>'+
 '<div class="section-head"><h2>조건 매칭 식장</h2><span class="count">'+items.length+'곳 · '+(state.answers.some(Boolean)?'조건과 취향순':'조건순')+'</span></div>'+
 '<p class="tie">답을 고른 질문 중 홀 정보가 확인된 것만 취향 점수에 반영해요. 건너뛴 질문은 반영하지 않아요.</p>'+
 '<div class="chip-row" style="margin-bottom:10px">'+chip("ready","no","확인 필요 포함",!showReady)+chip("ready","yes","조건 충족만",showReady)+'</div>'+
 (!fitState?'<div class="notice">현재 데이터로는 모든 필수 조건을 충족한다고 확인된 곳이 없어요. ‘확인 필요’를 보거나 조건을 조정해 보세요.</div>':'')+
 (items.length?'<div class="stack">'+items.map((x,i)=>venueCard(x,guests,i+1)).join("")+'</div>':'<div class="notice">표시할 홀 정보가 없어요.</div>')+
 (excluded.length?'<button type="button" class="quiet wide" data-action="excluded" aria-expanded="'+showExcluded+'">'+(showExcluded?"조건 외 후보 닫기":"조건 외 후보 "+excluded.length+"곳 확인")+'</button>'+
 (showExcluded?'<div class="stack">'+excluded.map(x=>venueCard(x,guests)).join("")+'</div>':''):'')+
 (!partner?'<div class="section-head"><h2>짝꿍과 비교</h2></div><div class="panel compare-block"><h2>취향이 얼마나 겹칠까요?</h2><p class="muted">비교 링크를 보낸 뒤, 짝꿍도 8라운드를 완료하면 두 답을 나란히 보여줘요.</p></div>':'')+
 '<div class="action-grid"><button type="button" class="secondary" data-action="share">결과 공유</button><button type="button" class="secondary" data-action="pair">'+(partner?"비교 링크 공유":"짝꿍에게 비교 링크")+'</button>'+
 '<button type="button" class="secondary" data-action="quote">실제 견적 제보</button><button type="button" class="secondary" data-action="image">요약 카드 저장</button></div>'+
 '<button type="button" class="quiet wide" data-action="'+(sharedReadOnly?"home":"edit")+'">'+(sharedReadOnly?"내 취향으로 새로 시작":"조건 바꾸고 다시 보기")+'</button></section>';
}
function render(move=false){
 const y=window.scrollY;
 app.setAttribute("aria-busy","false");
 app.innerHTML=view==="quiz"?renderQuiz():view==="results"?renderResults():renderFilters();
 if(move){window.scrollTo(0,0);app.querySelector(".page-title")?.focus({preventScroll:true});}
 else window.scrollTo(0,y);
 if(!sharedReadOnly)save();
}
function syncChips(){
 for(const b of app.querySelectorAll(".chip[data-value]")){
  const a=b.dataset.action,v=b.dataset.value;
  if(a==="region")b.setAttribute("aria-pressed",String(v?state.regions.includes(v):!state.regions.length));
  if(a==="guests")b.setAttribute("aria-pressed",String(state.guests===Number(v)));
  if(a==="budget")b.setAttribute("aria-pressed",String(rangeId(state)===v));
  if(a==="single")b.setAttribute("aria-pressed",String(state.singleOnly===(v==="yes")));
  if(a==="interval")b.setAttribute("aria-pressed",String((state.interval??"")===(v?Number(v):"")));
 }
 save();
}
function openDialog(title,content,mode){
 returnFocus=document.activeElement;dialogMode=mode;
 dialog.innerHTML='<div class="dialog-top"><h2 id="dialog-title">'+escape(title)+'</h2><button type="button" class="close" data-action="close" aria-label="닫기">×</button></div>'+content;
 if(!dialog.open)dialog.showModal();
}
dialog.addEventListener("close",()=>{dialogMode="";returnFocus?.focus({preventScroll:true});});
dialog.addEventListener("click",(e)=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
function shareURL(mode) {
 const configured=permittedURL(config.publicUrl);
 if(!configured&&!/^https?:$/.test(location.protocol))return null;
 const u=new URL(configured||location.href);u.search="";u.hash="";
 const p=new URLSearchParams();
 if(mode==="pair"){
  if(partner){p.set("pair",E.encode(partner));p.set("with",E.encode(state));}
  else p.set("pair",E.encode(state));
 }else p.set("result",E.encode(state));
 u.hash=p.toString();
 return u.href;
}
function copy(value){
 if(navigator.clipboard?.writeText)return navigator.clipboard.writeText(value);
 const temp=document.createElement("textarea");temp.value=value;temp.style.position="fixed";temp.style.opacity="0";
 (dialog.open?dialog:document.body).append(temp);temp.select();
 let ok=false;try{ok=document.execCommand("copy");}catch{}temp.remove();
 return ok?Promise.resolve():Promise.reject(new Error("clipboard"));
}
function shareDialog(mode){
 const link=shareURL(mode),s=summary(state);
 const lead=mode==="pair"?partner?"두 결과가 담긴 비교 링크를 공유할 수 있어요.":"이 링크를 받은 짝꿍이 취향을 고르면 두 결과를 바로 비교할 수 있어요.":"결과를 카카오톡 등으로 보내거나 링크를 복사할 수 있어요.";
 const details=link?'<p class="muted">공유 링크에는 선택 답변, 인원과 예산 조건이 들어가요. 이름과 연락처는 들어가지 않아요.</p><label class="dialog-label">공유 링크<input id="share-url" type="url" readonly value="'+escape(link)+'"></label>'+
 '<div class="action-grid"><button class="primary" data-action="native-share">공유하기</button><button class="secondary" data-action="copy-link">링크 복사</button></div>':
 '<p class="notice">다운로드한 미리보기는 이 기기에서만 열려요. 링크 공유는 사이트를 GitHub Pages 등에 올린 다음 사용할 수 있어요.</p>';
 openDialog(mode==="pair"?"짝꿍과 비교 링크":"내 결과 공유",'<p class="intro">'+escape(lead)+'</p><p><strong>'+escape(s.title)+'</strong></p>'+details+
 '<button class="secondary wide" data-action="image">요약 카드 이미지 저장</button>',mode);
}
async function sendSharedLink(){
 const link=byId("share-url")?.value;if(!link)return;
 if(navigator.share){
  try{await navigator.share({title:"Wed ever",text:dialogMode==="pair"?"우리 웨딩홀 취향을 비교해 봐요":summary(state).title,url:link});return;}
  catch(err){if(err?.name==="AbortError")return;}
 }
 try{await copy(link);toast("링크를 복사했어요.");}
 catch{byId("share-url").select();toast("선택한 링크를 복사해 주세요.");}
}
function wrapText(ctx,text,width){
 const lines=[];let row="";
 for(const ch of text){if(row&&ctx.measureText(row+ch).width>width){lines.push(row.trim());row="";}row+=ch;}
 if(row)lines.push(row.trim());return lines;
}
function cardBlob(){
 const cv=document.createElement("canvas");cv.width=1080;cv.height=1080;
 const c=cv.getContext("2d"),s=summary(state);
 c.fillStyle="#f7f7f8";c.fillRect(0,0,1080,1080);
 c.fillStyle="#151515";c.beginPath();c.roundRect(54,54,972,972,49);c.fill();
 c.fillStyle="#cfd0d7";c.font='700 30px Georgia, serif';c.fillText("MY WEDDING TYPE",113,147);
 c.fillStyle="#fff";c.font='700 74px system-ui, "Noto Sans KR", sans-serif';
 let y=245;for(const line of wrapText(c,s.title,852)){c.fillText(line,113,y);y+=93;}
 y+=25;c.font='500 34px system-ui, "Noto Sans KR", sans-serif';
 for(const line of wrapText(c,s.tags.map(x=>"#"+x).join("  "),852)){c.fillText(line,113,y);y+=54;}
 c.strokeStyle="#555";c.lineWidth=2;c.beginPath();c.moveTo(113,846);c.lineTo(967,846);c.stroke();
 c.font='700 38px system-ui, "Noto Sans KR", sans-serif';c.fillText("Wed ever",113,924);
 return new Promise((resolve,reject)=>cv.toBlob(x=>x?resolve(x):reject(new Error("image")),"image/png"));
}
async function downloadCard(){
 try{
  const blob=await cardBlob(),file=new File([blob],"우리-웨딩홀-취향.png",{type:"image/png"});
  if(navigator.canShare?.({files:[file]})){
   try{await navigator.share({title:"Wed ever",files:[file]});return;}
   catch(err){if(err?.name==="AbortError")return;}
  }
  const a=document.createElement("a");const u=URL.createObjectURL(blob);a.href=u;a.download=file.name;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);
  toast("요약 카드를 이미지로 준비했어요.");
 }catch{toast("이미지를 만들 수 없어요. 브라우저를 새로 열어 시도해 주세요.");}
}
function showQuote(){
 const handler=permittedURL(config.quoteEndpoint,u=>u.hostname==="script.google.com"&&/^\/macros\/s\/[A-Za-z0-9_-]+\/exec\/?$/.test(u.pathname)&&!u.search&&!u.hash);
 const form=permittedURL(config.googleFormUrl,u=>(u.hostname==="docs.google.com"&&u.pathname.startsWith("/forms/"))||u.hostname==="forms.gle");
 if(!handler){
  openDialog("익명 실제 견적 제보",form?'<p class="intro">공개 제보 양식으로 이동해요. 이름·연락처·계약서는 넣지 마세요.</p><p><a class="primary wide" href="'+escape(form)+'" target="_blank" rel="noopener">익명 제보 양식 열기 ↗</a></p>':'<p class="notice">아직 제보함이 연결되지 않았어요. 지금은 어떤 견적 정보도 보내거나 저장하지 않아요.</p>',"quote");
  return;
 }
 const num=(id,title,max)=>'<label class="dialog-label">'+title+'<input name="'+id+'" type="number" inputmode="numeric" min="0" max="'+max+'" step="1"></label>';
 const sel=(name,title)=>'<label class="dialog-label">'+title+'<select name="'+name+'"><option value="unknown">모름</option><option value="yes">포함</option><option value="no">별도</option></select></label>';
 const now=new Intl.DateTimeFormat("fr-CA",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 openDialog("익명 실제 견적 제보",'<p class="intro">이름과 연락처는 받지 않아요. 날짜는 월까지만 보관하고, 제보 원본은 운영자만 볼 수 있어요.</p>'+
 '<form id="quote-form" method="post" enctype="application/x-www-form-urlencoded" target="_blank" rel="noopener" action="'+escape(handler)+'">'+
 '<label class="dialog-label">식장 · 홀<select name="venueId" required><option value="">홀 선택</option>'+venues.map(v=>'<option value="'+escape(v.id)+'">'+escape(v.name+" · "+v.hallName)+'</option>').join("")+'</select></label>'+
 '<div class="dialog-grid"><label class="dialog-label">견적 받은 날짜<input name="quotedOn" type="date" min="2020-01-01" max="'+escape(now)+'" required></label>'+
 '<label class="dialog-label">예식일 (선택)<input name="weddingDate" type="date" min="2020-01-01" max="2040-12-31"></label></div>'+
 '<label class="dialog-label">보증인원<input name="guests" type="number" inputmode="numeric" min="1" max="2000" step="1" required></label>'+
 '<p class="muted">원 단위로 실제 상담 금액을 하나 이상 입력해 주세요.</p><div class="dialog-grid">'+num("mealPrice","1인 식대",2000000)+num("rentalFee","대관료",1000000000)+num("flowerFee","별도 꽃 비용",1000000000)+num("productionFee","별도 연출료",1000000000)+sel("flowerIncluded","꽃이 대관료에 포함")+
 sel("taxIncluded","세금 포함 여부")+'</div>'+
 '<div class="honeypot" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>'+
 '<label class="check-label"><input type="checkbox" name="consent" value="yes" required>개인정보 없이 견적을 제보하며, 운영자가 비공개로 저장·검토하는 데 동의해요.</label>'+
 '<button class="primary wide" type="submit">제보 제출 · 새 탭에서 접수 확인</button></form>',"quote");
}
dialog.addEventListener("input",()=>{
 const form=byId("quote-form");if(!form)return;for(const name of ["mealPrice","flowerFee"])form.elements.namedItem(name)?.setCustomValidity("");
});
document.addEventListener("submit",(ev)=>{
 if(ev.target.id!=="quote-form")return;
 const data=new FormData(ev.target);
 if(!["mealPrice","rentalFee","flowerFee","productionFee"].some(k=>String(data.get(k)??"")!=="")){
  ev.preventDefault();const input=ev.target.elements.namedItem("mealPrice");input.setCustomValidity("견적 금액을 하나 이상 적어주세요.");input.reportValidity();return;
 }
 if(data.get("flowerIncluded")==="yes"&&Number(data.get("flowerFee"))>0){
  ev.preventDefault();const input=ev.target.elements.namedItem("flowerFee");input.setCustomValidity("꽃 비용이 대관료에 포함되면 별도 꽃 비용은 비워주세요.");input.reportValidity();return;
 }
});
function start(skip){
 if(skip){
  state={...blank(),answers:[]};
 }else{
  const input=byId("guest-direct");if(input?.value&&!input.checkValidity()){input.reportValidity();return;}
  state.guests=parseNumber(input?.value);state.answers=[];
 }
 if(sharedReadOnly){sharedReadOnly=false;if(!partner)clearHash();}
 round=0;view="quiz";render(true);
}
document.addEventListener("click",async(e)=>{
 const b=e.target.closest("[data-action]");if(!b)return;
 const a=b.dataset.action,v=b.dataset.value;
 if(a==="close"){dialog.close();return;}
 if(!E||!venues.length)return;
 switch(a){
 case "home":reset();break;
 case "start":start(false);break;
 case "skip-filters":start(true);break;
 case "region":
  if(!v)state.regions=[];else if(regions.includes(v))state.regions=state.regions.includes(v)?state.regions.filter(x=>x!==v):[...state.regions,v];
  syncChips();break;
 case "guests":state.guests=state.guests===Number(v)?null:Number(v);if(byId("guest-direct"))byId("guest-direct").value=state.guests??"";syncChips();break;
 case "budget":{const [hi,lo]=v.split(":");state.budget=hi?Number(hi):null;state.budgetFloor=lo?Number(lo):null;syncChips();break;}
 case "single":state.singleOnly=v==="yes";syncChips();break;
 case "interval":state.interval=v?Number(v):null;syncChips();break;
 case "answer":case "skip-round":
  if(view!=="quiz"||(a==="answer"&&!rounds[round].choices.some(x=>x[0]===v)))break;
  state.answers[round]=a==="skip-round"?null:v;
  if(round<7)round++;
  else {view="results";simGuests=null;activeVenue=null;}
  render(true);break;
 case "previous":
  if(round>0)round--;else view="filters";render(true);break;
 case "edit":view="filters";render(true);break;
 case "ready":showReady=v==="yes";render();break;
 case "excluded":showExcluded=!showExcluded;render();break;
 case "share":case "pair":shareDialog(a);break;
 case "quote":showQuote();break;
 case "image":await downloadCard();break;
 case "native-share":await sendSharedLink();break;
 case "copy-link":
  try{await copy(byId("share-url").value);toast("공유 링크를 복사했어요.");}
  catch{byId("share-url")?.select();toast("선택한 링크를 복사해 주세요.");}break;
 }
});
app.addEventListener("input",(e)=>{
 if(e.target.id==="guest-direct"){state.guests=parseNumber(e.target.value);syncChips();}
});
app.addEventListener("change",(e)=>{
 if(e.target.id==="sim-guests"){const n=parseNumber(e.target.value);if(n){simGuests=n;render();}else{e.target.value=simGuests??state.guests??250;toast("1명부터 2,000명 사이로 입력해 주세요.");}}
 if(e.target.id==="sim-venue"){activeVenue=e.target.value;render();byId("sim-venue")?.focus({preventScroll:true});}
});
window.addEventListener("hashchange",()=>{if(venues.length){applyHash();render(true);}});
(async()=>{
 try{
  if(!E)throw new Error("불러오기 실패");
  const inline=byId("inline-venues");
  const payload=inline?JSON.parse(inline.textContent):await fetch("./data/venues.json",{credentials:"same-origin"}).then(r=>{if(!r.ok)throw new Error("데이터 응답 오류");return r.json();});
  if(payload.schemaVersion!=="1.0.0"||!Array.isArray(payload.venues)||!payload.venues.length)throw new Error("데이터 형식 오류");
  venues=payload.venues;loadSaved();applyHash();render();
 }catch{
  app.setAttribute("aria-busy","false");
  app.innerHTML='<div class="hero"><h1 class="page-title">홀 정보를 불러오지 못했어요.</h1><p class="intro">ZIP을 바로 열고 있다면 함께 제공한 미리보기 HTML을 열어주세요. 사이트에서는 페이지를 새로 고쳐 주세요.</p></div>';
 }
})();
})();
