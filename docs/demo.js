/* 딸깍이 시리즈 사이트: 플러그인 미리보기 애니메이션
 * 타임라인 클립을 누르면 위 모니터에서 그 플러그인이 하는 일을 짧게 자동 재생 (반복)
 * 좌표는 전부 무대(16:9) 기준 %, 글자 크기는 cqw
 */
window.KiriDemo = (function () {
  const T = 7;                       // 한 바퀴 길이(초)
  let st = null, anims = [], paused = false;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 그리기 도우미 ----------
  function box(p, x, y, w, h, cls, html, css) {
    const e = document.createElement('div');
    e.className = cls || '';
    let s = 'left:' + x + '%;top:' + y + '%;';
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
  const pop = (e, t0, t1) => K(e, [[0, { opacity: 0, transform: 'scale(.6)' }], [t0, { opacity: 0, transform: 'scale(.6)' }], [t0 + .18, { opacity: 1, transform: 'scale(1.08)' }], [t0 + .3, { opacity: 1, transform: 'scale(1)' }]].concat(t1 != null ? [[t1, { opacity: 1, transform: 'scale(1)' }], [t1 + .2, { opacity: 0, transform: 'scale(.9)' }]] : []));

  function person(p, x, y, s, shade, id) {   // x = 가운데, y = 발끝 (부모 기준 %)
    const e = box(p, x - s / 2, null, s, null, 'ps' + (id ? ' ' + id : ''), '<i></i><b></b>', 'top:auto;bottom:' + (100 - y) + '%;--c:' + (shade || '#cfcfd4'));
    return e;
  }
  function scene(x, y, w, h) { const e = box(st, x, y, w, h, 'sc'); box(e, 8, 14, 22, 30, 'win'); box(e, 0, 78, 100, 22, 'desk'); return e; }
  function timeline(x, y, w, h, rows) {
    const e = box(st, x, y, w, h, 'tl'), n = rows.length, out = { el: e, rows: [] };
    rows.forEach((r, i) => {
      box(e, 0, i * 100 / n, 7, 100 / n, 'tlab', r);
      out.rows.push(box(e, 8, i * 100 / n + 8 / n, 91, 100 / n - 16 / n, 'trow'));
    });
    return out;
  }
  function clip(row, x, w, label, color, cls) { return box(row, x, 0, w, 100, 'clp ' + (cls || ''), label ? '<span>' + label + '</span>' : '', '--c:' + (color || '#5a5f8a')); }
  function playhead(tl, t0, t1, x0, x1) {
    const e = box(tl.el, x0 == null ? 8 : x0, 0, null, 100, 'tph');
    K(e, [[t0 || 0, { left: (x0 == null ? 8 : x0) + '%' }], [t1 || T, { left: (x1 == null ? 99 : x1) + '%' }]]);
    return e;
  }
  function panel(x, y, w, h, title) { const e = box(st, x, y, w, h, 'ui'); if (title) box(e, 0, 0, 100, null, 'uit', title, 'position:relative;left:0;top:0'); return e; }
  function key(x, y, label, t0, t1) { const e = box(st, x, y, null, null, 'key', label); pop(e, t0, t1); return e; }
  function typeIn(p, text, t0, t1) {   // 글자를 하나씩
    const chars = Array.from(text), dt = (t1 - t0) / chars.length;
    p.innerHTML = chars.map(c => '<span>' + (c === ' ' ? '&nbsp;' : c) + '</span>').join('');
    Array.from(p.children).forEach((c, i) => K(c, [[0, { opacity: 0 }], [t0 + i * dt, { opacity: 0 }], [t0 + i * dt + .01, { opacity: 1 }], [T - .3, { opacity: 1 }], [T - .1, { opacity: 0 }]]));
  }
  // 커서: [[초, x, y, 클릭?], ...]
  function cursor(pts) {
    const e = box(st, pts[0][1], pts[0][2], null, null, 'cur', '<svg viewBox="0 0 20 28"><path d="M1 1 L1 25 L7.2 19.2 L11.6 28.6 L16 26.6 L11.7 17.6 L20 17.6 Z"/></svg>');
    const f = []; pts.forEach(p => f.push([p[0], { left: p[1] + '%', top: p[2] + '%', easing: 'cubic-bezier(.45,0,.2,1)' }]));
    K(e, f);
    const clicks = pts.filter(p => p[3]);
    if (clicks.length) {
      const sf = [[0, { transform: 'scale(1)' }]];
      clicks.forEach(p => sf.push([p[0], { transform: 'scale(1)' }], [p[0] + .08, { transform: 'scale(.8)' }], [p[0] + .2, { transform: 'scale(1)' }]));
      K(e.firstChild, sf);
      clicks.forEach(p => {
        const r = box(st, p[1], p[2], null, null, 'rip');
        K(r, [[0, { opacity: 0, transform: 'translate(-50%,-50%) scale(.2)' }], [p[0], { opacity: 0, transform: 'translate(-50%,-50%) scale(.2)' }], [p[0] + .05, { opacity: .9, transform: 'translate(-50%,-50%) scale(.4)' }], [p[0] + .45, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.4)' }]]);
      });
    }
    return e;
  }
  const flash = (e, t) => {   // 눌린 순간 색이 확 올라왔다 빠짐 (배경색은 그대로 둠)
    const c = e.classList.contains('pri') ? '255,255,255' : '224,105,90', on = 'inset 0 0 0 100cqw rgba(' + c + ',.55)', off = 'inset 0 0 0 100cqw rgba(' + c + ',0)';
    return K(e, [[0, { boxShadow: off }], [t, { boxShadow: off }], [t + .05, { boxShadow: on }], [t + .5, { boxShadow: off }]]);
  };
  const fadeAll = () => K(st.querySelector('.fade') || box(st, 0, 0, 100, 100, 'fade'), [[0, { opacity: 1 }], [.3, { opacity: 0 }], [T - .35, { opacity: 0 }], [T, { opacity: 1 }]]);

  // ---------- 플러그인별 장면 ----------
  const D = {
    search() {
      const sc = scene(4, 5, 60, 60); person(sc, 50, 100, 26);
      const tl = timeline(4, 70, 92, 25, ['V1', 'A1']);
      const c = clip(tl.rows[0], 4, 40, '인터뷰.mp4', '#4b55a8', 'sel'); clip(tl.rows[1], 4, 40, '', '#2f6b47');
      const fx = box(c, 88, 10, null, null, 'fxb', 'fx'); show(fx, 3.7, 6.5);
      playhead(tl);
      key(30, 12, 'Ctrl', .5, 1.5); key(40, 12, 'Space', .6, 1.5);
      const pop1 = panel(22, 20, 40, 44); pop(pop1, 1.3, 3.5);
      const inp = box(pop1, 6, 10, 88, 20, 'inp', '<em>⌕</em><span></span>'); typeIn(inp.lastChild, '가우시안 블러', 1.6, 2.5);
      ['가우시안 블러', '가우시안 블러 (레거시)', '방향 블러'].forEach((t, i) => { const r = box(pop1, 6, 36 + i * 20, 88, 17, 'res', t); show(r, 2.4 + i * .08); if (!i) flash(r, 2.9); });
      key(52, 12, 'Enter', 3.1, 3.6);
      K(sc.querySelector('.ps'), [[0, { filter: 'blur(0px)' }], [3.6, { filter: 'blur(0px)' }], [3.9, { filter: 'blur(5px)' }], [6.6, { filter: 'blur(5px)' }], [6.9, { filter: 'blur(0px)' }]]);
      box(st, 67, 5, 29, 60, 'side', '<b>딸깍이펙트</b><p>Ctrl + Space로 창을 열고<br>효과 이름을 치면<br>고른 클립에 바로 들어가요</p>');
    },
    pad() {
      const sc = scene(4, 5, 58, 62); const ps = person(sc, 50, 100, 26);
      const p = panel(66, 5, 30, 62, '딸깍이패드');
      const names = ['줌 인', '흔들기', '페이드', '조정 레이어', '이징', '쇼츠 가이드'], b = [];
      names.forEach((n, i) => b.push(box(p, 6 + (i % 2) * 46, 22 + (i / 2 | 0) * 25, 42, 20, 'btn', n)));
      cursor([[0, 40, 90], [.9, 74, 34, 1], [2.6, 74, 34], [3.2, 87, 34, 1], [4.6, 87, 34], [5.2, 87, 66, 1], [6.6, 87, 66], [7, 40, 90]]);
      flash(b[0], .95); flash(b[1], 3.25); flash(b[5], 5.25);
      K(ps, [[0, { transform: 'scale(1)' }], [1, { transform: 'scale(1)', easing: 'cubic-bezier(.2,.8,.2,1)' }], [2, { transform: 'scale(1.45)' }], [3.3, { transform: 'scale(1.45)' }], [3.4, { transform: 'scale(1.45) translateX(-4%)' }], [3.5, { transform: 'scale(1.45) translateX(4%)' }], [3.6, { transform: 'scale(1.45) translateX(-3%)' }], [3.7, { transform: 'scale(1.45) translateX(3%)' }], [3.8, { transform: 'scale(1.45) translateX(-1%)' }], [3.9, { transform: 'scale(1.45)' }], [6.6, { transform: 'scale(1.45)' }], [6.9, { transform: 'scale(1)' }]]);
      ps.style.transformOrigin = '50% 70%';
      const g = box(sc, 36, 4, 28, 92, 'guide'); show(g, 5.35, 6.6);
      const tl = timeline(4, 72, 92, 23, ['V1']); clip(tl.rows[0], 4, 50, '캠.mp4', '#6e4fa8'); playhead(tl);
    },
    emote() {
      const sc = scene(4, 5, 58, 62); person(sc, 50, 100, 26);
      const p = panel(66, 5, 30, 62, '딸깍이모지');
      const items = ['ㅋㅋㅋ', '😂', '❤️', '!!', '👍', '?'];
      items.forEach((n, i) => box(p, 6 + (i % 3) * 30, 22 + (i / 3 | 0) * 30, 27, 25, 'stk', n));
      const tl = timeline(4, 72, 92, 23, ['V2', 'V1']); clip(tl.rows[1], 4, 60, '캠.mp4', '#a8601f'); playhead(tl);
      const d1 = box(st, 72, 24, null, null, 'drag', 'ㅋㅋㅋ'), d2 = box(st, 81.5, 24, null, null, 'drag', '😂');
      K(d1, [[0, { left: '72%', top: '24%', opacity: 0, transform: 'scale(1)' }], [.8, { opacity: 0 }], [.9, { left: '72%', top: '24%', opacity: 1 }], [1.9, { left: '18%', top: '16%', transform: 'scale(1)', easing: 'cubic-bezier(.45,0,.2,1)' }], [2.05, { transform: 'scale(2.1)' }], [2.2, { transform: 'scale(1.8)' }], [6.6, { left: '18%', top: '16%', opacity: 1, transform: 'scale(1.8)' }], [6.9, { opacity: 0 }]]);
      K(d2, [[0, { left: '81.5%', top: '24%', opacity: 0, transform: 'scale(1)' }], [3.1, { opacity: 0 }], [3.2, { left: '81.5%', top: '24%', opacity: 1 }], [4.2, { left: '44%', top: '36%', transform: 'scale(1)', easing: 'cubic-bezier(.45,0,.2,1)' }], [4.35, { transform: 'scale(2.4)' }], [4.5, { transform: 'scale(2)' }], [6.6, { left: '44%', top: '36%', opacity: 1, transform: 'scale(2)' }], [6.9, { opacity: 0 }]]);
      cursor([[0, 50, 90], [.8, 74, 27, 1], [1.9, 20, 19], [2.9, 20, 19], [3.1, 83.5, 27, 1], [4.2, 46, 39], [6.6, 46, 39], [7, 50, 90]]);
      const c1 = clip(tl.rows[0], 8, 14, 'ㅋㅋㅋ', '#c27a2c'), c2 = clip(tl.rows[0], 30, 14, '😂', '#c27a2c');
      pop(c1, 2.1, 6.6); pop(c2, 4.4, 6.6);
    },
    caption() {
      const sc = scene(4, 5, 58, 62); person(sc, 50, 100, 26);
      const cap = box(sc, 0, 76, 100, null, 'scap');
      const lines = ['오늘 방송 시작합니다', '공지 먼저 하고요', '바로 가볼게요'];
      const p = panel(66, 5, 30, 62, '딸깍이자막');
      const go = box(p, 8, 26, 84, 18, 'btn pri', '받아쓰기'); flash(go, 1);
      const bar = box(p, 8, 56, 84, 8, 'bar'), fill = box(bar, 0, 0, 0, 100, 'barf');
      K(fill, [[0, { width: '0%' }], [1.1, { width: '0%' }], [2.5, { width: '100%' }], [6.6, { width: '100%' }], [6.9, { width: '0%' }]]);
      const lab = box(p, 8, 68, 84, null, 'small', '받아쓰는 중'); show(lab, 1.1, 2.5);
      const lab2 = box(p, 8, 68, 84, null, 'small ok', '자막 3개 만들었어요'); show(lab2, 2.6, 6.6);
      cursor([[0, 50, 90], [.9, 80, 27, 1], [2, 80, 27], [2.6, 92, 92], [7, 50, 90]]);
      const tl = timeline(4, 72, 92, 23, ['V2', 'A1']);
      const segs = [[6, 26], [36, 22], [64, 28]];
      segs.forEach(([x, w], i) => {
        const a = clip(tl.rows[1], x, w, '', '#2f6b47', 'wav');
        const c = clip(tl.rows[0], x, w, lines[i], '#7d6a3f'); pop(c, 2.6 + i * .15, 6.6);
        const t0 = 3.1 + i * 1.15, l = box(cap, 0, 0, 100, null, 'capl', lines[i], 'position:absolute;top:0'); show(l, t0, t0 + 1.05, .05);
      });
      playhead(tl, 3.1, 6.6, 12, 99);
    },
    talk() {
      const p = panel(4, 8, 44, 84, '대본');
      const script = [['A', '오늘 뭐 먹음?'], ['B', '마라탕'], ['A', '또?'], ['B', 'ㅇㅇ 또']];
      script.forEach((s, i) => box(p, 8, 20 + i * 13, 84, null, 'line', '<b>' + s[0] + '</b> ' + s[1]));
      const mk = box(p, 8, 78, 84, 13, 'btn pri', '영상 만들기'); flash(mk, 1);
      cursor([[0, 30, 95], [.9, 26, 82, 1], [2, 26, 82], [2.6, 40, 97], [7, 30, 95]]);
      const ph = box(st, 60, 4, 22, 92, 'phone'); box(ph, 0, 0, 100, 11, 'phh', '친구');
      script.forEach((s, i) => { const b = box(ph, s[0] === 'B' ? 32 : 6, 16 + i * 15, 62, null, 'bub ' + (s[0] === 'B' ? 'me' : ''), s[1]); pop(b, 1.5 + i * .9, 6.6); });
      const tl = box(st, 86, 30, 10, 40, 'side', '<b>9:16</b><p>대화가 한 줄씩<br>올라와요</p>');
    },
    track() {
      const sc = scene(4, 5, 60, 62);
      const path = [[0, 14, 62], [1.2, 30, 40], [2.4, 52, 58], [3.6, 70, 32], [4.8, 84, 54], [6, 60, 70], [7, 14, 62]];
      const ball = box(sc, 14, 62, 9, null, 'ball');
      K(ball, path.map(p => [p[0], { left: (p[1] - 4.5) + '%', top: (p[2] - 8) + '%', easing: 'ease-in-out' }]));
      const tag = box(sc, 14, 62, null, null, 'tag', '여기 따라가요');
      K(tag, path.map(p => [p[0], { left: (p[1] + 4) + '%', top: (p[2] - 22) + '%', easing: 'ease-in-out' }]));
      show(tag, 1.25, 6.7);
      const dot = box(sc, 14, 62, null, null, 'dot');
      K(dot, path.map(p => [p[0], { left: p[1] + '%', top: p[2] + '%', easing: 'ease-in-out' }]));
      show(dot, 1.05, 6.7, .1);
      // 커서는 공을 잡는 순간만
      cursor([[0, 40, 90], [1, 4 + 60 * .272, 5 + 62 * .45, 1], [1.4, 4 + 60 * .3, 5 + 62 * .42], [2.2, 50, 92], [7, 40, 90]]);
      const tl = timeline(4, 72, 92, 23, ['위치']);
      for (let i = 0; i < 9; i++) { const d = box(tl.rows[0], 6 + i * 10, 18, null, null, 'kf'); show(d, 1.4 + i * .55, 6.7, .08); }
      playhead(tl, 1.2, 6.6, 12, 96);
      box(st, 67, 5, 29, 62, 'side', '<b>딸깍이트래킹</b><p>점 하나 찍으면<br>움직이는 걸 따라가면서<br>위치 키프레임을 찍어줘요</p>');
    },
    cut() {
      const tl = box(st, 6, 22, 88, 34, 'tl big');
      const row = box(tl, 2, 18, 96, 64, 'flex');
      const parts = [['s', 22], ['q', 12], ['s', 26], ['q', 14], ['s', 26]];
      let qi = 0;
      parts.forEach(([k, w]) => {
        const seg = document.createElement('div'); seg.className = 'seg ' + k; seg.style.width = w + '%'; row.appendChild(seg);
        const n = Math.round(w * 1.1);
        for (let i = 0; i < n; i++) { const b = document.createElement('i'); b.style.height = (k === 's' ? 20 + Math.abs(Math.sin(i * 1.7 + w) * Math.cos(i * .6)) * 70 : 6 + (i % 3) * 2) + '%'; seg.appendChild(b); }
        if (k === 'q') {
          const ov = document.createElement('div'); ov.className = 'qov'; ov.textContent = '말 없음'; seg.appendChild(ov);
          show(ov, 1 + qi * .25, 2.7, .2);
          K(seg, [[0, { width: w + '%' }], [2.7, { width: w + '%', easing: 'cubic-bezier(.6,0,.2,1)' }], [3.4, { width: '0%' }], [6.6, { width: '0%' }], [6.9, { width: w + '%' }]]);
          qi++;
        }
      });
      const btn = box(st, 6, 64, 22, 12, 'btn pri', '컷 편집 시작'); flash(btn, .7);
      cursor([[0, 40, 92], [.6, 16, 70, 1], [1.4, 16, 70], [2, 40, 92], [7, 40, 92]]);
      const res = box(st, 34, 65, 40, null, 'big', '<b>−4.2초</b> 말 없는 구간 2개 잘랐어요'); show(res, 3.4, 6.6);
      box(st, 6, 8, 60, null, 'hd', '딸깍이컷');
    },
    shorts() {
      const sc = scene(4, 12, 58, 72); person(sc, 28, 100, 22, '#cfcfd4', 'pa'); person(sc, 72, 100, 22, '#b9b0c8', 'pb');
      const cropW = 72 * 9 / 16 * 9 / 16 / 58 * 100;   // 장면 폭 대비 %
      const cr = box(sc, 28 - cropW / 2, 0, cropW, 100, 'crop');
      K(cr, [[0, { left: (28 - cropW / 2) + '%' }], [2.6, { left: (28 - cropW / 2) + '%', easing: 'cubic-bezier(.45,0,.2,1)' }], [3.6, { left: (72 - cropW / 2) + '%' }], [6.4, { left: (72 - cropW / 2) + '%', easing: 'cubic-bezier(.45,0,.2,1)' }], [7, { left: (28 - cropW / 2) + '%' }]]);
      box(st, 4, 4, 58, null, 'small', '얼굴을 따라가며 세로로 자르는 중');
      const ph = box(st, 70, 4, 22, 92, 'phone sh');
      box(ph, 0, 0, 100, 18, 'tmp top', '채널 이름');
      const inner = box(ph, 0, 18, 100, 64, 'phin');
      const a = person(inner, 50, 100, 70), b = person(inner, 50, 100, 70, '#b9b0c8');
      K(a, [[0, { opacity: 1 }], [3.1, { opacity: 1 }], [3.2, { opacity: 0 }], [6.7, { opacity: 0 }], [6.8, { opacity: 1 }]]);
      K(b, [[0, { opacity: 0 }], [3.1, { opacity: 0 }], [3.2, { opacity: 1 }], [6.7, { opacity: 1 }], [6.8, { opacity: 0 }]]);
      box(ph, 0, 82, 100, 18, 'tmp bot', '구독 · 좋아요');
      box(st, 64, 44, 5, null, 'arrow', '<svg viewBox="0 0 20 12"><path d="M0 6h16M11 1l5 5-5 5"/></svg>');
    },
    faceblur() {
      const sc = scene(4, 5, 60, 62);
      const xs = [24, 50, 76], ps = xs.map((x, i) => person(sc, x, 100, 18, i === 1 ? '#cfcfd4' : '#a9adb6'));
      xs.forEach((x, i) => {
        const f = box(sc, x - 5, 66, 10, null, 'face' + (i === 1 ? ' main' : '')); show(f, .7 + i * .15, 6.6, .15);
        if (i === 1) { const t = box(sc, x - 3.6, 56, null, null, 'tagm', '주인공'); pop(t, 1.6, 6.6); }
        else {
          const m = box(sc, x - 4, 67.7, 8, null, 'mos');
          for (let k = 0; k < 16; k++) { const q = document.createElement('i'); q.style.background = ['#8d9099', '#a4a7af', '#7a7d86', '#b3b6bd'][(k * 5 + (k >> 2) * 3 + i) % 4]; m.appendChild(q); }
          show(m, 2.4 + (i ? .15 : 0), 6.6, .2);
        }
      });
      const p = panel(67, 5, 29, 62, '딸깍이모자이크');
      box(p, 8, 24, 84, null, 'line', '<b>●</b> 얼굴 찾기');
      box(p, 8, 38, 84, null, 'line', '<b>●</b> 주인공 고르기');
      box(p, 8, 52, 84, null, 'line', '<b>●</b> 나머지 모자이크');
      cursor([[0, 40, 92], [1.3, 35, 51, 1], [2, 35, 51], [2.6, 40, 92], [7, 40, 92]]);
      const tl = timeline(4, 72, 92, 23, ['V1']); clip(tl.rows[0], 4, 60, '거리 촬영.mp4', '#8f4f9a'); playhead(tl);
    },
    deflicker() {
      const sc = scene(4, 5, 60, 62); person(sc, 50, 100, 26);
      const fl = box(sc, 0, 0, 100, 100, 'flick'), band = box(sc, 0, -30, 100, 26, 'band');
      const ff = [[0, { opacity: 0 }]]; for (let t = .1; t < 3.4; t += .22) ff.push([t, { opacity: .35 }], [t + .08, { opacity: 0 }]); ff.push([6.9, { opacity: 0 }]);
      K(fl, ff);
      const bf = []; for (let i = 0; i < 4; i++) bf.push([i * .85, { top: '-30%', opacity: 1 }], [i * .85 + .84, { top: '104%', opacity: 1 }]); bf.push([3.41, { top: '-30%', opacity: 0 }], [6.9, { top: '-30%', opacity: 0 }]);
      K(band, bf);
      const p = panel(67, 5, 29, 62, '밝기');
      const g = box(p, 6, 22, 88, 40, 'graph', '<svg viewBox="0 0 100 40" preserveAspectRatio="none"><polyline class="spk" points="' + Array.from({ length: 26 }, (_, i) => (i * 4) + ',' + (i % 2 ? 6 + (i * 7 % 9) : 30 - (i * 5 % 8))).join(' ') + '"/><polyline class="flat" points="0,20 100,20"/></svg>');
      K(g.querySelector('.spk'), [[0, { opacity: 1 }], [3.4, { opacity: 1 }], [3.6, { opacity: 0 }], [6.7, { opacity: 0 }], [6.9, { opacity: 1 }]]);
      K(g.querySelector('.flat'), [[0, { opacity: 0 }], [3.4, { opacity: 0 }], [3.6, { opacity: 1 }], [6.7, { opacity: 1 }], [6.9, { opacity: 0 }]]);
      const b = box(p, 8, 70, 84, 16, 'btn pri', '보정'); flash(b, 3.3);
      cursor([[0, 40, 92], [2.6, 80, 55], [3.25, 80, 55, 1], [4, 80, 55], [4.6, 40, 92], [7, 40, 92]]);
      const tl = timeline(4, 72, 92, 23, ['V1']); clip(tl.rows[0], 4, 56, '실내.mp4', '#3f6b2f'); playhead(tl);
    },
    grab() {
      const p = panel(14, 8, 72, 40, '딸깍이링크');
      ['유튜브', '치지직', '숲'].forEach((n, i) => box(p, 6 + i * 13, 22, 11, null, 'chip', n));
      const inp = box(p, 6, 44, 64, 24, 'inp', '<span></span>'); typeIn(inp.firstChild, 'youtu.be/kiri-live', .5, 1.6);
      const go = box(p, 73, 44, 21, 24, 'btn pri', '받기'); flash(go, 2);
      const bar = box(p, 6, 78, 88, 8, 'bar'), fill = box(bar, 0, 0, 0, 100, 'barf');
      K(fill, [[0, { width: '0%' }], [2.1, { width: '0%' }], [3.6, { width: '100%' }], [6.6, { width: '100%' }], [6.9, { width: '0%' }]]);
      cursor([[0, 50, 95], [1.7, 82, 60], [1.95, 82, 60, 1], [2.6, 82, 60], [3.2, 60, 95], [7, 50, 95]]);
      const tl = timeline(4, 58, 92, 36, ['V1', 'A1']);
      const c = clip(tl.rows[0], 30, 34, 'kiri-live.mp4', '#24676a'), a = clip(tl.rows[1], 30, 34, '', '#2f6b47', 'wav');
      K(c, [[0, { opacity: 0, transform: 'translateY(-160%)' }], [3.7, { opacity: 0, transform: 'translateY(-160%)' }], [3.8, { opacity: 1 }], [4.2, { transform: 'translateY(0)', easing: 'cubic-bezier(.3,1.4,.5,1)' }], [6.6, { opacity: 1, transform: 'translateY(0)' }], [6.9, { opacity: 0 }]]);
      show(a, 4.2, 6.6);
    },
    paste() {
      const sc = scene(4, 5, 58, 62); person(sc, 50, 100, 26);
      const t1 = box(st, 66, 8, 30, null, 'toast', '이미지를 복사했어요'); pop(t1, .3, 1.5);
      key(70, 24, 'F6', 1.4, 2.1);
      const img = box(sc, 60, 10, 30, 42, 'pic', '<i></i><b></b>'); pop(img, 1.7, 6.6);
      const tl = timeline(4, 72, 92, 23, ['V2', 'V1']); clip(tl.rows[1], 4, 60, '캠.mp4', '#2f53a3');
      const c = clip(tl.rows[0], 28, 16, '복사한 이미지', '#3b67c0'); pop(c, 1.8, 6.6);
      playhead(tl);
      key(70, 44, 'F5', 3.6, 4.3);
      const fl = box(sc, 0, 0, 100, 100, 'shot'); K(fl, [[0, { opacity: 0 }], [3.75, { opacity: 0 }], [3.8, { opacity: .7 }], [4.2, { opacity: 0 }]]);
      const t2 = box(st, 66, 8, 30, null, 'toast', '지금 프레임을 복사했어요'); pop(t2, 4, 6.4);
    }
  };

  // ---------- 재생 ----------
  function stop() { anims.forEach(a => a.cancel()); anims = []; if (st) st.innerHTML = ''; }
  function play(id, host) {
    stop();
    if (!st) { st = document.createElement('div'); st.className = 'st'; host.appendChild(st); }
    if (!D[id]) return;
    paused = false;                       // 새로 고르면 항상 처음부터 자동 재생
    D[id](); fadeAll();
    if (reduce) { paused = true; anims.forEach(a => { a.pause(); a.currentTime = T * 1000 * .72; }); }
  }
  function toggle() {
    paused = !paused;
    anims.forEach(a => paused ? a.pause() : a.play());
    return paused;
  }
  function time() { const a = anims[0]; return a ? (a.currentTime % (T * 1000)) / 1000 : 0; }
  return { play, stop, toggle, time, T, ids: Object.keys(D), get paused() { return paused; } };
})();
