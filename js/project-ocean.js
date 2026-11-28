/* =====================================================================
   GIOCALTES // OCÉANO PS2 EN LA SECCIÓN PROYECTOS
   Inspirado en el ejemplo de ondas 3D en Canvas 2D compartido por el usuario.
   JavaScript nativo. Sin CreateJS, GSAP ni bibliotecas externas.
   Este archivo solo trabaja con #projects-ocean dentro de #proyectos.
   ===================================================================== */
(() => {
  'use strict';

  const section = document.querySelector('#proyectos.projects-section');
  const screen = document.querySelector('#projects-ocean');
  if (!section || !screen) return;

  const output = screen.getContext('2d', { alpha: true });
  const buffer = document.createElement('canvas');
  const paint = buffer.getContext('2d', { alpha: true });
  if (!output || !paint) return;

  // ========= PARÁMETROS PARA PERSONALIZAR =========
  const SETTINGS = {
    desktopVertices: 200, // Cantidad de puntos en pantallas grandes.
    mobileVertices: 1700,  // Menos puntos en celulares para mejor rendimiento.
    vertexSize: 2.6,      // Tamaño máximo de los puntos en píxeles CSS.
    gridSize: 32,         // Separación entre puntos en el mundo 3D.
    waveSize: 16,         // Altura / intensidad de las olas.
    perspective: 205,     // Intensidad de la perspectiva.
    cameraHeight: 650,    // Altura de la cámara sobre la superficie.
    speed: 0.85,          // Velocidad de animación (0.5 lento, 2 rápido).
    opacity: 0.82,        // Transparencia general de los puntos.
    glow: 0.52,           // Intensidad de la capa brillante (0 a 1).
    blur: 9,              // Desenfoque del halo, en píxeles.
    fps: 30               // Máximo aproximado de fotogramas por segundo.
  };

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isMobile = window.matchMedia('(max-width: 600px)');
  const hexFallbacks = ['#0B61F4', '#F863E6', '#05DF8E', '#FE001F'];
  const cssTokens = ['--ps2-blue', '--ps2-pink', '--ps2-green', '--ps2-red'];
  const colors = cssTokens.map((name, index) => {
    const cssValue = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const hex = /^#[\da-f]{6}$/i.test(cssValue) ? cssValue : hexFallbacks[index];
    return [1, 3, 5].map(n => parseInt(hex.slice(n, n + 2), 16));
  });

  const { sin, cos, PI, hypot } = Math;
  let points = [];
  let width = 0;
  let height = 0;
  let dpr = 1;
  let tick = 0;
  let lastFrame = 0;
  let frameId = null;
  let inViewport = false;

  function makeGrid() {
    const mobile = isMobile.matches;
    const count = mobile ? SETTINGS.mobileVertices : SETTINGS.desktopVertices;
    const columns = mobile ? 70 : 140;
    points = [];
    for (let i = 0; i < count; i++) {
      const col = i % columns;
      const row = Math.floor(i / columns);
      const x = (col - columns / 2) * SETTINGS.gridSize;
      const z = (row + 1) * SETTINGS.gridSize;
      // Azul dominante; otras luces PS2 distribuidas entre los puntos.
      const pick = (i * 17 + row * 13) % 20;
      const color = pick < 11 ? 0 : pick < 15 ? 1 : pick < 18 ? 2 : 3;
      points.push({ x, z, color });
    }
  }

  function resize() {
    const rect = section.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    width = rect.width;
    height = rect.height;
    // Reducimos la resolución del Canvas en dispositivos de muchos píxeles.
    dpr = Math.min(window.devicePixelRatio || 1, isMobile.matches ? 1.3 : 1.5);
    const pixelWidth = Math.max(1, Math.round(width * dpr));
    const pixelHeight = Math.max(1, Math.round(height * dpr));
    for (const canvas of [screen, buffer]) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    makeGrid();
    render();
  }

  function render() {
    if (!width || !height) return;
    const w = width;
    const h = height;
    const persp = SETTINGS.perspective * (isMobile.matches ? 0.8 : 1);
    const distance = (Math.ceil(points.length / (isMobile.matches ? 70 : 140)) + 1) * SETTINGS.gridSize;
    const cameraX = sin(tick / 110) * PI / 26;
    const cameraZ = sin(tick / 160) * PI / 45;
    const cameraPitch = 0.105 + sin(tick / 90) * 0.04;
    const drift = (tick * 2.2) % SETTINGS.gridSize;
    const skyY = h * 0.11;

    paint.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint.clearRect(0, 0, w, h); // Transparente: se ve el degradado PS2 de fondo.

    for (let i = 0; i < points.length; i++) {
      const v = points[i];
      let x = v.x - ((tick * 1.3) % (SETTINGS.gridSize * 2));
      let z = v.z - drift + (i % 2 ? SETTINGS.gridSize / 2 : 0);

      // Ondas similares al efecto original: tres senos/cosenos combinados.
      const wave = cos(tick / 45 + x / 50)
        - sin(tick / 20 + z / 50)
        + sin(tick / 30 + z * x / 10000);
      let y = SETTINGS.cameraHeight + wave * SETTINGS.waveSize;

      // Rotación de los puntos: eje Y, eje Z y eje X.
      let nx = x * cos(cameraX) + z * sin(cameraX);
      let nz = -x * sin(cameraX) + z * cos(cameraX);
      x = nx; z = nz;
      nx = x * cos(cameraZ) - y * sin(cameraZ);
      let ny = x * sin(cameraZ) + y * cos(cameraZ);
      x = nx; y = ny;
      ny = y * cos(cameraPitch) - z * sin(cameraPitch);
      nz = y * sin(cameraPitch) + z * cos(cameraPitch);
      y = ny; z = nz;
      if (z <= 10) continue;

      // Proyección 3D -> Canvas 2D.
      const sx = w / 2 + (x * persp) / z;
      const sy = skyY + (y * persp) / z;
      if (sx < -8 || sx > w + 8 || sy < -8 || sy > h + 8) continue;

      // Difuminar puntos lejanos (sensación de profundidad).
      const depthFade = Math.max(0, 1 - z / (distance * 1.18));
      const alpha = SETTINGS.opacity * Math.pow(depthFade, 1.1);
      if (alpha < 0.015) continue;
      const pixelSize = Math.max(0.65, Math.min(SETTINGS.vertexSize, (persp * 2.2 / z) * SETTINGS.vertexSize));
      const [r, g, b] = colors[v.color];
      paint.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
      paint.fillRect(sx, sy, pixelSize, pixelSize);
    }

    // Componer la imagen nítida con un halo desenfocado, como en el original.
    output.setTransform(1, 0, 0, 1, 0, 0);
    output.clearRect(0, 0, screen.width, screen.height);
    output.drawImage(buffer, 0, 0);
    if (SETTINGS.glow > 0) {
      output.save();
      output.globalCompositeOperation = 'screen';
      output.globalAlpha = SETTINGS.glow;
      output.filter = `blur(${Math.max(0, SETTINGS.blur * dpr)}px)`;
      output.drawImage(buffer, 0, 0);
      output.restore();
    }
  }

  function frame(now) {
    if (!inViewport || document.hidden || prefersReducedMotion.matches) {
      frameId = null;
      return;
    }
    frameId = requestAnimationFrame(frame);
    const elapsed = now - lastFrame;
    if (elapsed < 1000 / SETTINGS.fps) return;
    lastFrame = now;
    tick += Math.min(elapsed, 100) / 16.667 * SETTINGS.speed;
    render();
  }

  function updatePlayback() {
    const shouldPlay = inViewport && !document.hidden && !prefersReducedMotion.matches;
    if (shouldPlay && frameId === null) {
      lastFrame = performance.now();
      frameId = requestAnimationFrame(frame);
    } else if (!shouldPlay && frameId !== null) {
      cancelAnimationFrame(frameId);
      frameId = null;
    }
    if (!shouldPlay && prefersReducedMotion.matches) render();
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(section);
  const observer = new IntersectionObserver(entries => {
    inViewport = entries[0].isIntersecting;
    updatePlayback();
  }, { threshold: 0 });
  observer.observe(section);
  document.addEventListener('visibilitychange', updatePlayback);
  if (prefersReducedMotion.addEventListener) {
    prefersReducedMotion.addEventListener('change', updatePlayback);
  }
  resize();
})();
