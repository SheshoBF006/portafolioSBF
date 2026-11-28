/* ============================================================
   GIOCALTES — Orbe de partículas PS2 para la sección Proyectos
   Inspirado en un ejemplo Haml + SCSS; reescrito en JS + CSS.
   Sin bibliotecas externas, sin Canvas y sin 300 @keyframes.
   ============================================================ */
(() => {
  'use strict';

  const layer = document.getElementById('projects-orb');
  if (!layer) return;

  const ball = layer.querySelector('.project-orb-ball');
  if (!ball) return;

  // Ajustes principales. Probá cambiar de a uno.
  const SETTINGS = {
    desktopParticles: 72,  // Cantidad de puntos en escritorio
    mobileParticles: 28,   // Cantidad de puntos en celular
    radiusFactor: 1,    // Radio relativo al ancho del orbe
    rotationSeconds: 24,   // Tiempo de una vuelta completa
    sizeMin: 2,            // Tamaño mínimo de los puntos en px
    sizeMax: 4,            // Tamaño máximo de los puntos en px
    opacityMin: 0.38,      // Opacidad mínima
    opacityMax: 0.85       // Opacidad máxima
  };

  const rootStyles = getComputedStyle(document.documentElement);
  const ps2Colors = [
    ['--ps2-green', '#05DF8E'],
    ['--ps2-red',   '#FE001F'],
    ['--ps2-blue',  '#0B61F4'],
    ['--ps2-pink',  '#F863E6']
  ].map(([token, fallback]) => rootStyles.getPropertyValue(token).trim() || fallback);

  const mobile = window.matchMedia('(max-width: 600px)');
  const rand = (min, max) => min + Math.random() * (max - min);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  let lastSize = 0;
  let lastCount = 0;
  let visible = false;
  let resizeFrame = 0;

  ball.style.setProperty('--orb-duration', `${SETTINGS.rotationSeconds}s`);

  function buildOrb() {
    const side = Math.round(ball.getBoundingClientRect().width);
    const count = mobile.matches ? SETTINGS.mobileParticles : SETTINGS.desktopParticles;
    if (!side || (side === lastSize && count === lastCount)) return;

    lastSize = side;
    lastCount = count;
    const radius = side * SETTINGS.radiusFactor;
    const fragment = document.createDocumentFragment();

    // Distribución Fibonacci: reparte los puntos de manera regular
    // sobre una esfera 3D, con una leve variación de profundidad.
    for (let i = 0; i < count; i++) {
      const ny = 1 - 2 * (i + 0.5) / count;
      const ring = Math.sqrt(Math.max(0, 1 - ny * ny));
      const angle = i * goldenAngle;
      const distance = radius * rand(0.79, 1);
      const x = Math.cos(angle) * ring * distance;
      const y = ny * distance;
      const z = Math.sin(angle) * ring * distance;

      const dot = document.createElement('span');
      dot.className = 'project-orb-dot';
      dot.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px)`;
      dot.style.setProperty('--dot-size', `${rand(SETTINGS.sizeMin, SETTINGS.sizeMax).toFixed(1)}px`);
      dot.style.setProperty('--dot-color', ps2Colors[i % ps2Colors.length]);
      dot.style.setProperty('--dot-opacity', rand(SETTINGS.opacityMin, SETTINGS.opacityMax).toFixed(2));
      dot.style.setProperty('--twinkle-time', `${rand(2.8, 5.3).toFixed(2)}s`);
      dot.style.setProperty('--twinkle-delay', `-${rand(0, 5).toFixed(2)}s`);
      fragment.appendChild(dot);
    }

    ball.replaceChildren(fragment);
  }

  function updatePause() {
    layer.classList.toggle('is-paused', !visible || document.hidden);
  }

  // La animación CSS se pausa cuando Proyectos está fuera de pantalla.
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updatePause();
  }, { threshold: 0.01 });
  observer.observe(layer);
  document.addEventListener('visibilitychange', updatePause);

  // Solo reconstruimos si realmente cambió el tamaño del orbe.
  const resizeObserver = new ResizeObserver(() => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0;
      buildOrb();
    });
  });
  resizeObserver.observe(ball);
  mobile.addEventListener?.('change', buildOrb);

  buildOrb();
})();
