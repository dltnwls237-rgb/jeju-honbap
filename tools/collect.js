/* 제주 혼밥 지도 · 요즘 뜨는 여행지 매일 수집 도구
   사용법: 각 사이트 검색 화면을 연 뒤 이 파일 내용을 그 페이지 콘솔(또는 javascript 실행)에 붙여넣고
   await JT.run('threads'|'x'|'tiktok'|'insta', {hours:36}) 을 실행한다.
   결과: {posts:[{id,t,x}], ...}. 집계는 JT.count(posts, places) 로 한다 (places = data/trip.json 의 places). */
window.JT = (() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const AD = /조건|ㅈㄱ|오프\s|라인\s?[A-Za-z0-9]|광고|협찬|원고료|체험단|소정의|숙소\s?(예약|문의)|펜션|풀빌라|렌트카|렌터카|객실|예약\s?문의|DM\s?주세요|할인\s?이벤트|오픈\s?이벤트|스냅\s?(촬영|예약)/;
  const grabbers = {
    threads: () => [...document.querySelectorAll('[data-pressable-container]')].map(c => {
      const a = c.querySelector('a[href*="/post/"]'); const tm = c.querySelector('time');
      return a && { id: a.getAttribute('href').split('?')[0], u: 'https://www.threads.com' + a.getAttribute('href').split('?')[0], h: (a.getAttribute('href').match(/@([^/]+)/) || [])[1] || '', t: tm?.getAttribute('datetime') || '', x: c.innerText.replace(/\s+/g, ' ').slice(0, 900) };
    }).filter(Boolean),
    x: () => [...document.querySelectorAll('article[data-testid="tweet"]')].map(c => {
      const a = c.querySelector('a[href*="/status/"]'); const tm = c.querySelector('time');
      return a && { id: a.getAttribute('href').split('?')[0].split('/analytics')[0], u: 'https://x.com' + a.getAttribute('href').split('?')[0].split('/analytics')[0], h: a.getAttribute('href').split('/')[1] || '', t: tm?.getAttribute('datetime') || '', x: (c.querySelector('[data-testid="tweetText"]')?.innerText || c.innerText).replace(/\s+/g, ' ').slice(0, 900) };
    }).filter(Boolean),
    tiktok: () => [...document.querySelectorAll('a[href*="/video/"]')].map(a => {
      const id = (a.href.match(/\/video\/(\d+)/) || [])[1]; if (!id) return null;
      const sec = Number(BigInt(id) >> 32n); let box = a; for (let k = 0; k < 4 && box.parentElement; k++) box = box.parentElement;
      return { id: 'tt' + id, u: a.href.split('?')[0], h: (a.href.match(/@([^/]+)/) || [])[1] || '', t: new Date(sec * 1000).toISOString(), x: (box.innerText || '').replace(/\s+/g, ' ').slice(0, 600) };
    }).filter(Boolean),
  };
  async function scroll(site, { hours = 36, max = 1500, wait = 1100 } = {}) {
    const posts = {}; const cut = Date.now() - hours * 3600e3; let n0 = 0, stale = 0;
    for (let i = 0; i < max; i++) {
      grabbers[site]().forEach(p => { if (!posts[p.id]) posts[p.id] = p; });
      window.scrollTo(0, document.body.scrollHeight); await sleep(wait);
      const ts = Object.values(posts).map(p => Date.parse(p.t)).filter(Boolean);
      const n = Object.keys(posts).length; if (n === n0) { if (++stale > 20) break; } else stale = 0; n0 = n;
      if (site !== 'tiktok' && ts.length && Math.min(...ts) < cut) break;
    }
    return Object.values(posts);
  }
  async function insta({ hours = 36, max = 120 } = {}) {
    // 인스타 키워드 검색 화면(예: /explore/search/keyword/?q=%23제주여행)에서 실행. 화면의 게시물 링크를 모아 각 게시물 페이지에서 날짜·본문을 읽는다.
    const codes = new Set(); let stale = 0;
    for (let i = 0; i < 40 && codes.size < max; i++) {
      const n0 = codes.size;
      document.querySelectorAll('a[href*="/p/"],a[href*="/reel/"]').forEach(a => { const c = a.getAttribute('href').split('/').filter(Boolean).pop(); if (c) codes.add(c); });
      window.scrollTo(0, document.body.scrollHeight); await sleep(1500); if (codes.size === n0 && ++stale > 4) break;
    }
    const cut = Date.now() - hours * 3600e3, out = [], ta = document.createElement('textarea');
    for (const c of [...codes].slice(0, max)) {
      try {
        const t = await (await fetch('/p/' + c + '/')).text();
        const m = t.match(/<meta property="og:description" content="([^"]*)"/); if (!m) continue;
        ta.innerHTML = m[1]; const d = ta.value; const dm = d.match(/ - [^-]+ - ([A-Z][a-z]+ \d{1,2}, \d{4}):/);
        if (!dm) continue; const day = Date.parse(dm[1] + ' 12:00 GMT+0900'); if (day < cut - 12 * 3600e3) continue;
        out.push({ id: 'ig' + c, u: 'https://www.instagram.com/p/' + c + '/', h: (d.match(/comments? - ([^ ]+) - /) || [])[1] || '', t: new Date(day).toISOString(), x: d.slice(0, 900) });
      } catch (e) {}
      await sleep(400);
    }
    return out;
  }
  function count(posts, places, src) {
    // 반환: out {day: {placeIndex: n}}, tot {day: [수집, 광고제외]}, links {placeIndex: [{s,u,h,d}] 최신순}
    const out = {}, tot = {}, links = {};
    [...posts].sort((a, b) => String(b.t).localeCompare(String(a.t))).forEach(p => {
      const t = Date.parse(p.t); if (!t) return; const day = new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
      tot[day] = tot[day] || [0, 0]; tot[day][0]++; if (AD.test(p.x)) return; tot[day][1]++;
      const xs = p.x.replace(/\s+/g, ''); places.forEach((pl, i) => { const r = new RegExp(pl.re); if (r.test(p.x) || r.test(xs)) { out[day] = out[day] || {}; out[day][i] = (out[day][i] || 0) + 1; (links[i] = links[i] || []).push({ s: src, u: p.u, h: p.h, d: day }); } });
    });
    return { out, tot, links };
  }
  return { scroll, insta, count, AD };
})();
