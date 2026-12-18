/* =========================================================
   Музей народного быта — виртуальная экскурсия
   360°-панорама на Three.js + экспонаты + видео
   ========================================================= */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const deg = (v) => THREE.MathUtils.degToRad(v);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  const state = {
    config: null,
    i18n: null,
    lang: 'ru',
    scenes: [],
    exhibits: [],
    videos: [],
    scene: null,
    yaw: 0,
    pitch: 0,
    targetYaw: 0,
    targetPitch: 0,
    fov: 70,
    targetFov: 70,
    minPitch: -24,
    maxPitch: 24,
    dragging: false,
    pointers: new Map(),
    pinchStart: null,
    pinchFov: 70,
    autoRotate: false,
    autoDir: 1,
    started: false,
    transitioning: false,
    modalOpen: false,
    modalReturnFocus: null,
    currentExhibit: 0,
    currentVideo: null,
    activeFilmId: null,
    hotspotEls: [],
    lastFrame: performance.now(),
    introVisible: true,
  };

  let renderer;
  let scene3d;
  let camera;
  let sphere;
  let textureLoader;
  let placeholderTexture;
  const textureCache = new Map();

  const tmpDir = new THREE.Vector3();
  const tmpVec = new THREE.Vector3();

  /* ---------------------------------------------------------
     Инициализация Three.js
     --------------------------------------------------------- */

  function initThree() {
    const canvas = $('#scene-canvas');

    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.setClearColor(0x0b0a09, 1);

    scene3d = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(
      state.fov,
      window.innerWidth / window.innerHeight,
      0.1,
      1200
    );
    camera.rotation.order = 'YXZ';

    const geometry = new THREE.SphereGeometry(500, 72, 48);
    geometry.scale(-1, 1, 1);

    sphere = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ color: 0x1a1713 })
    );
    sphere.rotation.y = -Math.PI / 2;
    scene3d.add(sphere);

    textureLoader = new THREE.TextureLoader();
    placeholderTexture = makePlaceholderTexture();

    window.addEventListener('resize', onResize);
    bindPointerEvents(canvas);
    bindKeyboard();
  }

  function makePlaceholderTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    const gradient = ctx.createLinearGradient(0, 0, 0, 1024);
    gradient.addColorStop(0, '#2b251e');
    gradient.addColorStop(0.45, '#171410');
    gradient.addColorStop(1, '#0a0908');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 2048, 1024);

    ctx.strokeStyle = 'rgba(201,169,106,0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(80, 80, 1888, 864);

    ctx.fillStyle = 'rgba(224,194,140,0.9)';
    ctx.font = '600 54px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(ui('placeholderTitle'), 1024, 480);

    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = '28px Segoe UI, sans-serif';
    ctx.fillText(ui('placeholderHint'), 1024, 540);

    const texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    return texture;
  }

  function loadTexture(url, timeoutMs = 18000) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error(`Таймаут загрузки панорамы: ${url}`));
      }, timeoutMs);
      textureLoader.load(
        url,
        (texture) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          texture.encoding = THREE.sRGBEncoding;
          texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
          texture.minFilter = THREE.LinearMipmapLinearFilter;
          texture.magFilter = THREE.LinearFilter;
          texture.generateMipmaps = true;
          resolve(texture);
        },
        undefined,
        (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(error);
        }
      );
    });
  }

  async function loadTextureWithRetry(url, attempts = 2) {
    let lastError;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const candidate =
        attempt === 0 ? url : `${url}${url.includes('?') ? '&' : '?'}retry=${attempt}`;
      try {
        return await loadTexture(candidate);
      } catch (error) {
        lastError = error;
        console.warn(`Попытка ${attempt + 1} загрузки панорамы не удалась`, error);
      }
    }
    throw lastError;
  }

  function applyTexture(texture) {
    sphere.material.map = texture;
    sphere.material.color.set(0xffffff);
    sphere.material.needsUpdate = true;
  }

  function onResize() {
    if (!renderer || !camera) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
  }

  /* ---------------------------------------------------------
     Камера и управление
     --------------------------------------------------------- */

  function normalizeYaw(value) {
    return ((value + 180) % 360 + 360) % 360 - 180;
  }

  function nearestYaw(value, reference) {
    return value + Math.round((reference - value) / 360) * 360;
  }

  function clampYaw(value) {
    // Ограничений по yaw больше нет: панорама замкнута на 360°.
    return normalizeYaw(value);
  }

  function clampPitch(value) {
    return clamp(value, state.minPitch, state.maxPitch);
  }

  function updateCamera(dt) {
    const ease = 1 - Math.exp(-dt * 14);
    const targetYaw = nearestYaw(state.targetYaw, state.yaw);
    state.yaw = normalizeYaw(state.yaw + (targetYaw - state.yaw) * ease);
    state.pitch += (state.targetPitch - state.pitch) * ease;
    state.fov += (state.targetFov - state.fov) * (1 - Math.exp(-dt * 10));

    camera.rotation.y = -deg(state.yaw);
    camera.rotation.x = deg(state.pitch);

    if (Math.abs(camera.fov - state.fov) > 0.01) {
      camera.fov = state.fov;
      camera.updateProjectionMatrix();
    }
  }

  function bindPointerEvents(canvas) {
    canvas.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (state.modalOpen || !state.started) return;

      state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      canvas.setPointerCapture?.(event.pointerId);

      if (state.pointers.size === 1) {
        state.dragging = true;
        hideDragHint();
      } else if (state.pointers.size === 2) {
        const [a, b] = Array.from(state.pointers.values());
        state.pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
        state.pinchFov = state.targetFov;
      }
    });

    canvas.addEventListener('pointermove', (event) => {
      if (!state.pointers.has(event.pointerId)) return;
      const previous = state.pointers.get(event.pointerId);
      state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (state.pointers.size === 1) {
        const dx = event.clientX - previous.x;
        const dy = event.clientY - previous.y;
        state.targetYaw = clampYaw(state.targetYaw - dx * 0.085);
        state.targetPitch = clampPitch(state.targetPitch + dy * 0.085);
      } else if (state.pointers.size === 2) {
        const [a, b] = Array.from(state.pointers.values());
        const distance = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
        if (state.pinchStart) {
          state.targetFov = clamp(
            state.pinchFov * (state.pinchStart / distance),
            48,
            78
          );
        }
      }
    });

    const releasePointer = (event) => {
      state.pointers.delete(event.pointerId);
      if (state.pointers.size === 0) {
        state.dragging = false;
        state.pinchStart = null;
      } else if (state.pointers.size === 1) {
        state.pinchStart = null;
      }
    };

    canvas.addEventListener('pointerup', releasePointer);
    canvas.addEventListener('pointercancel', releasePointer);
    canvas.addEventListener('lostpointercapture', releasePointer);

    canvas.addEventListener(
      'wheel',
      (event) => {
        if (state.modalOpen || !state.started) return;
        event.preventDefault();
        state.targetFov = clamp(state.targetFov + event.deltaY * 0.03, 48, 78);
        hideDragHint();
      },
      { passive: false }
    );

    canvas.addEventListener('dblclick', () => {
      if (state.modalOpen || !state.started) return;
      state.targetFov = state.targetFov > 60 ? 50 : 70;
    });
  }

  function bindKeyboard() {
    window.addEventListener('keydown', (event) => {
      const openModal = $('.modal.is-open');
      if (event.key === 'Escape') {
        if (openModal) {
          closeModal(openModal);
          event.preventDefault();
        }
        return;
      }

      if (openModal) {
        if (openModal.id === 'modal-exhibit') {
          if (event.key === 'ArrowLeft') { showExhibitOffset(-1); event.preventDefault(); }
          if (event.key === 'ArrowRight') { showExhibitOffset(1); event.preventDefault(); }
        }
        return;
      }

      if (!state.started) return;

      switch (event.key) {
        case 'ArrowLeft':
          state.targetYaw = clampYaw(state.targetYaw - 4);
          event.preventDefault();
          break;
        case 'ArrowRight':
          state.targetYaw = clampYaw(state.targetYaw + 4);
          event.preventDefault();
          break;
        case 'ArrowUp':
          state.targetPitch = clampPitch(state.targetPitch + 3);
          event.preventDefault();
          break;
        case 'ArrowDown':
          state.targetPitch = clampPitch(state.targetPitch - 3);
          event.preventDefault();
          break;
        case '+':
        case '=':
          state.targetFov = clamp(state.targetFov - 4, 48, 78);
          event.preventDefault();
          break;
        case '-':
        case '_':
          state.targetFov = clamp(state.targetFov + 4, 48, 78);
          event.preventDefault();
          break;
        case 'f':
        case 'F':
          toggleFullscreen();
          event.preventDefault();
          break;
        case 'r':
        case 'R':
          toggleAutoRotate();
          event.preventDefault();
          break;
        default:
          break;
      }
    });
  }

  function zoomBy(delta) {
    state.targetFov = clamp(state.targetFov + delta, 48, 78);
  }

  function toggleAutoRotate() {
    state.autoRotate = !state.autoRotate;
    const button = $('#btn-rotate');
    button.classList.toggle('is-active', state.autoRotate);
    button.setAttribute('aria-pressed', String(state.autoRotate));
    showToast(ui(state.autoRotate ? 'autoRotateOn' : 'autoRotateOff'));
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {
        showToast(ui('fullscreenUnavailable'));
      });
    } else {
      document.exitFullscreen?.();
    }
  }

  /* ---------------------------------------------------------
     Точки интереса
     --------------------------------------------------------- */

  function directionFromYawPitch(yawDeg, pitchDeg) {
    const yaw = deg(yawDeg);
    const pitch = deg(pitchDeg);
    return new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch)
    );
  }

  function hotspotIcon(type) {
    if (type === 'video') return '#i-play';
    if (type === 'gallery') return '#i-grid';
    if (type === 'scene') return '#i-arrow-right';
    return '#i-eye';
  }

  function buildHotspots() {
    const container = $('#hotspots');
    container.innerHTML = '';
    state.hotspotEls = [];
    if (!state.scene) return;

    (state.scene.hotspots || []).forEach((hotspot) => {
      const labelText = hotspotLabel(hotspot);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `hotspot hotspot--${hotspot.type}`;
      if ((hotspot.pitch || 0) > 12) button.classList.add('hotspot--label-top');
      button.setAttribute('aria-label', labelText || ui('hotspotDefault'));
      button.title = labelText || '';

      const dot = document.createElement('span');
      dot.className = 'hotspot-dot';

      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'icon');
      svg.setAttribute('aria-hidden', 'true');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', hotspotIcon(hotspot.type));
      svg.appendChild(use);
      dot.appendChild(svg);

      const label = document.createElement('span');
      label.className = 'hotspot-label';
      label.textContent = labelText;

      button.append(dot, label);
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        onHotspotClick(hotspot);
      });

      container.appendChild(button);

      const world = directionFromYawPitch(hotspot.yaw, hotspot.pitch).multiplyScalar(100);
      state.hotspotEls.push({
        data: hotspot,
        el: button,
        world,
        dir: world.clone().normalize(),
      });
    });
  }

  function onHotspotClick(hotspot) {
    switch (hotspot.type) {
      case 'exhibit':
        openExhibit(hotspot.id);
        break;
      case 'video':
        openVideo(hotspot.id);
        break;
      case 'gallery':
        openGallery();
        break;
      case 'scene':
        setScene(hotspot.target);
        break;
      default:
        break;
    }
  }

  function updateHotspots() {
    if (!state.started || state.introVisible || state.hotspotEls.length === 0) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.getWorldDirection(tmpDir);

    let nearest = null;
    let nearestDistance = 170;
    let activeExhibit = null;

    state.hotspotEls.forEach((item) => {
      const facing = item.dir.dot(tmpDir);
      if (facing <= 0.06) {
        item.el.classList.add('is-hidden');
        return;
      }

      tmpVec.copy(item.world).project(camera);
      const x = (tmpVec.x * 0.5 + 0.5) * width;
      const y = (-tmpVec.y * 0.5 + 0.5) * height;

      if (x < -140 || x > width + 140 || y < -140 || y > height + 140) {
        item.el.classList.add('is-hidden');
        return;
      }

      item.el.classList.remove('is-hidden');
      item.el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;

      const distance = Math.hypot(x - width / 2, y - height / 2);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = item;
      }
      if (
        item.data.type === 'exhibit' &&
        distance < 260 &&
        (!activeExhibit || distance < activeExhibit.distance)
      ) {
        activeExhibit = { id: item.data.id, distance };
      }
    });

    state.hotspotEls.forEach((item) => {
      item.el.classList.toggle('is-near', item === nearest);
    });

    if (activeExhibit) updateFilmActive(activeExhibit.id);
  }

  function updateFilmActive(id) {
    if (state.activeFilmId === id) return;
    state.activeFilmId = id;
    $$('.film-card').forEach((card) => {
      card.classList.toggle('is-active', card.dataset.id === id);
    });
  }

  /* ---------------------------------------------------------
     Сцены
     --------------------------------------------------------- */

  async function setScene(id, options = {}) {
    const sceneData = state.scenes.find((item) => item.id === id);
    if (!sceneData) return;
    if (state.scene?.id === id && !options.force) return;

    state.transitioning = true;
    const fade = $('.scene-fade');

    if (!options.instant) {
      fade.classList.add('is-visible');
      await wait(360);
    }

    let texture = textureCache.get(sceneData.panorama);
    if (!texture) {
      try {
        texture = await loadTextureWithRetry(sceneData.panorama);
        textureCache.set(sceneData.panorama, texture);
      } catch (error) {
        console.error('Не удалось загрузить панораму', error);
        texture = placeholderTexture;
        showToast(ui('panoramaError'));
      }
    }

    state.scene = sceneData;
    state.yaw = sceneData.initialYaw ?? 0;
    state.pitch = clampPitch(sceneData.initialPitch ?? 0);
    state.targetYaw = state.yaw;
    state.targetPitch = state.pitch;

    applyTexture(texture);
    updateSceneUI(sceneData);
    buildHotspots();

    if (location.hash !== `#${sceneData.id}`) {
      history.replaceState(null, '', `#${sceneData.id}`);
    }

    if (!options.instant) {
      await wait(100);
      fade.classList.remove('is-visible');
    }

    state.transitioning = false;
  }

  function updateSceneUI(sceneData) {
    const scene = trScene(sceneData);
    const museum = trMuseum();
    $('#scene-name').textContent = scene.name || ui('sceneFallback');
    document.title = `${scene.name || ui('sceneFallback')} — ${museum.title}`;
    $('#intro-bg').style.backgroundImage =
      `url("${sceneData.thumb || sceneData.panorama}")`;
  }

  /* ---------------------------------------------------------
     Интерфейс: заставка, лента, галерея, видео
     --------------------------------------------------------- */

  function populateUI() {
    const museum = trMuseum();
    const exhibitsCount = state.exhibits.length;
    const videosCount = state.videos.length;
    const scenesCount = state.scenes.length;

    $('#museum-title').textContent = museum.title;
    $('#museum-subtitle').textContent = museum.subtitle;
    $('#loader-title').textContent = museum.title;
    $('#intro-title').textContent = museum.introTitle;
    $('#intro-text').textContent = museum.introText;
    $('#intro-credits').textContent = museum.credits;

    const meta = $('#intro-meta');
    meta.innerHTML = '';
    const parts = [
      `${exhibitsCount} ${plural(exhibitsCount, pluralForms('exhibits', ['экспонат', 'экспоната', 'экспонатов']))}`,
      `${videosCount} ${plural(videosCount, pluralForms('videos', ['видео', 'видео', 'видео']))}`,
      `${scenesCount} ${plural(scenesCount, pluralForms('halls', ['зал', 'зала', 'залов']))}`,
    ];
    parts.forEach((text) => {
      const span = document.createElement('span');
      span.textContent = text;
      meta.appendChild(span);
    });
  }

  function plural(number, forms) {
    const mod10 = number % 10;
    const mod100 = number % 100;
    if (mod10 === 1 && mod100 !== 11) return forms[0];
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1];
    return forms[2];
  }

  function buildFilmstrip() {
    const strip = $('#filmstrip');
    strip.innerHTML = '';
    state.exhibits.forEach((raw) => {
      const exhibit = trExhibit(raw);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'film-card';
      card.dataset.id = exhibit.id;
      card.setAttribute('role', 'listitem');
      card.setAttribute('aria-label', ui('openExhibitAria', { title: exhibit.title }));

      const thumb = document.createElement('span');
      thumb.className = 'film-thumb';
      const img = document.createElement('img');
      img.src = exhibit.image;
      img.alt = '';
      img.loading = 'lazy';
      thumb.appendChild(img);

      const name = document.createElement('span');
      name.className = 'film-name';
      name.textContent = exhibit.title;

      card.append(thumb, name);
      card.addEventListener('click', () => openExhibit(exhibit.id));
      strip.appendChild(card);
    });
  }

  function buildGallery() {
    const grid = $('#gallery-grid');
    grid.innerHTML = '';
    state.exhibits.forEach((raw) => {
      const exhibit = trExhibit(raw);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'gallery-card';
      card.setAttribute('aria-label', ui('openExhibitAria', { title: exhibit.title }));

      const img = document.createElement('img');
      img.src = exhibit.image;
      img.alt = exhibit.title;
      img.loading = 'lazy';

      const body = document.createElement('span');
      body.className = 'gallery-card-body';

      const category = document.createElement('span');
      category.className = 'gallery-card-cat';
      category.textContent = exhibit.category || '';

      const title = document.createElement('h3');
      title.textContent = exhibit.title;

      body.append(category, title);

      if (exhibit.short) {
        const desc = document.createElement('span');
        desc.className = 'gallery-card-desc';
        desc.textContent = exhibit.short;
        body.appendChild(desc);
      }

      card.append(img, body);
      card.addEventListener('click', () => {
        closeModal($('#modal-gallery'));
        openExhibit(exhibit.id);
      });
      grid.appendChild(card);
    });
  }

  function buildVideoList() {
    const list = $('#video-list');
    list.innerHTML = '';
    state.videos.forEach((raw) => {
      const video = trVideo(raw);
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'video-item';
      item.dataset.id = video.id;

      const img = document.createElement('img');
      img.src = video.poster;
      img.alt = '';
      img.loading = 'lazy';

      const body = document.createElement('span');
      body.className = 'video-item-body';
      const title = document.createElement('strong');
      title.textContent = video.title;
      const duration = document.createElement('span');
      duration.textContent = video.duration || ui('fallbackVideo');
      body.append(title, duration);

      item.append(img, body);
      item.addEventListener('click', () => playVideo(video.id));
      list.appendChild(item);
    });
  }

  /* ---------------------------------------------------------
     Экспонаты
     --------------------------------------------------------- */

  function openExhibit(id, options = {}) {
    const index = state.exhibits.findIndex((item) => item.id === id);
    if (index < 0) return;

    state.currentExhibit = index;
    renderExhibit(index);

    const hotspot = state.scene?.hotspots?.find(
      (item) => item.type === 'exhibit' && item.id === id
    );
    if (hotspot) {
      state.targetYaw = nearestYaw(hotspot.yaw, state.yaw);
      state.targetPitch = clampPitch(hotspot.pitch);
    }

    updateFilmActive(id);

    if (!options.keepOpen) {
      openModal($('#modal-exhibit'));
    }
    preloadAdjacentExhibits(index);
  }

  function renderExhibit(index) {
    const exhibit = trExhibit(state.exhibits[index]);
    if (!exhibit) return;

    const image = $('#exhibit-image');
    image.style.opacity = '0';
    image.src = exhibit.image;
    image.alt = exhibit.title;
    image.onload = () => {
      image.style.opacity = '1';
    };

    $('#exhibit-category').textContent = exhibit.category || '';
    $('#exhibit-counter').textContent = ui('exhibitCounter', {
      n: index + 1,
      total: state.exhibits.length,
    });
    $('#exhibit-title').textContent = exhibit.title;
    const lead = $('#exhibit-lead');
    if (lead) {
      lead.textContent = exhibit.short || '';
      lead.hidden = !exhibit.short;
    }
    $('#exhibit-text').textContent = exhibit.text;
    state.currentExhibit = index;
  }

  function showExhibitOffset(offset) {
    if (state.exhibits.length === 0) return;
    const next =
      (state.currentExhibit + offset + state.exhibits.length) % state.exhibits.length;
    renderExhibit(next);
    updateFilmActive(state.exhibits[next].id);
    preloadAdjacentExhibits(next);
  }

  function preloadAdjacentExhibits(index) {
    const total = state.exhibits.length;
    if (total < 2) return;
    [-1, 1].forEach((offset) => {
      const exhibit = state.exhibits[(index + offset + total) % total];
      if (exhibit) {
        const img = new Image();
        img.src = exhibit.image;
      }
    });
  }

  /* ---------------------------------------------------------
     Галерея
     --------------------------------------------------------- */

  function openGallery() {
    openModal($('#modal-gallery'));
  }

  /* ---------------------------------------------------------
     Видео
     --------------------------------------------------------- */

  function openVideo(id) {
    openModal($('#modal-video'));
    playVideo(id);
  }

  function playVideo(id) {
    const raw = state.videos.find((item) => item.id === id);
    if (!raw) return;

    const player = $('#video-player');
    state.currentVideo = id;

    if (player.dataset.id !== id) {
      player.dataset.id = id;
      player.poster = raw.poster;
      player.src = raw.src;
      player.load();
    }

    updateVideoTexts(id);

    const playPromise = player.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        /* автозапуск может быть заблокирован — пользователь нажмёт play */
      });
    }
  }

  function updateVideoTexts(id) {
    const raw = state.videos.find((item) => item.id === id);
    if (!raw) return;
    const video = trVideo(raw);

    $('#video-title').textContent = video.title;
    $('#video-caption').textContent = video.text || '';

    $$('.video-item').forEach((item) => {
      item.classList.toggle('is-active', item.dataset.id === id);
    });
  }

  /* ---------------------------------------------------------
     Модальные окна
     --------------------------------------------------------- */

  function openModal(modal) {
    if (!modal) return;
    if (!state.modalOpen) {
      state.modalReturnFocus = document.activeElement;
    }
    state.modalOpen = true;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');

    const closeButton = modal.querySelector('.modal-close');
    if (closeButton) {
      setTimeout(() => closeButton.focus({ preventScroll: true }), 60);
    }
  }

  function closeModal(modal) {
    if (!modal || !modal.classList.contains('is-open')) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');

    if (modal.id === 'modal-video') {
      const player = $('#video-player');
      player.pause();
    }

    if (!$('.modal.is-open')) {
      state.modalOpen = false;
      const target = state.modalReturnFocus;
      if (target && typeof target.focus === 'function') {
        setTimeout(() => target.focus({ preventScroll: true }), 30);
      }
    }
  }

  function bindModalEvents() {
    $$('.modal').forEach((modal) => {
      $$('[data-close]', modal).forEach((element) => {
        element.addEventListener('click', () => closeModal(modal));
      });
    });
  }

  /* ---------------------------------------------------------
     Локализация (русский / белорусский)
     --------------------------------------------------------- */

  const LANG_STORAGE_KEY = 'museum-lang';
  const BASE_LANG = 'ru';

  const FALLBACK_UI = {
    openExhibitAria: 'Открыть экспонат: {title}',
    exhibitCounter: 'Экспонат {n} из {total}',
    fallbackVideo: 'видео',
    hotspotDefault: 'Точка интереса',
    sceneFallback: 'Зал музея',
    museumFallback: 'Виртуальный музей',
    subtitleFallback: 'Виртуальная экскурсия',
    welcomeFallback: 'Добро пожаловать',
    loadError: 'Не удалось загрузить данные музея. Запустите start.bat или откройте сайт через локальный сервер.',
    panoramaError: 'Панорама не загрузилась — проверьте файл',
    panoramaPlaceholder: 'Панорама не загрузилась — показываем заглушку',
    autoRotateOn: 'Автоповорот включён',
    autoRotateOff: 'Автоповорот выключен',
    fullscreenUnavailable: 'Полноэкранный режим недоступен',
    centerView: 'Вид на центральную часть зала',
    enterHint: 'Нажимайте на светящиеся точки, чтобы открыть экспонаты',
    placeholderTitle: 'Панорама не найдена',
    placeholderHint: 'Положите файл в media/panoramas и обновите страницу',
  };

  const staticDefaults = new WeakMap();

  function packFor(lang) {
    return state.i18n && state.i18n[lang] ? state.i18n[lang] : null;
  }

  function packChain() {
    const chain = [];
    const current = packFor(state.lang);
    const base = packFor(BASE_LANG);
    if (current) chain.push(current);
    if (base && base !== current) chain.push(base);
    return chain;
  }

  function ui(key, vars) {
    let text = null;
    packChain().some((pack) => {
      const value = pack.ui && pack.ui[key];
      if (typeof value === 'string') {
        text = value;
        return true;
      }
      return false;
    });
    if (text == null && typeof FALLBACK_UI[key] === 'string') text = FALLBACK_UI[key];
    if (text == null) return '';
    if (vars) {
      Object.keys(vars).forEach((name) => {
        text = text.split(`{${name}}`).join(String(vars[name]));
      });
    }
    return text;
  }

  function packEntry(section, id) {
    let found = null;
    packChain().some((pack) => {
      const entry = pack[section] && pack[section][id];
      if (entry) {
        found = entry;
        return true;
      }
      return false;
    });
    return found;
  }

  function currentMeta() {
    const chain = packChain();
    let meta = {};
    for (let i = chain.length - 1; i >= 0; i -= 1) {
      if (chain[i].meta) meta = Object.assign(meta, chain[i].meta);
    }
    return meta;
  }

  function trMuseum() {
    const base = state.config?.museum || {};
    const tr = packFor(state.lang)?.museum || {};
    const trRu = packFor(BASE_LANG)?.museum || {};
    const pick = (key) => {
      if (typeof tr[key] === 'string' && tr[key]) return tr[key];
      if (typeof trRu[key] === 'string' && trRu[key]) return trRu[key];
      return '';
    };
    return {
      title: pick('title') || base.title || ui('museumFallback'),
      subtitle: pick('subtitle') || base.subtitle || ui('subtitleFallback'),
      introTitle: pick('introTitle') || base.introTitle || pick('title') || base.title || ui('welcomeFallback'),
      introText: pick('introText') || base.introText || '',
      credits: pick('credits') || base.credits || '',
      footerNote: pick('footerNote') || '',
    };
  }

  function trScene(scene) {
    if (!scene) return scene;
    const tr = packEntry('scenes', scene.id) || {};
    return Object.assign({}, scene, {
      name: tr.name || scene.name,
      short: tr.short || scene.short,
    });
  }

  function hotspotLabel(hotspot) {
    if (hotspot.id && state.scene) {
      let label = null;
      packChain().some((pack) => {
        const scene = pack.scenes && pack.scenes[state.scene.id];
        const value = scene && scene.hotspots && scene.hotspots[hotspot.id];
        if (typeof value === 'string' && value) {
          label = value;
          return true;
        }
        return false;
      });
      if (label) return label;
    }
    return hotspot.label || '';
  }

  function trExhibit(exhibit) {
    if (!exhibit) return exhibit;
    const tr = packEntry('exhibits', exhibit.id) || {};
    return Object.assign({}, exhibit, {
      title: tr.title || exhibit.title,
      category: tr.category || exhibit.category,
      short: tr.short || exhibit.short || '',
      text: tr.text || exhibit.text || '',
    });
  }

  function trVideo(video) {
    if (!video) return video;
    const tr = packEntry('videos', video.id) || {};
    return Object.assign({}, video, {
      title: tr.title || video.title,
      text: tr.text || video.text || '',
      duration: tr.duration || video.duration || '',
    });
  }

  function pluralForms(key, fallback) {
    let forms = null;
    packChain().some((pack) => {
      const value = pack.plural && pack.plural[key];
      if (Array.isArray(value) && value.length === 3) {
        forms = value;
        return true;
      }
      return false;
    });
    return forms || fallback;
  }

  function syncLangButtons() {
    $$('.lang-btn').forEach((button) => {
      const active = button.dataset.lang === state.lang;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function detectLanguage() {
    const available = ((state.i18n && state.i18n.languages) || []).map((item) => item.code);
    if (available.length === 0) return BASE_LANG;

    let saved = null;
    try {
      saved = localStorage.getItem(LANG_STORAGE_KEY);
    } catch (error) {
      saved = null;
    }
    if (saved && available.includes(saved)) return saved;

    const fromQuery = new URLSearchParams(location.search).get('lang');
    if (fromQuery && available.includes(fromQuery)) return fromQuery;

    const nav = String(navigator.language || '').toLowerCase();
    if (nav.startsWith('be') && available.includes('be')) return 'be';

    const fallback = (state.i18n && state.i18n.default) || BASE_LANG;
    return available.includes(fallback) ? fallback : available[0];
  }

  function applyStaticTranslations() {
    document.documentElement.lang = state.lang;

    $$('[data-i18n]').forEach((element) => {
      if (!staticDefaults.has(element)) staticDefaults.set(element, element.textContent);
      let text = null;
      packChain().some((pack) => {
        const value = pack.ui && pack.ui[element.dataset.i18n];
        if (typeof value === 'string') {
          text = value;
          return true;
        }
        return false;
      });
      element.textContent = text != null ? text : staticDefaults.get(element);
    });

    $$('[data-i18n-aria]').forEach((element) => {
      if (!staticDefaults.has(element)) {
        staticDefaults.set(element, element.getAttribute('aria-label') || '');
      }
      let text = null;
      packChain().some((pack) => {
        const value = pack.ui && pack.ui[element.dataset.i18nAria];
        if (typeof value === 'string') {
          text = value;
          return true;
        }
        return false;
      });
      element.setAttribute('aria-label', text != null ? text : staticDefaults.get(element));
    });

    const meta = currentMeta();
    const description = $('meta[name="description"]');
    if (description && meta.description) description.setAttribute('content', meta.description);
    if (state.scene) {
      updateSceneUI(state.scene);
    } else if (meta.title) {
      document.title = meta.title;
    }
  }

  function setLanguage(code, options = {}) {
    const available = ((state.i18n && state.i18n.languages) || []).map((item) => item.code);
    const next = available.includes(code) ? code : BASE_LANG;
    state.lang = next;
    if (!options.silent) {
      try {
        localStorage.setItem(LANG_STORAGE_KEY, next);
      } catch (error) {
        /* localStorage может быть недоступен */
      }
    }
    syncLangButtons();
    if (!state.config) return;

    applyStaticTranslations();
    populateUI();

    if (state.scene) {
      updateSceneUI(state.scene);
      buildHotspots();
    }
    buildFilmstrip();
    buildGallery();
    buildVideoList();
    state.activeFilmId = null;

    if ($('#modal-exhibit').classList.contains('is-open')) {
      renderExhibit(state.currentExhibit);
    }
    if (state.currentVideo) {
      updateVideoTexts(state.currentVideo);
    }
  }

  function bindLangSwitches() {
    $$('.lang-btn').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.dataset.lang === state.lang) return;
        setLanguage(button.dataset.lang);
      });
    });
  }

  /* ---------------------------------------------------------
     Загрузка
     --------------------------------------------------------- */

  function setProgress(value) {
    const bar = $('#loader-progress');
    if (bar) bar.style.width = `${clamp(value, 0, 100)}%`;
  }

  function startFakeProgress() {
    let value = 8;
    setProgress(value);
    const timer = setInterval(() => {
      value = Math.min(88, value + Math.max(1, (88 - value) * 0.07));
      setProgress(value);
    }, 180);
    return timer;
  }

  function showLoadError(error) {
    console.error(error);
    const status = $('#loader-status');
    status.textContent = ui('loadError');
    status.style.maxWidth = '440px';
    status.style.textAlign = 'center';
    status.style.lineHeight = '1.6';
    status.style.textTransform = 'none';
    status.style.letterSpacing = '0';

    const bar = $('#loader-progress');
    bar.style.width = '100%';
    bar.style.background = '#8a4a3a';
  }

  function fetchJson(url) {
    return fetch(url, { cache: 'no-store' }).then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status} (${url})`);
      return response.json();
    });
  }

  async function init() {
    bindModalEvents();

    const progressTimer = startFakeProgress();

    const [configResult, i18nResult] = await Promise.allSettled([
      fetchJson('data/scenes.json'),
      fetchJson('data/i18n.json'),
    ]);

    if (i18nResult.status === 'fulfilled' && i18nResult.value) {
      state.i18n = i18nResult.value;
    } else {
      console.warn('i18n.json не загружен — используются русские тексты из scenes.json', i18nResult.reason);
    }

    state.lang = detectLanguage();
    syncLangButtons();
    applyStaticTranslations();

    if (configResult.status !== 'fulfilled') {
      clearInterval(progressTimer);
      showLoadError(configResult.reason);
      return;
    }

    const config = configResult.value;

    initThree();

    state.config = config;
    state.scenes = config.scenes || [];
    state.exhibits = config.exhibits || [];
    state.videos = config.videos || [];

    if (state.scenes.length === 0) {
      clearInterval(progressTimer);
      showLoadError(new Error('В scenes.json нет ни одной сцены'));
      return;
    }

    populateUI();
    buildFilmstrip();
    buildGallery();
    buildVideoList();

    const hashId = location.hash.replace('#', '');
    const startScene =
      state.scenes.find((item) => item.id === hashId) ||
      state.scenes.find((item) => item.id === config.museum?.startScene) ||
      state.scenes[0];

    let texture;
    try {
      texture = await loadTextureWithRetry(startScene.panorama);
      textureCache.set(startScene.panorama, texture);
    } catch (error) {
      console.error('Панорама не загрузилась', error);
      textureCache.set(startScene.panorama, placeholderTexture);
      showToast(ui('panoramaPlaceholder'));
    }

    await setScene(startScene.id, { instant: true });

    clearInterval(progressTimer);
    setProgress(100);

    await wait(420);
    $('#loader').classList.add('is-done');

    if (new URLSearchParams(location.search).has('nointro')) {
      enterMuseum();
    }

    // Фоновая подгрузка фотографий экспонатов
    setTimeout(() => {
      state.exhibits.forEach((exhibit) => {
        const img = new Image();
        img.src = exhibit.image;
      });
    }, 800);

    requestAnimationFrame(animate);
    initEditMode();
  }

  /* ---------------------------------------------------------
     Рендер-цикл
     --------------------------------------------------------- */

  function animate(now) {
    requestAnimationFrame(animate);

    const dt = Math.min((now - state.lastFrame) / 1000, 0.05);
    state.lastFrame = now;

    if (
      state.started &&
      state.autoRotate &&
      !state.dragging &&
      !state.modalOpen
    ) {
      state.targetYaw = normalizeYaw(state.targetYaw + 2.1 * dt);
    }

    updateCamera(dt);
    updateHotspots();
    renderer.render(scene3d, camera);
  }

  /* ---------------------------------------------------------
     Заставка и кнопки
     --------------------------------------------------------- */

  function bindUI() {
    bindLangSwitches();
    $('#btn-enter').addEventListener('click', enterMuseum);
    $('#btn-gallery').addEventListener('click', openGallery);
    $('#btn-dock-all').addEventListener('click', openGallery);
    $('#btn-video').addEventListener('click', () => {
      const first = state.videos[0];
      if (first) openVideo(first.id);
    });
    $('#btn-help').addEventListener('click', () => openModal($('#modal-help')));
    $('#btn-fullscreen').addEventListener('click', toggleFullscreen);
    $('#btn-zoom-in').addEventListener('click', () => zoomBy(-5));
    $('#btn-zoom-out').addEventListener('click', () => zoomBy(5));
    $('#btn-rotate').addEventListener('click', toggleAutoRotate);
    $('#exhibit-prev').addEventListener('click', () => showExhibitOffset(-1));
    $('#exhibit-next').addEventListener('click', () => showExhibitOffset(1));
    $('#brand').addEventListener('click', (event) => {
      event.preventDefault();
      state.targetYaw = nearestYaw(25, state.yaw);
      state.targetPitch = 0;
      state.targetFov = 70;
      showToast(ui('centerView'));
    });

    window.addEventListener('hashchange', () => {
      const id = location.hash.replace('#', '');
      if (id && id !== state.scene?.id) setScene(id);
    });
  }

  function enterMuseum() {
    if (state.started) return;
    state.started = true;
    state.introVisible = false;
    state.autoRotate = Boolean(state.config?.museum?.autoRotate);
    state.autoDir = 1;

    const rotateButton = $('#btn-rotate');
    rotateButton.classList.toggle('is-active', state.autoRotate);
    rotateButton.setAttribute('aria-pressed', String(state.autoRotate));

    state.fov = 82;
    state.targetFov = 70;

    $('#intro').classList.add('is-hidden');
    setTimeout(() => {
      $('#intro').style.display = 'none';
    }, 950);

    hideDragHint(9000);
    showToast(ui('enterHint'));
  }

  let dragHintTimer = null;
  function hideDragHint(delay = 0) {
    clearTimeout(dragHintTimer);
    if (delay > 0) {
      dragHintTimer = setTimeout(() => {
        $('#drag-hint').classList.add('is-hidden');
      }, delay);
    } else {
      $('#drag-hint').classList.add('is-hidden');
    }
  }

  let toastTimer = null;
  function showToast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 3200);
  }

  /* ---------------------------------------------------------
     Режим настройки точек (?edit=1)
     --------------------------------------------------------- */

  function initEditMode() {
    const params = new URLSearchParams(location.search);
    if (!params.has('edit')) return;

    const hud = document.createElement('div');
    hud.className = 'edit-hud';
    hud.innerHTML = `
      <div class="edit-hud-head">Режим настройки</div>
      <div class="edit-row"><span>scene</span><b data-edit="scene"></b></div>
      <div class="edit-row"><span>yaw</span><b data-edit="yaw"></b></div>
      <div class="edit-row"><span>pitch</span><b data-edit="pitch"></b></div>
      <div class="edit-row"><span>fov</span><b data-edit="fov"></b></div>
      <button type="button" class="edit-copy" id="edit-copy">Скопировать точку</button>
      <div class="edit-hint">Наведите вид на экспонат и скопируйте JSON для scenes.json</div>
    `;
    document.body.appendChild(hud);

    const fields = {
      scene: hud.querySelector('[data-edit="scene"]'),
      yaw: hud.querySelector('[data-edit="yaw"]'),
      pitch: hud.querySelector('[data-edit="pitch"]'),
      fov: hud.querySelector('[data-edit="fov"]'),
    };

    setInterval(() => {
      fields.scene.textContent = state.scene?.id || '—';
      fields.yaw.textContent = state.yaw.toFixed(1);
      fields.pitch.textContent = state.pitch.toFixed(1);
      fields.fov.textContent = state.fov.toFixed(0);
    }, 120);

    hud.querySelector('#edit-copy').addEventListener('click', async () => {
      const snippet = {
        type: 'exhibit',
        id: 'new-exhibit',
        yaw: Number(state.yaw.toFixed(1)),
        pitch: Number(state.pitch.toFixed(1)),
        label: 'Новый экспонат',
      };
      const text = JSON.stringify(snippet, null, 2);
      try {
        await navigator.clipboard.writeText(text);
        showToast('JSON скопирован в буфер обмена');
      } catch (error) {
        const area = document.createElement('textarea');
        area.value = text;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        try {
          document.execCommand('copy');
          showToast('JSON скопирован');
        } catch (e) {
          showToast('Не удалось скопировать');
        }
        area.remove();
      }
    });
  }

  /* ---------------------------------------------------------
     Старт
     --------------------------------------------------------- */

  bindUI();
  init();
})();
