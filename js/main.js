(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const lerp = (a, b, t) => a + (b - a) * t;

  /* The dashed focus outlines are for keyboard users only: a key press (Tab, arrows, Enter…)
     turns them on, any tap or click turns them off again. Without this, phones draw them
     after a tap whenever the code moves focus (e.g. onto the reel's close button). */
  const root = document.documentElement;
  window.addEventListener('keydown', e => { if (!e.metaKey && !e.ctrlKey && !e.altKey) root.classList.add('is-keyboard'); }, true);
  window.addEventListener('pointerdown', () => root.classList.remove('is-keyboard'), true);

  /* Links to other websites always open in a new tab (mailto: links are left to the mail app) */
  document.querySelectorAll('a[href^="http"]').forEach(a => {
    if (a.origin === location.origin) return;
    a.target = '_blank';
    a.relList.add('noopener');
  });

  /* ================= MENU ================= */
  const menu = document.getElementById('menu');
  const toggles = document.querySelectorAll('[data-menu]');

  /* ---- About: project stills shown one at a time behind the panel, each slowly cross-fading into the next
     and one of a handful of arrangements (never the same one twice in a row) ---- */
  const ASSET_BASE = (document.currentScript && document.currentScript.src.replace(/js\/main\.js.*$/, '')) || '';
  const ABOUT_SHOTS = [
    // looping clips, each cropped to the shape of the still it replaced
    { src: 'assets/video/about/sad-clown.mp4',     ratio: 1920 / 1070, scale: 1.4 },   // shown 40% bigger
    { src: 'assets/video/about/flower-portal.mp4', ratio: 1426 / 1148 },
    { src: 'assets/video/about/laos-hug.mp4',      ratio: 1066 / 958 },
  ];
  // slots as [left %, top %, width vw]; the about text sits top right, so anything that reaches
  // past ~66% across starts below it
  const ABOUT_LAYOUTS = [
    [[17, 17, 22], [52, 37, 30], [26, 61, 17]],
    [[8, 30, 26],  [40, 16, 18], [46, 58, 28]],
    [[30, 20, 28], [12, 55, 18], [58, 50, 22]],
    [[6, 14, 18],  [28, 40, 30], [64, 62, 18]],
    [[44, 26, 20], [10, 36, 24], [34, 66, 26]],
  ];
  let aboutGallery = null, aboutTimers = [];
  function showAbout(on) {
    aboutTimers.forEach(clearTimeout);
    aboutTimers = [];
    if (!on) {
      if (aboutGallery) aboutGallery.querySelectorAll('.menu__shot').forEach(s => {
        s.classList.remove('is-in');
        const v = s.querySelector('video');
        aboutTimers.push(setTimeout(() => v.pause(), 2400));   // once it has faded away
      });
      return;
    }
    if (!aboutGallery) {
      aboutGallery = document.createElement('div');
      aboutGallery.className = 'menu__gallery';
      aboutGallery.setAttribute('aria-hidden', 'true');
      ABOUT_SHOTS.forEach(s => {
        const fig = document.createElement('figure');
        fig.className = 'menu__shot';
        fig.innerHTML = `<video muted loop playsinline preload="none"></video>`;
        fig.querySelector('video').dataset.src = ASSET_BASE + s.src;   // only loads the first time it's shown
        fig.style.aspectRatio = s.ratio;
        fig.dataset.ratio = s.ratio;
        fig.dataset.scale = s.scale || 1;
        aboutGallery.appendChild(fig);
      });
      menu.prepend(aboutGallery);
    }
    // One still at a time: each holds, then cross-fades into the next, which turns up somewhere new.
    // The stills come in a shuffled order and each picks a spot from the arrangements above
    // (never the spot just used, and never touching the still that's fading out), so it plays out
    // differently every time.
    const SHOW_MS = 5200;               // how long each still is up before the next starts fading in
    const GAP = 24;                     // px of clear space kept between the incoming and outgoing still
    const spots = ABOUT_LAYOUTS.flat();
    const shots = [...aboutGallery.children].sort(() => Math.random() - .5);
    let i = 0, current = null, lastSpot = -1;
    // a spot as a pixel box for this still (phones: bigger, kept to the lower part under the text)
    const boxFor = (fig, spot) => {
      let [left, top, width] = spot;
      const vw = innerWidth, vh = innerHeight;
      if (vw < 700) {
        width = Math.min(width * 1.9, 58);
        top = 42 + top * .55;
        left = Math.min(left, 100 - width - 4);
      }
      width = Math.min(width * fig.dataset.scale, 92);
      left = Math.min(left, 96 - width);   // a scaled-up clip stays on screen
      const w = width / 100 * vw, h = w / fig.dataset.ratio;
      const y = Math.max(8, Math.min(top / 100 * vh, vh * .95 - h));   // never off the bottom
      return { x: left / 100 * vw, y, w, h };
    };
    const overlap = (a, b) => {
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + GAP;
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + GAP;
      return ox > 0 && oy > 0 ? ox * oy : 0;
    };
    const place = fig => {
      const out = current && current !== fig ? current.getBoundingClientRect() : null;
      const outBox = out && { x: out.left, y: out.top, w: out.width, h: out.height };
      // the About text is off-limits too (the open panel, measured now)
      const p = menu.querySelector('.menu__about').getBoundingClientRect();
      // safety zone: the panel plus a wide margin to its left and below it (~15% of the width,
      // ~12% of the height), running from the top of the screen to the right edge
      const zx = p.left - Math.max(140, innerWidth * .155), zb = p.bottom + Math.max(90, innerHeight * .12);
      const textBox = { x: zx, y: 0, w: innerWidth - zx, h: zb };
      // try the spots in a random order; take the first one clear of the outgoing still
      // (if none is, e.g. on a small phone, the one that overlaps least)
      const order = spots.map((_, k) => k).filter(k => k !== lastSpot).sort(() => Math.random() - .5);
      let best = order[0], bestBox = boxFor(fig, spots[best]), bestHit = Infinity;
      for (const k of order) {
        const box = boxFor(fig, spots[k]);
        // the safety zone is a hard rule: any spot inside it loses to every spot outside it
        const hit = (outBox ? overlap(box, outBox) : 0) + overlap(box, textBox) * 1e6;
        if (hit < bestHit) { best = k; bestBox = box; bestHit = hit; }
        if (hit === 0) break;
      }
      lastSpot = best;
      Object.assign(fig.style, { left: bestBox.x + 'px', top: bestBox.y + 'px', width: bestBox.w + 'px' });
    };
    const next = () => {
      const fig = shots[i % shots.length];
      i++;
      place(fig);                       // moved while it's invisible
      const v = fig.querySelector('video');
      if (!v.src) v.src = v.dataset.src;
      v.play().catch(() => {});
      if (current) {                    // the old one fades out as the new one fades in, then stops
        const old = current;
        old.classList.remove('is-in');
        aboutTimers.push(setTimeout(() => { if (!old.classList.contains('is-in')) old.querySelector('video').pause(); }, 2500));
      }
      fig.classList.add('is-in');
      current = fig;
      aboutTimers.push(setTimeout(next, SHOW_MS));
    };
    shots.forEach(f => f.classList.remove('is-in'));
    aboutTimers.push(setTimeout(next, reduceMotion ? 0 : 700));
  }

  // Closing plays the opening in reverse: the panel text fades and lifts away while the
  // grey sheet fades out, both at once (switching Projects <-> About already crossfades)
  const MENU_FADE_MS = 500;   // matches the .menu opacity transition (css)
  let closeTimer = 0;
  function setMenu(name) {
    clearTimeout(closeTimer);
    menu.classList.remove('is-closing');
    if (!name && menu.classList.contains('is-open')) {
      menu.classList.add('is-closing');
      closeTimer = setTimeout(() => menu.classList.remove('is-closing'), MENU_FADE_MS);
    }
    applyMenu(name);
  }
  // While the grey menu is up, every video on the page behind it pauses (the portal loop,
  // project previews, a playing clip or the reel); closing the menu plays those ones again.
  // The About clips live inside the menu, so they carry on.
  let pausedByMenu = [];
  function pausePage(open) {
    if (open) {
      document.querySelectorAll('video').forEach(v => {
        if (!v.paused && !menu.contains(v)) { v.pause(); pausedByMenu.push(v); }
      });
    } else {
      pausedByMenu.forEach(v => v.play().catch(() => {}));
      pausedByMenu = [];
    }
  }
  function applyMenu(name) {
    const open = Boolean(name);
    pausePage(open);
    menu.classList.toggle('is-open', open);
    menu.setAttribute('aria-hidden', String(!open));
    if (open) menu.dataset.active = name;
    showAbout(open && name === 'about');
    document.body.classList.toggle('is-locked', open);
    toggles.forEach(t => t.setAttribute('aria-expanded', String(open && (t.dataset.menu === name || t.dataset.menu === 'mobile'))));
  }

  // phones (max 640px): the menu button opens the sheet on the Projects tab, the X closes it,
  // and the Projects / About tabs inside switch between the two (tapping the open tab does nothing)
  const phoneNav = window.matchMedia('(max-width: 640px)');
  toggles.forEach(btn => btn.addEventListener('click', () => {
    const name = btn.dataset.menu;
    const isOpen = menu.classList.contains('is-open');
    if (name === 'mobile') { setMenu(isOpen ? null : 'projects'); return; }
    if (phoneNav.matches && isOpen && menu.contains(btn)) { if (menu.dataset.active !== name) setMenu(name); return; }
    const isSame = menu.classList.contains('is-open') && menu.dataset.active === name;
    setMenu(isSame ? null : name);
  }));
  menu.querySelectorAll('.menu__list a').forEach(a => a.addEventListener('click', () => setMenu(null)));
  // On the home page the name doesn't reload: it softly fades the menu away (and glides back to the top)
  if (document.documentElement.classList.contains('page-home')) {
    document.querySelectorAll('.nav__home').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      if (menu.classList.contains('is-open')) setMenu(null);
      window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }));
  }
  // Footer circle on the home page: glide back up to the portal
  document.querySelectorAll('a.footer__circle[href="#top"]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }));
  // Clicking anywhere on the grey backdrop (not a link, button or the panel text) closes the menu
  menu.addEventListener('click', e => { if (!e.target.closest('a, button, .menu__panel')) setMenu(null); });

  // Esc closes the menu (the showreel's own Esc handling is further down, home page only)
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.classList.contains('is-open')) setMenu(null);
  });

  /* ================= FOOTER CIRCLE AS CURSOR (mouse only) =================
     Near the back-to-top / Home circle the cursor hides and the circle takes its place,
     heavy and sticky like the portal's play button: it travels part of the way towards
     the pointer, lags behind, and springs back when the pointer leaves. */
  if (canHover && !reduceMotion) {
    const STICK = .45;          // how far it follows the pointer (same as the play button)
    const LAG = .14;            // how quickly it catches up each frame (lower = heavier)
    const LEAN = .35;           // the arrow / "Home" leans this much further than the circle
    document.querySelectorAll('.footer__circle').forEach(circle => {
      // the catch area: a slightly bigger round zone around the circle
      const zone = document.createElement('span');
      zone.className = 'footer__zone';
      circle.before(zone);
      zone.append(circle);
      let inner = circle.querySelector('.footer__circle-arrow');
      if (!inner) {             // project pages: wrap the "Home" text so it can lean too
        inner = document.createElement('span');
        inner.className = 'footer__circle-arrow';
        inner.append(...circle.childNodes);
        circle.append(inner);
      }
      let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
      const tick = () => {
        x += (tx - x) * LAG; y += (ty - y) * LAG;
        circle.style.transform = `translate(${x}px, ${y}px)`;
        inner.style.transform = `translate(${x * LEAN}px, ${y * LEAN}px)`;
        raf = (Math.abs(tx - x) > .1 || Math.abs(ty - y) > .1) ? requestAnimationFrame(tick) : 0;
      };
      const go = () => { if (!raf) raf = requestAnimationFrame(tick); };
      zone.addEventListener('mousemove', e => {
        const r = zone.getBoundingClientRect();
        tx = (e.clientX - (r.left + r.width / 2)) * STICK;
        ty = (e.clientY - (r.top + r.height / 2)) * STICK;
        zone.classList.add('is-on');
        go();
      });
      zone.addEventListener('mouseleave', () => { tx = ty = 0; zone.classList.remove('is-on'); go(); });
    });
  }

  /* ================= YOUTUBE EMBEDS (project pages) ================= */
  // <div class="video" data-youtube="VIDEO_ID" data-title="…"> becomes a privacy-friendly
  // youtube-nocookie player; without an id it stays a labelled placeholder.
  document.querySelectorAll('.video[data-youtube]').forEach(box => {
    const id = box.dataset.youtube.trim();
    if (!id) return;
    const frame = document.createElement('iframe');
    frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=0`;
    frame.title = box.dataset.title || 'Video';
    frame.loading = 'lazy';
    frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.allowFullscreen = true;
    box.replaceChildren(frame);
    box.classList.add('has-video');
  });

  /* Everything below is for the home page only */
  /* ---- Project pages: silent looping clips (.media video[data-src]) only load once they come
     near the screen, play while in view and pause when scrolled away, so the page stays light ---- */
  {
    const clips = document.querySelectorAll('.media video[data-src]');
    // phones (up to 640px wide): use the 9:16 version where there is one (data-mobile-src), in a 9:16 box
    if (window.matchMedia('(max-width: 640px)').matches) clips.forEach(v => {
      if (!v.dataset.mobileSrc) return;
      v.dataset.src = v.dataset.mobileSrc;
      v.closest('.media').style.setProperty('--ratio', '9 / 16');
    });
    if (clips.length && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(entries => entries.forEach(({ target: v, isIntersecting }) => {
        if (isIntersecting) {
          if (!v.src) v.src = v.dataset.src;
          v.play().catch(() => {});
        } else if (v.src) v.pause();
      }), { rootMargin: '200px 0px' });
      clips.forEach(v => io.observe(v));
    } else clips.forEach(v => { v.src = v.dataset.src; v.autoplay = true; });
  }

  /* ---- Project pages: glitch on the Previous / Next titles (same two-state checker
     overlay as the home list) ---- */
  document.querySelectorAll('.project-nav [data-glitch]').forEach((name, i) => {
    const overlay = document.createElement('span');
    overlay.className = 'glitch-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.style.setProperty('--glitch-offset', `${-i * 2.4}em`);
    name.appendChild(overlay);
    const link = name.closest('a');
    let timer = null;
    const start = () => {
      if (reduceMotion || timer) return;
      let state = 1;
      overlay.dataset.state = '1';
      name.classList.add('is-glitching');
      timer = setInterval(() => { state = state % 2 + 1; overlay.dataset.state = String(state); }, 375);
    };
    const stop = () => { clearInterval(timer); timer = null; name.classList.remove('is-glitching'); };
    link.addEventListener('mouseenter', start);
    link.addEventListener('mouseleave', stop);
    link.addEventListener('focus', start);
    link.addEventListener('blur', stop);
  });

  /* ---- Project pages: video clips (.clip) ----
     data-preview  the 5-second loop: muted, plays while in view (with no preview file, the
                   first 5 seconds of data-src loop instead)
     data-src      the full video: click to play it in place with the reel's player bar;
                   it pauses when scrolled away, and only one plays at a time
     data-poster   a still image instead of the preview loop (the full video fades in over it)
     data-preview-rate  playback speed for the preview loop (e.g. 0.85 = 85% speed)
     data-youtube  stand-in until the files are in: the YouTube thumbnail, and on click
                   the YouTube player in the box
     data-mobile-src / data-mobile-preview / data-mobile-poster
                   a 9:16 version for phones (screens up to 640px wide): used there instead of
                   data-src / data-preview / data-poster, and the box becomes 9:16
     With none of these the box stays a labelled placeholder. */
  if (window.matchMedia('(max-width: 640px)').matches) {
    document.querySelectorAll('.clip[data-mobile-src]').forEach(c => {
      const d = c.dataset;
      d.src = d.mobileSrc;
      if (d.mobilePreview) d.preview = d.mobilePreview; else delete d.preview;
      if (d.mobilePoster) d.poster = d.mobilePoster; else delete d.poster;
      c.style.setProperty('--ratio', '9 / 16');
    });
  }
  {
    const PREVIEW_S = 5;
    const MAX_VOLUME = .6;            // same ceiling as the reel
    const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    const BAR = `
      <div class="reel__bar">
        <span class="reel__time">0:00</span>
        <div class="reel__scrub" role="slider" tabindex="0" aria-label="Seek" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <span class="reel__track"></span><span class="reel__played"></span><span class="reel__knob"></span>
        </div>
        <span class="reel__time reel__time--end">0:00</span>
        <div class="reel__volume" data-level="2">
          <button class="reel__speaker" aria-label="Mute">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path class="speaker__body" d="M3.5 9.2h3.6L12 5v14l-4.9-4.2H3.5z"/>
              <path class="speaker__wave speaker__wave--1" d="M15.2 9.2a4 4 0 0 1 0 5.6"/>
              <path class="speaker__wave speaker__wave--2" d="M18 6.4a8 8 0 0 1 0 11.2"/>
            </svg>
          </button>
          <div class="reel__volpop"><div class="reel__vol">
            <span class="reel__track"></span><span class="reel__played"></span>
            <input class="reel__slider" type="range" min="0" max="1" step="0.01" value="1" aria-label="Volume">
          </div></div>
        </div>
        <button class="reel__fs" aria-label="Full screen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg></button>
      </div>`;
    let current = null;                 // the clip whose full video is up
    // Full-screen button at the end of each clip's bar: opens the clip in a lightbox, big and
    // centred over a light see-through grey, still playing with its bar. The box itself moves
    // into the lightbox (a same-size spacer holds its place) and glides there and back.
    let lightbox = null, lit = null;
    const LB_MS = 550;
    const lbEase = 'cubic-bezier(.22, 1, .36, 1)';
    function glide(el, from) {           // animate el from an old screen rect to where it is now
      const to = el.getBoundingClientRect();
      if (reduceMotion || !to.width) return;
      el.animate([
        { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`, transformOrigin: '0 0' },
        { transform: 'none', transformOrigin: '0 0' }
      ], { duration: LB_MS, easing: lbEase });
    }
    function openLightbox(c) {
      if (lit) closeLightbox(lit);
      if (!lightbox) {
        lightbox = document.createElement('div');
        lightbox.className = 'lightbox';
        lightbox.innerHTML = '<button class="lightbox__close" aria-label="Close full screen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4L20 20M20 4L4 20"/></svg></button>';
        document.body.appendChild(lightbox);
        lightbox.addEventListener('click', e => { if (lit && !lit.box.contains(e.target)) closeLightbox(lit); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && lit) closeLightbox(lit); });
      }
      const box = c.box, from = box.getBoundingClientRect();
      c.spacer = document.createElement('div');
      c.spacer.className = 'lightbox__spacer';
      c.spacer.style.height = from.height + 'px';
      box.before(c.spacer);
      lightbox.appendChild(box);
      box.classList.add('is-lit');
      lightbox.classList.add('is-open');
      document.documentElement.classList.add('is-lightbox');
      lit = c;
      glide(box, from);
      c.showBar();
    }
    function closeLightbox(c) {
      if (lit !== c) return;
      const box = c.box, from = box.getBoundingClientRect();
      lit = null;
      // leaving the lightbox pauses the video (the ended case is already back to its loop)
      if (c.active && c.video) c.video.pause();
      lightbox.classList.remove('is-open');
      document.documentElement.classList.remove('is-lightbox');
      box.classList.remove('is-lit');
      c.spacer.replaceWith(box);
      c.spacer = null;
      glide(box, from);
    }
    let volume = 1, muted = false;      // shared across clips, so a change carries over

    const clips = [...document.querySelectorAll('.clip')].map(box => {
      const d = box.dataset;
      const preview = (d.preview || '').trim(), src = (d.src || '').trim(), yt = (d.youtube || '').trim();
      const still = (d.poster || '').trim();
      if (!preview && !src && !yt) return null;
      const title = d.title || 'video';
      box.classList.add('is-ready');
      box.tabIndex = 0;
      box.setAttribute('role', 'button');
      box.setAttribute('aria-label', `Play ${title}`);
      box.insertAdjacentHTML('beforeend', `
        ${preview || (src && !still) ? '<video class="clip__video" muted loop playsinline preload="none"></video>'
                                     : '<img class="clip__poster" alt="" loading="lazy">'}
        ${(preview || still) && src ? '<video class="clip__full" playsinline preload="none"></video>' : ''}
        <span class="clip__shade" aria-hidden="true"></span>
        <span class="clip__play clip__play--corner" aria-hidden="true"><span class="is-on"></span><span></span><span></span></span>
        <span class="clip__play clip__play--centre" aria-hidden="true"><span class="is-on"></span><span></span><span></span></span>
        ${src ? BAR : ''}`);
      // pv = the preview loop; video = the full video (its own layer over the preview when
      // there's a preview file, so it can fade in once it's actually playing)
      const pv = box.querySelector('.clip__video');
      // a slowed-down preview loop (only when it has its own file, so the full video plays at normal speed)
      const rate = parseFloat(d.previewRate);
      if (pv && preview && rate > 0) { pv.defaultPlaybackRate = rate; pv.playbackRate = rate; }
      if (pv) pv.poster = (preview || src).replace(/\.mp4$/, '.jpg');
      const video = box.querySelector('.clip__full') || pv;
      const poster = box.querySelector('.clip__poster');
      if (poster && still) poster.src = still;
      else if (poster) {
        // maxres isn't made for every video (YouTube then sends a 120px stand-in): drop to hq
        poster.src = `https://i.ytimg.com/vi/${encodeURIComponent(yt)}/maxresdefault.jpg`;
        poster.addEventListener('load', () => { if (poster.naturalWidth <= 120) poster.src = poster.src.replace('maxresdefault', 'hqdefault'); });
        poster.addEventListener('error', () => { poster.src = poster.src.replace('maxresdefault', 'hqdefault'); }, { once: true });
      }
      const c = { box, video, pv, preview, src, yt, title, active: false, inView: false, iframe: null };

      if (video) {
        // preview loop: no separate file = the first few seconds of the full video
        if (pv) pv.addEventListener('timeupdate', () => {
          if (!c.active && !c.preview && pv.currentTime >= PREVIEW_S) pv.currentTime = 0;
        });
        video.addEventListener('ended', () => { if (c.active) toPreview(c); });
        video.addEventListener('pause', () => { if (c.active) setPaused(c, true); });
        video.addEventListener('play', () => { if (c.active) { setPaused(c, false); pauseOthers(c); } });
      }
      if (src) wireBar(c);
      wireBoil(c);

      // click: play / pause. Double-click: in or out of the lightbox, so a playing clip's
      // pause waits a moment in case a second click is coming (the first click of a stopped
      // clip still starts it straight away)
      let clickTimer = 0;
      box.addEventListener('click', e => {
        if (e.target.closest('.reel__bar')) return;
        if (e.detail > 1) return;                       // the second click of a double-click
        if (!c.active) { activate(c); return; }
        if (!video) return;
        clearTimeout(clickTimer);
        clickTimer = setTimeout(() => { if (video.paused) video.play().catch(() => {}); else video.pause(); }, src ? 250 : 0);
      });
      if (src) box.addEventListener('dblclick', e => {
        if (e.target.closest('.reel__bar')) return;
        clearTimeout(clickTimer);
        if (!c.active) activate(c);
        if (lit === c) closeLightbox(c);
        else { openLightbox(c); if (video.paused) video.play().catch(() => {}); }
      });
      box.addEventListener('keydown', e => {
        if (e.target !== box || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        box.click();
      });
      return c;
    }).filter(Boolean);

    function setPaused(c, paused) {
      c.box.classList.toggle('is-paused', paused);
      c.box.setAttribute('aria-label', `${paused ? 'Play' : 'Pause'} ${c.title}`);
    }
    const FADE_MS = 900;              // matches the .clip__full / iframe opacity transition (css)
    // back to the muted loop (after the video ends): the full video fades out over the preview
    function toPreview(c) {
      const v = c.video;
      c.active = false;
      closeLightbox(c);
      c.box.classList.remove('is-active', 'is-paused', 'show-bar', 'is-showing');
      c.box.setAttribute('aria-label', `Play ${c.title}`);
      if (c.pv !== v) {
        if (c.pv) {                     // (a still poster just sits there)
          c.pv.currentTime = 0;
          if (c.inView) c.pv.play().catch(() => {});
        }
        setTimeout(() => { if (!c.active) { v.pause(); v.currentTime = 0; } }, FADE_MS);
        return;
      }
      v.muted = true;
      v.loop = true;
      v.currentTime = 0;
      if (c.inView) v.play().catch(() => {});
    }
    // only one thing plays at a time: whatever starts (a click, resuming, or play pressed
    // inside a YouTube stand-in) pauses every other clip
    function pauseOthers(c) {
      current = c;
      clips.forEach(o => { if (o !== c) pauseClip(o); });
    }
    // YouTube stand-ins report their state by postMessage once we say we're listening
    window.addEventListener('message', e => {
      if (!/(^|\.)youtube(-nocookie)?\.com$/.test(e.origin.replace(/^https?:\/\//, ''))) return;
      let data;
      try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
      const c = clips.find(x => x.iframe && x.iframe.contentWindow === e.source);
      if (!c || !data) return;
      const state = data.event === 'onStateChange' ? data.info
                  : data.event === 'infoDelivery' && data.info ? data.info.playerState : null;
      if (state === 1) pauseOthers(c);     // 1 = playing
    });
    function pauseClip(c) {
      if (c.video && c.active) c.video.pause();
      if (c.iframe) c.iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }), '*');
    }
    function activate(c) {
      if (!c.src && !c.yt) return;      // a preview with nothing to play yet
      pauseOthers(c);
      current = c;
      c.active = true;
      c.box.classList.add('is-active');
      if (!c.src) {
        // YouTube stand-in: swap the thumbnail for the player, playing
        const f = document.createElement('iframe');
        f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(c.yt)}?autoplay=1&rel=0&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
        f.title = c.title;
        f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        f.allowFullscreen = true;
        f.addEventListener('load', () => {
          f.classList.add('is-loaded');      // fades in (css)
          // ask the player to report its state, so playing it pauses the other clips
          f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: c.yt, channel: 'widget' }), '*');
        }, { once: true });
        c.box.appendChild(f);
        setTimeout(() => { if (c.pv) c.pv.pause(); }, 2500);
        c.iframe = f;
        c.box.removeAttribute('role');
        c.box.removeAttribute('aria-label');
        c.box.tabIndex = -1;
        return;
      }
      const v = c.video;
      if (c.pv !== v) {
        // own layer: the preview keeps looping underneath until the video has frames, then it fades in
        if (!v.src) v.src = c.src;
        v.addEventListener('playing', () => {
          c.box.classList.add('is-showing');
          setTimeout(() => { if (c.active && c.pv) c.pv.pause(); }, FADE_MS);
        }, { once: true });
      }
      v.loop = false;
      v.muted = muted;
      v.volume = volume * MAX_VOLUME;
      v.currentTime = 0;
      v.play().catch(() => {});
      setPaused(c, false);
      c.showBar();
    }

    // previews play only while on screen; a playing video pauses once it's mostly scrolled away
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(entries => entries.forEach(entry => {
        const c = clips.find(x => x.box === entry.target);
        c.inView = entry.isIntersecting;
        if (c.active) {
          if (entry.intersectionRatio < .5 && lit !== c) pauseClip(c);   // (not while it's in the lightbox)
          return;
        }
        if (!c.pv) return;
        if (entry.isIntersecting) {
          if (!c.pv.src) c.pv.src = c.preview || c.src;
          c.pv.play().catch(() => {});
        } else c.pv.pause();
      }), { threshold: [0, .5] });
