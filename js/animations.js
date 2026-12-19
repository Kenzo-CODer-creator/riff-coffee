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
