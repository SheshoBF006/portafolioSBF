/* GIOCALTES // Partículas inspiradas en PS2
   Requiere particles.js 2.0.0, cargado ANTES de este archivo.
   Se ejecuta de forma independiente del script.js del portafolio.
*/
(() => {
  'use strict';

  // Si no existe el elemento o el visitante prefiere menos movimiento,
  // no creamos el canvas.
  if (!document.getElementById('js-particles')) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  if (typeof window.particlesJS !== 'function') {
    console.warn('No se cargó particles.js. Revisá la conexión o el orden de los scripts.');
    return;
  }

  // Leemos los colores existentes del Design System (NO duplicamos la paleta).
  const root = getComputedStyle(document.documentElement);
  const color = (token, fallback) => root.getPropertyValue(token).trim() || fallback;
  const ps2Colors = [
    color('--ps2-green', '#05DF8E'),
    color('--ps2-red',   '#FE001F'),
    color('--ps2-blue',  '#0B61F4'),
    color('--ps2-pink',  '#F863E6')
  ];

  const mobile = window.matchMedia('(max-width: 600px)').matches;

  // 01 · PANEL DE CONTROL NEÓN (cambiá estos valores y recargá)
  const TRAIL_LENGTH       = 500;    // Largo de la cola, en px CSS
  const TRAIL_WIDTH        = 1;   // Grosor del centro blanco de la cola
  const TRAIL_OPACITY      = 0.72;  // Intensidad cerca de cada partícula (0–1)
  const NEON_GLOW          = 1;    // Difuminado del halo de color en px CSS
  const NEON_INTENSITY     = 1;  // Brillo/visibilidad del halo (0–1)
  const NEON_OUTLINE       = 1.0;   // Grosor adicional del aro de color, en px CSS
  const WHITE_CORE_RATIO   = 0.68;  // Proporción del núcleo blanco de cada partícula
  const CURVE_STRENGTH     = 0.55;
  const CURVE_SMOOTHNESS   = 1.2;


  window.particlesJS('js-particles', {
    particles: {
      number: {
        value: mobile ? 15 : 15,
        density: { enable: true, value_area: 900 }
      },
      color: { value: ps2Colors },
      shape: { type: 'circle' },
      opacity: { value: 0.3, random: false, anim: { enable: false } },
      size: { value: 6, random: false, anim: { enable: false } },
      line_linked: { enable: false },
      move: {
        enable: true,
        speed: mobile ? 2 : 2,
        direction: 'none',
        random: true,
        straight: false,
        out_mode: 'out'
      }
    },
    interactivity: {
      detect_on: 'canvas',
      events: {
        onhover: { enable: false },
        onclick: { enable: false },
        resize: true
      }
    },
    retina_detect: true
  });


  // 02 · Encontramos la instancia de particles.js 2.0.0 que dibuja en el Hero.
  // pJSDom es un detalle interno de esta versión: revisalo si cambiás de motor.
  const holder = document.getElementById('js-particles');
  const instance = window.pJSDom?.find(
    entry => entry?.pJS?.canvas?.el?.parentElement === holder
  )?.pJS;

  if (!instance?.canvas?.el || !instance.particles?.array) {
    console.warn('Neón PS2: no se encontró la instancia de particles.js 2.0.0.');
    return;
  }

  // 03 · Canvas propio: dibujamos estelas Y partículas neón encima del motor.
  // El motor original sigue moviendo las partículas; ocultamos solo su dibujo.
  const dotsCanvas = instance.canvas.el;
  dotsCanvas.style.opacity = '0';
  const neonCanvas = document.createElement('canvas');
  neonCanvas.className = 'ps2-neon-layer';
  neonCanvas.setAttribute('aria-hidden', 'true');
  holder.append(neonCanvas);

  const ctx = neonCanvas.getContext('2d');
  if (!ctx) {
    dotsCanvas.style.opacity = '';
    neonCanvas.remove();
    return;
  }

  
/* =====================================================
   ESTELAS CURVAS PS2
   Guardamos posiciones anteriores de cada partícula.
   ===================================================== */

// Cada partícula tiene su propio historial.
const trailHistory = new WeakMap();

// Distancia mínima entre puntos guardados, en px CSS.
const TRAIL_SAMPLE_STEP = 2.5;

// Límite para evitar demasiados puntos en memoria.
const TRAIL_MAX_POINTS = mobile ? 24 : 48;


/* Recupera el recorrido reciente de una partícula */
function getTrailPoints(p, ratio) {
  const current = { x: p.x, y: p.y };

  let history = trailHistory.get(p);

  // Primera vez que vemos esta partícula.
  if (!history) {
    history = [current];
    trailHistory.set(p, history);
    return history;
  }

  const last = history[history.length - 1];

  const distance = Math.hypot(
    current.x - last.x,
    current.y - last.y
  );

  // Si la partícula reaparece al otro lado del Hero,
  // no conectamos ambos extremos con una línea.
  const teleportLimit = Math.max(
    TRAIL_LENGTH * ratio * 1.5,
    80 * ratio
  );

  if (distance > teleportLimit) {
    history.length = 0;
    history.push(current);
    return history;
  }

  // Guardamos un punto nuevo solo cuando avanzó
  // lo suficiente. Esto reduce trabajo innecesario.
  if (distance >= TRAIL_SAMPLE_STEP * ratio) {
    history.push(current);
  }

  // Limitamos el recorrido a TRAIL_LENGTH píxeles.
  let accumulated = Math.hypot(
    current.x - history[history.length - 1].x,
    current.y - history[history.length - 1].y
  );

  for (let i = history.length - 1; i > 0; i--) {
    accumulated += Math.hypot(
      history[i].x - history[i - 1].x,
      history[i].y - history[i - 1].y
    );

    if (accumulated > TRAIL_LENGTH * ratio) {
      history.splice(0, i);
      break;
    }
  }

  // Límite adicional de seguridad.
  if (history.length > TRAIL_MAX_POINTS) {
    history.splice(
      0,
      history.length - TRAIL_MAX_POINTS
    );
  }

  // Incluimos la posición actual aunque todavía
  // no corresponda guardar una nueva muestra.
  const newest = history[history.length - 1];

  if (
    Math.hypot(
      current.x - newest.x,
      current.y - newest.y
    ) < 0.001
  ) {
    return history;
  }

  return [...history, current];
}


/* Dibuja una estela curva con tres capas neón */
function drawTrail(p, ratio) {
    const points = getTrailPoints(p, ratio);

    if (points.length < 2) return;

    const { r, g, b } = p.color.rgb;
    const alpha = TRAIL_OPACITY * (p.opacity ?? 1);

    const tail = points[0];
    const head = points[points.length - 1];

    // Degradado desde la cola hacia la partícula.
    // Si el recorrido se cierra sobre sí mismo,
    // elegimos otro punto para evitar un degradado nulo.
    const gradientStart =
      Math.hypot(head.x - tail.x, head.y - tail.y) < ratio
        ? points[Math.floor(points.length / 2)]
        : tail;

    const colored = ctx.createLinearGradient(
      gradientStart.x,
      gradientStart.y,
      head.x,
      head.y
    );

    colored.addColorStop(
      0,
      `rgba(${r},${g},${b},0)`
    );

    colored.addColorStop(
      1,
      `rgba(${r},${g},${b},${alpha})`
    );

    const white = ctx.createLinearGradient(
      gradientStart.x,
      gradientStart.y,
      head.x,
      head.y
    );

    white.addColorStop(0, 'rgba(255,255,255,0)');

    white.addColorStop(
      0.5,
      `rgba(255,255,255,${alpha * 0.26})`
    );

    white.addColorStop(
      1,
      `rgba(255,255,255,${Math.min(1, alpha * 1.1)})`
    );

    // Construimos una sola curva suave
    // siguiendo las posiciones anteriores.
    const path = new Path2D();

    path.moveTo(tail.x, tail.y);

    for (let i = 1; i < points.length - 1; i++) {
      const point = points[i];
      const next = points[i + 1];

      const midX = (point.x + next.x) / 2;
      const midY = (point.y + next.y) / 2;

      path.quadraticCurveTo(
        point.x,
        point.y,
        midX,
        midY
      );
    }

    path.lineTo(head.x, head.y);

    // Mantenemos las tres capas del neón original.
    ctx.save();

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Halo luminoso de color.
    ctx.strokeStyle = colored;
    ctx.lineWidth = TRAIL_WIDTH * 3.4 * ratio;
    ctx.shadowColor =
      `rgba(${r},${g},${b},${NEON_INTENSITY})`;
    ctx.shadowBlur = NEON_GLOW * ratio;
    ctx.stroke(path);

    // 2. Línea de color más definida.
    ctx.shadowBlur = 0;
    ctx.strokeStyle = colored;
    ctx.lineWidth = TRAIL_WIDTH * 2.1 * ratio;
    ctx.stroke(path);

    // 3. Centro blanco.
    ctx.strokeStyle = white;
    ctx.lineWidth = TRAIL_WIDTH * ratio;
    ctx.stroke(path);

    ctx.restore();
}


  // Dibuja el punto como un aro PS2 con centro blanco.
  function drawDot(p, ratio) {
    const { r, g, b } = p.color.rgb;
    const alpha = p.opacity ?? 1;
    const radius = Math.max(1.35 * ratio, p.radius);
    const outerRadius = radius + NEON_OUTLINE * ratio;
    const innerRadius = Math.max(0.7 * ratio, radius * WHITE_CORE_RATIO);

    // 1) Color exterior + halo difuso.
    ctx.beginPath();
    ctx.arc(p.x, p.y, outerRadius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
    ctx.shadowColor = `rgba(${r},${g},${b},${NEON_INTENSITY})`;
    ctx.shadowBlur = NEON_GLOW * ratio;
    ctx.fill();

    // 2) Centro blanco. Un brillo blanco muy corto resalta el núcleo.
    ctx.beginPath();
    ctx.arc(p.x, p.y, innerRadius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.shadowColor = 'rgba(255,255,255,0.75)';
    ctx.shadowBlur = 2 * ratio;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  
/* 03.5 · Movimiento curvo y aleatorio */

const trajectories = new WeakMap();
let previousTime = 0;

function curveParticles(time, dt) {

  for (const p of instance.particles.array) {

    // Recordamos el comportamiento de cada partícula
    let state = trajectories.get(p);

    if (!state) {
      state = {
        turn: 0,
        target: (Math.random() * 2 - 1) * CURVE_STRENGTH,
        nextChange: time + 1500 + Math.random() * 2000
      };

      trajectories.set(p, state);
    }

    // Cada cierto tiempo elegimos otra dirección de giro
    if (time >= state.nextChange) {
      state.target =
        (Math.random() * 2 - 1) * CURVE_STRENGTH;

      state.nextChange =
        time + 1500 + Math.random() * 2000;
    }

    // Cambiamos de giro de forma gradual
    state.turn +=
      (state.target - state.turn) *
      Math.min(1, dt * CURVE_SMOOTHNESS);

    // Rotamos el vector de velocidad
    const angle = state.turn * dt;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    const vx = p.vx;
    const vy = p.vy;

    p.vx = vx * cos - vy * sin;
    p.vy = vx * sin + vy * cos;
  }
}

  // 04 · Dibujamos continuamente; el motor actualiza las posiciones.
  function drawNeon(time) {
  if (!holder.isConnected) return;

  // Tiempo transcurrido desde el fotograma anterior
  const dt = previousTime
    ? Math.min((time - previousTime) / 1000, 0.05)
    : 1 / 60;

  previousTime = time;

  // NUEVO: Cambiamos suavemente las trayectorias
  curveParticles(time, dt);


    // Ajustamos resolución para pantallas Retina y cambios de tamaño.
    if (neonCanvas.width !== dotsCanvas.width || neonCanvas.height !== dotsCanvas.height) {
      neonCanvas.width = dotsCanvas.width;
      neonCanvas.height = dotsCanvas.height;
    }
    ctx.clearRect(0, 0, neonCanvas.width, neonCanvas.height);

    const ratio = instance.canvas.pxratio || 1;
    const particles = instance.particles.array;
    // Dibujar primero TODAS las colas mantiene a los puntos por encima.
    for (const p of particles) if (p.color?.rgb) drawTrail(p, ratio);
    for (const p of particles) if (p.color?.rgb) drawDot(p, ratio);

    window.requestAnimationFrame(drawNeon);
  }

  window.requestAnimationFrame(drawNeon);
})();
