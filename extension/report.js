const $ = id => document.getElementById(id);
const ils = n => { n = Math.round(n * 100) / 100; return '₪' + n.toLocaleString('he-IL', { minimumFractionDigits: n % 1 ? 2 : 0 }); };
if (innerWidth > 600) document.body.classList.add('wide'); // opened in a full tab
const daysLeft = d => d ? Math.ceil((new Date(d + 'T00:00') - new Date().setHours(0, 0, 0, 0)) / 864e5) : null;
let list = [];

const API = 'https://buyme.co.il/siteapi/vouchers/received';

// The wallet's own read-only API, called straight from the extension (host permission, no tab needed).
async function fetchGifts(token) {
  const out = [];
  const pages = [];
  const get = page => fetch(`${API}?page=${page}&perPage=50`, { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } });
  for (let page = 1; page <= 20; page++) {
    const r = await get(page);
    if (r.status === 401) return null; // token expired
    if (!r.ok) throw new Error('http ' + r.status);
    const items = (await r.json()).vouchers || [];
    pages.push(items);
    if (items.length < 50) break;
  }
  for (const { data: d } of pages.flat()) {
    if (!d || d.used || d.suspended || !(+d.amount > 0)) continue;
    out.push({ name: d.title || d.supplier?.name || 'מתנה', balance: +d.amount, expiry: d.expiresAt ? new Date(d.expiresAt).toLocaleDateString('en-CA') : null /* local YYYY-MM-DD */, url: d.url ? new URL(d.url, 'https://buyme.co.il').href : null, code: d.serialnumber != null ? String(d.serialnumber) : '', supplierId: d.supplier?.id || null });
  }
  return out;
}

// The login token lives in buyme.co.il's localStorage. Read it from an open BuyMe tab, or a background tab as a last resort.
const readToken = tabId => chrome.scripting.executeScript({ target: { tabId }, injectImmediately: true, func: () => JSON.parse(localStorage.getItem('ember_simple_auth-session') || '{}')?.authenticated?.token || null })
  .then(([r]) => r?.result || null).catch(() => null);
async function freshToken() {
  for (const t of await chrome.tabs.query({ url: 'https://buyme.co.il/*' })) { const k = await readToken(t.id); if (k) return k; }
  const tab = await chrome.tabs.create({ url: 'https://buyme.co.il/', active: false });
  try {
    for (let i = 0; i < 50; i++) { // localStorage is readable as soon as the page starts loading, no need to wait for it to finish
      await new Promise(r => setTimeout(r, 200));
      const k = await readToken(tab.id);
      if (k) return k;
    }
    return null;
  } finally { chrome.tabs.remove(tab.id).catch(() => {}); }
}

async function refresh() {
  $('status').textContent = 'טוען מ-BuyMe…'; $('status').dataset.busy = '1';
  try {
    let { token } = await chrome.storage.local.get('token');
    let gifts = token && await fetchGifts(token);
    if (!gifts) {
      token = await freshToken();
      gifts = token && await fetchGifts(token);
    }
    if (!gifts) { $('status').textContent = 'לא מחובר ל-BuyMe. התחבר באתר ולחץ ↻.'; return; }
    await chrome.storage.local.set({ token, gifts, updated: Date.now() });
    delete $('status').dataset.busy;
    render();
  } catch (e) {
    $('status').textContent = 'שגיאה: ' + e.message;
  }
}

const short = n => n.split(/\s+-\s*|-\s+/)[0] || n; // "BUYME ALL - מגוון אדיר…" → "BUYME ALL"
const badge = n => (short(n).replace(/^buyme\s*/i, '').split(/\s+/)[0] || 'BUYME').slice(0, 5).toUpperCase();
const tint = n => ['#1d1320', '#5aa9e6', '#7a9e7e', '#c77d3a', '#8e6bbf', '#d0576b'][[...short(n)].reduce((h, c) => h + c.charCodeAt(0), 0) % 6];
const mk = (tag, cls, text) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, text != null ? { textContent: text } : {});
let tabKey = 'all';