clips.forEach(c => io.observe(c.box));
const ahead = new IntersectionObserver(entries => entries.forEach(entry => {
  if (!entry.isIntersecting) return;
  const c = clips.find(x => x.box === entry.target);
  ahead.unobserve(entry.target);
  if (c.pv && !c.pv.src) { c.pv.preload = 'auto'; c.pv.src = c.preview || c.src; }
}), { rootMargin: '100% 0px' });
clips.forEach(c => { if (c.pv) ahead.observe(c.box); });
    }

    // the centre play button boils (cycles its hand-drawn frames) while it shows
    function wireBoil(c) {
      const frames = [...c.box.querySelectorAll('.clip__play--centre > span')];
      let timer = null, i = 0;
      const start = () => {
        if (reduceMotion || timer) return;
        timer = setInterval(() => {
          frames[i].classList.remove('is-on');
          i = (i + 1) % frames.length;
          frames[i].classList.add('is-on');
        }, 300);
      };
      const stop = () => { clearInterval(timer); timer = null; };
      c.box.addEventListener('mouseenter', start);
      c.box.addEventListener('mouseleave', stop);
      c.box.addEventListener('focus', start);
      c.box.addEventListener('blur', stop);
    }

    // the reel's player bar, per clip: shows on movement, scrub line, volume pop-up
    function wireBar(c) {
      const { box, video: v } = c;
      const scrub = box.querySelector('.reel__scrub');
      const [time, dur] = box.querySelectorAll('.reel__time');
      const vol = box.querySelector('.reel__volume');
      const slider = box.querySelector('.reel__slider');
      const speaker = box.querySelector('.reel__speaker');
      let barTimer = null;
      c.showBar = () => {
        box.classList.add('show-bar');
        clearTimeout(barTimer);
        barTimer = setTimeout(() => box.classList.remove('show-bar'), 2200);
      };
      box.addEventListener('pointermove', () => { if (c.active) c.showBar(); });
      box.addEventListener('pointerdown', () => { if (c.active) c.showBar(); });
      box.addEventListener('mouseleave', () => { clearTimeout(barTimer); box.classList.remove('show-bar'); });
      box.querySelector('.reel__bar').addEventListener('mouseenter', () => clearTimeout(barTimer));

      const draw = () => {
        if (!c.active) return;
        const d = v.duration || 0, t = v.currentTime, p = d ? t / d * 100 : 0;
        scrub.style.setProperty('--p', p + '%');
        scrub.setAttribute('aria-valuenow', Math.round(p));
        scrub.setAttribute('aria-valuetext', `${fmt(t)} of ${fmt(d)}`);
        time.textContent = fmt(t);
        if (d) dur.textContent = fmt(d);
      };
      let raf = 0;
      const loop = () => { draw(); if (!v.paused) raf = requestAnimationFrame(loop); };
      v.addEventListener('play', () => { cancelAnimationFrame(raf); loop(); });
      ['timeupdate', 'seeked', 'loadedmetadata', 'durationchange'].forEach(ev => v.addEventListener(ev, draw));

      const seekTo = x => {
        const r = scrub.getBoundingClientRect();
        const f = Math.min(1, Math.max(0, (x - r.left) / r.width));
        if (v.duration) v.currentTime = f * v.duration;
        scrub.style.setProperty('--p', f * 100 + '%');
        time.textContent = fmt(f * (v.duration || 0));
      };
      scrub.addEventListener('pointerdown', e => {
        e.preventDefault();
        scrub.setPointerCapture(e.pointerId);
        box.classList.add('is-scrubbing');
        seekTo(e.clientX);
      });
      scrub.addEventListener('pointermove', e => { if (box.classList.contains('is-scrubbing')) seekTo(e.clientX); });
      const endScrub = () => { box.classList.remove('is-scrubbing'); c.showBar(); };
      scrub.addEventListener('pointerup', endScrub);
      scrub.addEventListener('pointercancel', endScrub);
      scrub.addEventListener('keydown', e => {
        const step = { ArrowRight: 5, ArrowLeft: -5 }[e.key];
        if (!step) return;
        e.preventDefault();
        v.currentTime = Math.min(v.duration || 0, Math.max(0, v.currentTime + step));
        c.showBar();
      });

      box.querySelector('.reel__fs').addEventListener('click', () => { if (lit === c) closeLightbox(c); else openLightbox(c); });

      let lastVolume = 1;
      const showVolume = () => {
        const x = muted ? 0 : volume;
        vol.dataset.level = x < .34 ? 0 : x < .67 ? 1 : 2;
        slider.value = x;
        vol.style.setProperty('--p', x * 100 + '%');
        speaker.setAttribute('aria-label', x === 0 ? 'Unmute' : 'Mute');
      };
      const apply = () => { v.volume = volume * MAX_VOLUME; v.muted = muted; showVolume(); };
      slider.addEventListener('input', () => {
        volume = +slider.value;
        muted = volume === 0;
        if (volume > 0) lastVolume = volume;
        apply();
      });
      slider.addEventListener('pointerdown', () => {
        vol.classList.add('is-dragging');
        window.addEventListener('pointerup', () => vol.classList.remove('is-dragging'), { once: true });
      });
      speaker.addEventListener('click', () => {
        if (muted || volume === 0) { muted = false; volume = volume || lastVolume || 1; }
        else muted = true;
        apply();
      });
      v.addEventListener('play', () => { if (c.active) apply(); });
      showVolume();
    }
  }

  if (!document.getElementById('portal')) return;

  /* ================= PORTAL (magnetic pull) ================= */
  const portal = document.getElementById('portal');
  const hero = portal.closest('.hero');
  const MAX_PULL = 14;           // px — "ever so slightly"
  const STRENGTH = 0.035;
  let target = { x: 0, y: 0 }, current = { x: 0, y: 0 };

  if (!reduceMotion && canHover) {
    hero.addEventListener('mousemove', e => {
      const r = portal.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      target.x = Math.max(-MAX_PULL, Math.min(MAX_PULL, dx * STRENGTH));
      target.y = Math.max(-MAX_PULL, Math.min(MAX_PULL, dy * STRENGTH));
    });
    hero.addEventListener('mouseleave', () => { target = { x: 0, y: 0 }; });

    (function tick() {
      current.x = lerp(current.x, target.x, 0.06);
      current.y = lerp(current.y, target.y, 0.06);
      portal.style.transform = `translate3d(${current.x.toFixed(2)}px, ${current.y.toFixed(2)}px, 0)`;
      requestAnimationFrame(tick);
    })();
  }

  /* ================= SHOWREEL =================
     Clicking the portal grows its arched window into the rectangle reel window:
     the stage moves/resizes from the portal's box to a centred 1655:995 box, the window's
     arch flattens into a rectangle, the portal frame hands over to the reel frame, and the
     reel starts playing straight away. Closing runs it all in reverse back into the portal. */
  const reel = document.getElementById('reel');
  const reelVideo = document.getElementById('reelVideo');
  const reelTeaser = document.getElementById('reelTeaser');
  const stage = document.getElementById('reelStage');
  const win = document.getElementById('reelWindow');
  const reelClose = document.getElementById('reelClose');
  const reelVolume = document.getElementById('reelVolume');
  const portalBtn = document.getElementById('portalBtn');
  const portalVideo = portal.querySelector('.portal__video');

  /* The portal → reel move plays the hand-drawn frame sequence from After Effects
     (assets/img/portal-seq/*.png, cropped to a shared 1600×985 canvas). It steps frame by
     frame like the original: on each frame the stage jumps to that frame's size and the
     video window to that frame's opening, so the clip always sits inside the drawn border.
     Measurements below are in the PNGs' pixels: the border's bounding box, the inner opening
     (top/right/bottom/left as % of the box) and the arch's vertical corner radius (% of the window). */
  const SEQ_FRAME_MS = 52;                       // ~19fps, stepped like the animation
  const f = (n, box, win, ry) => ({ n, box, win, ry });
  const SEQS = {
    // landscape screens: portal → 16:9 window (assets/img/portal-seq, 1600×985 canvas)
    land: { id: 'land', dir: 'portal-seq', W: 1600, H: 985, files: { 8: '8-hd' }, frames: [
      f(0, [510, 108, 595, 819],  [9.4, 13.3, 10, 12.8], 37),
      f(1, [510, 108, 595, 819],  [9.4, 13.3, 10, 12.8], 37),
      f(2, [486, 101, 644, 826],  [9.4, 12.3, 9.2, 11.6], 33),
      f(3, [417, 86, 780, 851],   [8.8, 10.6, 9.5, 9.7], 28),
      f(4, [318, 55, 972, 893],   [9, 8.5, 9.1, 8.3], 20),
      f(4, [318, 55, 972, 893],   [9, 8.5, 9.1, 8.3], 20),   // held, as in the export
      f(6, [215, 27, 1182, 936],  [8.9, 7.5, 8.7, 6.3], 12),
      f(7, [107, 3, 1388, 973],   [8, 5.6, 7.8, 5.6], 8),
      f(8, [3, 5, 1596, 979],     [7.3, 4.7, 7.4, 4.6], 0),
    ] },
    // portrait screens (phones): portal → 9:16 window (assets/img/portal-seq-9x16, 1920×1080
    // canvas). Frame 1 is the same drawing as the resting portal; each frame is held for two
    // steps so the move takes as long as the 16:9 one (9 steps × SEQ_FRAME_MS). Frame 5 stays
    // up as the open reel's border.
    port: { id: 'port', dir: 'portal-seq-9x16', W: 1920, H: 1080, files: {}, frames: [
      f(1, [728, 252, 457, 627],  [9.4, 13.3, 10, 12.8], 37),
      f(1, [728, 252, 457, 627],  [9.4, 13.3, 10, 12.8], 37),
      f(2, [718, 213, 477, 691],  [9, 11.8, 8.8, 12.8], 23),
      f(2, [718, 213, 477, 691],  [9, 11.8, 8.8, 12.8], 23),
      f(3, [697, 137, 518, 823],  [7.7, 10.7, 7.5, 12.2], 15),
      f(3, [697, 137, 518, 823],  [7.7, 10.7, 7.5, 12.2], 15),
      f(4, [680, 62, 556, 957],   [6.5, 9.1, 6.5, 11], 4),
      f(4, [680, 62, 556, 957],   [6.5, 9.1, 6.5, 11], 4),
      f(5, [670, 29, 575, 1014],  [6, 8.8, 6, 10.6], 0),
    ] },
  };
  const WIN_TUCK = .78;                          // window reaches a little under the border's inner edge
  // which sequence fits the screen: portrait windows (phones) get the 9:16 reel
  // (portrait windows, or any window narrower than 700px, e.g. a desktop browser scaled down)
  const seqFor = () => (window.innerWidth < window.innerHeight || window.innerWidth < 700 ? SEQS.port : SEQS.land);
  let cfg = seqFor();
  const lastOf = c => c.frames.length - 1;
  const ratioOf = c => c.frames[lastOf(c)].box[2] / c.frames[lastOf(c)].box[3];

  // one <img> per frame, stacked; only the current one shows (no src swapping = no flicker)
  const seqLayer = document.createElement('div');
  seqLayer.className = 'reel__seq';
  seqLayer.setAttribute('aria-hidden', 'true');
  const seqImgs = {};                            // keyed 'land-4', 'port-2', …
  const keyOf = (c, n) => `${c.id}-${n}`;
  Object.values(SEQS).forEach(c => c.frames.forEach(({ n, box: [x, y, w, h] }) => {
    const key = keyOf(c, n);
    if (seqImgs[key]) return;
    const img = new Image();
    img.alt = ''; img.draggable = false; img.decoding = 'async';
    img.dataset.key = key;
    Object.assign(img.style, { left: -x / w * 100 + '%', top: -y / h * 100 + '%',
                               width: c.W / w * 100 + '%', height: c.H / h * 100 + '%' });
    seqLayer.appendChild(img);
    seqImgs[key] = img;
  }));
  stage.insertBefore(seqLayer, win.nextSibling);   // over the video, like the frame art was
  // load the frames once the page has settled, so the first click is ready (the sequence for
  // the current screen shape first, the other one when it's needed)
  const loadSeq = (c = cfg) => c.frames.forEach(({ n }) => {
    const img = seqImgs[keyOf(c, n)];
    if (img.src || img.tagName === 'CANVAS') return;
    img.onload = () => queueFill(keyOf(c, n));
    // the 16:9 last frame is the open reel's border, shown large: a full-resolution crop (same framing, 1.38×)
    img.src = `assets/img/${c.dir}/${c.files[n] || n}.png`;
  });

  /* The exported border's checker squares are see-through, so the video would show through
     the ones the window tucks under. Once each frame loads, paint its enclosed squares black
     (like the SVG frames): find the outside and the opening by flood fill, with the walls
     thickened a little so squares that just touch an edge don't leak, then everything
     see-through that's neither gets filled. The result replaces the <img> as a <canvas>. */
  const fillQueue = [];
  let filling = false;
  function queueFill(n) { fillQueue.push(n); if (!filling) nextFill(); }
  function nextFill() {
    const n = fillQueue.shift();
    if (n === undefined) { filling = false; return; }
    filling = true;
    setTimeout(() => { try { fillSquares(n); } catch (e) { /* keep the plain image */ } nextFill(); }, 30);
  }
  function grow(mask, W, H, r) {          // square dilation by r px (rows, then columns)
    const tmp = new Uint8Array(W * H), out = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      let run = 0; const o = y * W;
      for (let x = 0; x < W + r; x++) {
        if (x < W && mask[o + x]) run = 2 * r + 1;
        if (run > 0) { const t = x - r; if (t >= 0 && t < W) tmp[o + t] = 1; run--; }
      }
      // run forward only covers right-to-left reach; do the other direction
      run = 0;
      for (let x = W - 1; x >= -r; x--) {
        if (x >= 0 && mask[o + x]) run = 2 * r + 1;
        if (run > 0) { const t = x + r; if (t >= 0 && t < W) tmp[o + t] = 1; run--; }
      }
    }
    for (let x = 0; x < W; x++) {
      let run = 0;
      for (let y = 0; y < H + r; y++) {
        if (y < H && tmp[y * W + x]) run = 2 * r + 1;
        if (run > 0) { const t = y - r; if (t >= 0 && t < H) out[t * W + x] = 1; run--; }
      }
      run = 0;
      for (let y = H - 1; y >= -r; y--) {
        if (y >= 0 && tmp[y * W + x]) run = 2 * r + 1;
        if (run > 0) { const t = y + r; if (t >= 0 && t < H) out[t * W + x] = 1; run--; }
      }
    }
    return out;
  }
  function flood(walls, W, H, seeds) {
    const seen = new Uint8Array(W * H), stack = new Int32Array(W * H);
    let sp = 0;
    seeds.forEach(p => { if (!walls[p] && !seen[p]) { seen[p] = 1; stack[sp++] = p; } });
    while (sp) {
      const p = stack[--sp], x = p % W;
      const nb = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W];
      for (const q of nb) if (q >= 0 && q < W * H && !walls[q] && !seen[q]) { seen[q] = 1; stack[sp++] = q; }
    }
    return seen;
  }
  // paint the enclosed squares of a drawn border black; (cx, cy) is a point inside the opening
  function blackSquares(img, W, H, cx, cy, R) {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, W, H);
    const id = g.getImageData(0, 0, W, H), d = id.data;
    const wall = new Uint8Array(W * H);
    for (let p = 0; p < W * H; p++) wall[p] = d[p * 4 + 3] > 100 ? 1 : 0;
    const thick = grow(wall, W, H, R);
    const edge = [];
    for (let x = 0; x < W; x++) edge.push(x, (H - 1) * W + x);
    for (let y = 0; y < H; y++) edge.push(y * W, y * W + W - 1);
    // grow the outside and the opening back over the thickening, so no dark rim is left on either edge
    const outside = grow(flood(thick, W, H, edge), W, H, R + 1);
    const opening = grow(flood(thick, W, H, [Math.round(cy) * W + Math.round(cx)]), W, H, R + 1);
    for (let p = 0; p < W * H; p++) {
      if (outside[p] || opening[p]) continue;
      const i = p * 4;
      if (d[i + 3] === 255) continue;
      // keep the anti-aliased edge of the purple, just back it with black (this includes the
      // soft half-see-through edge of the purple around each square, so the video can't show through it)
      const a = d[i + 3] / 255;
      d[i] = d[i] * a; d[i + 1] = d[i + 1] * a; d[i + 2] = d[i + 2] * a; d[i + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    return cv;
  }
  function fillSquares(key) {
    const [id, n] = key.split('-'), c = SEQS[id];
    const img = seqImgs[key], [bx, by, bw, bh] = c.frames.find(s => s.n === +n).box;
    const k = img.naturalWidth / c.W;            // 1, or 1.38 for the full-res last 16:9 frame
    const cv = blackSquares(img, img.naturalWidth, img.naturalHeight, (bx + bw / 2) * k, (by + bh * .55) * k, Math.round(4 * k));
    cv.style.cssText = img.style.cssText;
    cv.setAttribute('aria-hidden', 'true');
    img.replaceWith(cv);
    seqImgs[key] = cv;
  }
  // the resting portal is the sequence's first frame (assets/img/portal-frame.png): same treatment
  const portalArtImg = document.getElementById('portalArt');
  // The page opens on one still image of the border with the clip's first frame inside (so they
  // can't arrive separately); once the clip is actually playing, the still fades away to reveal it.
  // If the clip can't autoplay (e.g. iPhone Low Power Mode), the still simply stays.
  // (autoplay can start before this script runs, so it checks on 'playing' and on every time update)
  const checkPlaying = () => {
    if (portalVideo.paused || portalVideo.currentTime <= 0) return;
    portalVideo.removeEventListener('playing', checkPlaying);
    portalVideo.removeEventListener('timeupdate', checkPlaying);
    portalBtn.classList.add('is-playing');
  };
  portalVideo.addEventListener('playing', checkPlaying);
  portalVideo.addEventListener('timeupdate', checkPlaying);
  checkPlaying();
  const fillPortalArt = () => setTimeout(() => {
    try {
      const { naturalWidth: W, naturalHeight: H } = portalArtImg;
      const filled = blackSquares(portalArtImg, W, H, W / 2, H * .55, Math.round(W / 150)).toDataURL('image/png');
      portalArtImg.src = filled;
    } catch (e) { /* keep the plain image */ }
  }, 0);
  if (portalArtImg && !portalArtImg.src.startsWith('data:')) {
    if (portalArtImg.complete && portalArtImg.naturalWidth) fillPortalArt();
    else {
      portalArtImg.addEventListener('load', fillPortalArt, { once: true });
    }
  }
  if (document.readyState === 'complete') setTimeout(() => loadSeq(), 300); else window.addEventListener('load', () => setTimeout(() => loadSeq(), 300));
  portalBtn.addEventListener('pointerenter', () => loadSeq(), { once: true });
  // buffer the start of the reel once the page has settled, so on click it plays straight away
  // (its first half second runs while the window is still growing)
  const warmReel = () => { if (reelVideo.preload !== 'auto' && reelState === 'closed') { reelVideo.preload = 'auto'; reelVideo.load(); } };
  if (document.readyState === 'complete') setTimeout(warmReel, 1200); else window.addEventListener('load', () => setTimeout(warmReel, 1200));
  portalBtn.addEventListener('pointerenter', warmReel, { once: true });

  let reelAnims = [];
  let seqTimer = 0, seqIndex = 0;
  let reelState = 'closed';           // closed | opening | open | closing

  const rect = s => ({ x: parseFloat(s.left), y: parseFloat(s.top), w: parseFloat(s.width), h: parseFloat(s.height) });
  function portalBox() {
    const r = portalBtn.getBoundingClientRect(), o = reel.getBoundingClientRect();
    return { left: r.left - o.left + 'px', top: r.top - o.top + 'px', width: r.width + 'px', height: r.height + 'px' };
  }
  function reelBox() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const g = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gutter')) || 24;
    const navBottom = Math.max(0, document.getElementById('nav').getBoundingClientRect().bottom);
    // as big as fits between the nav and the bottom of the screen, with a little breathing room
    const gap = Math.max(20, vh * .045);
    const ratio = ratioOf(cfg);
    const w = Math.min(vw - g * 2, (vh - navBottom - gap * 2) * ratio);
    const h = w / ratio;
    const o = reel.getBoundingClientRect();
    const top = navBottom + Math.max(gap, (vh - navBottom - h) / 2);
    return { left: (vw - w) / 2 - o.left + 'px', top: top - o.top + 'px', width: w + 'px', height: h + 'px' };
  }
  const setStyles = (el, s) => Object.assign(el.style, s);
  const stopAnims = () => { reelAnims.forEach(a => a.cancel()); reelAnims = []; clearTimeout(seqTimer); };

  // Put everything on frame i: the stage takes the frame's size (grown from the portal's box
  // to the reel's box by the same proportion the drawing grew), the window its opening.
  function showFrame(i, P, R) {
    const { n, box: [x, y, w, h], win: [t, r, b, l], ry } = cfg.frames[i];
    const [, , W0, H0] = cfg.frames[0].box, [, , W1, H1] = cfg.frames[lastOf(cfg)].box;
    const pw = (w - W0) / (W1 - W0), ph = (h - H0) / (H1 - H0);
    const sw = P.w + (R.w - P.w) * pw, sh = P.h + (R.h - P.h) * ph;
    const cx = P.x + P.w / 2 + ((R.x + R.w / 2) - (P.x + P.w / 2)) * pw;
    const cy = P.y + P.h / 2 + ((R.y + R.h / 2) - (P.y + P.h / 2)) * ph;
    setStyles(stage, { left: cx - sw / 2 + 'px', top: cy - sh / 2 + 'px', width: sw + 'px', height: sh + 'px' });
    setStyles(win, { top: t * WIN_TUCK + '%', right: r * WIN_TUCK + '%', bottom: b * WIN_TUCK + '%', left: l * WIN_TUCK + '%',
                     borderRadius: ry ? `50% 50% 0 0 / ${ry}% ${ry}% 0 0` : '0' });
    const show = keyOf(cfg, n);
    Object.entries(seqImgs).forEach(([k, img]) => { img.style.visibility = k === show ? 'visible' : 'hidden'; });
    seqIndex = i;
  }

  // Step through the sequence: dir 1 = portal → reel, -1 = back. Resolves when done
  // (or straight away if an opposite move cancels it; callers check reelState).
  function morph(dir) {
    stopAnims();
    loadSeq();
    const P = rect(portalBox()), R = rect(reelBox());
    const LAST = lastOf(cfg);
    const end = dir > 0 ? LAST : 0;
    let i = dir > 0 ? (reelState === 'opening' && seqIndex < LAST ? seqIndex : 0) : Math.min(seqIndex, LAST);
    seqLayer.classList.add('is-on');
    const total = Math.abs(end - i) * SEQ_FRAME_MS;
    // the portal clip sits over the reel early on, so the window starts on what you clicked
    const teaserFrom = dir > 0 ? 1 : +getComputedStyle(reelTeaser).opacity;
    reelAnims = [reelTeaser.animate(dir > 0
      ? [{ opacity: teaserFrom, offset: 0, easing: 'ease-in-out' }, { opacity: 0, offset: .65 }, { opacity: 0, offset: 1 }]   // soft crossfade; the reel plays underneath as the window grows
      : [{ opacity: teaserFrom, offset: 0 }, { opacity: teaserFrom, offset: .25 }, { opacity: 1, offset: .75 }, { opacity: 1, offset: 1 }],
      { duration: reduceMotion ? 1 : Math.max(1, total), fill: 'forwards' })];
    return new Promise(resolve => {
      const finish = () => {
        if (dir > 0) {
          // stays on the last frame as the reel's border; CSS holds its window opening
          setStyles(stage, reelBox());
          win.removeAttribute('style');
          reelTeaser.style.opacity = 0;
        } else {
          seqLayer.classList.remove('is-on');
        }
        reelAnims.forEach(a => a.cancel()); reelAnims = [];
        resolve();
      };
      if (reduceMotion) { showFrame(end, P, R); return finish(); }
      const step = () => {
        showFrame(i, P, R);
        if (i === end) { seqTimer = setTimeout(finish, SEQ_FRAME_MS); return; }
        i += dir;
        seqTimer = setTimeout(step, SEQ_FRAME_MS);
      };
      // an opposite call clears the timer; resolve so the cancelled caller's .then still runs its state check
      step();
      reelAnims.push({ cancel: resolve });
    });
  }

  function openReel() {
    if (reelState === 'open' || reelState === 'opening') return;
    reelState = 'opening';
    useSeq(seqFor());
    setStyles(stage, portalBox());
    reelTeaser.currentTime = portalVideo.currentTime;
    reelTeaser.play().catch(() => {});
    // the reel starts from the top right away, underneath; the portal clip crossfades into it as the window grows
    reelVideo.currentTime = 0;
    reelVideo.play().catch(() => {});
    reel.classList.add('is-open');
    reel.setAttribute('aria-hidden', 'false');
    portalBtn.style.visibility = 'hidden';  // the stage stands in for the portal while it's out (the label stays, so the window grows over it)
    portalVideo.pause();
    morph(1).then(() => {
      if (reelState !== 'opening') return;
      reelState = 'open';
      reel.classList.add('is-settled');  // black backdrop only once it's fully open
      syncSeq();
      reelTeaser.pause();
      reelClose.focus({ preventScroll: true });
    });
  }
  function closeReel() {
    if (reelState === 'closed' || reelState === 'closing') return;
    reelState = 'closing';
    reel.classList.remove('is-settled');
    setPaused(false);
    reel.classList.remove('show-bar', 'is-scrubbing');
    reelVideo.pause();
    reelTeaser.currentTime = portalVideo.currentTime;
    reelTeaser.play().catch(() => {});
    portalVideo.play().catch(() => {});
    morph(-1).then(() => {
      if (reelState !== 'closing') return;
      reelState = 'closed';
      reel.classList.remove('is-open');
      reel.setAttribute('aria-hidden', 'true');
      portalBtn.style.visibility = '';
      reelTeaser.pause();
      [stage, win, reelTeaser].forEach(el => el.removeAttribute('style'));
      portalBtn.focus({ preventScroll: true });
    });
  }
