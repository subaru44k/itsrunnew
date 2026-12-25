// Shared by the phone review and the static publisher. Only pass reviewed rows.
export const hours = [['09:00','12:00'],['13:00','17:00'],['18:00','21:00']];
const overlaps = (p,[a,b]) => (!p.from || p.from < b) && (!p.to || p.to > a);
export function lockedByDate(date,i) {
  if (date.slice(5)>='12-29' || date.slice(5)<='01-03') return 'C';
  if (i<2 && new Date(date).getUTCDay()===5 && [0,2].includes(Math.floor((Number(date.slice(-2))-1)/7))) return 'M';
}
export function flags(r) {
  return hours.map(([a,b],i)=>{
    const lock = lockedByDate(r.date,i);
    if (lock) return lock;
    if (r.status==='unavailable' && !r.periods.some(p=>p.from)) return 'C';
    const covers = r.periods.filter(p=>overlaps(p,[a,b]));
    const [p] = covers;
    if (covers.length!==1 || !p.from || !p.to || p.from>a || p.to<b) return '?';
    return p.status==='available'?'A':p.status==='unavailable'?'P':'?';
  }).join('');
}
export function locks(r) {
  return hours.map(([a,b],i)=>!!lockedByDate(r.date,i) || r.status==='unavailable' ||
    (r.status==='unknown' && !!r.unknownReason && r.unknownReason!=='insufficient_information') ||
    r.periods.some(p=>overlaps(p,[a,b]) && (!['available','unavailable'].includes(p.status) || !p.from || !p.to ||
      p.from>a || p.to<b || (p.status==='unavailable' && (p.from!==a || p.to!==b)) || p.scope!=='full_track' || p.eligibility!=='public' || p.conditions?.length>0)));
}
export function latest(posts,date,i,at) {
  const cell = p=>p.changes[date.slice(-2)]?.[i];
  const rows = posts.filter(p=>p.month===date.slice(0,7) && cell(p) && cell(p)!=='-' &&
    Date.parse(p.publishedAt)<=Date.parse(at)).sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt));
  const p = rows[0];
  if (!p) return;
  return {p,cell:rows.some(q=>q.publishedAt===p.publishedAt && cell(q)!==cell(p))?'U':cell(p)};
}
// A newer dated official revision must be reconciled before an older photo can win.
export function superseded(p,publishedAt) {
  if (!publishedAt) return false;
  const at = Date.parse(publishedAt.length===10 ? publishedAt+'T00:00:00+09:00' : publishedAt);
  return !Number.isFinite(at) || at>Date.parse(p.publishedAt);
}
export function applyReviewed(r,posts,at) {
  const locked = locks(r), slots = [...flags(r)], sources = new Map();
  const changes = ['-','-','-'];
  let periods = [...r.periods];
  for (const [i,[from,to]] of hours.entries()) {
    const winner = latest(posts,r.date,i,at);
    if (!winner || locked[i] || superseded(winner.p,r.source.publishedAt)) continue;
    const {p,cell} = winner;
    const code = cell==='A'?'A':cell==='U'?'?':'P';
    changes[i] = cell;
    slots[i] = code;
    // Split a continuous weekly opening only at the changed window.
    periods = periods.flatMap(period=>!overlaps(period,[from,to]) ? [period] : [
      ...(period.from<(hours[i-1]?.[1]??from)?[{...period,to:hours[i-1]?.[1]??from}]:[]),
      ...(period.to>(hours[i+1]?.[0]??to)?[{...period,from:hours[i+1]?.[0]??to}]:[]),
    ]);
    if (code!=='?') periods.push({from,to,status:code==='A'?'available':'unavailable',
      scope:'full_track',eligibility:'public',conditions:[]});
    const {url,imageHashes,captionHash,publishedAt} = p;
    sources.set(url,{url,imageHashes,captionHash,publishedAt:new Date(Date.parse(publishedAt)+9*3600000).toISOString().slice(0,10)});
  }
  if (!sources.size) return r;
  const [supplement,...additionalSupplements] = sources.values();
  const status = slots.every(c=>c==='A')?'available':slots.includes('A')?'partially_available':
    slots.includes('?')?'unknown':'unavailable';
  return {...r,status,unknownReason:status==='unknown'?'insufficient_information':null,
    periods:periods.sort((a,b)=>(a.from??'').localeCompare(b.from??'')),
    reviewSlots:slots.join(''),reviewOverrides:changes.join(''),
    source:{...r.source,supplement,...(additionalSupplements.length?{additionalSupplements}:{})}};
}