function drawList() {
  const box = $('list'); box.textContent = '';
  const soon = v => { const d = daysLeft(v.expiry); return d !== null && d >= 0 && d <= 90; };
  const shown = list.filter(v => tabKey === 'all' || (tabKey === 'soon' ? soon(v) : 't:' + (v.supplierId || short(v.name)) === tabKey));
  if (!shown.length) { box.appendChild(mk('div', 'empty', list.length ? 'אין מתנות בסינון הזה.' : 'עוד אין נתונים. התחבר ל-BuyMe ולחץ ↻.')); return; }
  for (const v of shown) {
    const d = daysLeft(v.expiry), g = box.appendChild(mk('div', 'g' + (d !== null && d < 0 ? ' expired' : ''))), r = g.appendChild(mk('div', 'gr'));
    r.appendChild(mk('span', 'ic', badge(v.name))).style.background = tint(v.name);
    const mid = r.appendChild(mk('div', 'mid'));
    mid.appendChild(v.url ? Object.assign(mk('a', 'nm', short(v.name)), { href: v.url, target: '_blank', title: v.name }) : mk('span', 'nm', short(v.name)));
    const ex = mid.appendChild(mk('div', 'ex'));
    if (d !== null) ex.appendChild(mk('span', 'chip ' + (d < 0 ? 'gry' : d <= 30 ? 'red' : d <= 90 ? 'amb' : 'grn'), d < 0 ? 'פג תוקף' : d >= 730 ? `${Math.floor(d / 365)} שנים` : `${d} יום`));
    if (v.expiry) ex.appendChild(mk('span', null, 'עד ' + v.expiry.split('-').reverse().join('/')));
    r.appendChild(mk('span', 'amt', ils(v.balance)));
    if (v.code) { // a code is as good as cash: hidden until clicked
      const b = r.appendChild(mk('button', 'code', 'קוד'));
      b.onclick = () => {
        const open = g.querySelector('.reveal');
        if (open) { open.remove(); b.textContent = 'קוד'; return; }
        const rv = g.appendChild(mk('div', 'reveal')); rv.appendChild(mk('span', null, v.code));
        const c = rv.appendChild(mk('button', 'copy', 'העתק')); c.onclick = () => navigator.clipboard.writeText(v.code).then(() => { c.textContent = 'הועתק ✓'; });
        b.textContent = 'הסתר';
      };
    }
  }
}

async function render() {
  const { gifts = [], updated } = await chrome.storage.local.get(['gifts', 'updated']);
  list = [...gifts].sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'));
  const valid = live(), soonL = valid.filter(v => { const d = daysLeft(v.expiry); return d !== null && d <= 90; });
  $('total').textContent = ils(valid.reduce((s, v) => s + v.balance, 0));
  $('count').textContent = valid.length ? `ב-${valid.length} שוברים` : '';
  $('soon').textContent = soonL.length ? `${ils(soonL.reduce((s, v) => s + v.balance, 0))} יפוג ב-90 יום` : '';
  const types = [...new Map(list.map(v => [v.supplierId || short(v.name), short(v.name)])).entries()];
  const tabs = [['all', 'הכל'], ...types.map(([k, n]) => ['t:' + k, n]), ...(soonL.length ? [['soon', 'פגים בקרוב']] : [])];
  if (!tabs.some(([k]) => k === tabKey)) tabKey = 'all';
  $('tabs').textContent = '';
  for (const [k, n] of tabs) { const t = $('tabs').appendChild(mk('button', 'tab' + (k === tabKey ? ' on' : ''), n)); t.onclick = () => { tabKey = k; render(); }; }
  drawList();
  if (!$('status').dataset.busy) $('status').textContent = updated ? `עודכן ${new Date(updated).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}` : '';
}

$('scan').onclick = refresh;
$('csv').onclick = () => {
  const rows = [['מתנה', 'יתרה', 'תוקף עד', 'ימים שנותרו'], ...list.map(v => [v.name, v.balance, v.expiry, daysLeft(v.expiry)])];
  const csv = '﻿' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: 'buyme-report.csv' }).click();
};
$('tab').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('report.html') });


