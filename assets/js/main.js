/* mantrayoga-tomsk.ru — поведение страницы.
   Библиотеки (assets/vendor): GSAP + ScrollTrigger, Lenis, Embla Carousel + AutoScroll.
   При prefers-reduced-motion: без плавного скролла, параллакса и автопрокрутки.
   Каждый блок страницы — своя функция init…(); порядок запуска — в конце файла. */
(function () {
  'use strict';

  var d = document;
  var root = d.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasGsap = !!(window.gsap && window.ScrollTrigger);
  var $ = function (s, c) { return (c || d).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); };

  var lenis = null;
  var closeMenu = function () {};

  /* ---------- Ширина экрана без полосы прокрутки → --vw (масштаб макета) ---------- */
  function initViewportWidth() {
    function setVW() { root.style.setProperty('--vw', root.clientWidth + 'px'); }
    setVW();
    window.addEventListener('resize', setVW);
  }

  /* ---------- Плавный скролл ---------- */
  function initSmoothScroll() {
    if (reduce || !window.Lenis) return null;
    var instance = new window.Lenis({ lerp: 0.1, wheelMultiplier: 1, allowNestedScroll: true });
    if (hasGsap) {
      instance.on('scroll', window.ScrollTrigger.update);
      window.gsap.ticker.add(function (t) { instance.raf(t * 1000); });
      window.gsap.ticker.lagSmoothing(0);
    } else {
      var raf = function (t) { instance.raf(t); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }
    return instance;
  }

  // Пока открыто меню или видео, страница под ними не прокручивается
  function pauseScroll(paused) {
    if (!lenis) return;
    if (paused) lenis.stop();
    else lenis.start();
  }

  function scrollToEl(el) {
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { duration: 1.4 });
    else el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }

  /* ---------- Якорные ссылки ---------- */
  function initAnchors() {
    var AFTER_MENU_DELAY = 60; // меню начинает закрываться, потом едем к разделу

    d.addEventListener('click', function (e) {
      var a = e.target.closest('a[href^="#"]');
      if (!a) return;
      var id = a.getAttribute('href');
      var target = id === '#top' ? d.body : $(id);
      if (!target) return;
      e.preventDefault();
      if (a.closest('.menu')) {
        closeMenu(false);
        setTimeout(function () { scrollToEl(target); }, AFTER_MENU_DELAY);
      } else {
        scrollToEl(target);
      }
      if (history.replaceState && id !== '#top') history.replaceState(null, '', id);
    });
  }

  /* ---------- Полноэкранное меню ----------
     Возвращает функцию закрытия: её вызывают якорные ссылки внутри меню. */
  function initMenu() {
    var menu = $('#menu');
    var burger = $('.burger');
    if (!menu || !burger) return function () {};
    var closeBtn = $('.menu__close');
    var HIDE_AFTER = 450; // мс: даём доиграть исчезновению (.menu — opacity и clip-path)
    var hideTimer = 0;

    function open() {
      clearTimeout(hideTimer);
      menu.hidden = false;
      void menu.offsetWidth; // перерисовка, чтобы переход из hidden сработал
      menu.classList.add('is-open');
      burger.setAttribute('aria-expanded', 'true');
      root.classList.add('menu-open');
      pauseScroll(true);
      closeBtn.focus();
    }
    function close(restoreFocus) {
      if (menu.hidden) return;
      menu.classList.remove('is-open');
      burger.setAttribute('aria-expanded', 'false');
      root.classList.remove('menu-open');
      pauseScroll(false);
      hideTimer = setTimeout(function () { menu.hidden = true; }, HIDE_AFTER);
      if (restoreFocus !== false) burger.focus();
    }
    // Esc закрывает, Tab не выходит за пределы меню
    function onKeydown(e) {
      if (e.key === 'Escape') { close(); return; }
      if (e.key !== 'Tab') return;
      var f = $$('a, button', menu);
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && d.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && d.activeElement === last) { e.preventDefault(); first.focus(); }
    }

    burger.addEventListener('click', open);
    closeBtn.addEventListener('click', function () { close(); });
    menu.addEventListener('keydown', onKeydown);
    window.addEventListener('resize', function () { if (window.innerWidth >= 1024) close(false); });
    return close;
  }

  /* ---------- Лента фото «О концерте»: Embla + автопрокрутка ---------- */
  function initStrip() {
    var viewport = $('.strip__viewport');
    if (!viewport) return;
    if (!window.EmblaCarousel) { viewport.style.overflowX = 'auto'; return; }
    var plugins = [];
    if (!reduce && window.EmblaCarouselAutoScroll) {
      plugins.push(window.EmblaCarouselAutoScroll({
        speed: 0.7,
        startDelay: 600,
        stopOnInteraction: false,
        stopOnMouseEnter: true,
        stopOnFocusIn: true
      }));
    }
    window.EmblaCarousel(viewport, {
      loop: true,
      dragFree: true,
      align: 'start',
      containScroll: false,
      container: '.strip__track',
      slides: '.strip__slide'
    }, plugins);
  }

  /* ---------- Карусель фото DHIRA (колода карточек) ---------- */
  function initDeck() {
    var wrap = $('.deck__cards');
    if (!wrap) return;
    var cards = $$('.deck__card', wrap);
    var n = cards.length;
    var cur = 0;
    var lock = false;
    // Тайминги привязаны к переходу .deck__card (.7s) в main.css
    var LOCK_MS = 420;     // защита от двойного клика, пока карточки едут
    var FLY_OUT_MS = 620;  // улетевшая карточка тихо уходит в конец колоды

    // data-pos: 0 — сверху, 1 и 2 — видны позади, hidden — в колоде, out — улетает
    function layout() {
      cards.forEach(function (c, i) {
        var p = (i - cur + n) % n;
        c.dataset.pos = p < 3 ? String(p) : 'hidden';
        c.setAttribute('aria-hidden', p === 0 ? 'false' : 'true');
      });
    }
    // Мгновенно (без перехода) поставить карточку в позицию
    function jump(card, pos) {
      card.classList.add('no-anim');
      card.style.transform = '';
      card.dataset.pos = pos;
      void card.offsetWidth;
      card.classList.remove('no-anim');
    }
    function guard() {
      if (lock) return false;
      lock = true;
      setTimeout(function () { lock = false; }, LOCK_MS);
      return true;
    }
    // dir = -1: карточку смахнули влево, улетает влево (по умолчанию — вправо вверх)
    function next(dir) {
      if (!guard()) return;
      var leaving = cards[cur];
      cur = (cur + 1) % n;
      layout();
      leaving.dataset.pos = 'out';
      leaving.style.transform = dir === -1 ? 'translate(-70%, -8%) rotate(-18deg)' : '';
      setTimeout(function () { jump(leaving, 'hidden'); layout(); }, FLY_OUT_MS);
    }
    function prev() {
      if (!guard()) return;
      var incoming = cards[(cur - 1 + n) % n];
      jump(incoming, 'out');
      cur = (cur - 1 + n) % n;
      layout();
    }

    layout();
    $('.deck__btn--next').addEventListener('click', function () { next(); });
    $('.deck__btn--prev').addEventListener('click', prev);

    // Перетаскивание: верхняя карточка едет за пальцем/мышью.
    // Влево за порог — следующее фото, вправо — предыдущее, иначе возвращается на место.
    // Вертикальный жест не перехватываем — это прокрутка страницы.
    var drag = null;
    function release(card) {
      card.classList.remove('is-drag');
      card.style.transform = '';
      wrap.classList.remove('is-dragging');
    }
    wrap.addEventListener('pointerdown', function (e) {
      if (lock || (e.pointerType === 'mouse' && e.button !== 0)) return;
      drag = { x: e.clientX, y: e.clientY, dx: 0, moved: false, id: e.pointerId, card: cards[cur] };
    });
    wrap.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
        drag.moved = true;
        try { wrap.setPointerCapture(drag.id); } catch (err) {}
        drag.card.classList.add('is-drag');
        wrap.classList.add('is-dragging');
      }
      drag.dx = dx;
      drag.card.style.transform = 'translate(' + dx + 'px, ' + dy * 0.15 + 'px) rotate(' + dx * 0.04 + 'deg)';
    });
    wrap.addEventListener('pointerup', function () {
      if (!drag) return;
      var g = drag;
      drag = null;
      if (!g.moved) { next(); return; }
      if (lock) { release(g.card); return; }
      var far = Math.abs(g.dx) > Math.min(110, wrap.offsetWidth * 0.28); // порог свайпа
      if (far && g.dx < 0) {
        // снимаем is-drag, но оставляем текущий сдвиг — дальше карточка улетает с анимацией
        g.card.classList.remove('is-drag');
        wrap.classList.remove('is-dragging');
        next(-1);
      } else {
        release(g.card);
        if (far) prev();
      }
    });
    wrap.addEventListener('pointercancel', function () {
      if (drag) { release(drag.card); drag = null; }
    });
  }

  /* ---------- Видео в модальном окне (Rutube грузится только по клику) ---------- */
  function initVideoModal() {
    var modal = $('.vmodal');
    if (!modal) return;
    var frame = $('.vmodal__frame', modal);
    var lastBtn = null;

    function play(btn) {
      lastBtn = btn;
      var iframe = d.createElement('iframe');
      iframe.src = 'https://rutube.ru/play/embed/' + btn.dataset.video + '/?autoplay=1';
      iframe.title = btn.dataset.title || 'Видео';
      iframe.allow = 'clipboard-write; autoplay; fullscreen; picture-in-picture; encrypted-media';
      iframe.setAttribute('allowfullscreen', '');
      frame.innerHTML = '';
      frame.appendChild(iframe);
      modal.showModal();
      pauseScroll(true);
    }

    $$('[data-video]').forEach(function (btn) {
      btn.addEventListener('click', function () { play(btn); });
    });
    $('.vmodal__close', modal).addEventListener('click', function () { modal.close(); });
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.close(); });
    modal.addEventListener('close', function () {
      frame.innerHTML = '';
      pauseScroll(false);
      if (lastBtn) lastBtn.focus();
    });
  }

  /* ---------- Кнопки связи в углу ----------
     Открываются кликом по кругу, закрываются повторным кликом, Esc или кликом мимо.
     Возвращает setFab(open) — панель покупки закрывает кнопки на первом экране. */
  function initFab() {
    var fab = $('[data-fab]');
    if (!fab) return null;
    var toggle = $('.fab__toggle', fab);
    var items = $$('.fab__item', fab);
    var isOpen = function () { return fab.classList.contains('is-open'); };

    function setFab(open) {
      fab.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Скрыть контакты' : 'Связаться с организатором');
      items.forEach(function (a) { a.tabIndex = open ? 0 : -1; });
    }

    toggle.addEventListener('click', function () { setFab(!isOpen()); });
    d.addEventListener('click', function (e) {
      if (isOpen() && !fab.contains(e.target)) setFab(false);
    });
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) { setFab(false); toggle.focus(); }
    });
    return setFab;
  }

  /* ---------- Липкая панель покупки ----------
     Скрыта, пока виден первый экран и пока в кадре блок «Билеты».
     Кнопки связи (.fab-on) появляются сразу после первого экрана. */
  function initDock(setFab) {
    var dock = $('.dock');
    var hero = $('.hero');
    var tickets = $('#tickets');
    if (!dock || !hero || !tickets || !('IntersectionObserver' in window)) return;
    var heroIn = true, ticketsIn = false;
    var dockBtn = $('.dock__btn', dock);

    function update() {
      var show = !heroIn && !ticketsIn;
      dock.classList.toggle('is-visible', show);
      dock.setAttribute('aria-hidden', show ? 'false' : 'true');
      dockBtn.tabIndex = show ? 0 : -1;
      root.classList.toggle('dock-on', show);
      root.classList.toggle('fab-on', !heroIn);
      if (heroIn && setFab) setFab(false);
    }
    function watch(el, rootMargin, onChange) {
      new IntersectionObserver(function (es) {
        onChange(es[es.length - 1].isIntersecting);
        update();
      }, { rootMargin: rootMargin }).observe(el);
    }

    watch(hero, '-30% 0px 0px 0px', function (v) { heroIn = v; });
    watch(tickets, '0px 0px -20% 0px', function (v) { ticketsIn = v; });
  }

  /* ---------- Анимации GSAP ---------- */
  function initAnimations() {
    if (!hasGsap || reduce) {
      root.classList.remove('js-anim');
      return;
    }

    var gsap = window.gsap;
    var ST = window.ScrollTrigger;
    gsap.registerPlugin(ST);

    // Появление блоков
    ST.batch('[data-reveal]', {
      start: 'top 90%',
      once: true,
      onEnter: function (batch) {
        gsap.to(batch, {
          opacity: 1, y: 0, duration: 1, ease: 'power3.out', stagger: 0.09,
          onComplete: function () {
            batch.forEach(function (el) { el.removeAttribute('data-reveal'); });
            gsap.set(batch, { clearProps: 'opacity,transform' });
          }
        });
      }
    });

    // Заголовки — по строкам
    $$('[data-reveal-lines]').forEach(function (h) {
      var lines = $$('.line', h);
      gsap.to(lines, {
        opacity: 1, y: 0, duration: 1.1, ease: 'power3.out', stagger: 0.12,
        scrollTrigger: { trigger: h, start: 'top 88%', once: true },
        onComplete: function () { h.removeAttribute('data-reveal-lines'); gsap.set(lines, { clearProps: 'opacity,transform' }); }
      });
    });

    // Первый экран: только параллакс слоёв, без анимации появления
    var heroScrub = { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true };
    gsap.to('[data-parallax="bg"]', { yPercent: 7, ease: 'none', scrollTrigger: heroScrub });
    gsap.to('[data-parallax="word"]', { yPercent: -45, ease: 'none', scrollTrigger: heroScrub });
    gsap.to('[data-parallax="sun"]', { yPercent: 40, ease: 'none', scrollTrigger: heroScrub });

    // Плашки «ОСТАВЬТЕ ОЖИДАНИЯ…», «ПОЙ / ДЫШИ / СЛУШАЙ» — выезжают по скроллу
    $$('[data-plaque]').forEach(function (el) {
      var dir = Number(el.dataset.plaque) || 1;
      gsap.fromTo(el, { xPercent: dir * 22, opacity: 0 }, {
        xPercent: 0, opacity: 1, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom-=5%', end: 'top 55%', scrub: 0.8 }
      });
    });
    $$('.plaques__burst, .moments__burst').forEach(function (el) {
      gsap.fromTo(el, { rotate: -90 }, {
        rotate: 90, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true }
      });
    });

    // «ГОЛОС / МАНТР» — расходятся при скролле
    $$('[data-drift]').forEach(function (el) {
      var dir = Number(el.dataset.drift) || 1;
      gsap.fromTo(el, { xPercent: -dir * 6 }, {
        xPercent: dir * 6, ease: 'none',
        scrollTrigger: { trigger: '.artist', start: 'top bottom', end: 'bottom top', scrub: true }
      });
    });

    // Фото в «Моментах» — лёгкий параллакс внутри рамки
    $$('[data-zoom] img').forEach(function (img) {
      gsap.fromTo(img, { yPercent: -5.5 }, {
        yPercent: 5.5, ease: 'none',
        scrollTrigger: { trigger: img.parentNode, start: 'top bottom', end: 'bottom top', scrub: true }
      });
    });

    // Финал: фон медленно едет
    gsap.fromTo('.final__bg', { yPercent: -6 }, {
      yPercent: 6, ease: 'none',
      scrollTrigger: { trigger: '.final', start: 'top bottom', end: 'bottom top', scrub: true }
    });

    // Билет: лёгкий наклон при входе (только десктоп)
    gsap.matchMedia().add('(min-width: 1024px)', function () {
      gsap.fromTo('.ticket', { rotate: -2.5, transformOrigin: '50% 100%' }, {
        rotate: 0, ease: 'none',
        scrollTrigger: { trigger: '.ticket', start: 'top bottom', end: 'top 45%', scrub: 0.6 }
      });
    });

    // После загрузки картинок и шрифтов пересчитать точки срабатывания
    window.addEventListener('load', function () { ST.refresh(); });
    if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { ST.refresh(); });
  }

  /* ---------- Запуск ---------- */
  initViewportWidth();
  lenis = initSmoothScroll();
  initAnchors();
  closeMenu = initMenu();
  initStrip();
  initDeck();
  initVideoModal();
  initDock(initFab());
  initAnimations();
})();
