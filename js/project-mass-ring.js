/* =====================================================================
   GIOCALTES // CRITICAL MASS RING — 7 orbes de luz estilo PS2
   =====================================================================

   QUÉ HACE:
   - Coloca exactamente 7 orbes alrededor de un anillo virtual en 3D.
   - Los hace girar, con variaciones suaves para que se agrupen y separen.
   - Dibuja una estela CURVA usando las posiciones anteriores de cada orbe.
   - Centra el conjunto en el hueco visual .stack-ring-space,
     sin desplazar ni recortar el canvas de fondo.
   - Pausa el dibujo fuera de pantalla y respeta movimiento reducido.

   REQUIERE:
   <canvas id="project-mass-ring" aria-hidden="true"></canvas>
   <div class="stack-ring-space" aria-hidden="true"></div>
   dentro de <section class="section stack-section" id="skills">.

   Para colocarlo en PROYECTOS en vez de STACK, cambiá el selector
   de `section` que aparece debajo y mové el Canvas a esa sección.

   No usa particles.js, GSAP, CreateJS ni interacción con el mouse.
   Este archivo REEMPLAZA el JS anterior de critical mass.
   ===================================================================== */
(() => {
  'use strict';

  // 01 · BUSCAMOS NUESTRA SECCIÓN Y SU CANVAS
  // Usamos el ID ACTUAL de tu HTML: project-mass-ring.
  // .stack-ring-space marca la zona libre donde aparece el anillo.
  const section = document.querySelector('#skills.stack-section');
  // Alternativa para Proyectos: '#proyectos.projects-section'
  const canvas = document.getElementById('project-mass-ring');
  const displaySpace = section?.querySelector('.stack-ring-space');

  if (!section || !canvas || !section.contains(canvas)) return;

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const mobile = window.matchMedia('(max-width: 600px)');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2; // Una vuelta completa: 2π radianes.

  // 02 · PANEL DE CONTROL. Cambiá los números y recargá la página.
  const SETTINGS = {
    orbCount: 7,                 // EXACTAMENTE 7 orbes.
    fps: 30,                    // Límite aproximado de fotogramas/segundo.

    ringRadiusDesktop: 175,     // Tamaño del anillo en escritorio (px CSS).
    ringRadiusMobile: 95,       // Tamaño del anillo en celular.
    spinSpeed: 0.42,            // Velocidad orbital, en radianes/segundo.
    tiltX: 1.03,                // Inclinación del plano (radianes).
    tiltY: -0.28,               // Giro lateral del plano (radianes).
    perspective: 670,          // Profundidad aparente: menor = más 3D.

    wander: 0.21,               // Variación individual del ángulo.
    clusterStrength: 0.43,      // Fuerza de agrupamiento temporal (0-1).
    clusterWidth: 0.96,         // Área del anillo que se agrupa.
    radiusBreath: 0.06,        // Variación suave del radio (0-0.2).

    orbSize: 8,                 // Radio visual de cada núcleo (px CSS).
    glowSize: 80,               // Diámetro del halo luminoso (px CSS).
    orbOpacity: 0.92,           // Intensidad general del orbe (0-1).

    trailSeconds: 1.35,         // Cuánto recorrido anterior mostramos.
    trailMaxPoints: 45,        // Límite de puntos de historial/orbe.
    trailWidth: 2.0,            // Grosor máximo de la estela de color.
    trailOpacity: 0.65,        // Intensidad máxima de las estelas.

    maxCanvasPixels: 1600000   // Tope de resolución para cuidar móviles.
  };

  // 03 · PALETA DEL DESIGN SYSTEM PS2
  // Por defecto alterna los cuatro colores originales de GIOCALTES.
  // Para usar solamente azul claro como en tu Critical Mass anterior,
  // podés dejar únicamente: ['--ps2-light-blue', '#0B61F4'].

  const COLOR_TOKENS = [ 
    ['--ps2-light-blue'] 
    /*['--ps2-green', '#05DF8E'], 
    ['--ps2-red',   '#FE001F'], 
    ['--ps2-blue',  '#0B61F4'], 
    ['--ps2-pink',  '#F863E6']*/ 
  ];

  

  const styles = getComputedStyle(document.documentElement);
  const colors = COLOR_TOKENS.map(([token, fallback]) => {
    const found = styles.getPropertyValue(token).trim();
    // Los sprites de esta versión se generan a partir de colores HEX.
    return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(found)
      ? found : fallback;
  });

  // Convertimos #RRGGBB en componentes rojo, verde y azul.
  function hexToRGB(hex) {
    let value = hex.replace('#', '');
    if (value.length === 3) {
      value = [...value].map(char => char + char).join('');
    }
    const integer = Number.parseInt(value, 16);
    return {
      r: (integer >> 16) & 255,
      g: (integer >> 8) & 255,
      b: integer & 255
    };
  }

  const rgbColors = colors.map(hexToRGB);
  const rand = (min, max) => min + Math.random() * (max - min);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  // 04 · PRECALCULAMOS LOS HALOS UNA SOLA VEZ
  // En vez de reconstruir 7 degradados costosos cada fotograma,
  // guardamos una pequeña imagen luminosa por color.
  function makeGlowSprite({ r, g, b }) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 128;
    const s = sprite.getContext('2d');
    if (!s) return null;

    const rgba = alpha => `rgba(${r},${g},${b},${alpha})`;
    const gradient = s.createRadialGradient(64, 64, 0, 64, 64, 63);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.07, 'rgba(255,255,255,0.97)');
    gradient.addColorStop(0.13, rgba(0.95));
    gradient.addColorStop(0.25, rgba(0.62));
    gradient.addColorStop(0.45, rgba(0.21));
    gradient.addColorStop(1, rgba(0));

    s.fillStyle = gradient;
    s.fillRect(0, 0, 128, 128);
    return sprite;
  }

  const sprites = rgbColors.map(makeGlowSprite);

  // 05 · ESTADO DE LA ANIMACIÓN
  let width = 0;
  let height = 0;
  let dpr = 1;                   // Escala de resolución de la pantalla.
  let simulationTime = 0;        // Segundos que lleva avanzando la escena.
  let lastFrameTime = 0;
  let frameId = 0;
  let visible = false;
  let focusX = 0;               // Centro horizontal del hueco visible.
  let focusY = 0;               // Centro vertical del hueco visible.

  // Cada orbe guarda sus propios parámetros y sus posiciones anteriores.
  const orbs = Array.from({ length: SETTINGS.orbCount }, (_, i) => ({
    baseAngle: i * TAU / SETTINGS.orbCount,
    colorIndex: i % colors.length,
    seed1: rand(0, TAU),
    seed2: rand(0, TAU),
    frequency1: rand(0.23, 0.42),
    frequency2: rand(0.48, 0.78),
    history: [],
    x: 0,
    y: 0,
    z: 0,
    scale: 1
  }));

  // 06 · DIMENSIONES DEL CANVAS
  // El Canvas ocupa TODA la sección. Su dibujo, en cambio, se centra
  // en el espacio libre marcado por .stack-ring-space.
  // Así también se ve bien cuando las tarjetas cambian de altura.
  function resize() {
    const bounds = section.getBoundingClientRect();
    const newWidth = Math.round(bounds.width);
    const newHeight = Math.round(bounds.height);
    if (!newWidth || !newHeight) return;

    // Medimos el hueco en coordenadas relativas a Stack, no a la ventana.
    // Si todavía no agregaste el hueco al HTML, usamos el centro normal.
    const opening = displaySpace?.getBoundingClientRect();
    const nextFocusX = opening
      ? opening.left - bounds.left + opening.width / 2
      : newWidth / 2;
    const nextFocusY = opening
      ? opening.top - bounds.top + opening.height / 2
      : newHeight / 2;
    const focusChanged = Math.abs(nextFocusX - focusX) > 1 ||
                         Math.abs(nextFocusY - focusY) > 1;
    focusX = nextFocusX;
    focusY = nextFocusY;

    const maxDpr = mobile.matches ? 1.2 : 1.5;
    const nextDpr = Math.min(
      window.devicePixelRatio || 1,
      maxDpr,
      Math.sqrt(SETTINGS.maxCanvasPixels / (newWidth * newHeight))
    );

    // Una fuente o un ajuste responsive puede mover el hueco sin cambiar
    // el tamaño total del canvas: también actualizamos por ese motivo.
    if (width === newWidth && height === newHeight &&
        Math.abs(dpr - nextDpr) < 0.01 && !focusChanged) return;

    width = newWidth;
    height = newHeight;
    dpr = nextDpr;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Al cambiar de tamaño, las estelas antiguas ya no coinciden.
    for (const orb of orbs) orb.history.length = 0;
    drawScene(simulationTime, false);
  }

  // 07 · MATEMÁTICAS 3D
  // Primero tenemos un punto (x,y,z), luego lo giramos alrededor
  // de los ejes X e Y, y finalmente lo proyectamos al Canvas 2D.
  function rotateX(point, angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return {
      x: point.x,
      y: point.y * c - point.z * s,
      z: point.y * s + point.z * c
    };
  }

  function rotateY(point, angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return {
      x: point.x * c + point.z * s,
      y: point.y,
      z: -point.x * s + point.z * c
    };
  }

  // Devuelve la diferencia angular más corta entre dos ángulos.
  // Nos permite acercar temporalmente orbes SIN teletransportarlos.
  function angularDifference(angle) {
    return Math.atan2(Math.sin(angle), Math.cos(angle));
  }

  function positionOrb(orb, time) {
    const limit = mobile.matches
      ? SETTINGS.ringRadiusMobile
      : SETTINGS.ringRadiusDesktop;

    // Reducimos el anillo si la sección es demasiado pequeña.
    const radius = Math.min(limit, width * 0.34, height * 0.33);

    // Ángulo de distribución: 7 posiciones iniciales equidistantes.
    const a0 = orb.baseAngle;

    // Un punto de agrupamiento recorre lentamente el círculo.
    const clusterCenter = time * 0.28 + Math.sin(time * 0.17) * 0.55;
    const difference = angularDifference(a0 - clusterCenter);
    const width2 = SETTINGS.clusterWidth ** 2;
    const influence = Math.exp(-(difference * difference) / (2 * width2));

    // Acercamos algunos ángulos al punto de agrupamiento.
    // La influencia es gradual, así el movimiento no da saltos.
    const clustering = -difference * influence * SETTINGS.clusterStrength;

    // Movimiento orgánico adicional: cada orbe tiene fases distintas.
    const wander = SETTINGS.wander * (
      0.68 * Math.sin(time * orb.frequency1 + orb.seed1) +
      0.32 * Math.sin(time * orb.frequency2 + orb.seed2)
    );

    // Giro principal del anillo + pequeñas desviaciones individuales.
    const angle = time * SETTINGS.spinSpeed + a0 + clustering + wander;
    const breathing = 1 + SETTINGS.radiusBreath *
      Math.sin(time * 0.64 + orb.seed2);

    // Círculo virtual en el plano XY, antes de las rotaciones 3D.
    let point = {
      x: Math.cos(angle) * radius * breathing,
      y: Math.sin(angle) * radius * breathing,
      z: Math.sin(time * 0.39 + orb.seed1) * radius * 0.025
    };

    // Inclinar el círculo y hacerlo oscilar lentamente en 3D.
    point = rotateX(point, SETTINGS.tiltX + Math.sin(time * 0.10) * 0.17);
    point = rotateY(point, SETTINGS.tiltY + Math.sin(time * 0.13) * 0.32);

    // Proyección en perspectiva: lo cercano se ve más grande.
    const scale = SETTINGS.perspective / (SETTINGS.perspective - point.z);

    // CENTRADO: el anillo orbita dentro del espacio reservado.
    // Nunca trasladamos el Canvas completo con CSS: solo su dibujo.
    orb.x = focusX + point.x * scale;
    orb.y = focusY + point.y * scale;
    orb.z = point.z;
    orb.scale = scale;
  }

  // 08 · HISTORIAL PARA LAS ESTELAS CURVAS
  // Guardamos dónde estuvo cada orbe, no una línea imaginaria.
  function saveTrail(orb, time) {
    const points = orb.history;
    points.push({ x: orb.x, y: orb.y, scale: orb.scale, time });

    // Eliminamos posiciones demasiado antiguas.
    while (points.length && time - points[0].time > SETTINGS.trailSeconds) {
      points.shift();
    }
    // Límite extra para mantener el consumo de memoria bajo control.
    if (points.length > SETTINGS.trailMaxPoints) {
      points.splice(0, points.length - SETTINGS.trailMaxPoints);
    }
  }

  // 09 · DIBUJAMOS UNA ESTELA DE COLOR CON UN HILO BLANCO
  // Cada tramo usa una opacidad según su antigüedad.
  // De esta manera el extremo lejano se desvanece progresivamente.
  function drawTrail(orb, time) {
    const history = orb.history;
    if (history.length < 2) return;

    const { r, g, b } = rgbColors[orb.colorIndex];
    const color = opacity => `rgba(${r},${g},${b},${opacity})`;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 1; i < history.length; i++) {
      const p0 = history[i - 1];
      const p1 = history[i];
      const age = time - p1.time;
      const strength = clamp(1 - age / SETTINGS.trailSeconds, 0, 1) ** 1.6;
      if (strength <= 0) continue;

      const thickness = SETTINGS.trailWidth * p1.scale * (0.3 + strength * 0.7);

      // Capa exterior de color.
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = color(SETTINGS.trailOpacity * strength * 0.72);
      ctx.lineWidth = thickness * 2.4;
      ctx.stroke();

      // Centro blanco, más fino.
      ctx.strokeStyle = `rgba(255,255,255,${SETTINGS.trailOpacity * strength * 0.44})`;
      ctx.lineWidth = Math.max(0.45, thickness * 0.42);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 10 · DIBUJAMOS CADA ORBE NEÓN
  // Usamos la imagen luminosa precalculada y un núcleo blanco.
  function drawOrb(orb) {
    const sprite = sprites[orb.colorIndex];
    const { r, g, b } = rgbColors[orb.colorIndex];
    const depthOpacity = clamp(0.8 + orb.z / 850, 0.55, 1);
    const size = SETTINGS.glowSize * orb.scale;

    ctx.save();
    ctx.globalAlpha = SETTINGS.orbOpacity * depthOpacity;
    if (sprite) {
      ctx.drawImage(sprite, orb.x - size / 2, orb.y - size / 2, size, size);
    }

    // Un centro blanco real sobre el halo del sprite.
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, SETTINGS.orbSize * orb.scale * 0.44, 0, TAU);
    ctx.fillStyle = `rgba(255,255,255,0.95)`;
    ctx.fill();

    // Un aro finísimo del color original, para marcar la silueta.
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, SETTINGS.orbSize * orb.scale * 0.74, 0, TAU);
    ctx.strokeStyle = `rgba(${r},${g},${b},0.75)`;
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }

  // 11 · DIBUJAR LA ESCENA COMPLETA
  function drawScene(time, rememberPositions) {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);

    // Posición matemática de los siete orbes para este instante.
    for (const orb of orbs) {
      positionOrb(orb, time);
      if (rememberPositions) saveTrail(orb, time);
    }

    // Orbes lejanos primero, cercanos después (sensación de profundidad).
    const sorted = [...orbs].sort((a, b) => a.z - b.z);
    for (const orb of sorted) {
      drawTrail(orb, time);
      drawOrb(orb);
    }
  }

  // 12 · BUCLE DE ANIMACIÓN
  // Usamos requestAnimationFrame pero limitamos el dibujo a 30 FPS.
  function loop(timestamp) {
    frameId = 0;
    if (!visible || document.hidden || reduceMotion.matches) return;

    if (!lastFrameTime) lastFrameTime = timestamp - 1000 / SETTINGS.fps;
    const elapsedMs = timestamp - lastFrameTime;

    if (elapsedMs >= 1000 / SETTINGS.fps - 1) {
      lastFrameTime = timestamp;
      simulationTime += Math.min(elapsedMs / 1000, 0.06);
      drawScene(simulationTime, true);
    }

    frameId = requestAnimationFrame(loop);
  }

  function synchronizeAnimation() {
    const shouldRun = visible && !document.hidden && !reduceMotion.matches;

    if (!shouldRun && frameId) {
      cancelAnimationFrame(frameId);
      frameId = 0;
    }

    if (reduceMotion.matches) {
      // Escena visible pero QUIETA cuando se solicita menos movimiento.
      for (const orb of orbs) orb.history.length = 0;
      drawScene(simulationTime, false);
    } else if (shouldRun && !frameId) {
      lastFrameTime = 0;
      frameId = requestAnimationFrame(loop);
    }
  }

  // 13 · OBSERVAMOS SI EL HUECO ES VISIBLE
  // Con Stack muy alto en celulares, pausamos cuando el hueco sale
  // de la pantalla aunque otras tarjetas sigan visibles.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting);
      synchronizeAnimation();
    }, { threshold: 0.01 });
    observer.observe(displaySpace || section);
  } else {
    visible = true; // Compatibilidad con navegadores antiguos.
  }

  // La altura de Stack puede cambiar con las fuentes o el contenido.
  if ('ResizeObserver' in window) {
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(section);
    if (displaySpace) resizeObserver.observe(displaySpace);
  } else {
    window.addEventListener('resize', resize);
  }

  document.addEventListener('visibilitychange', synchronizeAnimation);
  reduceMotion.addEventListener?.('change', synchronizeAnimation);
  mobile.addEventListener?.('change', resize);
  window.addEventListener('resize', resize, { passive: true });

  resize();
  synchronizeAnimation();
})();
