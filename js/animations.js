'use strict';

// Разделяем сцены через matchMedia. При повороте телефона GSAP убирает прежние стили.
function setupCupAnimation(media) {
  media.add('(max-width: 767.98px) and (prefers-reduced-motion: no-preference)', () => {
    // Здесь не создаём pin-spacer и копии фото. Движение заканчивается к моменту,
    // когда стакан целиком виден, поэтому при переходе из меню видны все подписи.
    const cup = gsap.timeline({
      scrollTrigger: {
        trigger: '.inside', start: 'top 80%', end: 'top top', scrub: .32,
      },
    });
    cup.from('.layers', { scale: .93, y: 22, duration: 1, ease: 'none', force3D: true }, 0)
      .from('.diagram li', { opacity: 0, y: 12, duration: .22, stagger: .16, ease: 'power1.out' }, .26);
  });

  media.add('(min-width: 768px) and (min-height: 621px) and (prefers-reduced-motion: no-preference)', () => {
    // Снизу стакан, поверх него пена и крышка. Все три слоя используют один файл из кэша.
    const layers = $('.layers');
    const base = layers.querySelector('img');
    const foam = base.cloneNode();
    const lid = base.cloneNode();
    foam.alt = lid.alt = '';
    layers.append(foam, lid);
    layers.classList.add('split');
    // pin удерживает сцену, scrub связывает время анимации с прокруткой в обе стороны.
    const cup = gsap.timeline({
      scrollTrigger: { trigger: '.inside', start: 'top top', pin: true, scrub: .45,
        end: () => '+=' + innerHeight * (innerWidth <= 860 ? 1 : 1.35) },
    });
    cup.from(lid, { yPercent: 37, duration: 1, force3D: true }, 0)
      .from(foam, { yPercent: 16, duration: 1, force3D: true }, 0)
      .from(layers, { yPercent: -13, duration: 1, force3D: true }, 0)
      .from('.diagram li', { opacity: 0, y: 16, duration: .32, stagger: .24 }, .32)
      .to({}, { duration: .28 });
    return () => {
      foam.remove();
      lid.remove();
      layers.classList.remove('split');
    };
  });
}

function setupMobileJourney(media) {
  media.add('(max-width: 767.98px) and (prefers-reduced-motion: no-preference)', () => {
    const section = $('#journey');
    const story = $('.story');
    const stages = Array.from($$('.story article'));
    const dots = $('.story-dots');
    const hint = $('.story-hint');
    const track = $('.story .track i');
    const last = stages.length - 1;
    const events = new AbortController();
    const options = { passive: true, signal: events.signal };
    let active = -1;

    // У каждого этапа своя точка остановки на странице. Карточка остаётся sticky,
    // поэтому для смены кадра не нужно блокировать body или отменять touchmove.
    section.classList.add('stepped');
    document.documentElement.classList.add('step-scroll');
    const stops = stages.map((stage, index) => {
      const marker = document.createElement('div');
      marker.className = 'story-stop';
      marker.style.setProperty('--step', index);
      marker.setAttribute('aria-hidden', 'true');
      section.append(marker);
      const dot = document.createElement('button');
      const title = stage.querySelector('h2').innerText.replace(/\s+/g, ' ');
      dot.setAttribute('aria-label', 'Шаг ' + (index + 1) + '. ' + title);
      dot.addEventListener('click', () => go(index));
      dots.append(dot);
      return marker;
    });

    function go(index, behavior = 'smooth') {
      if (!stops[index]) return;
      window.scrollTo({ top: scrollY + stops[index].getBoundingClientRect().top, behavior });
    }

    function show(index) {
      if (active === index) return;
      active = index;
      stages.forEach((stage, i) => {
        stage.inert = i !== index;
        stage.classList.toggle('current', i === index);
        dots.children[i].setAttribute('aria-current', i === index ? 'step' : 'false');
      });
      hint.hidden = index === last;
      track.style.transform = 'scaleX(' + (index + 1) / stages.length + ')';
    }

    // Расстояние измеряем по меткам в svh, оно не меняется при скрытии адресной строки.
    const trigger = ScrollTrigger.create({
      trigger: section, start: 'top top', endTrigger: stops[last], end: 'top top',
      onUpdate: self => show(Math.round(self.progress * last)),
      onRefresh: self => show(Math.round(self.progress * last)),
    });
    show(Math.round(trigger.progress * last));
    hint.addEventListener('click', () => go(active + 1), options);

    // Убираем оставшийся путь закрепления до того, как общий обработчик ссылок
    // начнёт плавный переход к меню. Промежуточные кадры не мелькают при пропуске.
    $('.story-skip').addEventListener('click', event => {
      if (!event.ctrlKey && !event.metaKey && !event.shiftKey) go(last, 'instant');
    }, { ...options, capture: true });

    // Запоминаем начальный кадр: за длинный свайп палец может пройти больше
    // одной метки. На первом и последнем шаге оставляем выход браузеру.
    let origin;
    story.addEventListener('touchstart', event => {
      const { clientX, clientY } = event.touches[0];
      const aligned = Math.abs(stops[active].getBoundingClientRect().top) < 2;
      origin = event.touches.length === 1 ? { clientX, clientY, index: active, aligned } : null;
    }, options);
    story.addEventListener('touchend', event => {
      if (!origin) return;
      const point = event.changedTouches[0];
      const dx = point.clientX - origin.clientX;
      const dy = point.clientY - origin.clientY;
      const { index, aligned } = origin;
      origin = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        go(index - Math.sign(dx));
      } else if (aligned && Math.abs(dy) > 45 && Math.abs(dy) > Math.abs(dx)) {
        go(index - Math.sign(dy));
      }
    }, options);

    // При просмотре узкого окна с мышью короткого деления колеса может
    // не хватить до следующей метки. Вне закреплённого кадра скролл обычный.
    let wheelUntil = 0;
    story.addEventListener('wheel', event => {
      if (event.ctrlKey || !event.deltaY || !event.cancelable) return;
      const now = performance.now();
      const next = active + Math.sign(event.deltaY);
      if (now >= wheelUntil) {
        if (!stops[next] || Math.abs(stops[active].getBoundingClientRect().top) >= 2) return;
        go(next);
      }
      event.preventDefault();
      wheelUntil = now + 180;
    }, { passive: false, signal: events.signal });

    return () => {
      events.abort();
      document.documentElement.classList.remove('step-scroll');
      section.classList.remove('stepped');
      stops.forEach(stop => stop.remove());
      dots.replaceChildren();
      track.style.removeProperty('transform');
      hint.hidden = false;
      stages.forEach(stage => {
        stage.inert = false;
        stage.classList.remove('current');
      });
    };
  });
}
