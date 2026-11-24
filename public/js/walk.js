// Home walk through project AUX493: one camera move played by the scrollbar (from the approved demo).
// Nothing downloads until the section is near. Large screens stream the 720p film and switch to 1080p
// as soon as the 720p film is all here and the visitor has reached the walk; phones go 540p → 720p.
// A numbered rail on the right shows the rooms as steps; its arrows skip to the section before / after.

const section = document.getElementById('walk');
const liteVideo = document.getElementById('walkFilm');

if (section && liteVideo) {
  const stage = section.querySelector('.walk__stage');
  const hint = document.getElementById('walkHint');
  const rail = document.getElementById('walkSteps');
  const steps = [...rail.querySelectorAll('li')].map((li) => ({ li, btn: li.querySelector('button'), at: Number(li.querySelector('button').dataset.at) }));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const largeScreen = matchMedia('(min-width: 861px)').matches;

  const SLOW_SEEK_MS = 80; // a machine seeking slower than this stays on 720p
  const SEEK_SAMPLES = 6;
  const SMOOTHING = 0.12; // share of the remaining distance covered per frame
  const SEEK_STEP = 1 / 30;
  const BUFFER_MARGIN = 0.6;
  const STALL_MS = 1500;
  const ARRIVE = 0.045; // a room is in view this far after its step starts

  const state = {
    video: liteVideo, started: false, inMemory: false, duration: 0, target: 0, position: 0, raf: 0,
    bufferEnd: 0, bufferMoved: 0, seekStarted: 0, seekTotal: 0, seekCount: 0,
  };
  const once = (target, event) => new Promise((resolve) => target.addEventListener(event, resolve, { once: true }));
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const span = () => section.offsetHeight - innerHeight;
  const top = () => section.getBoundingClientRect().top + scrollY;
  const scrollProgress = () => clamp(-section.getBoundingClientRect().top / span());

  let current = 0;
  const poseRail = (p) => {
    rail.style.setProperty('--fill', p.toFixed(4));
    let i = 0;
    steps.forEach((s, k) => { if (p + 0.02 >= s.at) i = k; });
    if (i !== current || !steps[i].li.classList.contains('is-on')) {
      current = i;
      steps.forEach((s, k) => {
        s.li.classList.toggle('is-on', k === i);
        s.li.classList.toggle('is-done', k < i);
        if (k === i) s.btn.setAttribute('aria-current', 'step'); else s.btn.removeAttribute('aria-current');
      });
    }
    if (hint) hint.style.opacity = Math.max(0, 1 - p * 80).toFixed(3);
  };

  // The card opens to the full screen as it arrives and closes again as it leaves.
  const poseFrame = () => {
    const b = section.getBoundingClientRect();
    const arriving = clamp(b.top / innerHeight);
    const leaving = clamp(1 - b.bottom / innerHeight);
    stage.style.setProperty('--c', (reducedMotion ? 0 : Math.max(arriving, leaving)).toFixed(3));
  };

  const bufferedEnd = () => {
    const { buffered } = liteVideo;
    let end = 0;
    for (let i = 0; i < buffered.length; i += 1) {
      if (buffered.start(i) <= state.position + 0.5) end = Math.max(end, buffered.end(i));
    }
    return end;
  };

  // How far the film can go without showing a pause for data.
  const readableEnd = (now) => {
    if (state.inMemory) return state.duration;
    const end = bufferedEnd();
    if (end >= state.duration - 0.1) return state.duration;
    if (end > state.bufferEnd) { state.bufferEnd = end; state.bufferMoved = now; }
    if (now - state.bufferMoved > STALL_MS) return state.duration; // a seek past the end restarts a stalled fetch
    return Math.max(state.position, end - BUFFER_MARGIN);
  };

  const tick = (now) => {
    const goal = Math.min(state.target, readableEnd(now));
    const distance = goal - state.position;
    state.position += reducedMotion ? distance : distance * SMOOTHING;
    if (Math.abs(distance) < 0.01) state.position = goal;
    const { video } = state;
    const gap = Math.abs(video.currentTime - state.position);
    if (!video.seeking && gap >= SEEK_STEP) { state.seekStarted = now; video.currentTime = state.position; }
    const done = state.position === state.target && !video.seeking && gap < SEEK_STEP;
    state.raf = done ? 0 : requestAnimationFrame(tick);
  };

  let near = false;
  const onScroll = () => {
    if (!near) return;
    poseFrame();
    const p = scrollProgress();
    poseRail(p);
    if (!state.duration) return;
    state.target = p * state.duration;
    if (!state.raf) state.raf = requestAnimationFrame(tick);
  };

  const ready = () => {
    state.duration = liteVideo.duration;
    state.bufferMoved = performance.now();
    liteVideo.classList.add('is-ready');
    onScroll();
  };

  // Phones may not fetch a video until it has been asked to play once.
  const wakeVideo = () => {
    const playing = liteVideo.play();
    if (playing) playing.then(() => liteVideo.pause()).catch(() => {});
  };

  const measureSeeks = (video) => {
    video.addEventListener('seeked', () => {
      if (!state.seekStarted || state.video !== video) return;
      state.seekTotal += performance.now() - state.seekStarted;
      state.seekCount += 1;
      state.seekStarted = 0;
    });
  };
  const seeksAreSlow = () => state.seekCount >= SEEK_SAMPLES && state.seekTotal / state.seekCount > SLOW_SEEK_MS;

  const swapTo = async (url) => {
    const response = await fetch(url);
    if (!response.ok) return false;
    const blob = await response.blob();
    const next = liteVideo.cloneNode(false);
    next.removeAttribute('id');
    next.classList.remove('is-ready');
    next.setAttribute('aria-hidden', 'true');
    next.src = URL.createObjectURL(blob);
    state.video.after(next);
    await once(next, 'loadeddata');
    next.currentTime = state.position;
    await once(next, 'seeked');
    const previous = state.video;
    next.classList.add('is-ready');
    state.video = next;
    state.inMemory = true;
    state.seekTotal = 0;
    state.seekCount = 0;
    measureSeeks(next);
    section.dataset.quality = url;
    onScroll();
    if (previous !== liteVideo) { URL.revokeObjectURL(previous.src); previous.remove(); }
    return true;
  };

  let markEntered;
  const entered = new Promise((resolve) => { markEntered = resolve; });

  const upgradeFilm = async () => {
    const { connection } = navigator;
    if (connection?.saveData || /2g/.test(connection?.effectiveType ?? '')) return;
    while (!state.duration || bufferedEnd() < state.duration - 0.1) await once(liteVideo, 'progress');
    await entered; // better films only for visitors who actually reach the walk
    if (seeksAreSlow()) return;
    await swapTo(largeScreen ? liteVideo.dataset.full : liteVideo.dataset.lite);
  };

  const start = () => {
    if (state.started) return;
    state.started = true;
    measureSeeks(liteVideo);
    liteVideo.addEventListener('loadeddata', ready, { once: true });
    liteVideo.preload = 'auto';
    // large screens start on 720p (sharp from the first frame), phones on the light 540p film
    liteVideo.src = largeScreen ? liteVideo.dataset.lite : liteVideo.dataset.src;
    liteVideo.load();
    wakeVideo();
    addEventListener('touchstart', wakeVideo, { once: true, passive: true });
    upgradeFilm().catch((error) => console.error(error));
  };

  // A step jumps to its room; the arrows skip the whole walk to the section before or after it.
  steps.forEach((s, k) => s.btn.addEventListener('click', () => {
    const p = k === 0 ? 0 : s.at + ARRIVE;
    scrollTo({ top: top() + span() * p + 1, behavior: reducedMotion ? 'auto' : 'smooth' });
  }));
  const neighbour = (dir) => {
    let el = dir === 'prev' ? section.previousElementSibling : section.nextElementSibling;
    while (el && (el.offsetHeight === 0 || el.tagName === 'SCRIPT')) el = dir === 'prev' ? el.previousElementSibling : el.nextElementSibling;
    return el;
  };
  section.querySelectorAll('[data-walk-skip]').forEach((b) => b.addEventListener('click', () => {
    const el = neighbour(b.dataset.walkSkip);
    if (!el) return;
    scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - 90), behavior: 'instant' });
  }));

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      near = entries[0].isIntersecting;
      if (near) { start(); onScroll(); }
    }, { rootMargin: '150% 0px' }).observe(section);
    new IntersectionObserver((entries, observer) => {
      if (!entries[0].isIntersecting) return;
      observer.disconnect();
      markEntered();
    }).observe(section);
  } else {
    near = true; start(); markEntered();
  }

  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  poseFrame();
}
