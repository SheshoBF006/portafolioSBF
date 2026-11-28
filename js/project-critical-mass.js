/* ================================================================
   GIOCALTES — Masa crítica PS2 | Solo sección Proyectos
   Inspirado en la simulación de atracción entre partículas del ejemplo.
   Canvas 2D nativo: no necesita dat.GUI, CreateJS, GSAP ni particles.js.
   ================================================================ */
(() => {
  'use strict';

  //const section = document.querySelector('#proyectos.projects-section');
  const section = document.querySelector('#skills.stack-section');
  const canvas = document.getElementById('projects-critical-mass');
  if (!section || !canvas) return;

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  // 01 · PANEL DE CONTROL (ajustá y recargá)
  const SETTINGS = {
    desktopParticles: 70, // Tope muy inferior al ejemplo original
    mobileParticles: 40,
    fps: 30,              // Límite de cuadros por segundo
    attractionRadius: 100,
    attractionForce: 4,  // Atracción entre partículas cercanas
    separationRadius: 300,
    separationForce: 40,  // Evita que se amontonen totalmente
    maxSpeed: 46,         // px/segundo
    criticalNeighbors: 9, // Vecinos cercanos para dispersión
    burstForce: 85,
    burstCooldown: 5.5,   // Segundos entre dispersiones
    particleOpacity: 0.83,
    glowSize: 92,         // Diámetro aprox. del halo en px CSS
    pointerForce: 0     // Atracción al mantener pulsado en el fondo
  };

  const mobile = window.matchMedia('(max-width: 600px)');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = getComputedStyle(document.documentElement);
  const colors = [
    ['--ps2-green', '#05DF8E'],
    ['--ps2-red',   '#FE001F'],
    ['--ps2-blue',  '#0B61F4'],
    ['--ps2-pink',  '#F863E6']
  ].map(([name, fallback]) => root.getPropertyValue(name).trim() || fallback);

  const rand = (min, max) => min + Math.random() * (max - min);
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  let width = 0, height = 0, pixelRatio = 1;
  let particles = [];
  let sprites = [];
  let visible = false;
  let frameId = null;
  let lastTime = 0;
  let lastDraw = 0;
  let nextBurst = 0;

  const pointer = { x: 0, y: 0, down: false };

  function colorRGB(hex) {
    const cleaned = hex.replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(cleaned)) return [11, 97, 244];
    return [
      parseInt(cleaned.slice(0, 2), 16),
      parseInt(cleaned.slice(2, 4), 16),
      parseInt(cleaned.slice(4, 6), 16)
    ];
  }

  // Preparamos los halos UNA vez; no calculamos decenas de degradados
  // en cada fotograma. El sprite se dibuja como una imagen Canvas.
  function makeSprite(hex) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 112;
    const s = sprite.getContext('2d');
    const [r, g, b] = colorRGB(hex);
    const rgb = (a) => `rgba(${r},${g},${b},${a})`;
    const gradient = s.createRadialGradient(56, 56, 1, 56, 56, 55);
    gradient.addColorStop(0, 'rgba(255,255,255,0.98)');
    gradient.addColorStop(0.055, 'rgba(255,255,255,0.9)');
    gradient.addColorStop(0.12, rgb(0.92));
    gradient.addColorStop(0.28, rgb(0.45));
    gradient.addColorStop(0.51, rgb(0.09));
    gradient.addColorStop(1, rgb(0));
    s.fillStyle = gradient;
    s.fillRect(0, 0, 112, 112);
    s.beginPath();
    s.arc(56, 56, 32, 0, Math.PI * 2);
    s.strokeStyle = rgb(0.13);
    s.lineWidth = 1;
    s.stroke();
    return sprite;
  }

  sprites = colors.map(makeSprite);

  function createParticles() {
    const count = mobile.matches ? SETTINGS.mobileParticles : SETTINGS.desktopParticles;
    //const groups = mobile.matches ? 5 : 5;
    const groups = 1;

    // Situamos grupos cerca de los márgenes y huecos de las tarjetas
    // para que también se vean cuando el contenido tiene fondo opaco.
    /*const anchorPositions = mobile.matches
      ? [[0.11, 0.25], [0.91, 0.76]]
      : [[0.075, 0.20], [0.50, 0.46], [0.925, 0.70], [0.47, 0.92], [0.77, 0.122]];
    const anchors = anchorPositions.slice(0, groups).map(([x, y]) => ({
      x: width * x,
      y: height * y
    }));

    particles = Array.from({ length: count }, (_, i) => {
      const anchor = anchors[i % groups];
      return {
        x: clamp(anchor.x + rand(-68, 68), 9, width - 9),
        y: clamp(anchor.y + rand(-68, 68), 9, height - 9),
        vx: rand(-23, 23),
        vy: rand(-23, 23),
        color: i % sprites.length,
        scale: rand(0.72, 1.22),
        neighbors: 0,
        seed: rand(0, Math.PI * 2)
      };
    });
    nextBurst = 1.8;
  }*/
 const anchors = [
    {
      x: width * 0.50,
      y: height * 0.50
    }
  ];

  particles = Array.from({ length: count }, (_, i) => {

    const anchor = anchors[i % groups];

    return {
      x: clamp(anchor.x + rand(-68, 68), 9, width - 9),
      y: clamp(anchor.y + rand(-68, 68), 9, height - 9),

      vx: rand(-23, 23),
      vy: rand(-23, 23),

      color: i % sprites.length,
      scale: rand(0.72, 1.22),
      neighbors: 0,
      seed: rand(0, Math.PI * 2)
    };

  });

  nextBurst = 1.8;
}

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const nextWidth = Math.round(rect.width);
    const nextHeight = Math.round(rect.height);
    if (!nextWidth || !nextHeight) return;
    if (nextWidth === width && nextHeight === height && particles.length) return;

    const oldWidth = width;
    const oldHeight = height;
    width = nextWidth;
    height = nextHeight;
    // Tope de 2,5 megapíxeles para no crear un Canvas enorme
    // cuando toda la sección Proyectos sea especialmente alta.
    pixelRatio = Math.min(
      window.devicePixelRatio || 1,
      mobile.matches ? 1 : 1.5,
      Math.sqrt(2500000 / (width * height))
    );
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    if (!particles.length || mobile.matches !== (particles.length === SETTINGS.mobileParticles)) {
      createParticles();
    } else if (oldWidth && oldHeight) {
      for (const p of particles) {
        p.x = clamp(p.x * width / oldWidth, 8, width - 8);
        p.y = clamp(p.y * height / oldHeight, 8, height - 8);
      }
    }
    draw();
  }

  // 02 · Atracción y separación entre pares: O(n²).
  // Con 48 partículas son solo 1128 pares por fotograma,
  // en lugar de decenas de miles con 300 partículas.
  function update(dt, elapsed) {
    const { attractionRadius: radius, separationRadius: minimum } = SETTINGS;
    const radius2 = radius * radius;
    const fx = new Float32Array(particles.length);
    const fy = new Float32Array(particles.length);
    for (const p of particles) p.neighbors = 0;

    for (let i = 0; i < particles.length; i++) {
      const a = particles[i];
      for (let j = i + 1; j < particles.length; j++) {
        const b = particles[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist2 = dx * dx + dy * dy;
        if (dist2 > radius2 || dist2 < 0.01) continue;

        const d = Math.sqrt(dist2);
        const directionX = dx / d, directionY = dy / d;
        // Los vecinos separados por poco espacio se repelen.
        const force = d < minimum
          ? -SETTINGS.separationForce * (1 - d / minimum)
          : SETTINGS.attractionForce * (1 - d / radius);

        fx[i] += directionX * force;
        fy[i] += directionY * force;
        fx[j] -= directionX * force;
        fy[j] -= directionY * force;
        a.neighbors++;
        b.neighbors++;
      }
    }

    // Dispersión ocasional si se concentra una masa de partículas.
    if (elapsed > nextBurst && !reduceMotion.matches) {
      const crowded = particles.find(p => p.neighbors >= SETTINGS.criticalNeighbors);
      if (crowded) {
        for (const p of particles) {
          const dx = p.x - crowded.x;
          const dy = p.y - crowded.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d > radius * 1.5) continue;
          const impulse = SETTINGS.burstForce * (1 - d / (radius * 1.5));
          const theta = d > 1 ? Math.atan2(dy, dx) : rand(0, Math.PI * 2);
          p.vx += Math.cos(theta) * impulse;
          p.vy += Math.sin(theta) * impulse;
        }
        nextBurst = elapsed + SETTINGS.burstCooldown;
      } else {
        nextBurst = elapsed + 1;
      }
    }

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      // Una deriva suave evita recorridos excesivamente mecánicos.
      fx[i] += Math.sin(elapsed * 0.6 + p.seed) * 8;
      fy[i] += Math.cos(elapsed * 0.5 + p.seed) * 8;

      // Mantener pulsado SOLO el fondo vacío atrae partículas al cursor.
      if (pointer.down) {
        const dx = pointer.x - p.x;
        const dy = pointer.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 1 && d < 260) {
          const influence = SETTINGS.pointerForce * (1 - d / 260);
          fx[i] += dx / d * influence;
          fy[i] += dy / d * influence;
        }
      }

      p.vx = (p.vx + fx[i] * dt) * (1 - Math.min(0.15, dt * 0.32));
      p.vy = (p.vy + fy[i] * dt) * (1 - Math.min(0.15, dt * 0.32));
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > SETTINGS.maxSpeed) {
        p.vx *= SETTINGS.maxSpeed / speed;
        p.vy *= SETTINGS.maxSpeed / speed;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const margin = 9;
      if (p.x < margin || p.x > width - margin) {
        p.x = clamp(p.x, margin, width - margin);
        p.vx *= -0.82;
      }
      if (p.y < margin || p.y > height - margin) {
        p.y = clamp(p.y, margin, height - margin);
        p.vy *= -0.82;
      }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    for (const p of particles) {
      const glow = SETTINGS.glowSize * p.scale * (1 + Math.min(p.neighbors, 10) * 0.035);
      ctx.globalAlpha = Math.min(1, SETTINGS.particleOpacity * (0.65 + p.neighbors * 0.055));
      ctx.drawImage(sprites[p.color], p.x - glow / 2, p.y - glow / 2, glow, glow);
    }
    ctx.globalAlpha = 1;
  }

  let simulatedTime = 0;
  function loop(timestamp) {
    frameId = null;
    if (!visible || document.hidden || reduceMotion.matches) return;
    if (timestamp - lastDraw < 1000 / SETTINGS.fps) {
      frameId = requestAnimationFrame(loop);
      return;
    }
    const dt = lastTime ? Math.min((timestamp - lastTime) / 1000, 0.05) : 1 / SETTINGS.fps;
    lastTime = timestamp;
    lastDraw = timestamp;
    simulatedTime += dt;
    update(dt, simulatedTime);
    draw();
    frameId = requestAnimationFrame(loop);
  }

  function syncAnimation() {
    const shouldRun = visible && !document.hidden && !reduceMotion.matches;
    if (shouldRun && frameId === null) {
      lastTime = 0;
      lastDraw = 0;
      frameId = requestAnimationFrame(loop);
    } else if (!shouldRun && frameId !== null) {
      cancelAnimationFrame(frameId);
      frameId = null;
    }
    if (reduceMotion.matches) draw();
  }

  // 03 · Canvas no recibe eventos: los botones siguen operativos.
  // Solo si se presiona el FONDO vacío se activa la atracción al cursor.
  section.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button, a, input, select, textarea, .project-card')) return;
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.down = true;
  });
  section.addEventListener('pointermove', (event) => {
    if (!pointer.down) return;
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
  });
  window.addEventListener('pointerup', () => { pointer.down = false; });
  section.addEventListener('pointerleave', () => { pointer.down = false; });
  window.addEventListener('pointercancel', () => { pointer.down = false; });

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncAnimation();
  }, { threshold: 0.01 });
  observer.observe(section);

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(section);
  document.addEventListener('visibilitychange', syncAnimation);
  if (reduceMotion.addEventListener) reduceMotion.addEventListener('change', syncAnimation);
  if (mobile.addEventListener) mobile.addEventListener('change', resize);
  resize();
})();