// ---- which gifts cover a purchase: soonest-expiring first, skipping balances under ₪10
const el = (tag, cls, text) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, text != null ? { textContent: text } : {});
const live = () => list.filter(v => { const d = daysLeft(v.expiry); return d === null || d >= 0; });
const codeBtn = v => { const b = el('button', 'code', 'הצג'); b.onclick = () => { b.textContent = b.textContent === 'הצג' ? v.code : 'הצג'; }; return b; };
$('pay').oninput = () => {
  const out = $('payOut'); out.textContent = '';
  const want = parseFloat($('pay').value);
  if (!(want > 0)) return;
  const MIN = 10, small = live().filter(v => v.balance < MIN), use = [];
  let left = want;
  for (const v of live()) { if (v.balance < MIN) continue; if (left <= 0) break; const take = Math.min(v.balance, left); use.push({ v, take }); left = Math.round((left - take) * 100) / 100; }
  const box = out.appendChild(el('div', 'box'));
  for (const { v, take } of use) {
    const line = box.appendChild(el('div', 'line')), info = line.appendChild(el('div'));
    info.appendChild(el('b', null, short(v.name)));
    info.appendChild(el('div', 'sub', (take < v.balance ? `${ils(take)} מתוך ${ils(v.balance)}` : ils(take)) + (v.expiry ? ` · עד ${v.expiry.split('-').reverse().join('/')}` : '')));
    if (v.code) line.appendChild(codeBtn(v));
  }
  box.appendChild(el('b', null, left > 0 ? `חסרים ${ils(left)}` : use.length === 1 ? `שובר אחד מכסה את ${ils(want)}` : `${use.length} שוברים מכסים את ${ils(want)}`));
  box.appendChild(el('div', 'fine', 'כדאי לוודא שהשוברים מתקבלים בחנות, ולפעמים יש הגבלה על מספר השוברים בקנייה.'));
  if (small.length) box.appendChild(el('div', 'fine', `לא כללתי ${small.length === 1 ? 'שובר אחד' : small.length + ' שוברים'} עם פחות מ-₪${MIN} (${ils(small.reduce((a, v) => a + v.balance, 0))} בסך הכל). ${small.length === 1 ? 'הוא עדיין מופיע' : 'הם עדיין מופיעים'} בטבלה.`));
};

