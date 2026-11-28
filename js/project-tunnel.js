/* =====================================================================
   GIOCALTES // TÚNEL DE TEXTURA PS2 — SOLO PROYECTOS

   Aprendizaje: Three.js + imagen de textura + cilindro 3D + UV.

   - No toca las tarjetas, los filtros ni el script.js principal.
   - Carga Three.js solo cuando Proyectos entra al área visible.
   - Si el navegador no admite WebGL, el portafolio sigue funcionando.
   - Se pausa fuera de pantalla, respeta movimiento reducido.

   Requiere en index.html:
     <div id="projects-tunnel" aria-hidden="true"></div>
     <script type="module" src="./projects-tunnel.js"></script>

   Imagen en: img/textures/ps2-water.jpg
   ===================================================================== */

(() => {
  'use strict';

  // 01 · Buscar SOLO el fondo que nos interesa.
  const section = document.querySelector('#proyectos.projects-section');
  const holder = document.getElementById('project-tunnel');
  if (!section || !holder || !section.contains(holder)) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = window.matchMedia('(max-width: 600px)');

  // 02 · PANEL DE CONTROL: cambiá estos valores y recargá.
  const SETTINGS = {
    textureUrl: './img/textures/water.jpg',

    // Cuántas veces se repite la imagen alrededor y a lo largo del túnel.
    repeatAround: 3,
    repeatAlong: 7,

    // Movimiento de la imagen (unidades UV por segundo).
    textureSpeed: 0.055,

    // Giro suave de la cámara, en radianes por segundo.
    cameraRoll: 0.055,
    cameraSway: 0.15,

    // Geometría: 32 lados bastan para un cilindro decorativo.
    tunnelRadius: 4.5,
    tunnelLength: 82,
    radialSegments: 32,

    // Recursos: evitamos 60 FPS y resoluciones enormes.
    desktopFPS: 24,
    mobileFPS: 18,
    desktopPixelRatio: 0.90,
    mobilePixelRatio: 0.70,
    maxCanvasPixels: 1100000,

    // Intensidad de la neblina hacia el fondo del túnel.
    fogDensity: 0.022
  };

  // 03 · Estado de ejecución.
  let THREE = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let texture = null;
  let cylinder = null;
  let geometry = null;
  let material = null;

  let ready = false;
  let loading = false;
  let visible = false;
  let disabled = false;
  let animationId = 0;
  let lastDraw = 0;
  let elapsed = 0;

  const shouldRun = () =>
    visible && !document.hidden && !reduceMotion.matches && !disabled;

  // 04 · Crear Three.js SOLO cuando se necesite.
  async function initialize() {
    if (ready || loading || disabled || reduceMotion.matches) return;
    loading = true;

    try {
      // Se importa como MÓDULO. No usar <script src="three.min.js">.
      // Versión fijada para evitar cambios inesperados.
      THREE = await import(
        'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js'
      );

      // TextureLoader convierte una imagen real en una textura de Three.js.
      // La ruta es relativa al index.html de GIOCALTES.
      texture = await new THREE.TextureLoader().loadAsync(SETTINGS.textureUrl);

      if (!holder.isConnected) return;

      // Repetimos la imagen para que cubra el túnel sin estirarse.
      // wrapS = eje horizontal de la imagen (U).
      // wrapT = eje vertical de la imagen (V).
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(SETTINGS.repeatAround, SETTINGS.repeatAlong);
      texture.colorSpace = THREE.SRGBColorSpace;

      // Escena: el espacio virtual que contiene la geometría.
      scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x030531, SETTINGS.fogDensity);

      // Cámara: miramos desde DENTRO del cilindro hacia el fondo.
      camera = new THREE.PerspectiveCamera(67, 1, 0.1, 150);
      camera.position.set(0, 0, 9);
      camera.lookAt(0, 0, -25);

      // La geometría es hueca (openEnded=true): un tubo sin tapas.
      geometry = new THREE.CylinderGeometry(
        SETTINGS.tunnelRadius,
        SETTINGS.tunnelRadius,
        SETTINGS.tunnelLength,
        SETTINGS.radialSegments,
        1,
        true
      );

      // MeshBasicMaterial muestra la imagen sin calcular luces pesadas.
      // BackSide pinta la cara INTERIOR del tubo, visible desde la cámara.
      material = new THREE.MeshBasicMaterial({
        map: texture,
        color: 0xFF2D00,
        side: THREE.BackSide,
        fog: true
      });

      cylinder = new THREE.Mesh(geometry, material);
      // Por defecto el cilindro apunta hacia Y. Lo orientamos hacia Z.
      cylinder.rotation.x = Math.PI / 2;
      scene.add(cylinder);

      // WebGLRenderer transforma la escena 3D en un Canvas HTML.
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: 'low-power'
      });
      renderer.setClearColor(0x030531, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.setAttribute('aria-hidden', 'true');
      renderer.domElement.style.pointerEvents = 'none';
      holder.appendChild(renderer.domElement);

      // Si el contexto WebGL se pierde, detenemos el fondo decorativo.
      renderer.domElement.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        disabled = true;
        stop();
        console.warn('Túnel PS2: se perdió el contexto WebGL.');
      });

      ready = true;
      resize();
      syncAnimation();
    } catch (error) {
      disabled = true;
      console.warn(
        'Túnel PS2: no se pudo cargar Three.js o la textura. ' +
        'Revisá la conexión y la ruta img/textures/ps2-water.jpg.',
        error
      );
      // Si falla, el fondo CSS original permanece sin alteraciones.
    } finally {
      loading = false;
    }
  }

  // 05 · Tamaño del Canvas limitado: también funciona al filtrar proyectos.
  function resize() {
    if (!ready || !renderer || !camera) return;

    const rect = holder.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));

    const preferredRatio = mobile.matches
      ? SETTINGS.mobilePixelRatio
      : SETTINGS.desktopPixelRatio;
    const ratio = Math.max(0.35, Math.min(
      window.devicePixelRatio || 1,
      preferredRatio,
      Math.sqrt(SETTINGS.maxCanvasPixels / (width * height))
    ));

    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  // 06 · Animar la TEXTURA, no miles de puntos.
  //     offset.y mueve la imagen por las coordenadas UV del cilindro.
  function render(now) {
    animationId = 0;
    if (!ready || !shouldRun()) return;

    const targetFPS = mobile.matches ? SETTINGS.mobileFPS : SETTINGS.desktopFPS;
    if (lastDraw && now - lastDraw < 1000 / targetFPS) {
      animationId = requestAnimationFrame(render);
      return;
    }

    // dt hace que el movimiento sea independiente de la velocidad del PC.
    const dt = lastDraw ? Math.min((now - lastDraw) / 1000, 0.07) : 0;
    lastDraw = now;
    elapsed += dt;

    // Al pasar de 1 a 0, la imagen vuelve a repetirse sin un salto visible
    // si la textura fue diseñada para repetirse.
    texture.offset.y = (texture.offset.y - dt * SETTINGS.textureSpeed) % 1;

    // Balanceo leve + rotación lenta, inspirados en el ejemplo original.
    camera.rotation.z =
      elapsed * SETTINGS.cameraRoll +
      Math.sin(elapsed * 0.19) * SETTINGS.cameraSway;

    renderer.render(scene, camera);
    animationId = requestAnimationFrame(render);
  }

  function stop() {
    if (animationId) cancelAnimationFrame(animationId);
    animationId = 0;
    lastDraw = 0;
  }

  function syncAnimation() {
    if (!shouldRun()) {
      stop();
      return;
    }
    if (!ready) {
      initialize();
      return;
    }
    if (!animationId) animationId = requestAnimationFrame(render);
  }

  // 07 · No renderizamos un fondo oculto ni animamos cuando el usuario
  //      solicita menos movimiento.
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncAnimation();
  }, { threshold: 0.01, rootMargin: '120px 0px' });
  observer.observe(section);

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(section);
  document.addEventListener('visibilitychange', syncAnimation);
  reduceMotion.addEventListener?.('change', syncAnimation);
  mobile.addEventListener?.('change', resize);

  // No hay eventos de mouse: tus botones siguen funcionando.
  // La escena no carga hasta que Proyectos esté cerca de la pantalla.
})();
