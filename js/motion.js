'use strict';

// Заставка работает только на главном экране. Прямая ссылка на меню открывается сразу.
function intro() {
  if (motionPreference.matches || (location.hash && location.hash !== '#home')) return () => {};
  const loader = $('.loader');
  const skip = $('.skip');
  const background = $$('.header, main, footer');
  const started = performance.now();
  let timeline;
  let timer;
  let finished = false;
  function close() {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    timeline?.kill();
    loader.hidden = true;
    background.forEach(node => node.inert = false);
    document.removeEventListener('keydown', onKey);
    motionPreference.removeEventListener('change', close);
  }
  function onKey(event) {
    if (event.key === 'Escape') close();
    if (event.key === 'Tab') {
      event.preventDefault();
      skip.focus();
    }
  }
  loader.hidden = false;
  const logo = $('.intro-art .logo');
  const shift = $('.intro-rule').getBoundingClientRect().left -
    (logo.getBoundingClientRect().left + logo.offsetWidth / 2);
  logo.style.setProperty('--shift', shift + 'px');
  loader.classList.add('waiting');
  background.forEach(node => node.inert = true);
  skip.onclick = close;
  document.addEventListener('keydown', onKey);
  motionPreference.addEventListener('change', close);
  // При отказе CDN оставляем статичный знак на короткое время и возвращаем управление.
  timer = setTimeout(close, 1150);

  return () => {
    if (finished) return;
    clearTimeout(timer);
    timer = setTimeout(close, 3400);
    // Сохраняем текущую прозрачность, если локальная библиотека успела загрузиться до конца появления.
    const opacity = Number(getComputedStyle(logo).opacity);
    loader.classList.remove('waiting');
    // Время слева в каждом шаге задаёт длительность, последнее число — точку старта в секундах.
    timeline = gsap.timeline({ defaults: { ease: 'power3.out' }, onComplete: close });
    timeline.fromTo(logo, { x: shift, opacity }, { duration: .28, opacity: 1 }, 0)
      .to(logo, { duration: .62, x: 0, ease: 'power3.inOut' }, .3)
      .from('.intro-rule', { scaleY: 0, duration: .52 }, .54)
      .from('#cup-reveal rect', { y: 200, duration: .74, ease: 'power2.inOut' }, .54)
      .from('.rye', { opacity: 0, rotation: -24, y: 18, transformOrigin: '100% 100%', duration: .64 }, 1)
      .from('.bean', { opacity: 0, rotation: 56, y: -30, transformOrigin: '50% 50%', duration: .56, ease: 'back.out(1.7)' }, 1.17)
      .to('.rye', { rotation: -4, duration: .65, ease: 'sine.inOut' }, 1.6)
      .to('.bean', { y: -5, rotation: -6, duration: .48, ease: 'sine.inOut' }, 1.73)
      .from('.intro-lines p:first-child', { y: 12, opacity: 0, duration: .36 }, .24)
      .to('.intro-lines p:first-child', { y: -12, opacity: 0, duration: .23 }, 1.17)
      .to('.intro-lines p:last-child', { opacity: 1, duration: .35 }, 1.4)
      .from('.intro-lines p:last-child', { y: 12, duration: .35 }, 1.4)
      .to('.intro-art,.intro-lines', { opacity: 0, y: -18, duration: .32 }, 2.18)
      .to(loader, { yPercent: -101, duration: .62, ease: 'power3.inOut' }, 2.28);
    // Если скрипт пришёл не сразу, компенсируем часть ожидания.
    timeline.timeScale(Math.min(1.36, 2900 / (2750 - (performance.now() - started))));
  };
}

// Пока мышь неподвижна или покинула окно, дополнительных кадров нет.
function cursorGlow() {
  const fine = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const aura = $('.aura');
  let frame;
  let x, y;
  function move(event) {
    if (!fine.matches) return;
    x = event.clientX;
    y = event.clientY;
    if (frame) return;
    aura.classList.add('active');
    frame = requestAnimationFrame(() => {
      aura.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      frame = null;
    });
  }
  document.addEventListener('pointermove', move, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => aura.classList.remove('active'));
}

