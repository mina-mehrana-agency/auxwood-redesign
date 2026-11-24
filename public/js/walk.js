// Home walk through project AUX493: one camera move played by the scrollbar (from the approved demo).
// Nothing downloads until the section is near. A very light film streams first; once it is all here
// and the visitor has reached the section, 720p (and 1080p on large, fast machines) swap in quietly.

const section = document.getElementById('walk');
const liteVideo = document.getElementById('walkFilm');

if (section && liteVideo) {
  const stage = section.querySelector('.walk__stage');
  const bar = document.getElementById('walkProgress');
  const hint = document.getElementById('walkHint');
  const beats = [...section.querySelectorAll('.walk__beat')].map((element) => ({
    element,
    start: Number(element.dataset.start),
    end: Number(element.dataset.end),
  }));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const largeScreen = matchMedia('(min-width: 861px)').matches;

  const SLOW_SEEK_MS = 60; // a machine seeking slower than this stays on 720p
  const SEEK_SAMPLES = 12;
  const SMOOTHING = 0.12; // share of the remaining distance covered per frame
  const SEEK_STEP = 1 / 30;
  const BUFFER_MARGIN = 0.6;
  const STALL_MS = 1500;
  const FADE = 0.012; // share of the film each caption takes to fade
  const TRAVEL = 40;

  const state = {
    video: liteVideo, started: false, inMemory: false, duration: 0, target: 0, position: 0, raf: 0,
    bufferEnd: 0, bufferMoved: 0, seekStarted: 0, seekTotal: 0, seekCount: 0,
  };
  const once = (target, event) => new Promise((resolve) => target.addEventListener(event, resolve, { once: true }));
  const clamp = (v) => Math.min(1, Math.max(0, v));

  const scrollProgress = () => {
    const b = section.getBoundingClientRect();
    return clamp(-b.top / (b.height - innerHeight));
  };

  const poseCaptions = (p) => {
    beats.forEach(({ element, start, end }) => {
      const fadeIn = start <= 0 ? 1 : clamp((p - start) / FADE);
      const fadeOut = clamp((end - p) / FADE);
      element.style.opacity = Math.min(fadeIn, fadeOut).toFixed(3);
      element.style.transform = `translateY(${((1 - fadeIn) * TRAVEL - (1 - fadeOut) * TRAVEL).toFixed(1)}px)`;
    });
    hint.style.opacity = Math.max(0, 1 - p * 80).toFixed(3);
    bar.style.transform = `scaleX(${p.toFixed(4)})`;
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
    poseCaptions(state.position / state.duration);
    const done = state.position === state.target && !video.seeking && gap < SEEK_STEP;
    state.raf = done ? 0 : requestAnimationFrame(tick);
  };

  let near = false;
  const onScroll = () => {
    if (!near) return;
    poseFrame();
    const p = scrollProgress();
    if (!state.duration) { poseCaptions(p); return; }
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
    if (!(await swapTo(liteVideo.dataset.lite)) || !largeScreen) return;
    const t0 = performance.now();
    while (state.seekCount < SEEK_SAMPLES && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 500));
    if (!seeksAreSlow()) await swapTo(liteVideo.dataset.full);
  };

  const start = () => {
    if (state.started) return;
    state.started = true;
    measureSeeks(liteVideo);
    liteVideo.addEventListener('loadeddata', ready, { once: true });
    liteVideo.preload = 'auto';
    liteVideo.src = liteVideo.dataset.src;
    liteVideo.load();
    wakeVideo();
    addEventListener('touchstart', wakeVideo, { once: true, passive: true });
    upgradeFilm().catch((error) => console.error(error));
  };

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
