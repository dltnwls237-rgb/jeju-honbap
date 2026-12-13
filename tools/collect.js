/* 제주 혼밥 지도 · 요즘 뜨는 여행지 매일 수집 도구
   사용법: 각 사이트 검색 화면을 연 뒤 이 파일 내용을 그 페이지 콘솔(또는 javascript 실행)에 붙여넣고
   await JT.run('threads'|'x'|'tiktok'|'insta', {hours:36}) 을 실행한다.
   결과: {posts:[{id,t,x}], ...}. 집계는 JT.count(posts, places) 로 한다 (places = data/trip.json 의 places). */
window.JT = (() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const AD = /광고|협찬|원고료|체험단|소정의|숙소\s?(예약|문의)|펜션|풀빌라|렌트카|렌터카|객실|예약\s?문의|DM\s?주세요|할인\s?이벤트|오픈\s?이벤트|스냅\s?(촬영|예약)/;
  const grabbers = {
    threads: () => [...document.querySelectorAll('[data-pressable-container]')].map(c => {
      const a = c.querySelector('a[href*="/post/"]'); const tm = c.querySelector('time');
      return a && { id: a.getAttribute('href').split('?')[0], t: tm?.getAttribute('datetime') || '', x: c.innerText.replace(/\s+/g, ' ').slice(0, 900) };
    }).filter(Boolean),
    x: () => [...document.querySelectorAll('article[data-testid="tweet"]')].map(c => {
      const a = c.querySelector('a[href*="/status/"]'); const tm = c.querySelector('time');
      return a && { id: a.getAttribute('href').split('?')[0].split('/analytics')[0], t: tm?.getAttribute('datetime') || '', x: (c.querySelector('[data-testid="tweetText"]')?.innerText || c.innerText).replace(/\s+/g, ' ').slice(0, 900) };
    }).filter(Boolean),
    tiktok: () => [...document.querySelectorAll('a[href*="/video/"]')].map(a => {
      const id = (a.href.match(/\/video\/(\d+)/) || [])[1]; if (!id) return null;
      const sec = Number(BigInt(id) >> 32n); const box = a.closest('[class*="DivItemContainer"],[data-e2e="search_video-item"],div') || a;
      const cap = (box.parentElement?.innerText || a.innerText || '').replace(/\s+/g, ' ').slice(0, 600);
      return { id: 'tt' + id, t: new Date(sec * 1000).toISOString(), x: cap };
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
  async function insta(tag, { hours = 36 } = {}) {
    // 로그인된 인스타 웹에서 해시태그 최근 글을 가져온다 (www.instagram.com 페이지에서 실행)
    const r = await fetch(`/api/v1/tags/web_info/?tag_name=${encodeURIComponent(tag)}`, { headers: { 'x-ig-app-id': '936619743392459' }, credentials: 'include' });
    const j = await r.json(); const out = []; const cut = Date.now() - hours * 3600e3;
    const walk = o => { if (!o || typeof o !== 'object') return; if (o.taken_at && (o.code || o.pk)) { const t = o.taken_at * 1000; if (t >= cut) out.push({ id: 'ig' + (o.code || o.pk), t: new Date(t).toISOString(), x: (o.caption?.text || '').replace(/\s+/g, ' ').slice(0, 900) }); return; } Object.values(o).forEach(walk); };
    walk(j); const m = {}; out.forEach(p => m[p.id] = p); return Object.values(m);
  }
  function count(posts, places) {
    // 반환: {day: {placeIndex: n}}, tot: {day: [수집, 광고제외]}
    const out = {}, tot = {};
    posts.forEach(p => {
      const t = Date.parse(p.t); if (!t) return; const day = new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
      tot[day] = tot[day] || [0, 0]; tot[day][0]++; if (AD.test(p.x)) return; tot[day][1]++;
      places.forEach((pl, i) => { if (new RegExp(pl.re).test(p.x)) { out[day] = out[day] || {}; out[day][i] = (out[day][i] || 0) + 1; } });
    });
    return { out, tot };
  }
  return { scroll, insta, count, AD };
})();