function player(video) {
  const button = $('.player button');
  const bar = $('.player i');
  const time = $('.player span');
  let manualPause = motionPreference.matches;
  let visible = true;
  let frame;
  function tick() {
    const seconds = video.currentTime;
    bar.style.transform = 'scaleX(' + (seconds / video.duration || 0) + ')';
    const label = '00:' + String(Math.floor(seconds)).padStart(2, '0');
    if (time.textContent !== label) time.textContent = label;
    if (!video.paused) frame = requestAnimationFrame(tick);
  }
  function update() {
    const paused = video.paused;
    button.setAttribute('aria-label', paused ? 'Воспроизвести' : 'Пауза');
    $('.player path').setAttribute('d', paused ? 'M6 4 19 12 6 20Z' : 'M8 5v14m8-14v14');
    cancelAnimationFrame(frame);
    tick();
  }
  function sync() {
    if (manualPause || !visible) video.pause();
    else video.play().catch(update);
    update();
  }
  button.onclick = () => { manualPause = !video.paused; sync(); };
  video.onplay = video.onpause = update;
  motionPreference.addEventListener('change', () => { manualPause = motionPreference.matches; sync(); });
  // За пределами первого экрана останавливаем и декодер видео, и индикатор.
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(video);
  sync();
}

function setupMotion() {
  const { gsap, ScrollTrigger } = window;
  gsap.registerPlugin(ScrollTrigger);
  const media = gsap.matchMedia();
  setupCupAnimation(media);
  media.add({
    desktop: '(min-width: 861px)',
    mobile: '(max-width: 860px)',
    allowed: '(prefers-reduced-motion: no-preference) and (min-height: 621px)',
  }, context => {
    const { allowed, mobile } = context.conditions;
    if (!allowed) return;

    const story = $('.story');
    const stages = Array.from($$('.story article'));
    story.classList.add('pinned');
    const journey = gsap.timeline({
      scrollTrigger: { trigger: story, start: 'top top', pin: true, scrub: .35,
        end: () => '+=' + innerHeight * (mobile ? 2.6 : 3.2) },
    });
    journey.to('.story .track i', { scaleX: 1, duration: 4, ease: 'none' }, 0);
    stages.forEach((stage, i) => {
      if (i) {
        journey.from(stage, { autoAlpha: 0, duration: .38 }, i - .2)
          .from(stage.querySelector('div'), { y: 32, duration: .44 }, i - .15);
      }
      journey.from(stage.querySelector('img'), { scale: 1.06, duration: 1.25, ease: 'none' }, Math.max(0,i - .2));
    });
    // matchMedia откатывает GSAP автоматически. Убираем созданные нами копии и класс.
    return () => {
      story.classList.remove('pinned');
    };
  });
  // После добавления закреплённых сцен высота страницы меняется.
  if (location.hash) {
    ScrollTrigger.refresh();
    requestAnimationFrame(() => scrollToChapter(location.hash));
  }
}

// Прогреваем кэш CDN с коротким лимитом. Исполняем ровно одну копию скрипта,
// чтобы опоздавшая библиотека не создала второй экземпляр ScrollTrigger.
async function loadLibrary(name) {
  const local = './js/vendor/' + name + '.min.js';
  const cdn = 'https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/' + name + '.min.js';
  function scriptFrom(src) {
    return new Promise(resolve => {
      const script = document.createElement('script');
      if (src === cdn) script.crossOrigin = 'anonymous';
      script.src = src;
      script.onload = () => resolve(Boolean(window[name]));
      script.onerror = () => resolve(false);
      document.head.append(script);
    });
  }
  if (navigator.onLine) {
    try {
      const cached = fetch(cdn).then(async response => response.ok && (await response.blob()).size > 0);
      const timeout = new Promise(resolve => setTimeout(() => resolve(false), 320));
      if (await Promise.race([cached, timeout]) && await scriptFrom(cdn)) return true;
    } catch { /* Нет сети или CDN не ответил вовремя. */ }
  }
  return scriptFrom(local);
}

document.addEventListener('DOMContentLoaded', () => {
  const video = $('#pour');
  const playIntro = intro();
  player(video);
  cursorGlow();
  loadLibrary('gsap').then(async ready => {
    if (!ready) return;
    playIntro();
    if (await loadLibrary('ScrollTrigger')) setupMotion();
  });
});
