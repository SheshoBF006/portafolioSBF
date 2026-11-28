/* GIOCALTES // PS2 STACK PROJECTOR
 * Recreación del fondo luminoso compartido por el usuario.
 * Canvas nativo: no depende de CreateJS, GSAP ni particles.js.
 * Este archivo anima ÚNICAMENTE #stack-projector dentro de .stack-section.
 */
(() => {
  'use strict';

  const section = document.querySelector('.stack-section');
  const canvas = document.querySelector('#stack-projector');
  if (!section || !canvas) return;

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  // MODIFICÁ ESTOS VALORES para experimentar.
  const SETTINGS = {
    desktopParticles: 250,  // Original: 410. Bajamos el número para cuidar el rendimiento.
    mobileParticles: 250,
    speed: 3,               // 0.5 = más lento; 2 = más rápido.
    particleOpacity: 2 ,  // Intensidad de los puntos: 0 a 1.
    lightOpacity: 1,     // Intensidad de la niebla luminosa: 0 a 1.
    fps: 30                 // Suficiente para movimientos muy suaves.
  };

  const css = getComputedStyle(section);
  const parseHex = (hex) => {
    const value = hex.trim().replace('#', '');
    const normalized = value.length === 3
      ? value.split('').map((n) => n + n).join('')
      : value;
    const n = Number.parseInt(normalized, 16);
    if (!Number.isFinite(n) || normalized.length !== 6) return [11, 97, 244];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };

  // Los colores provienen de las variables PS2 existentes en style.css.
  const colors = [
    css.getPropertyValue('--ps2-blue') || '#0B61F4',
    css.getPropertyValue('--ps2-pink') || '#F863E6',
    css.getPropertyValue('--ps2-green') || '#05DF8E'
  ].map(parseHex);

  let width = 0;
  let height = 0;
  let particles = [];
  let rafId = 0;
  let lastFrame = 0;
  let visible = true;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const rand = (min, max) => min + Math.random() * (max - min);
  const rgba = (color, alpha) => `rgba(${color[0]},${color[1]},${color[2]},${alpha})`;

  function makeParticles() {
    const quantity = width <= 600 ? SETTINGS.mobileParticles : SETTINGS.desktopParticles;
    particles = Array.from({ length: quantity }, (_, i) => {
      // 75% pequeños, 21% medianos, 4% grandes y difuminados.
      const kind = i < quantity * 0.75 ? 'small'
        : i < quantity * 0.96 ? 'medium' : 'large';
      const radius = kind === 'small' ? rand(1.1, 2.8)
        : kind === 'medium' ? rand(3.0, 7.5) : rand(13, 24);
      return {
        x: rand(0, width), y: rand(0, height), kind, radius,
        color: colors[Math.floor(Math.random() * colors.length)],
        phase: rand(0, Math.PI * 2),
        driftX: rand(6, 27), driftY: rand(5, 23),
        speedX: rand(0.00009, 0.00031),
        speedY: rand(0.00009, 0.00033),
        pulse: rand(0.00033, 0.0011),
        alpha: kind === 'small' ? rand(.17, .42)
          : kind === 'medium' ? rand(.16, .34) : rand(.10, .23)
      };
    });
  }

  function drawSoftGlow(x, y, radiusX, radiusY, color, opacity) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(radiusX, radiusY);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, rgba(color, opacity));
    gradient.addColorStop(.38, rgba(color, opacity * .45));
    gradient.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function draw(time) {
    ctx.clearRect(0, 0, width, height);

    // Luces tipo proyector que respiran lentamente detrás de las tarjetas.
    const speed = SETTINGS.speed;
    const centerX = width * .5;
    const centerY = height * .5;
    const baseX = Math.min(width * .42, 390);
    const baseY = Math.min(height * .30, 225);

    drawSoftGlow(
      centerX + Math.sin(time * .00015 * speed) * width * .10,
      centerY + Math.cos(time * .00012 * speed) * height * .06,
      baseX, baseY * .68, colors[0], .25 * SETTINGS.lightOpacity
    );
    drawSoftGlow(
      centerX - width * .11 + Math.sin(time * .00012 * speed + 1) * width * .08,
      centerY - height * .13,
      baseX * .73, baseY, colors[1], .17 * SETTINGS.lightOpacity
    );
    drawSoftGlow(
      centerX + width * .14 + Math.cos(time * .00018 * speed) * width * .05,
      centerY + height * .15,
      baseX * .56, baseY * .66, colors[2], .15 * SETTINGS.lightOpacity
    );

    // Partículas con pequeños movimientos locales y cambios de opacidad.
    for (const p of particles) {
      const x = p.x + Math.sin(time * p.speedX * speed + p.phase) * p.driftX;
      const y = p.y + Math.cos(time * p.speedY * speed + p.phase) * p.driftY;
      const pulse = .6 + .4 * ((1 + Math.sin(time * p.pulse * speed + p.phase)) / 2);
      const alpha = p.alpha * pulse * SETTINGS.particleOpacity;

      if (p.kind === 'small') {
        ctx.beginPath();
        ctx.arc(x, y, p.radius, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(p.color, alpha);
        ctx.lineWidth = 0.9;
        ctx.stroke();
      } else {
        drawSoftGlow(x, y, p.radius * 2.5, p.radius * 2.5, p.color, alpha);
        if (p.kind === 'medium') {
          ctx.beginPath();
          ctx.arc(x, y, p.radius * .53, 0, Math.PI * 2);
          ctx.fillStyle = rgba(p.color, alpha * .75);
          ctx.fill();
        }
      }
    }
  }

  function resize() {
    const bounds = section.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    width = Math.round(bounds.width);
    height = Math.round(bounds.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    makeParticles();
    draw(performance.now());
  }

  function frame(time) {
    rafId = 0;
    if (!visible || document.hidden || reducedMotion.matches) return;
    if (time - lastFrame >= 1000 / SETTINGS.fps) {
      draw(time);
      lastFrame = time;
    }
    rafId = requestAnimationFrame(frame);
  }

  function updateAnimation() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    if (visible && !document.hidden && !reducedMotion.matches) {
      lastFrame = 0;
      rafId = requestAnimationFrame(frame);
    } else if (reducedMotion.matches) {
      draw(0); // El efecto sigue visible, pero estático.
    }
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(section);

  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updateAnimation();
  }, { rootMargin: '120px 0px' });
  intersectionObserver.observe(section);

  document.addEventListener('visibilitychange', updateAnimation);
  reducedMotion.addEventListener('change', updateAnimation);
  resize();
  updateAnimation();
})();
