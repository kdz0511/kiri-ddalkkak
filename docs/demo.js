/* 딸깍이 시리즈 사이트: 플러그인 미리보기
 * 타임라인 클립을 누르면 위 모니터에서 그 플러그인을 쓰는 모습을 짧게 자동 재생 (반복)
 * 왼쪽은 실제 프리미어에서 녹화한 패널 화면, 오른쪽은 프로그램 모니터 결과 (녹화본에서 잘라 쓴 그림·영상)
 * 좌표는 전부 무대(16:9) 기준 %, 글자 크기는 cqw
 */
window.KiriDemo = (function () {
  const T = 8;                       // 한 바퀴 길이(초)
  const A = 'demo/';                 // 그림·영상·소리 폴더
  let st = null, anims = [], paused = false, clicks = [], raf = 0, lastT = 0;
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
  const pop = (e, t0, t1) => K(e, [[0, { opacity: 0, transform: 'scale(.8)' }], [t0, { opacity: 0, transform: 'scale(.8)' }], [t0 + .16, { opacity: 1, transform: 'scale(1.04)' }], [t0 + .28, { opacity: 1, transform: 'scale(1)' }]].concat(t1 != null ? [[t1, { opacity: 1, transform: 'scale(1)' }], [t1 + .2, { opacity: 0, transform: 'scale(.95)' }]] : []));

  // 녹화한 패널 그림. px·py = 원본 픽셀 크기. 돌려주는 at(x, y)로 그림 속 픽셀 → 무대 % 좌표
  function pane(src, px, py, o) {
    o = o || {};
    const w = o.w || 47, x = o.x == null ? 1.5 : o.x, h = w * 16 / 9 * py / px, y = o.y == null ? (100 - h) / 2 : o.y;
    const e = box(st, x, y, w, h, 'pn', '<img alt="" src="' + A + src + '.webp">');
    return { el: e, x, y, w, h, at: (cx, cy) => [x + cx / px * w, y + cy / py * h],
      swap(src2, t, t1) { const i = box(e, 0, 0, 100, 100, 'lay', '<img alt="" src="' + A + src2 + '.webp">'); show(i, t, t1, .15); return i; } };
  }
  // 프로그램 모니터 (녹화본에서 잘라낸 719×407)
  function mon(label) {
    const w = 48.5, x = 50.2, h = w * 16 / 9 * 407 / 719, y = (100 - h) / 2;
    box(st, x, y - 4.6, w, 4, 'mlab', '프로그램: ' + label);
    const e = box(st, x, y, w, h, 'mn');
    return {
      el: e, x, y, w, h,
      img(src, t0, t1) { const i = box(e, 0, 0, 100, 100, 'lay', '<img alt="" src="' + A + src + '.webp">'); if (t0 != null) show(i, t0, t1, .2); return i; },
      vid(src, t0, t1) {
        const i = box(e, 0, 0, 100, 100, 'lay', '<video muted loop playsinline preload="auto" src="' + A + src + '.mp4"></video>');
        const v = i.firstChild; v.muted = true; const p = v.play(); if (p && p.catch) p.catch(() => {});
        if (t0 != null) show(i, t0, t1, .2); return i;
      },
      chip(text, t0, t1, right) { const c = box(e, right ? null : 2, 3, null, null, 'chip', text, right ? 'left:auto;right:2%' : ''); show(c, t0, t1, .2); return c; }
    };
  }
  function caption(text) { box(st, 1.5, 88.5, 97, null, 'dcap', text); }
  function toast(x, y, text, t0, t1) { const e = box(st, x, y, null, null, 'toast', text); pop(e, t0, t1); return e; }
  // 진행 막대 (패널 위에 겹침)
  function bar(x, y, w, t0, t1, label) {
    const b = box(st, x, y, w, 2.4, 'pbar', '<i></i><span>' + (label || '') + '</span>');
    show(b, t0 - .1, T - .5, .15);
    K(b.firstChild, [[0, { width: '0%' }], [t0, { width: '0%' }], [t1, { width: '100%' }]]);
    return b;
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
  const P = (p, cx, cy) => p.at(cx, cy);                    // 패널 속 지점
  const go = (t, xy, click) => [t, xy[0], xy[1], click ? 1 : 0];
  const OFF = [94, 82];                                     // 화면 아래쪽 쉬는 자리
  const fadeAll = () => K(st.querySelector('.fade') || box(st, 0, 0, 100, 100, 'fade'), [[0, { opacity: 1 }], [.3, { opacity: 0 }], [T - .35, { opacity: 0 }], [T, { opacity: 1 }]]);

  // ---------- 플러그인별 장면 ----------
  const BL = [725, 320];   // 녹화본 아래 왼쪽 패널 크기
  const D = {
    search() {
      const p = pane('search-p0', ...BL); p.swap('search-p1', 1.7, T - .6);
      const m = mon('02'); m.img('search-m0'); m.vid('search-v', 3, T - .5);
      cursor([[0, ...OFF], go(1.1, P(p, 362, 45)), go(1.3, P(p, 362, 45), 1), go(2.2, P(p, 121, 101)), go(2.6, P(p, 121, 101), 1), go(3.6, [78, 60]), [T, ...OFF]]);
      toast(4, 8, 'Black &amp; White 넣었어요', 2.8, T - .8);
      caption('효과 이름을 치고 Enter. 고른 클립에 바로 들어가요');
    },
    pad() {
      const p = pane('pad-p', 734, 65, { y: 46 });
      box(st, 1.5, 40.5, 30, 4, 'mlab', '딸깍이패드');
      const m = mon('02 (쇼츠)'); m.img('pad-m0'); m.img('pad-m1', 2.6, T - .5);
      cursor([[0, ...OFF], go(1.6, P(p, 450, 47)), go(2.1, P(p, 555, 47)), go(2.35, P(p, 555, 47), 1), go(3.4, [40, 70]), [T, ...OFF]]);
      toast(4, 14, '쇼츠 화면 가이드를 올렸어요', 2.7, T - .8);
      caption('이징 곡선, 쇼츠 가이드, 조정 레이어까지 버튼 한 번');
    },
    emote() {
      const p = pane('emote-p', 744, 296);
      const m = mon('01'); m.img('emote-m0'); m.vid('emote-v', 2.9, T - .5);
      cursor([[0, ...OFF], go(1, P(p, 180, 101)), go(1.6, P(p, 260, 101)), go(2.2, P(p, 341, 101)), go(2.45, P(p, 341, 101), 1), go(3.4, [40, 80]), [T, ...OFF]]);
      caption('이모지에 올려서 보고, 누르면 재생헤드 위치에 바로 들어가요');
    },
    caption() {
      const p = pane('caption-p', 725, 244);
      const m = mon('인터뷰'); m.img('mosaic-m0');
      bar(p.at(21, 0)[0], p.y + p.h + 2, p.w * .94, 1.9, 3.3, '받아쓰는 중');
      [['오늘 소개할 건 딸깍이자막이에요', 3.5, 4.9], ['받아쓰기부터 자막 배치까지', 4.9, 6.3], ['버튼 하나면 끝나요', 6.3, T - .5]].forEach(([s, a, b]) => {
        const t = box(m.el, 0, 80, 100, null, 'sub', '<span>' + s + '</span>'); show(t, a, b, .12);
      });
      cursor([[0, ...OFF], go(1.2, P(p, 362, 216)), go(1.5, P(p, 362, 216), 1), go(2.5, [30, 90]), [T, ...OFF]]);
      caption('말소리를 받아써서 자막 클립으로 줄줄이 넣어줘요');
    },
    talk() {
      const p = pane('talk-p', ...BL);
      const m = mon('02 (쇼츠)'); m.img('pad-m0'); m.vid('talk-v', 2, T - .5);
      cursor([[0, ...OFF], go(1.2, P(p, 30, 304)), go(1.5, P(p, 30, 304), 1), go(2.4, [40, 85]), [T, ...OFF]]);
      toast(4, 10, '대본을 대화 영상으로 넣었어요', 2.2, T - .8);
      caption('"이름: 할 말" 대본만 쓰면 메신저 대화 화면 영상이 돼요');
    },
    track() {
      const p = pane('track-p0', ...BL); p.swap('track-p1', 3.2, T - .6);
      const m = mon('01'); m.img('track-m0'); m.vid('track-v', 3.6, T - .5);
      cursor([[0, ...OFF], go(1, P(p, 362, 166)), go(1.25, P(p, 362, 166), 1), go(1.9, P(p, 146, 246)), go(2.15, P(p, 146, 246), 1), go(2.7, P(p, 192, 306)), go(2.95, P(p, 192, 306), 1), go(3.8, [40, 85]), [T, ...OFF]]);
      caption('따라갈 곳을 한 번 누르면, 위에 올린 스티커가 계속 따라가요');
    },
    cut() {
      const p = pane('cut-p', 725, 216);
      const m = mon('시퀀스 01'); m.el.classList.add('tlm');
      // 실제 프리미어 타임라인처럼: V1 영상 + A1 소리, 빨간 무음 구간이 빠지면서 붙음
      const segs = [[0, 18], [24, 16], [46, 13], [64, 20], [89, 11]], gaps = [[18, 6], [40, 6], [59, 5], [84, 5]];
      const tl = box(m.el, 3, 30, 94, 40, 'tlx');
      box(tl, 0, 0, 7, 46, 'tlab', 'V1'); box(tl, 0, 54, 7, 46, 'tlab', 'A1');
      let shift = 0;
      segs.forEach(([x, w], i) => {
        const v = box(tl, 8 + x * .92, 2, w * .92, 42, 'tv'), a = box(tl, 8 + x * .92, 56, w * .92, 42, 'ta');
        [v, a].forEach(e => K(e, [[0, { transform: 'translateX(0)' }], [4.2, { transform: 'translateX(0)' }], [5, { transform: 'translateX(-' + (shift / w * 100).toFixed(1) + '%)', easing: 'cubic-bezier(.3,0,.2,1)' }]]));
        if (i < gaps.length) shift += gaps[i][1] * 1;
      });
      gaps.forEach(([x, w]) => { const g = box(tl, 8 + x * .92, 0, w * .92, 100, 'gap'); K(g, [[0, { opacity: 0 }], [2.4, { opacity: 0 }], [2.8, { opacity: 1 }], [4.2, { opacity: 1 }], [4.6, { opacity: 0 }]]); });
      bar(p.at(21, 0)[0], p.y + p.h + 2, p.w * .94, 1.8, 2.7, '무음 찾는 중');
      m.chip('무음 4곳 · 5.6초 줄였어요', 5, T - .5);
      cursor([[0, ...OFF], go(1.2, P(p, 362, 183)), go(1.45, P(p, 362, 183), 1), go(2.4, [40, 85]), [T, ...OFF]]);
      caption('말 없는 구간을 찾아서 잘라내고 앞뒤를 붙여줘요');
    },
    shorts() {
      const p = pane('shorts-p0', ...BL); p.swap('shorts-p1', 3.6, T - .6);
      const m = mon('02'); m.img('shorts-m0'); m.vid('shorts-v', 3.8, T - .5);
      bar(p.at(10, 0)[0], p.y + p.h + 2, p.w * .97, 1.5, 2.8, '분석 중');
      cursor([[0, ...OFF], go(1, P(p, 152, 264)), go(1.25, P(p, 152, 264), 1), go(2.9, P(p, 503, 264)), go(3.2, P(p, 503, 264), 1), go(4, [40, 88]), [T, ...OFF]]);
      caption('가로 영상을 쇼츠 세로 시퀀스로. 쇼츠 틀(MOGRT)까지 씌워줘요');
    },
    faceblur() {
      const p = pane('mosaic-p0', ...BL); p.swap('mosaic-p1', 3.2, T - .6);
      const m = mon('04'); m.img('mosaic-m0'); m.vid('mosaic-v', 3.3, T - .5);
      bar(p.at(10, 0)[0], p.y + p.h + 2, p.w * .97, 1.6, 3.1, '얼굴 찾는 중');
      cursor([[0, ...OFF], go(1.1, P(p, 365, 293)), go(1.35, P(p, 365, 293), 1), go(2.3, [40, 88]), [T, ...OFF]]);
      caption('얼굴을 찾아서 모자이크. 주인공 박스를 그리면 그 사람만 빼줘요');
    },
    deflicker() {
      const p = pane('deflicker-p', ...BL);
      const cover = box(st, ...p.at(8, 200), p.w * .975, p.h * .37, 'cover');
      K(cover, [[0, { clipPath: 'inset(0 0 0 0)' }], [1.8, { clipPath: 'inset(0 0 0 0)' }], [3, { clipPath: 'inset(0 0 0 100%)' }]]);
      const m = mon('05 깜빡임'); m.vid('deflicker-v0'); m.vid('deflicker-v1', 3.2, T - .5);
      m.chip('보정 전', 0, 3, true); m.chip('보정 후', 3.3, T - .6, true);
      cursor([[0, ...OFF], go(1.1, P(p, 359, 177)), go(1.35, P(p, 359, 177), 1), go(2.3, [40, 88]), [T, ...OFF]]);
      caption('형광등·LED 깜빡임과 줄무늬를 분석해서 효과로 눌러줘요');
    },
    grab() {
      const p = pane('grab-p', 725, 226);
      const m = mon('02'); box(m.el, 0, 44, 100, null, 'empty', '클립 없음'); m.img('shorts-m0', 3.7, T - .5);
      bar(p.at(10, 0)[0], p.y + p.h + 2, p.w * .97, 1.7, 3.5, '받는 중');
      cursor([[0, ...OFF], go(1.1, P(p, 670, 30)), go(1.35, P(p, 670, 30), 1), go(2.2, [40, 88]), [T, ...OFF]]);
      toast(4, 12, '재생헤드 위치에 넣었어요', 3.8, T - .8);
      caption('링크를 붙여넣고 가져오기. 받은 영상이 타임라인에 바로 들어가요');
    },
    paste() {
      const p = pane('paste-p', ...BL);
      const m = mon('02'); m.img('paste-m0');
      const fl = box(m.el, 0, 0, 100, 100, 'shot'); K(fl, [[0, { opacity: 0 }], [1.55, { opacity: 0 }], [1.6, { opacity: .7 }], [2, { opacity: 0 }]]);
      toast(52, 79, '지금 프레임을 복사했어요 · 카톡에 바로 붙여넣기', 1.7, 3.6);
      const th = box(st, m.x + m.w * .3, m.y + m.h * .3, m.w * .4, m.h * .4, 'thumb', '<img alt="" src="' + A + 'paste-m0.webp">');
      const dst = p.at(180, 200);
      K(th, [[0, { opacity: 0 }], [4.1, { opacity: 0, left: (m.x + m.w * .3) + '%', top: (m.y + m.h * .3) + '%', width: m.w * .4 + '%', height: m.h * .4 + '%' }], [4.25, { opacity: 1 }], [5, { left: '62%', top: '74%', width: '14%', height: '7.9%', easing: 'cubic-bezier(.5,0,.2,1)' }], [T - .6, { opacity: 1, left: '62%', top: '74%' }], [T - .4, { opacity: 0 }]]);
      box(st, 50.2, 82.5, 48.5, null, 'mini', 'V2 · 붙여넣은 이미지 5초');
      show(st.lastChild, 5, T - .5);
      cursor([[0, ...OFF], go(1.1, P(p, 530, 80)), go(1.35, P(p, 530, 80), 1), go(3.4, P(p, 180, 80)), go(3.8, P(p, 180, 80), 1), go(4.6, [40, 88]), [T, ...OFF]]);
      caption('F5로 지금 화면을 복사, F6으로 복사한 그림을 타임라인에');
      void dst;
    },
    puppet() {
      const p = pane('puppet-p0', 744, 296); p.swap('puppet-p1', 2.45, T - .6);
      const m = mon('Character'); m.img('puppet-m0'); m.vid('puppet-v', 2.9, T - .5);
      const a = P(p, 336, 152), b = P(p, 313, 170);
      cursor([[0, ...OFF], go(1, a), go(1.3, a, 1), [2.3, b[0], b[1]], go(2.4, b), go(3.3, [40, 88]), [T, ...OFF]]);
      toast(4, 10, '핀을 끌면 그만큼 휘어요 (키프레임 기록)', 2.6, T - .8);
      caption('그림에 핀을 찍고 끌면 그 부분이 움직여요 (베타)');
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
  function stop() { anims.forEach(a => a.cancel()); anims = []; clicks = []; cancelAnimationFrame(raf); bgmStop(); if (st) { st.querySelectorAll('video').forEach(v => v.pause()); st.innerHTML = ''; } }
  function play(id, host) {
    stop();
    if (!st) { st = document.createElement('div'); st.className = 'st'; host.appendChild(st); }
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
    if (st) st.querySelectorAll('video').forEach(v => { if (paused) v.pause(); else { const p = v.play(); if (p && p.catch) p.catch(() => {}); } });
    if (AU.ctx) paused ? AU.ctx.suspend() : AU.ctx.resume();
    return paused;
  }
  function time() { const a = anims[0]; return a ? (a.currentTime % (T * 1000)) / 1000 : 0; }
  return { play, stop, toggle, time, sound, T, ids: Object.keys(D), get paused() { return paused; }, get soundOn() { return AU.on; } };
})();
