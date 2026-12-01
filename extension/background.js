// Clicking the icon opens BuyMe (or reuses an open BuyMe tab) and runs the same report as the phone bookmark.
// The report script is loaded from GitHub, so the extension picks up every update without reinstalling.
const SRC = 'https://buymetracker.github.io/buyme-tracker/t.js';

const loaded = tabId => new Promise(ok => {
  const done = (id, info) => { if (id === tabId && info.status === 'complete') { chrome.tabs.onUpdated.removeListener(done); ok(); } };
  chrome.tabs.onUpdated.addListener(done);
  chrome.tabs.get(tabId, t => { if (t.status === 'complete') { chrome.tabs.onUpdated.removeListener(done); ok(); } });
});

chrome.action.onClicked.addListener(async active => {
  let tab = active.url && active.url.startsWith('https://buyme.co.il/') ? active
    : (await chrome.tabs.query({ url: 'https://buyme.co.il/*' }))[0];
  if (tab) await chrome.tabs.update(tab.id, { active: true });
  else tab = await chrome.tabs.create({ url: 'https://buyme.co.il/' });
  await loaded(tab.id);
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    world: 'MAIN',
    args: [SRC],
    func: src => {
      const s = document.createElement('script');
      s.charset = 'utf-8';
      s.src = src + '?' + Date.now();
      s.onerror = () => alert('לא הצלחתי לטעון את BUYME Tracker');
      document.body.appendChild(s);
    },
  });
});
