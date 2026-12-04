/* Wedding Venue Tournament: ranking, indicative estimates and privacy-safe share state. */
(function(scope){
'use strict';
const REGIONS=['강남·서초','여의도·영등포','종로·중구','성수·송파·잠실','수원·경기남부','분당·판교','기타'];
const AXES=[
 ['darkOrBright','dark','bright'],['mealType','buffet','course'],['ceremonyType','separate','simultaneous'],
 ['mood','grand','garden_house_modern'],['aisleStyle','long_raised','low_close'],['floralStyle','lush_fresh','minimal_modern'],
 ['journeyStrength','access','view_design'],['signatureEmphasis','food_value','photogenic']
];
const SOURCE={official_list:0,platform_listing:1,approved_anonymous_quote:2};
const FIT={match:0,uncertain:1,excluded:2};
const MONEY=1000000000000;
const valid=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
const guest=n=>valid(n,1,10000);
const safe=(n,lo,hi)=>valid(n,lo,hi)?n:null;
function normalize(s){
 s=s&&typeof s==='object'?s:{};
 const budget=safe(s.budget,1,MONEY), floor=safe(s.budgetFloor,1,MONEY);
 return {regions:Array.isArray(s.regions)?REGIONS.filter(r=>s.regions.includes(r)):[],
  guests:safe(s.guests,1,10000),budget,budgetFloor:budget!==null&&floor!==null&&floor>budget?null:floor,
  singleOnly:s.singleOnly===true,interval:safe(s.interval,1,1440),
  answers:Array.isArray(s.answers)?Array.from(s.answers.slice(0,8),(a,i)=>AXES[i].slice(1).includes(a)?a:null):[]};
}
function bounds(v,q){
 const los=[v?.minGuarantee,q?.minGuarantee].filter(guest), his=[v?.maxGuarantee,q?.maxGuarantee].filter(guest);
 return {lo:los.length?Math.max(...los):null,hi:his.length?Math.min(...his):null};
}
function quoteFor(v,n){
 const all=(Array.isArray(v?.priceObservations)?v.priceObservations:[]).filter(q=>q&&Object.hasOwn(SOURCE,q.kind));
 const compatible=n?all.filter(q=>{const {lo,hi}=bounds(v,q);return (lo===null||n>=lo)&&(hi===null||n<=hi);}):all;
 return (compatible.length?compatible:all).slice().sort((a,b)=>SOURCE[a.kind]-SOURCE[b.kind]||
  Number(Boolean(b.mealPriceRange))-Number(Boolean(a.mealPriceRange))||
  String(b.observedOn||'').localeCompare(String(a.observedOn||'')))[0]||null;
}
function range(r){
 if(!r||typeof r!=='object')return null;
 const min=safe(r.min,0,MONEY),max=safe(r.max,0,MONEY);
 return (min===null&&max===null)||(min!==null&&max!==null&&min>max)?null:{min,max};
}
function estimate(venue,requestedGuests){
 if(!venue||!guest(requestedGuests))return null;
 const quote=quoteFor(venue,requestedGuests);
 if(!quote)return null;
 const {lo,hi}=bounds(venue,quote), guests=Math.max(requestedGuests,lo||0), adjusted=guests!==requestedGuests;
 if(hi!==null&&guests>hi)return null;
 const notes=[],parts=[];
 if(adjusted)notes.push('표기 최소 보증 '+guests+'명으로 계산했어요.');
 let partial=false, subtotalOnly=false;
 function missing(message,core=false){partial=true;if(core)subtotalOnly=true;notes.push(message);}
 function add(r,label,n=1){
  const v=range(r);
  if(!v){missing(label+' 미확인',true);return;}
  if(v.min===null||v.max===null)missing(label+' 범위 일부 미확인',true);
  parts.push({min:v.min===null?null:v.min*n,max:v.max===null?null:v.max*n});
 }
 function fee(r,included,label){
  if(included===true)return;
  if(included===false){add(r,label);return;}
  // Inclusion is unknown; do not double-charge a possible bundled fee.
  missing(label+' 대관 포함 여부 미확인',true);
 }
 add(quote.mealPriceRange,'1인 식대',guests);
 add(quote.rentalFeeRange,'대관료');
 fee(quote.flowerFeeRange,quote.flowerIncludedInRental,'꽃장식');
 fee(quote.productionFeeRange,quote.productionIncludedInRental,'필수 연출료');
 if(!parts.length)return null;
 if(quote.taxIncluded!==true)missing(quote.taxIncluded===false?'세금 별도':'세금 포함 여부 미확인');
 if(quote.drinksIncludedInMeal!==true)missing(quote.drinksIncludedInMeal===false?'음주류 별도':'음주류 포함 여부 미확인');
 if(quote.applicableWeddingDate)notes.push('표기 예식일 '+quote.applicableWeddingDate+' 기준');
 const min=parts.some(p=>p.min!==null)?parts.reduce((s,p)=>s+(p.min||0),0):null;
 const max=parts.every(p=>p.max!==null)?parts.reduce((s,p)=>s+p.max,0):null;
 if((min!==null&&!Number.isSafeInteger(min))||(max!==null&&!Number.isSafeInteger(max)))return null;
 notes.push({official_list:'공개 가격표이며 확정 견적이 아니에요.',platform_listing:'플랫폼 표시가이며 확정 견적이 아니에요.',
  approved_anonymous_quote:'익명 견적 사례이며 적용 조건은 다를 수 있어요.'}[quote.kind]);
 return {min,max,guests,partial,subtotalOnly,notes,quote,requestedGuests,adjusted};
}
function fitFor(v,s){
 const misses=[],pending=[],q=quoteFor(v,s.guests);
 if(s.regions.length&&!s.regions.includes(v.region))misses.push('선택 지역 밖');
 if(s.guests!==null){
  const {lo,hi}=bounds(v,q);
  if(lo!==null&&s.guests<lo)misses.push('표기 최소 보증 '+lo+'명보다 적어요.');
  if(hi!==null&&s.guests>hi)misses.push('표기 최대 보증 '+hi+'명보다 많아요.');
  if(lo===null)pending.push('최소 보증인원 확인 필요');
  if(hi===null)pending.push('최대 보증인원 확인 필요');
 }
 if(s.singleOnly){
  if(v.hallOperation==='multiple')misses.push('복수홀 운영');
  else if(v.hallOperation!=='single')pending.push('단독홀 여부 확인 필요');
 }
 if(s.interval!==null){
  if(!valid(v.intervalMinutes,1,1440))pending.push('예식 간격 확인 필요');
  else if(v.intervalMinutes<s.interval)misses.push('표기 예식 간격 '+v.intervalMinutes+'분');
 }
 if(s.budget!==null||s.budgetFloor!==null){
  const e=estimate(v,s.guests);
  const high=s.budget!==null&&e?.min!=null&&e.min>s.budget;
  const low=s.budgetFloor!==null&&e?.max!=null&&!e.partial&&e.max<s.budgetFloor;
  if(high)misses.push('표시된 비용만으로도 예산 상한을 넘어요.');
  else if(low)misses.push('비용 범위가 선택한 예산 구간보다 낮아요.');
  else if(!e||e.partial||e.min===null||e.max===null||
   (s.budget!==null&&e.max>s.budget)||(s.budgetFloor!==null&&e.min<s.budgetFloor))pending.push('예산 구간 충족 여부 확인 필요');
 }
 return {fit:misses.length?'excluded':pending.length?'uncertain':'match',notes:[...misses,...pending]};
}
function rank(venues,state){
 const s=normalize(state);
 return (Array.isArray(venues)?venues:[]).filter(v=>v&&typeof v==='object').map(v=>{
  let known=0,hits=0;
  AXES.forEach(([key,a,b],i)=>{const choice=s.answers[i],fact=v[key];
   if(choice&&[a,b,'both'].includes(fact)){known++;if(fact===choice||fact==='both')hits++;}
  });
  return {venue:v,score:known?Math.round(100*hits/known):null,known,...fitFor(v,s)};
 }).sort((a,b)=>FIT[a.fit]-FIT[b.fit]||Number(b.known>=3)-Number(a.known>=3)||(b.score??-1)-(a.score??-1)||
  b.known-a.known||(a.venue.name||'').localeCompare(b.venue.name||'','ko')||(a.venue.id||'').localeCompare(b.venue.id||''));
}
function encode(s){
 const v=normalize(s);
 const wire=[1,v.regions.map(r=>REGIONS.indexOf(r)),v.guests,v.budget,v.singleOnly?1:0,v.interval,
  v.answers.map((a,i)=>a===null?null:AXES[i].indexOf(a)-1),v.budgetFloor];
 return btoa(JSON.stringify(wire)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function decode(token){
 if(typeof token!=='string'||!/^[A-Za-z0-9_-]{1,300}$/.test(token))return null;
 try{
  const d=JSON.parse(atob(token.replace(/-/g,'+').replace(/_/g,'/')));
  if(!Array.isArray(d)||d.length!==8||d[0]!==1||!Array.isArray(d[1])||d[1].length>REGIONS.length||
   d[1].some(i=>!valid(i,0,REGIONS.length-1))||new Set(d[1]).size!==d[1].length||
   (d[2]!==null&&!guest(d[2]))||(d[3]!==null&&!valid(d[3],1,MONEY))||![0,1].includes(d[4])||
   (d[5]!==null&&!valid(d[5],1,1440))||!Array.isArray(d[6])||d[6].length>8||
   d[6].some(x=>x!==null&&x!==0&&x!==1)||(d[7]!==null&&!valid(d[7],1,MONEY))||
   (d[3]!==null&&d[7]!==null&&d[7]>d[3]))return null;
  return normalize({regions:d[1].map(i=>REGIONS[i]),guests:d[2],budget:d[3],singleOnly:d[4]===1,interval:d[5],
   answers:d[6].map((val,i)=>val===null?null:AXES[i][val+1]),budgetFloor:d[7]});
 }catch{return null;}
}
function compare(mine,theirs){
 const a=normalize(mine).answers,b=normalize(theirs).answers,same=[],different=[];
 a.forEach((x,i)=>{if(x!=null&&b[i]!=null)(x===b[i]?same:different).push(i);});
 return {same,different};
}
const api=Object.freeze({normalize,rank,estimate,encode,decode,compare,quoteFor});
if(typeof module==='object'&&module.exports)module.exports=api;
else scope.WeddingEngine=api;
})(globalThis);