// ---- where can I buy X: BuyMe's public list of businesses that accept each card type
const brandsBy = {};
const brandsFor = id => brandsBy[id] ??= fetch(`https://buyme.co.il/siteapi/brands/${id}`, { headers: { Accept: 'application/json' } }).then(r => r.json()).then(j => j.brands || []).catch(() => []);
let findTimer;
$('find').oninput = () => {
  clearTimeout(findTimer);
  const out = $('findOut'), words = $('find').value.trim().toLowerCase().split(/\s+/).filter(w => w.length > 1);
  if (!words.length) { out.textContent = ''; return; }
  findTimer = setTimeout(async () => {
    out.textContent = 'מחפש…';
    const gifts = live(), ids = [...new Set(gifts.map(v => v.supplierId || 13438757))], hits = new Map();
    // BuyMe lists short phrases per business ("מחשב נייד", "תיק למחשב"). In Hebrew the product comes first:
    // a phrase that STARTS with the query is the product itself; the query later in a phrase = an accessory.
    const PRE = /^[הובלמשכ]/, SUF = ['', 'ים', 'ות', 'ת', 'י', 'ה', 'יות'];
    const tok = x => x.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const same = (t, w) => { // whole word, allowing a one-letter prefix and a plural/construct ending
      for (const x of [t, PRE.test(t) ? t.slice(1) : null]) if (x) for (const s of SUF)
        if (x === w + s || (w.length >= 4 && /[תה]$/.test(w) && x === w.slice(0, -1) + s) || (w.endsWith('ים') && x === w.slice(0, -2) + s)) return true;
      return false;
    };
    // a business's field: its sub-categories, or its top categories when BuyMe gave it none
    const fieldsOf = b => { const s = (b.subcategories_on_brands || []).map(x => x.name); return s.length ? s : (b.categories_on_brands || []).map(x => x.name).filter(n => !/אל תפספסו|חדש על המדף|מחבקים|black|מבצע/i.test(n)); };
    for (const id of ids) for (const b of await brandsFor(id)) {
      if (!hits.has(b.id)) {
        let terms = []; try { terms = JSON.parse(b.searchTerms || '[]'); } catch {}
        let head = 0, mod = 0, some = 0;
        for (const term of [b.title, b.siteSlogan || '', ...terms]) {
          const ts = tok(String(term).toLowerCase()); if (!ts.length) continue;
          const pos = words.map(w => ts.findIndex(t => same(t, w)));
          if (pos.every(p => p >= 0)) pos[0] === 0 ? head++ : mod++; else if (pos[0] === 0) some++;
        }
        hits.set(b.id, { b, head, mod, some, subs: fieldsOf(b), cards: new Set() });
      }
      hits.get(b.id).cards.add(id);
    }
    out.textContent = '';
    const E = [...hits.values()];
    let main = E.filter(h => h.head), partial = false;
    if (!main.length && words.length > 1) { main = E.filter(h => h.some); partial = main.length > 0; }
    const votes = {}; for (const h of main) for (const x of h.subs) votes[x] = (votes[x] || 0) + 1 / h.subs.length;
    const v = Object.entries(votes).sort((a, b) => b[1] - a[1]);
    const field = v.length && (v.length === 1 || v[0][1] > v[1][1] + 0.01) ? v[0][0] : null;
    const inF = h => field && h.subs.includes(field) ? 1 : 0;
    main.sort((a, b) => inF(b) - inF(a) || b.head - a.head);
    const inside = main.filter(inF).length, also = field && inside >= 2 && inside / main.length >= 0.6 ? main.filter(h => !inF(h)) : [];
    if (also.length) main = main.filter(inF); // with a clear field, the rest are usually another sense of the word
    main.splice(15);
    const used = new Set([...main, ...also].map(h => h.b.id)), acc = partial ? [] : E.filter(h => !h.head && h.mod);
    const more = field ? E.filter(h => !used.has(h.b.id) && !h.mod && h.subs.includes(field)) : [];
    if (!main.length && !acc.length) { out.appendChild(el('div', 'fine', 'לא נמצא עסק מתאים. נסה מילה אחרת, למשל "חשמל".')); return; }
    if (partial) out.appendChild(el('div', 'fine', 'לא מצאתי חנות שמתאימה לכל המילים. אלה חנויות שמתאימות לחלק מהן:'));
    const addRow = (box, { b, cards }) => {
      const mine = gifts.filter(v => cards.has(v.supplierId || 13438757)), sum = mine.reduce((s, v) => s + v.balance, 0);
      const link = [b.siteLink, b.siteAddress].find(u => /^https:\/\//.test(u || ''));
      const line = box.appendChild(el('div', 'line')), info = line.appendChild(el('div'));
      const name = info.appendChild(link ? Object.assign(el('a', null, b.title), { href: link, target: '_blank' }) : el('b', null, b.title));
      name.style.fontWeight = '600';
      info.appendChild(el('span', 'sub', (b.online_redeem ? ' · גם באונליין' : ' · בחנות') + (b.siteSlogan ? ' · ' + b.siteSlogan : '')));
      info.appendChild(el('div', 'sub', `יש לך כאן ${ils(sum)} ב-${mine.length} שוברים`));
    };
    if (main.length) { const box = out.appendChild(el('div', 'box')); for (const h of main) addRow(box, h); }
    else out.appendChild(el('div', 'fine', 'לא מצאתי חנות שמוכרת בדיוק את זה.'));
    const group = (title, l, open) => {
      if (!l.length) return;
      const d = out.appendChild(el('details')); d.open = open;
      d.appendChild(el('summary', null, `${title} (${l.length})`)).style.cssText = 'font-weight:600;cursor:pointer;margin:4px 0';
      const box = d.appendChild(el('div', 'box')); for (const h of l.slice(0, 12)) addRow(box, h);
    };
    if (field) group(`עוד חנויות בתחום ${field}`, more, true);
    group('מוצרים נלווים', acc, !main.length);
    group('אולי גם', also, false);
  }, 400);
};

render().then(refresh); // show the saved report instantly, then refresh (2 quick requests)
