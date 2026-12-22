/* 키리 시리즈 사이트: 플러그인 미리보기
 * 타임라인 클립을 누르면 위 모니터에서 그 플러그인을 쓰는 모습을 짧게 자동 재생 (반복)
 * 녹화 영상·캡처 그림 없이 전부 화면 요소(DOM)로 그리고 움직임
 * 왼쪽 = 패널(실제 패널 모양을 단순하게), 오른쪽 = 프로그램 모니터
 * 좌표는 전부 무대(16:9) 기준 %, 글자 크기는 cqw
 */
window.KiriDemo = (function () {
  const T = 8;                       // 한 바퀴 길이(초)
  const A = 'demo/';                 // 소리 폴더
  let st = null, anims = [], paused = false, clicks = [], raf = 0, lastT = 0, M = false;   // M = 휴대폰 (세로 배치)
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 그리기 도우미 ----------
  function box(p, x, y, w, h, cls, html, css) {
    const e = document.createElement('div');
    e.className = cls || '';
    let s = '';
    if (x != null) s += 'left:' + x + '%;';
    if (y != null) s += 'top:' + y + '%;';
    if (w != null) s += 'width:' + w + '%;';
    if (h != null) s += 'height:' + h + '%;';
    e.style.cssText = s + (css || '');
    if (html != null) e.innerHTML = html;
    p.appendChild(e); return e;
  }
  // 키프레임: [[초, {css}], ...] → 빠진 속성은 앞뒤 값으로 채움
  function K(e, frames, opt) {
    frames = frames.slice().sort((a, b) => a[0] - b[0]);
    const keys = new Set(); frames.forEach(f => Object.keys(f[1]).forEach(k => k !== 'easing' && keys.add(k)));
    const first = {}; keys.forEach(k => { const f = frames.find(f => k in f[1]); first[k] = f[1][k]; });
    const last = Object.assign({}, first), kf = [];
    frames.forEach(([t, p]) => {
      const o = { offset: Math.max(0, Math.min(1, t / T)) };
      keys.forEach(k => { if (k in p) last[k] = p[k]; o[k] = last[k]; });
      if (p.easing) o.easing = p.easing;
      kf.push(o);
    });
    if (kf[0].offset > 0) { const o = Object.assign({}, kf[0], { offset: 0 }); delete o.easing; kf.unshift(o); }
    if (kf[kf.length - 1].offset < 1) { const o = Object.assign({}, kf[kf.length - 1], { offset: 1 }); delete o.easing; kf.push(o); }
    const a = e.animate(kf, Object.assign({ duration: T * 1000, iterations: Infinity, fill: 'both' }, opt || {}));
    anims.push(a); return a;
  }
  const show = (e, t0, t1, d) => { d = d || .25; const f = [[0, { opacity: 0 }], [t0, { opacity: 0 }], [t0 + d, { opacity: 1 }]]; if (t1 != null) f.push([t1, { opacity: 1 }], [t1 + d, { opacity: 0 }]); return K(e, f); };
  const hide = (e, t0, t1, d) => { d = d || .25; const f = [[0, { opacity: 1 }], [t0, { opacity: 1 }], [t0 + d, { opacity: 0 }]]; if (t1 != null) f.push([t1, { opacity: 0 }], [t1 + d, { opacity: 1 }]); return K(e, f); };
  const pop = (e, t0, t1) => K(e, [[0, { opacity: 0, transform: 'scale(.8)' }], [t0, { opacity: 0, transform: 'scale(.8)' }], [t0 + .16, { opacity: 1, transform: 'scale(1.04)' }], [t0 + .28, { opacity: 1, transform: 'scale(1)' }]].concat(t1 != null ? [[t1, { opacity: 1, transform: 'scale(1)' }], [t1 + .2, { opacity: 0, transform: 'scale(.95)' }]] : []));
  const on = (e, t0, t1) => K(e, [[0, { opacity: 0 }], [t0, { opacity: 0 }], [t0 + .01, { opacity: 1 }]].concat(t1 != null ? [[t1, { opacity: 1 }], [t1 + .01, { opacity: 0 }]] : []));
  // 글자를 한 자씩 (타자 치듯)
  function typed(el, text, t0, dt, t1) {
    el.innerHTML = '';
    [...text].forEach((c, i) => { const s = document.createElement('span'); s.textContent = c; el.appendChild(s); on(s, t0 + i * dt, t1); });
  }
  // 요소 가운데 → 무대 % 좌표 (커서·물결 자리)
  function at(el, fx, fy) {
    const r = el.getBoundingClientRect(), s = st.getBoundingClientRect();
    return [(r.left + r.width * (fx == null ? .5 : fx) - s.left) / s.width * 100, (r.top + r.height * (fy == null ? .5 : fy) - s.top) / s.height * 100];
  }

  // 패널 (실제 키리 패널처럼: 어두운 바탕, 코랄 버튼). html은 안쪽 내용
  function panel(title, html, o) {
    o = o || {};
    if (M) o = Object.assign({}, o, { x: 3, y: 6, w: 94, h: 52 });   // 휴대폰: 위쪽 전체
    const e = box(st, o.x == null ? 1.5 : o.x, o.y == null ? 9 : o.y, o.w || 46.5, o.h || 74, 'kp',
      '<div class="kh"><span>' + title + '</span><em>' + (o.sub || '') + '</em></div><div class="kb">' + html + '</div>');
    box(st, e.style.left ? parseFloat(e.style.left) : 1.5, (o.y == null ? 9 : o.y) - 4.6, 40, 4, 'mlab', '패널: ' + title);
    return { el: e, q: s => e.querySelector(s), qa: s => [...e.querySelectorAll(s)] };
  }
  // 프로그램 모니터
  function mon(label, o) {
    o = o || {};
    const ar = st.clientWidth / st.clientHeight || 16 / 9;          // 무대 가로/세로
    const w = M ? 94 : 48.5, x = M ? 3 : 50.2, h = w * 9 / 16 * ar, y = M ? 64.5 : (100 - h) / 2 - 1;
    box(st, x, y - 4.6, w, 4, 'mlab', '프로그램: ' + label);
    const e = box(st, x, y, w, h, 'mn');
    return {
      el: e, x, y, w, h,
      chip(text, t0, t1, right) { const c = box(e, right ? null : 2, 3, null, null, 'chip', text, right ? 'right:2%' : ''); show(c, t0, t1, .2); return c; }
    };
  }
  // 무대 배경: 방 (벽 + 바닥 + 선반), 원하는 색
  function room(p, wall, floor) {
    const r = box(p, 0, 0, 100, 100, 'sc', null, 'background:' + (wall || '#d9d2c5'));
    box(r, 0, 74, 100, 26, '', null, 'background:' + (floor || '#b9a98f'));
    box(r, 8, 22, 22, 3, '', null, 'background:#a2876a;border-radius:.2cqw');
    box(r, 10, 12, 5, 10, '', null, 'background:#6f8f73;border-radius:.3cqw .3cqw 0 0');
    box(r, 17, 15, 4, 7, '', null, 'background:#c86f5b;border-radius:.3cqw .3cqw 0 0');
    box(r, 72, 16, 18, 26, '', null, 'background:#efe9df;border:.35cqw solid #fff;border-radius:.3cqw');
    return r;
  }
  // 사람 (머리 + 몸). cx = 가운데 x%, bottom = 바닥 y%, w = 너비%
  function person(p, cx, bottom, w, shirt, o) {
    o = o || {};
    const e = box(p, cx - w / 2, null, w, null, 'pp', null, 'bottom:' + (100 - bottom) + '%;aspect-ratio:3/4');
    const body = box(e, 8, 55, 84, 45, '', null, 'background:' + shirt + ';border-radius:42% 42% 6% 6%');
    const head = box(e, 27, 19, 46, null, 'hd', null, 'aspect-ratio:1;background:' + (o.skin || '#f1c9b0') + ';border-radius:50%');
    box(head, 0, 0, 100, 42, '', null, 'background:' + (o.hair || '#2d2526') + ';border-radius:50% 50% 30% 30% / 70% 70% 30% 30%');
    const eyes = [box(head, 28, 50, 9, 9, 'eye', null, 'background:#2a2122;border-radius:50%'), box(head, 63, 50, 9, 9, 'eye', null, 'background:#2a2122;border-radius:50%')];
    const mouth = box(head, 40, 72, 20, 7, '', null, 'background:#b5524a;border-radius:0 0 1cqw 1cqw');
    return { el: e, body, head, eyes, mouth };
  }
  function caption(text) { box(st, 1.5, 88.5, 97, null, 'dcap', text); }
  function toast(x, y, text, t0, t1) { if (M) { x = 4; y = 52.5; } const e = box(st, x, y, null, null, 'toast', text); pop(e, t0, t1); return e; }
  // 진행 막대 (요소 안에 채워짐)
  function fill(el, t0, t1, label) {
    el.innerHTML = '<i></i><span>' + (label || '') + '</span>'; el.classList.add('kprog');
    K(el.firstChild, [[0, { width: '0%' }], [t0, { width: '0%' }], [t1, { width: '100%' }]]);
    return el;
  }
  // 커서: [[초, x, y, 클릭?], ...]  (클릭이면 딸깍 소리)
  function cursor(pts) {
    const e = box(st, pts[0][1], pts[0][2], null, null, 'cur', '<svg viewBox="0 0 20 28"><path d="M1 1 L1 25 L7.2 19.2 L11.6 28.6 L16 26.6 L11.7 17.6 L20 17.6 Z"/></svg>');
    const f = []; pts.forEach(p => f.push([p[0], { left: p[1] + '%', top: p[2] + '%', easing: 'cubic-bezier(.45,0,.2,1)' }]));
    K(e, f);
    const cl = pts.filter(p => p[3]);
    if (cl.length) {
      const sf = [[0, { transform: 'scale(1)' }]];
      cl.forEach(p => sf.push([p[0], { transform: 'scale(1)' }], [p[0] + .08, { transform: 'scale(.82)' }], [p[0] + .2, { transform: 'scale(1)' }]));
      K(e.firstChild, sf);
      cl.forEach(p => {
        clicks.push(p[0]);
        const r = box(st, p[1], p[2], null, null, 'rip');
        K(r, [[0, { opacity: 0, transform: 'translate(-50%,-50%) scale(.2)' }], [p[0], { opacity: 0, transform: 'translate(-50%,-50%) scale(.2)' }], [p[0] + .05, { opacity: .9, transform: 'translate(-50%,-50%) scale(.4)' }], [p[0] + .45, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.4)' }]]);
      });
    }
    return e;
  }
  const go = (t, xy, click) => [t, xy[0], xy[1], click ? 1 : 0];
  let OFF = [94, 82];                                     // 화면 아래쪽 쉬는 자리
  const fadeAll = () => K(st.querySelector('.fade') || box(st, 0, 0, 100, 100, 'fade'), [[0, { opacity: 1 }], [.3, { opacity: 0 }], [T - .35, { opacity: 0 }], [T, { opacity: 1 }]]);
  // 누를 때 버튼이 잠깐 눌린 모양
  const press = (el, t) => K(el, [[0, { filter: 'brightness(1)' }], [t, { filter: 'brightness(1)' }], [t + .06, { filter: 'brightness(1.35)' }], [t + .3, { filter: 'brightness(1)' }]]);

  // ---------- 플러그인별 장면 ----------
  const btn = (t, p, id) => '<span class="kbtn' + (p ? ' p' : '') + '"' + (id ? ' data-k="' + id + '"' : '') + '>' + t + '</span>';
  const D = {
    search() {
      const p = panel('키리펙트', '<div class="ki big" data-k="q"><b>⌕</b> <span data-k="qt"></span></div>' +
        '<div class="klist">' + [['V 효과', 'Black &amp; White', '흑백'], ['V 효과', 'Tint', '색조'], ['V 효과', 'Lumetri Color', 'Lumetri 색상'], ['프리셋', '흑백 + 비네팅', '내 프리셋']].map((r, i) =>
          '<div class="kl' + (i === 0 ? ' sel' : '') + '" data-k="r' + i + '"><span class="tag">' + r[0] + '</span><span class="nm">' + r[1] + '<small>' + r[2] + '</small></span></div>').join('') + '</div>' +
        '<div class="km">↵ 적용 · ↑↓ 이동 · Esc 닫기</div>', { sub: 'Ctrl+Space' });
      typed(p.q('[data-k=qt]'), '흑백', .8, .25);
      p.qa('.kl').forEach((r, i) => show(r, 1.35 + i * .06, null, .15));
      const m = mon('01');
      const sc = box(m.el, 0, 0, 100, 100, 'sc'); room(sc); person(sc, 50, 100, 34, '#4f6fb3');
      K(sc, [[0, { filter: 'grayscale(0)' }], [2.4, { filter: 'grayscale(0)' }], [2.7, { filter: 'grayscale(1)' }], [T - .5, { filter: 'grayscale(1)' }], [T, { filter: 'grayscale(0)' }]]);
      const key = box(st, 0, 0, null, null, 'key', '↵ Enter'); const kp = at(p.q('[data-k=r0]'), .85, .5); key.style.left = kp[0] + '%'; key.style.top = kp[1] + '%';
      pop(key, 2.1, 2.9);
      toast(52, 80, 'Black &amp; White 넣었어요', 2.6, T - .8);
      caption('Ctrl+Space로 효과 이름을 치고 Enter. 고른 클립에 바로 들어가요');
    },
    pad() {
      const names = ['블러', '흑백', '확대 인', '흔들기', '쇼츠 가이드', '조정 레이어', '페이드 인', '정지 화면'];
      const p = panel('키리패드', '<div class="kgrid">' + names.map((n, i) => '<span class="kbtn tall" data-k="b' + i + '"><i style="background:' + ['#7c8cff', '#9a9aa6', '#46dba0', '#ffb072', '#e0695a', '#c3a6ff', '#5ec8f2', '#f2d45e'][i] + '"></i>' + n + '</span>').join('') + '</div>' +
        '<div class="km">버튼 한 번에 효과·모션·레이어</div>');
      const b = p.q('[data-k=b4]'); press(b, 2.2);
      const m = mon('02 (세로)');
      const sc = box(m.el, 0, 0, 100, 100, 'sc', null, 'background:#111');
      const v = box(sc, 35.9, 0, 28.2, 100, '', null, 'overflow:hidden'); room(v, '#cfd8d6', '#9fb1ad'); person(v, 50, 100, 80, '#e0695a');
      const g = box(sc, 35.9, 0, 28.2, 100, 'guide');
      box(g, 0, 0, 100, 11, 'gz'); box(g, 0, 79, 100, 21, 'gz'); box(g, 84, 40, 16, 39, 'gz');
      box(g, 4, 11, 76, 68, 'gs');
      show(g, 2.45, T - .5, .2);
      cursor([[0, ...OFF], go(1.4, at(b)), go(2.2, at(b), 1), go(3.2, [40, 80]), [T, ...OFF]]);
      toast(4, 80, '쇼츠 화면 가이드를 올렸어요', 2.6, T - .8);
      caption('자주 쓰는 효과·이징·쇼츠 가이드를 버튼 한 번에');
    },
    emote() {
      const em = ['😂', '😍', '😮', '😭', '😡', '👍', '🔥', '✨', '💦', '❓', '❗', '🎉', '😎', '🤔', '🥺', '💯'];
      const p = panel('키리모지', '<div class="ki"><b>⌕</b> 이모지 검색: 웃음, ㅋㅋ</div><div class="kemo">' + em.map((e, i) => '<span data-k="e' + i + '">' + e + '</span>').join('') + '</div>' +
        '<div class="kr"><span class="seg"><span>정지</span><span class="on">움직임</span></span><span class="km">크기 25%</span></div>');
      const e0 = p.q('[data-k=e0]');
      K(e0, [[0, { background: 'transparent' }], [1.5, { background: 'transparent' }], [1.6, { background: '#3a3a42' }], [2.6, { background: '#3a3a42' }], [2.8, { background: 'transparent' }]]);
      const m = mon('01');
      const sc = box(m.el, 0, 0, 100, 100, 'sc'); room(sc, '#e3d9e8', '#b8a7c0'); person(sc, 46, 100, 34, '#6fa36f');
      const big = box(sc, 62, 12, null, null, 'emo', '😂');
      K(big, [[0, { opacity: 0, transform: 'scale(.3) rotate(-12deg)' }], [2.4, { opacity: 0, transform: 'scale(.3) rotate(-12deg)' }], [2.6, { opacity: 1, transform: 'scale(1.15) rotate(6deg)' }], [2.75, { transform: 'scale(1) rotate(0)' }],
        [3.3, { transform: 'scale(1.06) rotate(-4deg)' }], [3.9, { transform: 'scale(1) rotate(3deg)' }], [4.5, { transform: 'scale(1.06) rotate(-4deg)' }], [5.1, { transform: 'scale(1) rotate(3deg)' }], [T - .6, { opacity: 1 }], [T - .4, { opacity: 0 }]]);
      cursor([[0, ...OFF], go(1, at(p.q('[data-k=e5]'))), go(1.5, at(e0)), go(2.3, at(e0), 1), go(3.2, [40, 82]), [T, ...OFF]]);
      caption('이모지에 올려서 미리 보고, 누르면 재생헤드 자리에 바로 들어가요');
    },
    caption() {
      const p = panel('키리자막', '<div class="kc"><div class="kr"><b>자동 자막</b><span class="km">Whisper · 한국어</span></div>' +
        '<div class="kr"><span class="seg"><span class="on">시퀀스 전체</span><span>인·아웃</span></span></div><div class="kprog" data-k="pg"></div></div>' +
        '<div class="kr">' + btn('받아쓰기 시작', 1, 'go') + '</div>' +
        '<div class="kc klines" data-k="ln"><div>오늘 소개할 건 키리자막이에요</div><div>받아쓰기부터 자막 배치까지</div><div>버튼 하나면 끝나요</div></div>');
      fill(p.q('[data-k=pg]'), 1.7, 3.2, '받아쓰는 중');
      p.qa('[data-k=ln] div').forEach((d, i) => show(d, 3.2 + i * .15, null, .15));
      press(p.q('[data-k=go]'), 1.4);
      const m = mon('인터뷰');
      const sc = box(m.el, 0, 0, 100, 100, 'sc'); room(sc, '#d8dde6', '#a9b2c0'); const pr = person(sc, 50, 100, 34, '#3f4a5e');
      K(pr.mouth, [0, .3, .6, .9, 1.2, 1.5, 1.8, 2.1, 2.4, 2.7, 3, 3.3, 3.6, 3.9, 4.2, 4.5, 4.8, 5.1, 5.4, 5.7, 6, 6.3, 6.6, 6.9, 7.2, 7.5].map((t, i) => [t, { height: (i % 2 ? 12 : 5) + '%' }]));
      [['오늘 소개할 건 키리자막이에요', 3.5, 4.9], ['받아쓰기부터 자막 배치까지', 4.9, 6.3], ['버튼 하나면 끝나요', 6.3, T - .5]].forEach(([s, a, b]) => {
        const t = box(m.el, 0, 80, 100, null, 'sub', '<span>' + s + '</span>'); show(t, a, b, .12);
      });
      cursor([[0, ...OFF], go(1, at(p.q('[data-k=go]'))), go(1.4, at(p.q('[data-k=go]')), 1), go(2.4, [30, 90]), [T, ...OFF]]);
      caption('말소리를 받아써서 자막 클립으로 줄줄이 넣어줘요');
    },
    talk() {
      const lines = [['나', '오늘 편집 끝났어?'], ['민지', '아직… 자막이 너무 많아'], ['나', '키리 써봐 ㅋㅋ'], ['민지', '헐 진짜 금방 되네']];
      const p = panel('키리채팅', '<div class="kr"><span class="seg"><span class="on">대본</span><span>대화</span><span>스타일</span></span></div>' +
        '<div class="kc kscript">' + lines.map(l => '<div><b>' + l[0] + ':</b> ' + l[1] + '</div>').join('') + '</div>' +
        '<div class="kr">' + btn('타임라인에 넣기', 1, 'go') + '</div>');
      const m = mon('02 (쇼츠)');
      const sc = box(m.el, 0, 0, 100, 100, 'sc', null, 'background:#111');
      const ph = box(sc, 35.9, 0, 28.2, 100, 'phone');
      box(ph, 0, 0, 100, 9, 'ph-top', '민지');
      lines.forEach((l, i) => {
        const me = l[0] === '나', b = box(ph, me ? null : 6, 14 + i * 17, null, null, 'bub' + (me ? ' me' : ''), l[1], me ? 'right:6%' : '');
        K(b, [[0, { opacity: 0, transform: 'translateY(30%)' }], [2.3 + i * .9, { opacity: 0, transform: 'translateY(30%)' }], [2.5 + i * .9, { opacity: 1, transform: 'translateY(0)' }], [T - .5, { opacity: 1 }], [T - .3, { opacity: 0 }]]);
      });
      const g = p.q('[data-k=go]'); press(g, 1.6);
      cursor([[0, ...OFF], go(1.2, at(g)), go(1.6, at(g), 1), go(2.4, [40, 85]), [T, ...OFF]]);
      toast(4, 80, '대본을 대화 영상으로 넣었어요', 2.1, T - .8);
      caption('"이름: 할 말" 대본만 쓰면 메신저 대화 화면 영상이 돼요');
    },
    track() {
      const p = panel('키리트래킹', '<div class="kc"><div class="km">모니터에서 따라갈 곳을 한 번 누르세요</div><div class="kr"><span class="seg"><span class="on">위치</span><span>위치+크기</span></span></div></div>' +
        '<div class="kr">' + btn('따라가기 실행', 1, 'go') + btn('고정 실행') + '</div><div class="kprog" data-k="pg"></div>' +
        '<div class="km">위 트랙의 스티커·자막이 같이 따라가요</div>');
      const m = mon('01');
      const sc = box(m.el, 0, 0, 100, 100, 'sc'); room(sc, '#d6e3d3', '#a3b79f');
      const pr = person(sc, 30, 100, 26, '#c97b3f');
      const mv = [[0, { left: '17%' }], [3.4, { left: '17%' }], [T - .6, { left: '60%', easing: 'ease-in-out' }]];
      K(pr.el, mv);
      const tag = box(sc, 0, 2, null, null, 'tagk', '⭐ 주인공');
      K(tag, [[0, { left: '20%', opacity: 0 }], [2.9, { left: '20%', opacity: 0 }], [3.1, { opacity: 1 }], [3.4, { left: '20%' }], [T - .6, { left: '63%', easing: 'ease-in-out', opacity: 1 }], [T - .4, { opacity: 0 }]]);
      const dot = box(sc, 30, 34, null, null, 'tdot'); show(dot, 1.3, 3.2, .1);
      fill(p.q('[data-k=pg]'), 2.6, 3.4, '따라가는 중');
      const g = p.q('[data-k=go]'); press(g, 2.4);
      const face = [m.x + m.w * .30, m.y + m.h * .36];
      cursor([[0, ...OFF], go(.9, face), go(1.25, face, 1), go(2, at(g)), go(2.4, at(g), 1), go(3.2, [40, 85]), [T, ...OFF]]);
      caption('따라갈 곳을 한 번 누르면, 위에 올린 스티커가 계속 따라가요');
    },
    cut() {
      const p = panel('키리컷', '<div class="kc"><div class="kr"><b>무음 자르기</b><span class="km">소리 크기 기준</span></div>' +
        '<div class="kr"><span class="seg"><span class="on">소리 크기</span><span>사람 말 (Whisper)</span></span></div><div class="kprog" data-k="pg"></div></div>' +
        '<div class="kr">' + btn('무음 찾기', 1, 'go') + '</div><div class="kc"><div class="kr"><b>방송 하이라이트</b><span class="km">채팅이 터진 곳</span></div></div>');
      const m = mon('시퀀스 01'); m.el.classList.add('tlm');
      const segs = [[0, 18], [24, 16], [46, 13], [64, 20], [89, 11]], gaps = [[18, 6], [40, 6], [59, 5], [84, 5]];
      const tl = box(m.el, 3, 30, 94, 40, 'tlx');
      box(tl, 0, 0, 7, 46, 'tlab', 'V1'); box(tl, 0, 54, 7, 46, 'tlab', 'A1');
      let shift = 0;
      segs.forEach(([x, w], i) => {
        const v = box(tl, 8 + x * .92, 2, w * .92, 42, 'tv'), a = box(tl, 8 + x * .92, 56, w * .92, 42, 'ta');
        [v, a].forEach(e => K(e, [[0, { transform: 'translateX(0)' }], [4.2, { transform: 'translateX(0)' }], [5, { transform: 'translateX(-' + (shift / w * 100).toFixed(1) + '%)', easing: 'cubic-bezier(.3,0,.2,1)' }]]));
        if (i < gaps.length) shift += gaps[i][1];
      });
      gaps.forEach(([x, w]) => { const g = box(tl, 8 + x * .92, 0, w * .92, 100, 'gap'); K(g, [[0, { opacity: 0 }], [2.4, { opacity: 0 }], [2.8, { opacity: 1 }], [4.2, { opacity: 1 }], [4.6, { opacity: 0 }]]); });
      fill(p.q('[data-k=pg]'), 1.7, 2.6, '무음 찾는 중');
      m.chip('무음 4곳 · 5.6초 줄였어요', 5, T - .5);
      const g = p.q('[data-k=go]'); press(g, 1.4);
      cursor([[0, ...OFF], go(1, at(g)), go(1.4, at(g), 1), go(2.4, [40, 85]), [T, ...OFF]]);
      caption('말 없는 구간을 찾아서 잘라내고 앞뒤를 붙여줘요');
    },
    shorts() {
      const p = panel('키리쇼츠', '<div class="kc"><div class="kr"><span class="km">대상</span><span class="seg"><span class="on">얼굴 자동</span><span>직접 지정</span></span></div>' +
        '<div class="kr"><span class="km">반응</span><span class="seg"><span>느긋</span><span class="on">보통</span><span>빠름</span></span></div><div class="kprog" data-k="pg"></div></div>' +
        '<div class="kr">' + btn('분석', 0, 'an') + btn('쇼츠 시퀀스 만들기', 1, 'go') + '</div>');
      const m = mon('02');
      const sc = box(m.el, 0, 0, 100, 100, 'sc'); room(sc, '#e6dccd', '#bfae94');
      const pr = person(sc, 28, 100, 26, '#7a5fb0');
      K(pr.el, [[0, { left: '15%' }], [1, { left: '15%' }], [4, { left: '55%', easing: 'ease-in-out' }], [6, { left: '40%', easing: 'ease-in-out' }], [T, { left: '15%', easing: 'ease-in-out' }]]);
      const crop = box(sc, 0, 0, 31.6, 100, 'crop');
      K(crop, [[0, { opacity: 0, left: '12.4%' }], [3.2, { opacity: 0, left: '12.4%' }], [3.4, { opacity: 1 }], [4, { left: '52.4%', easing: 'ease-in-out' }], [6, { left: '37.4%', easing: 'ease-in-out' }], [T - .4, { opacity: 1 }], [T, { left: '12.4%', opacity: 0 }]]);
      fill(p.q('[data-k=pg]'), 1.3, 2.7, '얼굴 찾는 중');
      const a = p.q('[data-k=an]'), g = p.q('[data-k=go]'); press(a, 1.1); press(g, 3);
      cursor([[0, ...OFF], go(.8, at(a)), go(1.1, at(a), 1), go(2.6, at(g)), go(3, at(g), 1), go(3.8, [40, 88]), [T, ...OFF]]);
      m.chip('9:16 · 얼굴을 따라가요', 3.5, T - .5, true);
      caption('가로 영상을 쇼츠 세로로. 화면 속 사람을 따라 잘라줘요');
    },
    layout() {
      const lays = ['고르게', '왼쪽 크게', '위 크게'].map((t, i) => '<span' + (i === 1 ? ' data-k="big"' : '') + '>' + t + '</span>').join('');
      const p = panel('키리레이아웃', '<div class="kc"><div class="km">클립 3개 골랐어요 · 1920×1080</div><div class="kr"><span class="seg">' + lays + '</span></div></div>' +
        '<div class="kr">' + btn('자동 균등 배치', 1, 'go') + '</div><div class="kr"><span class="km">모서리</span><span class="seg"><span>0</span><span data-k="rad">24</span></span></div>');
      const m = mon('합방');
      box(m.el, 0, 0, 100, 100, '', null, 'background:#000');
      const cams = [['#e6dccd', '#bfae94', '#7a5fb0'], ['#dfe6ea', '#aeb9c0', '#e0695a'], ['#e9e4d8', '#c3b8a0', '#4f7f8f']];
      // 칸: 처음엔 셋 다 전체 화면(맨 위만 보임) → 왼쪽 크게 → 경계 끌기
      const A = [[0, 0, 100, 100], [0, 0, 100, 100], [0, 0, 100, 100]];
      const B = [[1.5, 2.5, 60, 95], [63, 2.5, 35.5, 46], [63, 51.5, 35.5, 46]];
      const C = [[1.5, 2.5, 52, 95], [55, 2.5, 43.5, 46], [55, 51.5, 43.5, 46]];
      const css = r => ({ left: r[0] + '%', top: r[1] + '%', width: r[2] + '%', height: r[3] + '%' });
      cams.forEach((c, i) => {
        const v = box(m.el, 0, 0, 100, 100, 'sc', null, 'overflow:hidden;z-index:' + (3 - i));
        const sc = box(v, -10, 0, 120, 100, ''); room(sc, c[0], c[1]); person(sc, 50, 100, 26, c[2]);
        K(v, [[0, Object.assign(css(A[i]), { borderRadius: '0cqw' })], [2.1, css(A[i])], [2.7, Object.assign(css(B[i]), { easing: 'cubic-bezier(.3,0,.2,1)' })],
              [3.6, { borderRadius: '0cqw' }], [3.9, { borderRadius: '1.4cqw' }], [5, css(B[i])], [5.8, Object.assign(css(C[i]), { easing: 'ease-in-out' })], [T - .4, css(C[i])], [T, Object.assign(css(A[i]), { borderRadius: '0cqw' })]]);
      });
      const edge = box(m.el, 61.5, 40, .8, 20, '', null, 'background:#fff;border-radius:1cqw;z-index:5');
      K(edge, [[0, { opacity: 0, left: '62%' }], [4.4, { opacity: 0 }], [4.6, { opacity: 1, left: '62%' }], [5, { left: '62%' }], [5.8, { left: '54%', easing: 'ease-in-out' }], [T - .5, { opacity: 1 }], [T - .3, { opacity: 0 }]]);
      const big = p.q('[data-k=big]'), g = p.q('[data-k=go]'), rad = p.q('[data-k=rad]');
      K(big, [[0, { background: 'transparent' }], [1, { background: 'transparent' }], [1.05, { background: '#e0695a', color: '#fff' }]]);
      K(rad, [[0, { background: 'transparent' }], [3.5, { background: 'transparent' }], [3.55, { background: '#e0695a', color: '#fff' }]]);
      press(g, 2);
      const e0 = [m.x + m.w * .62, m.y + m.h * .5], e1 = [m.x + m.w * .54, m.y + m.h * .5];
      cursor([[0, ...OFF], go(.8, at(big)), go(1, at(big), 1), go(1.7, at(g)), go(2, at(g), 1), go(3.2, at(rad)), go(3.5, at(rad), 1), go(4.7, e0), go(5, e0, 1), go(5.8, e1), [T, ...OFF]]);
      m.chip('경계를 끌면 칸 크기가 바뀌어요', 5, T - .5, true);
      caption('합방 화면을 칸에 나눠 넣고, 모서리·구분선까지. 경계를 끌어서 크기 조절');
    },
    faceblur() {
      const p = panel('키리모자이크', '<div class="kc"><div class="kr"><span class="tagb">★ 주인공 박스</span><span class="km">+ 수동 마스크</span></div><div class="kprog" data-k="pg"></div></div>' +
        '<div class="kr">' + btn('얼굴 분석 시작', 1, 'go') + '</div><div class="kr"><span class="km">스타일</span><span class="seg"><span class="on">모자이크</span><span>블러</span></span></div>');
      const m = mon('04');
      const sc = box(m.el, 0, 0, 100, 100, 'sc'); room(sc, '#dfe6ea', '#aeb9c0');
      const ps = [person(sc, 22, 100, 22, '#8a6d5a', { hair: '#5a4030' }), person(sc, 50, 100, 26, '#e0695a'), person(sc, 78, 100, 22, '#4f7f8f', { hair: '#1e1e1e' })];
      const star = box(ps[1].head, -12, -12, 124, 124, 'starbox'); show(star, 1.2, T - .5, .15);
      [ps[0], ps[2]].forEach(q => {
        const mz = box(q.head, -4, -4, 108, 108, 'mosaic', Array.from({ length: 16 }, (_, i) => '<i style="background:' + ['#e2b9a0', '#cfa387', '#f0cdb6', '#b98d73', '#3b3030', '#d7ad93'][(i * 7 + 3) % 6] + '"></i>').join(''));
        show(mz, 3.4, T - .5, .2);
      });
      fill(p.q('[data-k=pg]'), 1.6, 3.2, '얼굴 찾는 중');
      const g = p.q('[data-k=go]'); press(g, 1.3);
      cursor([[0, ...OFF], go(.9, at(g)), go(1.3, at(g), 1), go(2.3, [40, 88]), [T, ...OFF]]);
      caption('얼굴을 찾아서 모자이크. 주인공 박스를 그리면 그 사람만 빼줘요');
    },
    deflicker() {
      const p = panel('키리디플리커', '<div class="kc"><div class="km">선택한 클립 불러오기 · 05 깜빡임.mp4</div><div class="kwave" data-k="wv">' + Array.from({ length: 40 }, (_, i) => '<i style="height:' + (20 + Math.abs(Math.sin(i * 1.7)) * 70) + '%"></i>').join('') + '</div></div>' +
        '<div class="kr">' + btn('깜빡임 분석', 1, 'go') + '</div><div class="km" data-k="res">60Hz 조명 깜빡임 · 줄무늬 찾음</div>');
      show(p.q('[data-k=res]'), 2.8);
      K(p.q('[data-k=wv]'), [[0, { opacity: .35 }], [1.6, { opacity: .35 }], [2.6, { opacity: 1 }]]);
      const m = mon('05 깜빡임');
      const sc = box(m.el, 0, 0, 100, 100, 'sc'); room(sc, '#e9e4d8', '#c3b8a0'); person(sc, 50, 100, 30, '#5a7fb0');
      const fl = box(sc, 0, 0, 100, 100, '', null, 'background:#000');
      const f = [[0, { opacity: 0 }]]; for (let t = .1; t < 3.3; t += .12) f.push([t, { opacity: (Math.round(t * 100) % 3 === 0) ? .28 : .04 }]); f.push([3.35, { opacity: 0 }]);
      K(fl, f);
      const band = box(sc, 0, -40, 100, 140, 'bands'); K(band, [[0, { opacity: .5, transform: 'translateY(0)' }], [3.2, { opacity: .5, transform: 'translateY(28%)' }], [3.4, { opacity: 0 }]]);
      m.chip('보정 전', 0, 3.2, true); m.chip('보정 후', 3.4, T - .6, true);
      const g = p.q('[data-k=go]'); press(g, 1.3);
      cursor([[0, ...OFF], go(.9, at(g)), go(1.3, at(g), 1), go(2.3, [40, 88]), [T, ...OFF]]);
      caption('형광등·LED 깜빡임과 줄무늬를 분석해서 효과로 눌러줘요');
    },
    grab() {
      const p = panel('키링크', '<div class="kr"><span class="ki" data-k="url" style="flex:1"></span>' + btn('가져오기', 1, 'go') + '</div>' +
        '<div class="kr"><span class="seg"><span>4K</span><span class="on">FHD</span><span>HD</span></span><span class="km">재생헤드에 넣기</span></div>' +
        '<div class="kc"><div class="km">고양이 브이로그 · 03:12</div><div class="kprog" data-k="pg"></div></div>');
      typed(p.q('[data-k=url]'), 'youtube.com/watch?v=kiri', .4, .04);
      fill(p.q('[data-k=pg]'), 1.8, 3.6, '받는 중');
      const m = mon('02');
      box(m.el, 0, 44, 100, null, 'empty', '클립 없음');
      const sc = box(m.el, 0, 0, 100, 100, 'sc'); room(sc, '#f0e2c8', '#d2b98f');
      const cat = box(sc, 40, 52, 20, 30, '', null, 'background:#e8a25a;border-radius:45% 45% 20% 20%');
      box(cat, 8, -18, 26, 30, '', null, 'background:#e8a25a;clip-path:polygon(50% 0,100% 100%,0 100%)'); box(cat, 66, -18, 26, 30, '', null, 'background:#e8a25a;clip-path:polygon(50% 0,100% 100%,0 100%)');
      box(cat, 25, 30, 10, 10, '', null, 'background:#2a2122;border-radius:50%'); box(cat, 65, 30, 10, 10, '', null, 'background:#2a2122;border-radius:50%');
      show(sc, 3.7, T - .5, .2);
      const g = p.q('[data-k=go]'); press(g, 1.6);
      cursor([[0, ...OFF], go(1.2, at(g)), go(1.6, at(g), 1), go(2.4, [40, 88]), [T, ...OFF]]);
      toast(52, 80, '재생헤드 위치에 넣었어요', 3.8, T - .8);
      caption('링크를 붙여넣고 가져오기. 받은 영상이 타임라인에 바로 들어가요');
    },
    paste() {
      const p = panel('키리클립보드', '<div class="kr"><span class="kcard" data-k="f8"><b>붙여넣기</b><em>F8</em><small>클립보드 → 재생헤드</small></span><span class="kcard" data-k="f7"><b>프레임 복사</b><em>F7</em><small>지금 화면 → 클립보드</small></span></div>' +
        '<div class="kr"><span class="km">자동 모드</span><span class="ktog"></span></div><div class="km">최근</div><div class="krecent" data-k="rc"><span></span><span></span></div>');
      const m = mon('02');
      const sc = box(m.el, 0, 0, 100, 100, 'sc'); room(sc, '#e5d6d0', '#bea69a'); person(sc, 50, 100, 30, '#3f8a7a');
      const fl = box(m.el, 0, 0, 100, 100, 'shot'); K(fl, [[0, { opacity: 0 }], [1.55, { opacity: 0 }], [1.6, { opacity: .7 }], [2, { opacity: 0 }]]);
      const rc = p.q('[data-k=rc] span'); const th = box(rc, 0, 0, 100, 100, 'thumbk', null, 'position:absolute'); show(th, 2.1);
      box(th, 0, 0, 100, 100, '', null, 'background:#e5d6d0'); box(th, 0, 74, 100, 26, '', null, 'background:#bea69a'); box(th, 38, 30, 24, 70, '', null, 'background:#3f8a7a;border-radius:40% 40% 0 0');
      toast(4, 80, '지금 프레임을 복사했어요 · 카톡에 바로 붙여넣기', 1.7, 3.6);
      const v2 = box(st, m.x, m.y + m.h + 1.5, m.w, null, 'mini', 'V2 · 붙여넣은 이미지 5초'); show(v2, 4.7, T - .5);
      const f5 = p.q('[data-k=f7]'), f6 = p.q('[data-k=f8]'); press(f5, 1.5); press(f6, 4.4);
      cursor([[0, ...OFF], go(1.1, at(f5)), go(1.5, at(f5), 1), go(3.9, at(f6)), go(4.4, at(f6), 1), go(5.2, [40, 88]), [T, ...OFF]]);
      caption('F7로 지금 화면을 복사, F8로 복사한 그림을 타임라인에');
    },
    puppet() {
      const p = panel('키리퍼펫', '<div class="kstage" data-k="sg"></div><div class="kr"><label class="km">● 움직임 녹화</label><span class="spc"></span>' + btn('자동 움직임') + btn('핀 복사') + '</div>', { sub: '캐릭터.png' });
      const sg = p.q('[data-k=sg]');
      const doll = (host, s) => {
        const d = box(host, 50 - 15 * s, null, 30 * s, null, 'doll', null, 'aspect-ratio:3/5;bottom:8%');
        box(d, 30, 0, 40, 24, '', null, 'background:#f1c9b0;border-radius:50%');
        box(d, 30, 26, 40, 40, '', null, 'background:#4f6fb3;border-radius:.6cqw');
        box(d, 33, 66, 14, 32, '', null, 'background:#3a3a44;border-radius:.4cqw'); box(d, 53, 66, 14, 32, '', null, 'background:#3a3a44;border-radius:.4cqw');
        const la = box(d, -12, 28, 44, 9, 'arm', null, 'background:#4f6fb3;border-radius:1cqw;transform-origin:100% 50%');
        const ra = box(d, 68, 28, 44, 9, 'arm', null, 'background:#4f6fb3;border-radius:1cqw;transform-origin:0 50%');
        return { d, la, ra };
      };
      const small = doll(sg, .55), mm = mon('Character'), big = doll(box(mm.el, 0, 0, 100, 100, 'sc', null, 'background:#26262b'), .78);
      const up = [[0, { transform: 'rotate(0)' }], [2, { transform: 'rotate(0)' }], [3, { transform: 'rotate(-55deg)', easing: 'ease-out' }], [4, { transform: 'rotate(-35deg)' }], [5, { transform: 'rotate(-60deg)' }], [6, { transform: 'rotate(-40deg)' }], [T - .4, { transform: 'rotate(-40deg)' }], [T, { transform: 'rotate(0)' }]];
      K(small.ra, up); K(big.ra, up);
      [[50, 8], [50, 36], [8, 33]].forEach(([x, y], i) => show(box(small.d, x, y, null, null, 'pin'), .5 + i * .2, null, .1));
      show(box(small.ra, 92, 50, null, null, 'pin y'), 1.1, null, .1);   // 오른손 핀은 팔이랑 같이 움직임
      const hand = at(small.ra, 1, .5);
      cursor([[0, ...OFF], go(1.6, hand), go(2, hand, 1), [3, hand[0] - 1.5, hand[1] - 5.5], [4, hand[0] - .8, hand[1] - 3.8], [5, hand[0] - 1.8, hand[1] - 6], [6, hand[0] - 1.1, hand[1] - 4.2], go(6.8, [40, 88]), [T, ...OFF]]);
      toast(52, 80, '끄는 동안의 움직임을 키프레임으로 녹화해요', 3.2, T - .8);
      caption('그림에 핀을 찍고 끌면 그 부분이 움직여요 (베타)');
    },
    voice() {
      const p = panel('키리오디오', '<div class="kc"><div class="kr"><b>고른 오디오 클립</b><span class="km">인터뷰_원본.wav</span></div></div>' +
        '<div class="kr"><span class="seg"><span class="on">소음 제거</span><span>목소리만</span><span>배경음만</span><span>BGM 검사</span></span></div>' +
        '<div class="kprog" data-k="pg"></div><div class="kr">' + btn('시작', 1, 'go') + '</div>');
      const m = mon('오디오 A1'); m.el.classList.add('tlm');
      const wv = box(m.el, 4, 20, 92, 60, 'awave');
      for (let i = 0; i < 64; i++) {
        const speech = (i > 8 && i < 22) || (i > 30 && i < 44) || (i > 50 && i < 60);
        const hgt = speech ? 30 + Math.abs(Math.sin(i * 1.3)) * 60 : 0, noise = 14 + Math.abs(Math.sin(i * 3.1)) * 10;
        const b = box(wv, i * 100 / 64, null, 100 / 64 * .6, null, 'ab', null, 'top:50%;height:' + Math.max(hgt, noise) + '%;transform:translateY(-50%)');
        if (!speech) K(b, [[0, { height: noise + '%' }], [3.2, { height: noise + '%' }], [3.8, { height: '2%' }], [T - .5, { height: '2%' }], [T, { height: noise + '%' }]]);
      }
      m.chip('소음 -24dB', 3.9, T - .5, true);
      fill(p.q('[data-k=pg]'), 1.6, 3.4, '소음 지우는 중');
      const g = p.q('[data-k=go]'); press(g, 1.3);
      cursor([[0, ...OFF], go(.9, at(g)), go(1.3, at(g), 1), go(2.3, [40, 88]), [T, ...OFF]]);
      caption('잡음만 지우거나, 목소리·배경음을 나누거나, BGM 저작권까지 확인해요');
    },
    glam() {
      const p = panel('키리뽀샵', '<div class="kc">' + [['얼굴 갸름', 'a'], ['눈 크게', 'b'], ['피부 보정', 'c']].map(r => '<div class="kr"><span class="km kw">' + r[0] + '</span><span class="sl" data-k="' + r[1] + '"><i></i></span></div>').join('') + '</div>' +
        '<div class="kr"><span class="seg"><span class="on">자연스럽게</span><span>또렷하게</span></span></div><div class="kr">' + btn('얼굴 분석 시작', 1, 'go') + '</div>');
      [['a', 1.5, 3.2, 45], ['b', 3.2, 4.6, 35], ['c', 4.6, 5.8, 55]].forEach(([k, t0, t1, v]) => K(p.q('[data-k=' + k + '] i'), [[0, { width: '0%' }], [t0, { width: '0%' }], [t1, { width: v + '%' }], [T - .5, { width: v + '%' }], [T, { width: '0%' }]]));
      const m = mon('셀카');
      const sc = box(m.el, 0, 0, 100, 100, 'sc'); room(sc, '#f2dfe2', '#d6bcc0');
      const face = box(sc, 34, 8, 32, null, '', null, 'aspect-ratio:.85;background:#f1c9b0;border-radius:50% 50% 46% 46%');
      box(face, -4, -6, 108, 45, '', null, 'background:#3a2a2a;border-radius:50% 50% 20% 20%');
      const eyes = [box(face, 22, 50, 16, null, '', null, 'aspect-ratio:1;background:#2a2122;border-radius:50%'), box(face, 62, 50, 16, null, '', null, 'aspect-ratio:1;background:#2a2122;border-radius:50%')];
      box(face, 38, 76, 24, 5, '', null, 'background:#c25e5a;border-radius:0 0 1cqw 1cqw');
      const sp = box(face, 15, 66, 70, 14, 'spots', '<i></i><i></i><i></i><i></i>');
      K(face, [[0, { transform: 'scaleX(1)' }], [1.5, { transform: 'scaleX(1)' }], [3.2, { transform: 'scaleX(.88)' }], [T - .5, { transform: 'scaleX(.88)' }], [T, { transform: 'scaleX(1)' }]]);
      eyes.forEach(e => K(e, [[0, { transform: 'scale(1)' }], [3.2, { transform: 'scale(1)' }], [4.6, { transform: 'scale(1.3)' }], [T - .5, { transform: 'scale(1.3)' }], [T, { transform: 'scale(1)' }]]));
      hide(sp, 4.6, T - .3, 1);
      const g = p.q('[data-k=go]'); press(g, 1.1);
      cursor([[0, ...OFF], go(.7, at(g)), go(1.1, at(g), 1), go(2, [40, 88]), [T, ...OFF]]);
      caption('얼굴 갸름, 눈 크게, 피부 보정을 얼굴을 따라가며 (베타)');
    }
  };

  // ---------- 소리: BGM + 클릭 소리 (클립을 눌러서 시작하니까 브라우저가 소리를 허락함) ----------
  const AU = { on: true, ctx: null, click: null, bgm: null, src: null, loading: null };
  try { if (localStorage.getItem('kiriSound') === '0') AU.on = false; } catch (e) {}
  function audioInit() {
    if (AU.loading) return AU.loading;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return Promise.resolve();
    AU.ctx = new AC();
    const load = u => fetch(u).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => AU.ctx.decodeAudioData(b, ok, no)));
    AU.loading = Promise.all([load(A + 'click.mp3'), load(A + 'bgm.mp3')]).then(([c, b]) => { AU.click = c; AU.bgm = b; }).catch(() => {});
    return AU.loading;
  }
  function bgmStart() {
    if (!AU.on || !AU.ctx || !AU.bgm || AU.src) return;
    const s = AU.ctx.createBufferSource(), g = AU.ctx.createGain(); s.buffer = AU.bgm; s.loop = true; g.gain.value = .2;
    s.connect(g); g.connect(AU.ctx.destination); s.start(); AU.src = s;
  }
  function bgmStop() { if (AU.src) { try { AU.src.stop(); } catch (e) {} AU.src = null; } }
  function clickSnd() {
    if (!AU.on || !AU.ctx || !AU.click || paused) return;
    const s = AU.ctx.createBufferSource(), g = AU.ctx.createGain(); s.buffer = AU.click; g.gain.value = .9;
    s.connect(g); g.connect(AU.ctx.destination); s.start();
  }
  function soundLoop() {
    const t = time();
    if (!paused) clicks.forEach(c => { if ((lastT < c && t >= c) || (t < lastT && (c > lastT || c <= t))) clickSnd(); });
    lastT = t; raf = requestAnimationFrame(soundLoop);
  }
  function sound(on) {
    AU.on = on; try { localStorage.setItem('kiriSound', on ? '1' : '0'); } catch (e) {}
    if (!on) bgmStop(); else if (anims.length && !paused) audioInit().then(() => { if (AU.ctx.state === 'suspended') AU.ctx.resume(); bgmStart(); });
    return on;
  }

  // ---------- 재생 ----------
  function stop() { anims.forEach(a => a.cancel()); anims = []; clicks = []; cancelAnimationFrame(raf); bgmStop(); if (st) st.innerHTML = ''; }
  function play(id, host) {
    stop();
    if (!st) { st = document.createElement('div'); st.className = 'st'; host.appendChild(st); }
    M = (host.clientWidth || innerWidth) < 560; st.classList.toggle('m', M); OFF = M ? [90, 97] : [94, 82];
    if (!D[id]) return;
    paused = false;                       // 새로 고르면 항상 처음부터 자동 재생
    D[id](); fadeAll();
    lastT = 0; raf = requestAnimationFrame(soundLoop);
    if (reduce) { paused = true; anims.forEach(a => { a.pause(); a.currentTime = T * 1000 * .72; }); }
    else if (AU.on) audioInit().then(() => { if (AU.ctx && AU.ctx.state === 'suspended') AU.ctx.resume(); if (anims.length) bgmStart(); });
  }
  function toggle() {
    paused = !paused;
    anims.forEach(a => paused ? a.pause() : a.play());
    if (AU.ctx) paused ? AU.ctx.suspend() : AU.ctx.resume();
    return paused;
  }
  function time() { const a = anims[0]; return a ? (a.currentTime % (T * 1000)) / 1000 : 0; }
  return { play, stop, toggle, time, sound, T, ids: Object.keys(D), get paused() { return paused; }, get soundOn() { return AU.on; } };
})();
