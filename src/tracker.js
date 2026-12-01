(async () => {
  const KEY = 'buymeTracker';
  if (!/buyme\.co\.il$/.test(location.hostname)) return alert('פתח קודם את BuyMe והתחבר לחשבון');
  document.getElementById(KEY)?.remove();
  try { localStorage.removeItem(KEY); } catch {} /* old versions' cache */
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d.]/g, '')); return isFinite(n) ? n : null; };
  const pad = x => String(x).padStart(2, '0');
  const toDate = v => {
    if (v == null || v === '' || typeof v === 'boolean') return null;
    if (typeof v === 'number') { const d = new Date(v < 1e11 ? v * 1000 : v); return d.getFullYear() > 2000 ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : null; }
    const s = String(v), i = s.match(/^(\d{4})-(\d{2})-(\d{2})/), m = s.match(/(\d{1,2})[./-](\d{1,2})[./-](20\d{2}|\d{2})(?!\d)/);
    return i ? `${i[1]}-${i[2]}-${i[3]}` : m ? `${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(m[2])}-${pad(m[1])}` : null;
  };

  const cover = document.createElement('div');
  cover.id = KEY;
  cover.dir = 'rtl';
  /* on a computer, show it as a phone-width panel at the side instead of covering the whole screen */
  const PANEL = (innerWidth >= 700 ? 'top:16px;right:16px;bottom:16px;left:auto;width:430px;border-radius:18px;box-shadow:0 18px 50px rgba(43,7,24,.35);' : 'inset:0;');
  cover.style.cssText = 'position:fixed;' + PANEL + 'z-index:2147483647;background:#fff;color:#222;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font:16px system-ui,sans-serif';
  cover.innerHTML = '<style>@keyframes bmspin{to{transform:rotate(360deg)}}</style><div style="width:44px;height:44px;border:4px solid #e9bccb;border-top-color:#cc1457;border-radius:50%;animation:bmspin .8s linear infinite"></div><b style="font-size:18px">אוסף את המתנות שלך…</b><div data-n style="color:#666">רגע אחד</div>';
  document.body.appendChild(cover);
  const progress = t => { cover.querySelector('[data-n]').textContent = t; };

  /* 1. BuyMe's own wallet API, the same read-only call the wallet page makes, with your login token */
  const diag = { v: 14 };
  let list = null;
  try {
    const token = JSON.parse(localStorage.getItem('ember_simple_auth-session') || '{}')?.authenticated?.token;
    diag.token = !!token;
    if (token) {
      const flat = o => { const f = {}; for (const [k, v] of Object.entries(o || {})) { if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k2, v2] of Object.entries(v)) f[`${k}.${k2}`] = v2; else f[k] = v; } return f; };
      const find = (f, res, ok) => { for (const re of res) for (const [k, v] of Object.entries(f)) if (re.test(k) && (v == null || typeof v !== 'object') && ok(v)) return v; };
      const items = [];
      for (let page = 1; page <= 20; page++) {
        progress(items.length ? `נמצאו ${items.length} עד עכשיו` : 'רגע אחד');
        const r = await fetch(`/siteapi/vouchers/received?page=${page}&perPage=50`, { credentials: 'include', headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } });
        diag.status = r.status;
        if (!r.ok) break;
        const j = await r.json();
        /* the biggest array of objects in the response is the gift list */
        let arr = [];
        const scan = (d, depth) => { if (!d || typeof d !== 'object' || depth > 4) return; if (Array.isArray(d)) { if (d.length > arr.length && d[0] && typeof d[0] === 'object') arr = d; } else Object.values(d).forEach(x => scan(x, depth + 1)); };
        scan(j, 0);
        if (page === 1) { diag.top = Object.keys(j || {}).slice(0, 15).join(','); diag.item = arr[0] ? Object.keys(flat(arr[0])).slice(0, 60).join(',') : ''; }
        items.push(...arr);
        if (arr.length < 50) break;
        await sleep(500);
      }
      diag.count = items.length;
      list = items.map(it => {
        const f = flat(it);
        return {
          name: String(find(f, [/^(name|title)$/i, /(supplier|business|brand|product|card|voucher).*(name|title)/i, /name|title/i], v => typeof v === 'string' && v.trim()) || 'מתנה').slice(0, 60),
          balance: num(find(f, [/balance|remain|יתרה/i, /amount|value|sum/i], v => num(v) !== null)),
          expiry: toDate(find(f, [/expir/i, /valid|until|end_?date|due/i], v => toDate(v) !== null)),
          code: it?.data?.serialnumber != null ? String(it.data.serialnumber) : '', /* the redeem code, confirmed against the site */
          url: it?.data?.url || '',
          supplierId: it?.data?.supplier?.id || null, /* which card type: decides where it can be redeemed */
        };
      }).filter(v => v.balance !== null);
    }
  } catch (e) { diag.error = e.message; }

  /* 2. fallback when already on the wallet page: read balances off the screen */
  if (!list?.length && location.pathname.startsWith('/myAccount/wallet')) {
    const count = () => (document.body.innerText.match(/(^|\n)\s*יתרה/g) || []).length;
    let last = -1, still = 0;
    for (let round = 0; round < 60 && still < 3; round++) {
      const n = count();
      progress(n ? `נמצאו ${n} עד עכשיו` : 'רגע אחד');
      still = n === last ? still + 1 : 0;
      last = n;
      window.scrollTo(0, document.documentElement.scrollHeight);
      for (const el of document.querySelectorAll('*')) if (el.scrollHeight > el.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(el).overflowY)) el.scrollTop = el.scrollHeight;
      await sleep(900);
    }
    window.scrollTo(0, 0);
    cover.style.display = 'none';
    const lines = document.body.innerText.split('\n').map(l => l.trim()).filter(Boolean);
    const skip = l => /₪|יתרה|לצפי|למימוש|^\d/.test(l);
    list = [];
    lines.forEach((l, i) => {
      const m = (/^יתרה:?$/.test(l) ? lines[i + 1] || '' : l.startsWith('יתרה') ? l : '').match(/₪\s*([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s*₪/);
      if (!m) return;
      let name = '';
      for (let j = i - 1; j >= Math.max(0, i - 4) && !name; j--) if (!skip(lines[j])) name = lines[j];
      list.push({ name: (name || 'מתנה').slice(0, 60), balance: num(m[1] || m[2]), expiry: null });
    });
    diag.fallback = list.length;
  }
  cover.remove();

  /* report: same look as the desktop extension */
  list = (list || []).filter(v => v.balance > 0).sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'));
  const today = new Date().setHours(0, 0, 0, 0);
  const daysOf = v => v.expiry ? Math.ceil((new Date(v.expiry + 'T00:00') - today) / 864e5) : null;
  const ils = n => { n = Math.round(n * 100) / 100; return '₪' + n.toLocaleString('he-IL', { minimumFractionDigits: n % 1 ? 2 : 0 }); };
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const short = n => n.split(/\s+-\s*|-\s+/)[0] || n; /* "BUYME ALL - מגוון אדיר…" → "BUYME ALL" */
  const badge = n => (short(n).replace(/^buyme\s*/i, '').split(/\s+/)[0] || 'BUYME').slice(0, 5).toUpperCase();
  const tint = n => ['#2b0718', '#5aa9e6', '#7a9e7e', '#c77d3a', '#8e6bbf', '#d0576b'][[...short(n)].reduce((h, c) => h + c.charCodeAt(0), 0) % 6];
  const valid = list.filter(v => { const d = daysOf(v); return d === null || d >= 0; });
  const total = valid.reduce((s, v) => s + v.balance, 0);
  const soon = valid.filter(v => { const d = daysOf(v); return d !== null && d <= 90; }), soonSum = soon.reduce((s, v) => s + v.balance, 0);
  const types = [...new Map(list.map(v => [v.supplierId || short(v.name), short(v.name)])).entries()];
  const cbtn = 'padding:3px 9px;border:1.5px solid #cc1457;border-radius:8px;background:#fff;color:#cc1457;font:700 12px system-ui;direction:ltr;cursor:pointer';
  const box = document.createElement('div');
  box.id = KEY;
  box.dir = 'rtl';
  box.style.cssText = 'position:fixed;' + PANEL + 'z-index:2147483647;background:#fdf0f4;color:#2b0718;overflow:auto;-webkit-overflow-scrolling:touch';
  const S = '#' + KEY;
  box.innerHTML = `<style>
    ${S},${S} *{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.45;letter-spacing:normal}
    ${S} button{cursor:pointer;margin:0}
    ${S} .bt-top{background:linear-gradient(90deg,transparent 24%,#ffc531 24%,#ffc531 calc(24% + 12px),transparent 0),#cc1457;color:#fff;padding:14px 16px 46px}
    ${S} .bt-row{display:flex;align-items:center;gap:8px}
    ${S} .bt-brand{flex:1;font:800 17px system-ui}
    ${S} .bt-x{width:34px;height:34px;border-radius:10px;border:0;background:rgba(255,255,255,.22);color:#fff;font-size:17px}
    ${S} .bt-sub{font-size:12px;opacity:.85}
    ${S} .bt-total{margin:-36px 12px 0;background:#fff;border-radius:16px;padding:14px 16px;box-shadow:0 6px 20px rgba(232,25,90,.12);display:flex;align-items:flex-end;justify-content:space-between;gap:8px}
    ${S} .bt-total small{display:block;color:#7a4a5e;font-size:12px}
    ${S} .bt-sum{font:800 28px system-ui;letter-spacing:-.5px}
    ${S} .bt-soon{background:#fbe3ea;color:#a80f47;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:700;white-space:nowrap}
    ${S} .bt-card{background:#fff;border-radius:14px;padding:12px;margin:10px 12px 0}
    ${S} .bt-card label{display:block;font-weight:700;font-size:14px}
    ${S} .bt-hint{font-size:12px;color:#9a7686;font-weight:400}
    ${S} .bt-card input{display:block;width:100%;margin:8px 0 0;padding:10px 12px;font:inherit;font-size:16px;font-weight:400;border:1.5px solid #e9bccb;border-radius:10px;background:#fdf0f4;color:#2b0718;-webkit-appearance:none}
    ${S} .bt-card input:focus{outline:2px solid #cc1457;border-color:#cc1457}
    ${S} [data-out]:not(:empty){margin-top:8px}
    ${S} .bt-tabs{display:flex;gap:6px;overflow-x:auto;margin:12px 12px 8px;padding-bottom:2px}
    ${S} .bt-tab{flex:none;border:0;border-radius:999px;padding:6px 12px;font:600 12px system-ui;background:#fff;color:#7a4a5e}
    ${S} .bt-tab.on{background:#2b0718;color:#fff}
    ${S} .bt-list{display:grid;gap:6px;margin:0 12px 16px}
    ${S} .bt-g{background:#fff;border-radius:12px;padding:10px 12px}
    ${S} .bt-gr{display:flex;align-items:center;gap:10px}
    ${S} .bt-ic{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;font:800 10px system-ui;color:#fff;flex:none}
    ${S} .bt-mid{flex:1;min-width:0}
    ${S} .bt-nm{font-weight:700;color:#2b0718;text-decoration:none;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    ${S} .bt-ex{display:flex;gap:6px;align-items:center;font-size:12px;color:#7a4a5e;flex-wrap:wrap}
    ${S} .bt-chip{font-size:11px;font-weight:700;border-radius:999px;padding:1px 8px;white-space:nowrap}
    ${S} .bt-red{background:#fbe3ea;color:#a80f47}${S} .bt-amb{background:#ffc531;color:#2b0718}${S} .bt-grn{background:#e6f4ea;color:#2e7d4f}${S} .bt-gry{background:#eee;color:#777}
    ${S} .bt-amt{font:800 15px system-ui;white-space:nowrap}
    ${S} .bt-code{border:1.5px solid #cc1457;color:#cc1457;background:#fff;border-radius:8px;font:700 12px system-ui;padding:5px 10px;flex:none}
    ${S} .bt-reveal{margin-top:8px;display:flex;align-items:center;gap:8px;background:#fbe3ea;border-radius:10px;padding:8px 10px}
    ${S} .bt-reveal span{flex:1;font:700 16px ui-monospace,Menlo,monospace;direction:ltr;text-align:left;letter-spacing:1px;word-break:break-all;color:#2b0718}
    ${S} .bt-copy{border:0;background:#cc1457;color:#fff;border-radius:8px;font:700 12px system-ui;padding:6px 10px}
    ${S} .bt-fold{display:flex;width:100%;align-items:center;gap:8px;border:0;background:none;padding:0;text-align:right;color:#2b0718;font:inherit}
    ${S} .bt-fold>span{flex:1}${S} .bt-fold b{display:block;font-size:14px;font-weight:700}${S} .bt-fold .bt-hint{display:block}
    ${S} .bt-fold i{font-style:normal;color:#cc1457;font-size:16px;transition:transform .2s}
    ${S} .bt-fold[aria-expanded="true"] i{transform:rotate(180deg)}
    ${S} .bt-seg{display:flex;background:#fbe3ea;border-radius:12px;padding:3px;margin-top:8px}
    ${S} .bt-seg button{flex:1;border:0;background:none;border-radius:10px;padding:8px;font:700 14px system-ui;color:#7a4a5e}
    ${S} .bt-seg button.on{background:#cc1457;color:#fff}
    ${S} .bt-sel{display:block;width:100%;margin:8px 0 0;padding:10px 12px;font:inherit;font-size:16px;border:1.5px solid #e9bccb;border-radius:10px;background:#fdf0f4;color:#2b0718}
    ${S} .bt-cats{display:flex;gap:6px;overflow-x:auto;margin:8px 0 4px;padding-bottom:2px}
    ${S} .bt-cat{flex:none;border:1px solid #e9bccb;border-radius:999px;padding:5px 11px;font:600 12px system-ui;background:#fdf0f4;color:#7a4a5e}
    ${S} .bt-cat.on{background:#2b0718;border-color:#2b0718;color:#fff}
    ${S} .bt-cnt{font-size:12px;color:#7a4a5e;margin:4px 0}
    ${S} .bt-p{padding:10px 0;border-top:1px solid #f3dde5}
    ${S} .bt-ph{display:flex;align-items:flex-start;gap:8px}
    ${S} .bt-ph b{flex:1;font-weight:700}
    ${S} .bt-pm{font-size:13px;color:#7a4a5e}
    ${S} .bt-dist{background:#ffc531;border-radius:999px;padding:1px 9px;font-size:12px;font-weight:700;white-space:nowrap}
    ${S} .bt-pb{display:flex;gap:6px;margin-top:6px}
    ${S} .bt-pb a{font:700 13px system-ui;border:1.5px solid #cc1457;color:#cc1457;border-radius:8px;padding:4px 12px;text-decoration:none}
    ${S} .bt-pb a.w{background:#cc1457;color:#fff}
    ${S} .bt-more{border:0;background:none;color:#cc1457;font:700 14px system-ui;padding:10px 0 2px}
    ${S} .bt-vw{display:flex;gap:6px;margin:8px 0 2px}
    ${S} .bt-vw button{border:1.5px solid #e9bccb;background:#fff;border-radius:8px;padding:4px 12px;font:700 13px system-ui;color:#7a4a5e}
    ${S} .bt-vw button.on{background:#2b0718;border-color:#2b0718;color:#fff}
    ${S} .bt-map{position:relative;height:380px;border-radius:14px;overflow:hidden;margin-top:6px;z-index:0;direction:ltr;background:#eeeae6}
    ${S} .bt-mapc{position:absolute;inset:0}
    ${S} .bt-me{position:absolute;right:10px;top:10px;z-index:500;width:38px;height:38px;border:0;border-radius:10px;background:#fff;box-shadow:0 2px 8px #0003;color:#2f80ed;font-size:20px}
    ${S} .bt-pop{position:absolute;left:10px;right:10px;bottom:22px;z-index:500;direction:rtl;background:#fff;border-radius:14px;padding:2px 14px;box-shadow:0 6px 20px #0003}
    ${S} .bt-pop .bt-p{border-top:0}
    ${S} .bt-empty{color:#7a4a5e;text-align:center;padding:20px}
    ${S} .bt-foot{font-size:12px;color:#9a7686;text-align:center;margin:0 12px 24px}
  </style>
  <div class="bt-top"><div class="bt-row"><div class="bt-brand">BUYME Tracker</div><button class="bt-x" data-a="close" aria-label="סגור">✕</button></div><div class="bt-sub">לחיצה על ✕ חוזרת לאתר</div></div>
  <div class="bt-total"><div><small>סה"כ בתוקף</small><div class="bt-sum">${ils(total)}</div><small>ב-<b>${valid.length}</b> שוברים</small></div>${soon.length ? `<span class="bt-soon">${ils(soonSum)} יפוג ב-90 יום</span>` : ''}</div>
  <div class="bt-card"><label>סכום הקנייה<div class="bt-hint">רשימת השוברים שיספיקו לקנייה מסודרים לפי תוקף</div><input data-in="pay" type="number" inputmode="decimal" placeholder="סכום בשקלים"></label><div data-out="pay"></div></div>
  <div class="bt-card"><label>מה מחפשים?<div class="bt-hint">נציג חנויות שמקבלות את השוברים שלך ומוכרות את זה</div><input data-in="find" type="search" placeholder="למשל: שואב, מקרר, מסעדה"></label><div data-out="find"></div></div>
  <div class="bt-card"><button class="bt-fold" data-a="fold" aria-expanded="false"><span><b>איפה לממש</b><span class="bt-hint">עסקים שמכבדים את השוברים שלך</span></span><i>▾</i></button><div data-body="near" hidden><div class="bt-seg"><button data-a="nm" data-m="near">לידי</button><button data-a="nm" data-m="reg" class="on">לפי אזור</button></div><div data-out="near"></div></div></div>
  <div class="bt-tabs">${[['all', 'הכל'], ...types.map(([k, n]) => ['t:' + k, n]), ...(soon.length ? [['soon', 'פגים בקרוב']] : [])].map(([k, n], i) => `<button class="bt-tab${i ? '' : ' on'}" data-a="tab" data-k="${esc(k)}">${esc(n)}</button>`).join('')}</div>
  <div class="bt-list"></div>
  <div class="bt-foot">לחיצה על שם מתנה פותחת אותה ב-BuyMe</div>`;
  const listEl = box.querySelector('.bt-list');
  const draw = k => {
    const shown = list.filter(v => k === 'all' || (k === 'soon' ? soon.includes(v) : 't:' + (v.supplierId || short(v.name)) === k));
    listEl.innerHTML = shown.map(v => {
      const d = daysOf(v), i = list.indexOf(v);
      const chip = d === null ? '' : d < 0 ? '<span class="bt-chip bt-gry">פג תוקף</span>' : `<span class="bt-chip ${d <= 30 ? 'bt-red' : d <= 90 ? 'bt-amb' : 'bt-grn'}">${d >= 730 ? Math.floor(d / 365) + ' שנים' : d + ' יום'}</span>`;
      let url = ''; try { url = v.url ? new URL(v.url, location.origin).href : ''; } catch {}
      if (!/^https:\/\//.test(url)) url = '';
      return `<div class="bt-g" style="${d !== null && d < 0 ? 'opacity:.55' : ''}"><div class="bt-gr"><span class="bt-ic" style="background:${tint(v.name)}">${esc(badge(v.name))}</span><div class="bt-mid">${url ? `<a class="bt-nm" href="${esc(url)}" target="_blank" rel="noopener">${esc(short(v.name))}</a>` : `<span class="bt-nm">${esc(short(v.name))}</span>`}<div class="bt-ex">${chip}${v.expiry ? `<span>עד ${v.expiry.split('-').reverse().join('/')}</span>` : ''}</div></div><span class="bt-amt">${ils(v.balance)}</span>${v.code ? `<button class="bt-code" data-a="reveal" data-i="${i}">קוד</button>` : ''}</div></div>`;
    }).join('') || `<div class="bt-empty">${diag.token === false ? 'נראה שאתה לא מחובר. התחבר ל-BuyMe והפעל שוב.' : 'לא נמצאו מתנות עם יתרה.'}</div>`;
  };
  draw('all');
  /* codes stay hidden until tapped: a code is as good as cash */
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'close') box.remove();
    if (a === 'tab') { box.querySelectorAll('.bt-tab').forEach(t => t.classList.toggle('on', t === b)); draw(b.dataset.k); }
    if (a === 'reveal') {
      const g = b.closest('.bt-g'), open = g.querySelector('.bt-reveal');
      if (open) { open.remove(); b.textContent = 'קוד'; return; }
      g.insertAdjacentHTML('beforeend', `<div class="bt-reveal"><span>${esc(list[+b.dataset.i].code)}</span><button class="bt-copy" data-a="copy" data-i="${b.dataset.i}">העתק</button></div>`);
      b.textContent = 'הסתר';
    }
    if (a === 'copy') (navigator.clipboard ? navigator.clipboard.writeText(list[+b.dataset.i].code) : Promise.reject()).then(() => { b.textContent = 'הועתק ✓'; }, () => {});
    if (a === 'fold') { const body = box.querySelector('[data-body="near"]'), open = body.hidden; body.hidden = !open; b.setAttribute('aria-expanded', open); if (open && !nst.started) { nst.started = true; drawNear().catch(nearErr); } }
    if (['nm', 'cat', 'more', 'vw', 'me'].includes(a)) nearClick(b);
    if (a === 'code') { const open = b.dataset.open === '1'; b.dataset.open = open ? '' : '1'; b.textContent = open ? 'הצג' : list[+b.dataset.i].code; b.style.fontFamily = open ? '' : 'ui-monospace,monospace'; }
  };
  document.body.appendChild(box);

  /* which gifts to use for a purchase: soonest-expiring first, until the amount is covered */
  const live = list.filter(v => !v.expiry || new Date(v.expiry + 'T00:00') >= today);
  const payOut = box.querySelector('[data-out="pay"]');
  box.querySelector('[data-in="pay"]').oninput = e => {
    const want = parseFloat(e.target.value);
    if (!(want > 0)) { payOut.innerHTML = ''; return; }
    let left = want; const use = [];
    const MIN = 10, small = live.filter(v => v.balance < MIN); /* not worth reading out a code for a few agorot */
    for (const v of live) { if (v.balance < MIN) continue; if (left <= 0) break; const take = Math.min(v.balance, left); use.push({ v, take }); left = Math.round((left - take) * 100) / 100; }
    const short = n => n.split(/\s+-\s*|-\s+/)[0] || n; /* "BUYME ALL - מגוון אדיר…" → "BUYME ALL" */
    payOut.innerHTML = `<div style="background:#fbe3ea;border-radius:10px;padding:6px 10px">${use.map(({ v, take }) => `<div style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid #e9bccb"><div style="flex:1;min-width:0"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(short(v.name))}</div><div style="font-size:13px;color:#666">${take < v.balance ? `₪${take.toLocaleString('he-IL')} מתוך ${ils(v.balance)}` : ils(take)}${v.expiry ? ` · עד ${v.expiry.split('-').reverse().join('/')}` : ''}</div></div>${v.code ? `<button data-a="code" data-i="${list.indexOf(v)}" style="${cbtn};flex:none">הצג</button>` : ''}</div>`).join('')}<b style="display:block;margin-top:6px">${left > 0 ? `חסרים ${ils(left)}` : use.length === 1 ? `שובר אחד מכסה את ${ils(want)}` : `${use.length} שוברים מכסים את ${ils(want)}`}</b><div style="color:#888;font-size:12px">כדאי לוודא שהשוברים מתקבלים בחנות, ולפעמים יש הגבלה על מספר השוברים בקנייה.</div>${small.length ? `<div style="color:#888;font-size:12px;margin-top:4px;padding-top:4px;border-top:1px dashed #e9bccb">לא כללתי ${small.length === 1 ? 'שובר אחד' : small.length + ' שוברים'} עם פחות מ-₪${MIN} (${ils(Math.round(small.reduce((a, v) => a + v.balance, 0) * 100) / 100)} בסך הכל). ${small.length === 1 ? 'הוא עדיין מופיע' : 'הם עדיין מופיעים'} ברשימה למטה.</div>` : ''}</div>`;
  };

  /* where can I buy X: BuyMe's public list of businesses that accept each card type */
  const brandsBy = {};
  const brandsFor = async id => brandsBy[id] ??= fetch(`/siteapi/brands/${id}`, { headers: { Accept: 'application/json' } }).then(r => r.json()).then(j => j.brands || []).catch(() => []);
  const ids = [...new Set(live.map(v => v.supplierId || 13438757))]; /* fallback: BUYME ALL */
  const findOut = box.querySelector('[data-out="find"]');
  let timer;
  box.querySelector('[data-in="find"]').oninput = e => {
    clearTimeout(timer);
    const words = e.target.value.trim().split(/\s+/).filter(w => w.length > 1);
    if (!words.length) { findOut.innerHTML = ''; return; }
    timer = setTimeout(async () => {
      findOut.textContent = 'מחפש…';
      /* BuyMe gives each business a list of short phrases ("מחשב נייד", "תיק למחשב"). In Hebrew the product
         comes first, so a phrase that STARTS with the query is the product itself; later in the phrase = an accessory. */
      const PRE = /^[הובלמשכ]/, SUF = ['', 'ים', 'ות', 'ת', 'י', 'ה', 'יות'];
      const tok = x => x.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
      const same = (t, w) => { /* whole word, allowing a one-letter prefix and a plural/construct ending */
        for (const x of [t, PRE.test(t) ? t.slice(1) : null]) if (x) for (const s of SUF)
          if (x === w + s || (w.length >= 4 && /[תה]$/.test(w) && x === w.slice(0, -1) + s) || (w.endsWith('ים') && x === w.slice(0, -2) + s)) return true;
        return false;
      };
      /* a business's field: its sub-categories, or its top categories when BuyMe gave it none (e.g. טיפוח ויופי) */
      const fieldsOf = b => { const s = (b.subcategories_on_brands || []).map(x => x.name); return s.length ? s : (b.categories_on_brands || []).map(x => x.name).filter(n => !/אל תפספסו|חדש על המדף|מחבקים|black|מבצע/i.test(n)); };
      const ws = words.map(w => w.toLowerCase()), every = new Map();
      for (const id of ids) for (const b of await brandsFor(id)) {
        if (!every.has(b.id)) {
          let terms = []; try { terms = JSON.parse(b.searchTerms || '[]'); } catch {}
          let head = 0, mod = 0, some = 0;
          for (const term of [b.title, b.siteSlogan || '', ...terms]) {
            const ts = tok(String(term).toLowerCase()); if (!ts.length) continue;
            const pos = ws.map(w => ts.findIndex(t => same(t, w)));
            if (pos.every(p => p >= 0)) pos[0] === 0 ? head++ : mod++; else if (pos[0] === 0) some++;
          }
          every.set(b.id, { b, head, mod, some, subs: fieldsOf(b), cards: new Set() });
        }
        every.get(b.id).cards.add(id);
      }
      const E = [...every.values()];
      let main = E.filter(h => h.head), partial = false;
      if (!main.length && ws.length > 1) { main = E.filter(h => h.some); partial = main.length > 0; }
      /* the field (sub-category) the product matches agree on; only when there is a clear winner */
      const votes = {}; for (const h of main) for (const x of h.subs) votes[x] = (votes[x] || 0) + 1 / h.subs.length; /* a one-field business votes more firmly */
      const v = Object.entries(votes).sort((a, b) => b[1] - a[1]);
      const field = v.length && (v.length === 1 || v[0][1] > v[1][1] + 0.01) ? v[0][0] : null;
      const inF = h => field && h.subs.includes(field) ? 1 : 0;
      main.sort((a, b) => inF(b) - inF(a) || b.head - a.head);
      /* with a clear field, matches outside it are usually a different sense of the word (מחשבות, משקפי מחשב) */
      const inside = main.filter(inF).length, also = field && inside >= 2 && inside / main.length >= 0.6 ? main.filter(h => !inF(h)) : [];
      if (also.length) main = main.filter(inF);
      main.splice(15);
      const used = new Set([...main, ...also].map(h => h.b.id)), acc = partial ? [] : E.filter(h => !h.head && h.mod);
      const more = field ? E.filter(h => !used.has(h.b.id) && !h.mod && h.subs.includes(field)) : [];
      const safe = u => /^https:\/\//.test(u || '') ? u : null;
      const row = ({ b, cards }) => {
        const mine = live.filter(v => cards.has(v.supplierId || 13438757)), sum = mine.reduce((s, v) => s + v.balance, 0), link = safe(b.siteLink || b.siteAddress);
        return `<div style="padding:6px 0;border-bottom:1px solid #e6e6e6"><b>${link ? `<a href="${esc(link)}" target="_blank" rel="noopener" style="color:#cc1457">${esc(b.title)}</a>` : esc(b.title)}</b> <span style="color:#666;font-size:13px">${b.online_redeem ? '· גם באונליין' : '· בחנות'}${b.siteSlogan ? ' · ' + esc(b.siteSlogan) : ''}</span><div style="font-size:13px;color:#444">יש לך כאן ${ils(Math.round(sum * 100) / 100)} ב-${mine.length} שוברים</div></div>`;
      };
      const box = l => `<div style="background:#f7f7f7;border-radius:10px;padding:6px 10px;margin-top:4px">${l.map(row).join('')}</div>`;
      const group = (title, l, open) => l.length ? `<details${open ? ' open' : ''} style="margin-top:8px"><summary style="font-size:14px;font-weight:600;cursor:pointer">${title} (${l.length})</summary>${box(l.slice(0, 12))}</details>` : '';
      findOut.innerHTML = main.length || acc.length
        ? `${partial ? '<div style="font-size:12px;color:#888;margin-bottom:4px">לא מצאתי חנות שמתאימה לכל המילים. אלה חנויות שמתאימות לחלק מהן:</div>' : ''}${main.length ? box(main) : '<div style="color:#666">לא מצאתי חנות שמוכרת בדיוק את זה.</div>'}${group(`עוד חנויות בתחום ${esc(field || '')}`, more, true)}${group('מוצרים נלווים', acc, !main.length)}${group('אולי גם', also, false)}`
        : '<div style="color:#666">לא נמצא עסק מתאים. נסה מילה אחרת, למשל "חשמל".</div>';
    }, 400);
  };

  /* where to redeem: by region, or near me. Addresses are BuyMe's; coordinates for them are prepared
     once a week in our repo (geo.json), so the user's location never leaves the phone. */
  const GEO = 'https://buymetracker.github.io/buyme-tracker/geo.json';
  const nearOut = box.querySelector('[data-out="near"]');
  const nst = { mode: 'reg', view: 'map', region: null, cat: '', shown: 20, pos: null, geo: null, all: null, map: null, lf: null };
  const allBrands = async () => nst.all ??= (async () => { const m = new Map(); for (const list of await Promise.all(ids.map(brandsFor))) for (const b of list) m.set(b.id, b); return [...m.values()]; })();
  const catOf = b => ((b.subcategories_on_brands || [])[0] || {}).shortName || ((b.subcategories_on_brands || [])[0] || {}).name || '';
  const regsOf = b => (b.supplier_regions || []).map(r => r.name);
  const ONLINE = 'מימוש אונליין';
  const km = (a, b) => { const R = 6371, t = x => x * Math.PI / 180, dl = t(b[0] - a[0]), dn = t(b[1] - a[1]); const h = Math.sin(dl / 2) ** 2 + Math.cos(t(a[0])) * Math.cos(t(b[0])) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const fmtKm = d => d < 1 ? Math.round(d * 1000 / 50) * 50 + ' מ׳' : (d < 10 ? d.toFixed(1) : Math.round(d)) + ' ק״מ';
  const safeU = u => /^https:\/\//.test(u || '') ? u : null;
  const place = (b, d, ap) => { /* ap: only the town is known, so the distance is rough */
    const a = b.googleMapAddr, q = encodeURIComponent((a && !/^[^,]+$/.test(a) ? '' : b.title + ' ') + (a || '')), branches = safeU(b.siteAddress), site = safeU(b.siteLink);
    const meta = [catOf(b), a || (branches ? 'סניפים באזור' : regsOf(b).includes(ONLINE) ? 'מימוש אונליין' : '')].filter(Boolean).join(' · ');
    const btns = a ? `<a class="w" href="https://waze.com/ul?q=${q}&navigate=yes" target="_blank" rel="noopener">Waze</a><a href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">מפות</a>` : branches ? `<a href="${esc(branches)}" target="_blank" rel="noopener">רשימת סניפים</a>` : site ? `<a href="${esc(site)}" target="_blank" rel="noopener">לאתר</a>` : '';
    return `<div class="bt-p"><div class="bt-ph"><b>${esc(b.title)}</b>${d != null ? `<span class="bt-dist">${ap ? '~' : ''}${fmtKm(d)}</span>` : ''}</div><div class="bt-pm">${esc(meta)}</div>${btns ? `<div class="bt-pb">${btns}</div>` : ''}</div>`;
  };
  /* map view: Leaflet is kept in our repo and loaded only when the map is opened; tiles come from OpenStreetMap */
  const LF = 'https://buymetracker.github.io/buyme-tracker/vendor/leaflet/';
  const loadLeaflet = () => window.L && window.L.map ? Promise.resolve(window.L) : nst.lf ??= new Promise((ok, no) => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = LF + 'leaflet.css'; document.head.appendChild(l);
    const s = document.createElement('script'); s.src = LF + 'leaflet.js'; s.onload = () => ok(window.L); s.onerror = () => { nst.lf = null; no(new Error('לא הצלחתי לטעון את המפה')); }; document.head.appendChild(s);
  });
  const drawMap = async list => {
    const wrap = nearOut.querySelector('.bt-map'), el = wrap.querySelector('.bt-mapc'), pop = wrap.querySelector('.bt-pop');
    const L = await loadLeaflet();
    const map = nst.map = L.map(el, { zoomControl: false, preferCanvas: true, attributionControl: false }).setView(nst.pos, 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
    L.control.attribution({ prefix: false }).addAttribution('&copy; OpenStreetMap').addTo(map);
    L.circleMarker(nst.pos, { radius: 8, color: '#fff', weight: 3, fillColor: '#2f80ed', fillOpacity: 1 }).addTo(map);
    L.circle(nst.pos, { radius: 60, stroke: false, fillColor: '#2f80ed', fillOpacity: .15 }).addTo(map);
    const base = { radius: 8, color: '#fff', weight: 2.5, fillColor: '#cc1457', fillOpacity: 1 }, hot = { radius: 12, color: '#cc1457', weight: 3.5, fillColor: '#ffc531', fillOpacity: 1 };
    let sel = null;
    for (const { b, d, ap } of list) {
      const m = L.circleMarker(nst.geo[b.id].slice(0, 2), base).addTo(map);
      m.on('click', e => { L.DomEvent.stopPropagation(e); if (sel) sel.setStyle(base); sel = m.setStyle(hot); m.bringToFront(); pop.innerHTML = place(b, d, ap); pop.hidden = false; });
    }
    map.on('click', () => { if (sel) sel.setStyle(base); sel = null; pop.hidden = true; });
    setTimeout(() => map.invalidateSize(), 50);
  };
  const nearErr = e => { nearOut.innerHTML = '<div class="bt-cnt">משהו השתבש (' + esc(String(e && e.message || e)) + ').</div>'; };
  const drawNear = async () => {
    box.querySelectorAll('[data-a="nm"]').forEach(x => x.classList.toggle('on', x.dataset.m === nst.mode));
    nearOut.innerHTML = '<div class="bt-cnt">טוען את רשימת העסקים…</div>';
    let all; try { all = await allBrands(); } catch { all = null; }
    if (!all || !all.length) { nst.all = null; nearOut.innerHTML = '<div class="bt-cnt">לא הצלחתי לטעון את רשימת העסקים.</div><button class="bt-more" data-a="nm" data-m="' + nst.mode + '">נסו שוב</button>'; return; }
    let pool, head = '', note = '';
    if (nst.mode === 'reg') {
      const cnt = {}; all.forEach(b => regsOf(b).forEach(r => { cnt[r] = (cnt[r] || 0) + 1; }));
      const regs = Object.keys(cnt).sort((a, b) => (a === ONLINE) - (b === ONLINE) || cnt[b] - cnt[a]);
      nst.region ??= regs[0];
      head = `<select class="bt-sel" data-in="reg">${regs.map(r => `<option${r === nst.region ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select>`;
      pool = all.filter(b => regsOf(b).includes(nst.region)).map(b => ({ b }));
      /* single-address places first, then chains, then online */
      pool.sort((x, y) => (!x.b.googleMapAddr) - (!y.b.googleMapAddr) || (!x.b.siteAddress) - (!y.b.siteAddress));
    } else {
      if (!nst.pos) {
        nearOut.innerHTML = '<div class="bt-cnt">מבקש את המיקום שלך…</div>';
        try { nst.pos = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(p => ok([p.coords.latitude, p.coords.longitude]), no, { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 })); }
        catch (err) {
          /* a page can ask again, but once the browser or the phone said no, only the user can undo it in settings */
          const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua);
          const how = ios && /CriOS/.test(ua) ? 'בהגדרות של האייפון: <b>אפליקציות ← Chrome ← מיקום ← בזמן השימוש ביישום</b>.'
            : ios ? 'בהגדרות של האייפון: <b>אפליקציות ← Safari ← מיקום ← שאל</b>. ואז ב-Safari: <b>aA ← הגדרות אתר ← מיקום ← אפשר</b>.'
            : /Android/.test(ua) ? 'בשורת הכתובת לוחצים על הסמל משמאל ל-buyme.co.il ← <b>הרשאות ← מיקום ← אפשר</b>.'
            : 'בשורת הכתובת לוחצים על הסמל ליד buyme.co.il ומאשרים <b>מיקום</b>.';
          nearOut.innerHTML = `<div class="bt-cnt" style="font-size:14px;line-height:1.6">${err && err.code === 3 ? 'לקח יותר מדי זמן לקבל מיקום.' : 'הטלפון לא נתן לדוח לקבל מיקום.'} כדי לאשר: ${how}</div><button class="bt-more" data-a="nm" data-m="near">אישרתי, נסה שוב</button>`;
          return;
        }
      }
      try { nst.geo ??= await fetch(GEO).then(r => r.json()); } catch { nearOut.innerHTML = '<div class="bt-cnt">לא הצלחתי לטעון את מפת העסקים. נסו שוב בעוד רגע.</div>'; return; }
      pool = all.filter(b => nst.geo[b.id]).map(b => ({ b, d: km(nst.pos, nst.geo[b.id]), ap: nst.geo[b.id].length > 2 })).sort((x, y) => x.d - y.d);
      const chains = all.filter(b => !nst.geo[b.id] && b.siteAddress).length;
      note = chains ? `<div class="bt-cnt">${chains === 1 ? 'ויש עוד רשת אחת עם סניפים. אותה' : `ויש עוד ${chains} רשתות עם סניפים. אותן`} אפשר למצוא ב"לפי אזור".</div>` : '';
    }
    const cats = {}; pool.forEach(({ b }) => { const c = catOf(b); if (c) cats[c] = (cats[c] || 0) + 1; });
    const top = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => x[0]);
    if (nst.cat && !top.includes(nst.cat)) nst.cat = '';
    const list = nst.cat ? pool.filter(({ b }) => catOf(b) === nst.cat) : pool;
    if (nst.map) { nst.map.remove(); nst.map = null; }
    const isMap = nst.mode === 'near' && nst.view === 'map';
    const views = nst.mode === 'near' ? `<div class="bt-vw">${[['map', 'מפה'], ['list', 'רשימה']].map(([v, t]) => `<button data-a="vw" data-v="${v}" class="${v === nst.view ? 'on' : ''}">${t}</button>`).join('')}</div>` : '';
    nearOut.innerHTML = views + head + `<div class="bt-cats">${['', ...top].map(c => `<button class="bt-cat${c === nst.cat ? ' on' : ''}" data-a="cat" data-c="${esc(c)}">${c ? esc(c) : 'הכל'}</button>`).join('')}</div>`
      + (isMap ? '<div class="bt-map"><div class="bt-mapc"></div><button class="bt-me" data-a="me" aria-label="חזרה למיקום שלי">◎</button><div class="bt-pop" hidden></div></div>' + note
      : `<div class="bt-cnt">${nst.mode === 'near' ? (nst.cat ? esc(nst.cat) + ' לידך' : 'לידך') + ', מהקרוב לרחוק' : `${list.length} עסקים`}</div>`
      + (list.slice(0, nst.shown).map(({ b, d, ap }) => place(b, d, ap)).join('') || '<div class="bt-cnt">לא נמצאו עסקים.</div>')
      + (list.length > nst.shown ? `<button class="bt-more" data-a="more">הצג עוד (${list.length - nst.shown})</button>` : '') + note);
    if (isMap) await drawMap(list);
    const sel = nearOut.querySelector('[data-in="reg"]'); if (sel) sel.onchange = e => { nst.region = e.target.value; nst.shown = 20; drawNear().catch(nearErr); };
  };
  const nearClick = b => {
    const a = b.dataset.a;
    if (a === 'nm') { nst.mode = b.dataset.m; nst.shown = 20; }
    if (a === 'cat') { nst.cat = b.dataset.c; nst.shown = 20; }
    if (a === 'more') nst.shown += 20;
    if (a === 'vw') nst.view = b.dataset.v;
    if (a === 'me') { if (nst.map) nst.map.setView(nst.pos, 15); return; }
    drawNear().catch(nearErr);
  };
})();