portalBtn.addEventListener('click', openReel);

  // Volume: the slider sets the reel's volume; the speaker mutes / unmutes.
  // The speaker drops its waves as it gets quieter (2 = loud, 1 = medium, 0 = low or muted).
  const reelSpeaker = document.getElementById('reelSpeaker');
  const reelSlider = document.getElementById('reelSlider');
  // The bar is a 0–1 scale, but "full" plays at MAX_VOLUME so the reel isn't blasting
  const MAX_VOLUME = .6;
  let lastVolume = +reelSlider.value;
  const showVolume = () => {
    const v = reelVideo.muted ? 0 : Math.min(1, reelVideo.volume / MAX_VOLUME);
    reelVolume.dataset.level = v < .34 ? 0 : v < .67 ? 1 : 2;
    reelSlider.value = v;
    reelVolume.style.setProperty('--p', v * 100 + '%');
    reelSpeaker.setAttribute('aria-label', v === 0 ? 'Unmute' : 'Mute');
  };
  reelVideo.volume = lastVolume * MAX_VOLUME;
  reelSlider.addEventListener('input', () => {
    const v = +reelSlider.value;
    reelVideo.volume = v * MAX_VOLUME;
    reelVideo.muted = v === 0;
    if (v > 0) lastVolume = v;
    showVolume();
  });
  // keep the pop-up slider open while it's being dragged, even if the pointer strays off it
  reelSlider.addEventListener('pointerdown', () => {
    reelVolume.classList.add('is-dragging');
    window.addEventListener('pointerup', () => reelVolume.classList.remove('is-dragging'), { once: true });
  });
  reelSpeaker.addEventListener('click', () => {
    if (reelVideo.muted || reelVideo.volume === 0) {
      reelVideo.muted = false;
      reelVideo.volume = (lastVolume || 1) * MAX_VOLUME;
    } else {
      reelVideo.muted = true;
    }
    showVolume();
  });
  showVolume();

  // Click the video to pause (wash + play button come up), click again to carry on
  /* ---- Player bar: shows on mouse movement over the reel (hides after a moment of
     stillness), stays up while paused; click or drag the line to scrub, arrows skip 5s ---- */
  const reelScrub = document.getElementById('reelScrub');
  const reelTime = document.getElementById('reelTime');
  const reelDuration = document.getElementById('reelDuration');
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  let barTimer = null;
  const showBar = () => {
    reel.classList.add('show-bar');
    clearTimeout(barTimer);
    barTimer = setTimeout(() => reel.classList.remove('show-bar'), 2200);
  };
  win.addEventListener('mousemove', showBar);
  win.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') showBar(); });
  win.addEventListener('mouseleave', () => { clearTimeout(barTimer); reel.classList.remove('show-bar'); });
  document.getElementById('reelBar').addEventListener('mouseenter', () => clearTimeout(barTimer));
  reelClose.addEventListener('mouseenter', () => clearTimeout(barTimer));

  const drawProgress = () => {
    const d = reelVideo.duration || 0, t = reelVideo.currentTime;
    const p = d ? (t / d) * 100 : 0;
    reelScrub.style.setProperty('--p', p + '%');
    reelScrub.setAttribute('aria-valuenow', Math.round(p));
    reelScrub.setAttribute('aria-valuetext', `${fmt(t)} of ${fmt(d)}`);
    reelTime.textContent = fmt(t);
    if (d) reelDuration.textContent = fmt(d);   // also covers the length loading before this code ran
  };
  // smooth while playing (timeupdate alone only fires ~4 times a second)
  let progressRaf = 0;
  const progressLoop = () => { drawProgress(); if (!reelVideo.paused) progressRaf = requestAnimationFrame(progressLoop); };
  reelVideo.addEventListener('play', () => { cancelAnimationFrame(progressRaf); progressLoop(); });
  reelVideo.addEventListener('timeupdate', drawProgress);
  reelVideo.addEventListener('seeked', drawProgress);
  reelVideo.addEventListener('loadedmetadata', drawProgress);
  reelVideo.addEventListener('durationchange', drawProgress);
  drawProgress();

  const seekTo = clientX => {
    const r = reelScrub.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    if (reelVideo.duration) reelVideo.currentTime = f * reelVideo.duration;
    reelScrub.style.setProperty('--p', f * 100 + '%');
    reelTime.textContent = fmt(f * (reelVideo.duration || 0));
  };
  reelScrub.addEventListener('pointerdown', e => {
    e.preventDefault();
    reelScrub.setPointerCapture(e.pointerId);
    reel.classList.add('is-scrubbing');
    seekTo(e.clientX);
  });
  reelScrub.addEventListener('pointermove', e => { if (reel.classList.contains('is-scrubbing')) seekTo(e.clientX); });
  const endScrub = () => { reel.classList.remove('is-scrubbing'); showBar(); };
  reelScrub.addEventListener('pointerup', endScrub);
  reelScrub.addEventListener('pointercancel', endScrub);
  reelScrub.addEventListener('keydown', e => {
    const step = { ArrowRight: 5, ArrowLeft: -5 }[e.key];
    if (!step) return;
    e.preventDefault();
    reelVideo.currentTime = Math.min(reelVideo.duration || 0, Math.max(0, reelVideo.currentTime + step));
    showBar();
  });

  const reelToggle = document.getElementById('reelToggle');
  const setPaused = paused => {
    reel.classList.toggle('is-paused', paused);
    reelToggle.setAttribute('aria-label', paused ? 'Play showreel' : 'Pause showreel');
  };
  reelToggle.addEventListener('click', () => {
    if (reelState !== 'open' && reelState !== 'opening') return;
    if (reelVideo.paused) reelVideo.play().catch(() => {}); else reelVideo.pause();
  });
  // (not the quiet pause while the window opens, so no wash or play button flashes up)
  reelVideo.addEventListener('pause', () => { if (reelState === 'open') setPaused(true); });
  reelVideo.addEventListener('play', () => setPaused(false));
  // The reel scrolls away with the page; once it's mostly out of view it pauses
  // (wash + play button show, so it's ready to resume when you scroll back up)
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      if (reelState === 'open' && !entry.isIntersecting && !reelVideo.paused) reelVideo.pause();
    }, { threshold: .5 }).observe(win);
  }
  // switch between the 16:9 and 9:16 reel (sequence, border and video); safe to call anytime
  function useSeq(c) {
    cfg = c;
    reel.classList.toggle('is-portrait', c === SEQS.port);
    const want = c === SEQS.port && reelVideo.dataset.portraitSrc ? reelVideo.dataset.portraitSrc : reelVideo.dataset.landscapeSrc;
    if (want && !reelVideo.src.endsWith(want)) {
      const t = reelVideo.currentTime, playing = !reelVideo.paused;
      reelVideo.src = want;
      reelVideo.currentTime = t;
      if (playing) reelVideo.play().catch(() => {});
    }
  }
  reelVideo.dataset.landscapeSrc = reelVideo.getAttribute('src');
  window.addEventListener('resize', syncSeq);
  // turned the phone (or reshaped the window) while open: swap to the matching reel. Also runs
  // when the opening move finishes, in case the window changed shape while it was playing.
  function syncSeq() {
    if (reelState !== 'open') return;
    const c = seqFor();
    if (c !== cfg) {
      useSeq(c);
      loadSeq(c);
      const n = c.frames[lastOf(c)].n, show = keyOf(c, n);
      Object.entries(seqImgs).forEach(([k, img]) => { img.style.visibility = k === show ? 'visible' : 'hidden'; });
      seqIndex = lastOf(c);
    }
    setStyles(stage, reelBox());
  }

  /* ---- Play button as cursor: over the portal the real cursor is hidden (CSS) and the
     play triangle follows the pointer, kept inside the portal window (arch included).
     Measurements are in the portal artwork's own units (640 × 877). */
  if (canHover) {
    const frame = document.getElementById('portalBtn');
    const play = frame.querySelector('.portal__play');
    const ART_W = 640, ART_H = 877;
    const TRI = { cx: 320.5, cy: 456.5, halfW: 71.5, halfH: 72.5 };    // play box (143×145 at 249,384): centre + half size
    // The triangle stays inside a smaller arch than the window, centred in it (a round-topped
    // column ~80% of the window's width, traced from the red guide), so it never reaches the frame.
    const WIN = { left: 119, right: 521, top: 104, bottom: 779 };
    const ARCH = { cx: 320, cy: 351, rx: 201, ry: 247 };               // slightly tall, rounded top of that column
    const PAD = 0;
    // Sticky: the triangle only travels part of the way towards the pointer, so it hangs near the middle
    const STICK = .45;

    // the triangle's three points, relative to its centre (left edge top + bottom, right tip)
    const POINTS = [[-TRI.halfW, -TRI.halfH], [-TRI.halfW, TRI.halfH], [TRI.halfW, 0]];
    const inWindow = ([px, py]) => {
      if (px < WIN.left + PAD || px > WIN.right - PAD || py < WIN.top + PAD || py > WIN.bottom - PAD) return false;
      if (py >= ARCH.cy) return true;
      return ((px - ARCH.cx) / (ARCH.rx - PAD)) ** 2 + ((py - ARCH.cy) / (ARCH.ry - PAD)) ** 2 <= 1;
    };
    const fits = (x, y) => POINTS.every(([dx, dy]) => inWindow([x + dx, y + dy]));

    function clampToWindow(x, y) {
      x = Math.max(WIN.left + TRI.halfW + PAD, Math.min(WIN.right - TRI.halfW - PAD, x));
      y = Math.max(WIN.top + TRI.halfH + PAD, Math.min(WIN.bottom - TRI.halfH - PAD, y));
      if (fits(x, y)) return [x, y];
      // in the arch: slide back towards the middle of the window until the triangle fits
      const sx = ARCH.cx, sy = ARCH.cy;
      let lo = 0, hi = 1;
      for (let i = 0; i < 14; i++) {
        const t = (lo + hi) / 2;
        if (fits(sx + (x - sx) * t, sy + (y - sy) * t)) lo = t; else hi = t;
      }
      return [sx + (x - sx) * lo, sy + (y - sy) * lo];
    }

    frame.addEventListener('mousemove', e => {
      const r = frame.getBoundingClientRect();                       // includes hover scale / magnetic pull
      const px = (e.clientX - r.left) / r.width * ART_W, py = (e.clientY - r.top) / r.height * ART_H;
      const [x, y] = clampToWindow(TRI.cx + (px - TRI.cx) * STICK, TRI.cy + (py - TRI.cy) * STICK);
      const toPx = frame.offsetWidth / ART_W;                         // artwork units → local px
      frame.classList.add('is-tracking');
      play.style.transform = `translate(${(x - TRI.cx) * toPx}px, ${(y - TRI.cy) * toPx}px)`;
    });
    frame.addEventListener('mouseleave', () => {
      frame.classList.remove('is-tracking');                         // glides back to centre as it fades
      play.style.transform = '';
    });
  }

  /* ---- Play button boil: while the play button shows (hover or keyboard focus) it cycles
     through its hand-drawn frames (play-1…3.svg), one after another, stop-motion style. */
  {
    const portalFrame = document.getElementById('portalBtn');
    const playFrames = [...portalFrame.querySelectorAll('.portal__play > span')];
    // preload the drawings (used as CSS masks) so the first loop doesn't flicker
    playFrames.forEach((_, i) => { new Image().src = `assets/img/play/play-${i + 1}.svg`; });
    const PLAY_FRAME_MS = 300;     // how long each drawing shows
    let playTimer = null, playIndex = 0;
    const startBoil = () => {
      if (reduceMotion || playTimer) return;
      playTimer = setInterval(() => {
        playFrames[playIndex].classList.remove('is-on');
        playIndex = (playIndex + 1) % playFrames.length;
        playFrames[playIndex].classList.add('is-on');
      }, PLAY_FRAME_MS);
    };
    const stopBoil = () => { clearInterval(playTimer); playTimer = null; };
    portalFrame.addEventListener('mouseenter', startBoil);
    portalFrame.addEventListener('mouseleave', stopBoil);
    portalFrame.addEventListener('focus', startBoil);
    portalFrame.addEventListener('blur', stopBoil);
  }
  document.getElementById('reelClose').addEventListener('click', closeReel);
  // the name in the nav (already glides back to the top on the home page) also closes the reel
  document.querySelectorAll('.nav__home').forEach(a => a.addEventListener('click', () => {
    if (reelState === 'open' || reelState === 'opening') closeReel();
  }));
  reelVideo.addEventListener('ended', closeReel);

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && reel.classList.contains('is-open')) closeReel();
  });

  /* ================= PROJECT HOVER PREVIEW ================= */
  if (!document.getElementById('work')) return;

  const work = document.getElementById('work');
  const preview = document.getElementById('preview');
  const pImg = preview.querySelector('.preview__img');
  const links = work.querySelectorAll('.work__list a');

  // Preload the preview images so the first hover is instant (touch screens have no circle preview)
  if (canHover) links.forEach(link => { if (link.dataset.preview) new Image().src = link.dataset.preview; });
  // ...and give each project with a clip its own preloaded <video>, so every one starts instantly
  links.forEach(link => {
    if (!canHover || !link.dataset.previewVideo) return;
    const v = document.createElement('video');
    Object.assign(v, { muted: true, loop: true, playsInline: true, preload: canHover ? 'auto' : 'metadata' });
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');   // iPhone wants the attributes to autoplay
    v.className = 'preview__video';
    v.src = link.dataset.previewVideo;
    preview.appendChild(v);
    link.previewVideo = v;
  });
  let activeClip = null;

  // The preview is a small circle that takes the cursor's place over a title:
  // it sits centred on the pointer (the real cursor is hidden in CSS) and follows it exactly.
  // Positioned with `translate` (not `transform`) so the grow-in scale happens around the
  // circle's own centre, i.e. it grows out of the dot cursor rather than sliding in.
  function moveTo(x, y) {
    preview.style.translate = `calc(${x}px - 50%) calc(${y}px - 50%)`;
  }
  function show(link, e) {
    const src = link.dataset.preview;
    if (!src) return;
    if (pImg.getAttribute('src') !== src) pImg.src = src;
    // a clip if the project has one (the still stays underneath as its poster), otherwise the still
    const clip = link.previewVideo || null;
    if (activeClip && activeClip !== clip) { activeClip.pause(); activeClip.currentTime = 0; activeClip.classList.remove('is-active'); }
    preview.classList.toggle('has-video', !!clip);
    if (clip) {
      clip.classList.add('is-active');
      if (clip.currentTime > 0) clip.currentTime = 0;
      // blocked (iPhone Low Power Mode): fall back to the still
      clip.play().catch(() => preview.classList.remove('has-video'));
    }
    activeClip = clip;
    if (e) moveTo(e.clientX, e.clientY);
    preview.classList.add('is-visible');
  }
  function hide() {
    preview.classList.remove('is-visible');
    if (activeClip) {
      // pause, then rewind to the first frame once the circle has shrunk away, so the
      // next hover opens on the clip's opening frame rather than wherever it stopped
      const clip = activeClip;
      clip.pause();
      setTimeout(() => { if (clip.paused) clip.currentTime = 0; }, 350);
    }
  }
  work.addEventListener('mousemove', e => moveTo(e.clientX, e.clientY));

  /* ---- Glitch hover: a hand-drawn checker overlay flicks between two states
     (assets/img/glitch/state-1.svg and state-2.svg) over the hovered title.
     The states are drawn for "Village app"; other titles show the same artwork at the
     same scale (CSS repeats it), each starting further along so no two look alike. */
  const STATE_MS = 375;          // how long each state holds before flicking to the other
  const STATES = 2;

  links.forEach((link, i) => {
    const overlay = document.createElement('span');
    overlay.className = 'glitch-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.style.setProperty('--glitch-offset', `${-i * 2.4}em`);   // Village app (first) = exactly as drawn
    link.appendChild(overlay);
    link.overlay = overlay;
  });

  // Preload both states so the first hover doesn't flash empty
  for (let s = 1; s <= STATES; s++) new Image().src = `assets/img/glitch/state-${s}.svg`;

  let glitch = null;   // { link, state, timer }
  function startGlitch(link) {
    stopGlitch();
    if (reduceMotion) return;
    glitch = { link, state: 1 };
    link.overlay.dataset.state = '1';
    link.classList.add('is-glitching');
    glitch.timer = setInterval(() => {
      glitch.state = glitch.state % STATES + 1;
      link.overlay.dataset.state = String(glitch.state);
    }, STATE_MS);
  }
  function stopGlitch() {
    if (!glitch) return;
    clearInterval(glitch.timer);
    glitch.link.classList.remove('is-glitching');
    glitch = null;
  }

  // Scrolling moves the page under a still mouse, and the browser doesn't fire mouseleave
  // until the mouse moves again, so the circle could get left behind. Track the pointer and,
  // on scroll, check what's actually under it now.
  let hovered = null, pointer = null, scrollCheck = 0;
  function enter(link, e) { hovered = link; show(link, e); startGlitch(link); }
  function leave() { hovered = null; hide(); stopGlitch(); }
  document.addEventListener('mousemove', e => { pointer = { clientX: e.clientX, clientY: e.clientY }; });
  document.documentElement.addEventListener('mouseleave', () => { if (hovered) leave(); });
  window.addEventListener('scroll', () => {
    if (!pointer || scrollCheck) return;
    scrollCheck = requestAnimationFrame(() => {
      scrollCheck = 0;
      const under = document.elementFromPoint(pointer.clientX, pointer.clientY);
      const link = under && under.closest('.work__list a');
      if (link === hovered) return;
      if (hovered) leave();
      if (link) enter(link, pointer);
    });
  }, { passive: true });

// touch screens: no circle preview and no checker flicker, the titles are plain links
if (!canHover) { work.classList.add('work--touch'); return; }

links.forEach(link => {
  link.addEventListener('mouseenter', e => { if (hovered !== link) enter(link, e); });
    link.addEventListener('mouseleave', () => { if (hovered === link) leave(); });
    link.addEventListener('focus', () => startGlitch(link));
    link.addEventListener('blur', stopGlitch);
  });

})();
