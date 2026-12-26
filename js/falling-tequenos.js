/**
 * TequeClub · Fondo Animado del Hero ("Lluvia de Tequeños")
 * Motor 2D liviano en Canvas con física suave, planos de profundidad,
 * reacción interactiva al cursor y soporte de prefers-reduced-motion.
 */
(function initFallingTequenos() {
  const canvas = document.getElementById('tequeHeroCanvas');
  const hero = document.getElementById('inicio');
  if (!canvas || !hero) return;

  const ctx = canvas.getContext('2d');
  const burstBtn = document.getElementById('burstTequenosBtn');
  const toggleBtn = document.getElementById('toggleRainBtn');
  const toggleLabel = document.getElementById('toggleRainLabel');

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const spriteSources = ['images/tequeno-sprite-1.png', 'images/tequeno-sprite-2.png'];

  const sprites = [];
  let loadedCount = 0;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let items = [];
  let crumbs = [];
  let rafId = null;
  let isPaused = prefersReducedMotion;
  let isHeroVisible = true;
  let lastTime = 0;

  const pointer = {
    x: -9999,
    y: -9999,
    active: false
  };

  function resize() {
    const rect = hero.getBoundingClientRect();
    width = Math.max(320, rect.width);
    height = Math.max(460, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    syncParticleCount();
  }

  function randomBetween(min, max) {
    return min + Math.random() * (max - min);
  }

  function createTequeno(startRandomY = false, burstMode = false) {
    const depthRoll = Math.random();
    const layer = depthRoll < 0.42 ? 0 : depthRoll < 0.8 ? 1 : 2;

    const baseSize =
      layer === 0 ? randomBetween(42, 58) : layer === 1 ? randomBetween(62, 86) : randomBetween(88, 114);

    const mobileScale = width < 768 ? 0.72 : 1;
    const size = baseSize * mobileScale;

    let x = Math.random() * width;
    if (!burstMode && width > 960 && layer === 2 && Math.random() < 0.68) {
      x =
        Math.random() < 0.5
          ? randomBetween(10, width * 0.22)
          : randomBetween(width * 0.76, width - 20);
    }

    const y = startRandomY
      ? randomBetween(-size, height + size)
      : burstMode
        ? randomBetween(-size * 2.5, -size * 0.4)
        : randomBetween(-height * 0.35, -size);

    const speedY =
      layer === 0 ? randomBetween(24, 42) : layer === 1 ? randomBetween(44, 68) : randomBetween(66, 94);

    return {
      x,
      y,
      vx: burstMode ? randomBetween(-38, 38) : randomBetween(-8, 8),
      vy: burstMode ? speedY * 1.45 : speedY,
      baseVy: speedY,
      size,
      layer,
      alpha:
        layer === 0
          ? randomBetween(0.28, 0.44)
          : layer === 1
            ? randomBetween(0.58, 0.78)
            : randomBetween(0.84, 0.96),
      angle: randomBetween(0, Math.PI * 2),
      spin: randomBetween(-0.65, 0.65) * (layer === 2 ? 1.15 : 0.85),
      swayAmp: randomBetween(10, 26),
      swaySpeed: randomBetween(0.6, 1.35),
      swayPhase: randomBetween(0, Math.PI * 2),
      spriteIndex: Math.floor(Math.random() * spriteSources.length),
      isBurst: burstMode
    };
  }

  function createCrumb(startRandomY = true) {
    return {
      x: Math.random() * width,
      y: startRandomY ? Math.random() * height : height + 10,
      r: randomBetween(1.6, 4.2),
      vy: randomBetween(-18, -36),
      vx: randomBetween(-8, 8),
      alpha: randomBetween(0.16, 0.42),
      color: Math.random() < 0.5 ? '#E5A029' : '#C8431B'
    };
  }

  function syncParticleCount() {
    const targetItems = width < 640 ? 11 : width < 1024 ? 17 : 23;
    const targetCrumbs = width < 640 ? 14 : 26;

    if (items.length === 0) {
      for (let i = 0; i < targetItems; i++) {
        items.push(createTequeno(true, false));
      }
      items.sort((a, b) => a.layer - b.layer);
    } else if (items.length < targetItems) {
      while (items.length < targetItems) {
        items.push(createTequeno(true, false));
      }
      items.sort((a, b) => a.layer - b.layer);
    }

    if (crumbs.length === 0) {
      for (let i = 0; i < targetCrumbs; i++) {
        crumbs.push(createCrumb(true));
      }
    }
  }

  function spawnBurst(count = 10) {
    if (isPaused) {
      setPaused(false);
    }
    for (let i = 0; i < count; i++) {
      items.push(createTequeno(false, true));
    }
    if (items.length > 52) {
      items.splice(0, items.length - 52);
    }
    items.sort((a, b) => a.layer - b.layer);
  }

  function setPaused(paused) {
    isPaused = paused;
    if (toggleBtn && toggleLabel) {
      toggleBtn.setAttribute('aria-pressed', String(paused));
      toggleLabel.textContent = paused ? 'Reanudar fondo' : 'Pausar fondo';
    }
    if (!paused && isHeroVisible && !rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  }

  function update(dt, nowSec) {
    for (let i = 0; i < crumbs.length; i++) {
      const c = crumbs[i];
      c.y += c.vy * dt;
      c.x += (c.vx + Math.sin(nowSec + i) * 6) * dt;
      if (c.y < -12) {
        c.y = height + 10;
        c.x = Math.random() * width;
      }
    }

    for (let i = items.length - 1; i >= 0; i--) {
      const p = items[i];
      p.vy += (p.baseVy - p.vy) * Math.min(1, dt * 1.8);
      p.vx *= Math.pow(0.92, dt * 60);

      if (pointer.active) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const distSq = dx * dx + dy * dy;
        const radius = 145;
        if (distSq < radius * radius && distSq > 1) {
          const dist = Math.sqrt(distSq);
          const force = (1 - dist / radius) * 260 * dt;
          p.vx += (dx / dist) * force;
          p.vy += (dy / dist) * force * 0.65;
          p.spin += dx > 0 ? 0.04 : -0.04;
        }
      }

      const sway = Math.cos(nowSec * p.swaySpeed + p.swayPhase) * p.swayAmp * dt;
      p.x += p.vx * dt + sway;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      p.spin *= Math.pow(0.992, dt * 60);

      if (p.x < -p.size) p.x = width + p.size * 0.5;
      if (p.x > width + p.size) p.x = -p.size * 0.5;

      if (p.y > height + p.size * 1.2) {
        if (p.isBurst && items.length > 23) {
          items.splice(i, 1);
        } else {
          const fresh = createTequeno(false, false);
          fresh.layer = p.layer;
          fresh.isBurst = false;
          items[i] = fresh;
        }
      }
    }
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < crumbs.length; i++) {
      const c = crumbs[i];
      ctx.save();
      ctx.globalAlpha = c.alpha;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      const img = sprites[p.spriteIndex];
      if (!img || !img.complete) continue;

      const aspect = img.naturalHeight / (img.naturalWidth || 1);
      const drawW = p.size;
      const drawH = p.size * aspect;

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);

      if (p.layer === 2) {
        ctx.shadowColor = 'rgba(90, 28, 10, 0.16)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 8;
      }

      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }
  }

  function loop(timestamp) {
    if (isPaused || !isHeroVisible) {
      rafId = null;
      return;
    }

    const dt = Math.min(0.05, (timestamp - lastTime) / 1000 || 0.016);
    lastTime = timestamp;

    update(dt, timestamp / 1000);
    draw();

    rafId = requestAnimationFrame(loop);
  }

  hero.addEventListener(
    'pointermove',
    (e) => {
      const rect = hero.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
    },
    { passive: true }
  );

  hero.addEventListener('pointerleave', () => {
    pointer.active = false;
  });

  if (burstBtn) {
    burstBtn.addEventListener('click', () => {
      spawnBurst(12);
      burstBtn.classList.add('is-popping');
      setTimeout(() => burstBtn.classList.remove('is-popping'), 220);
    });
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      setPaused(!isPaused);
    });
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        isHeroVisible = entries[0].isIntersecting;
        if (isHeroVisible && !isPaused && !rafId) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(loop);
        }
      },
      { threshold: 0.02 }
    );
    observer.observe(hero);
  }

  window.addEventListener('resize', resize);

  spriteSources.forEach((src, idx) => {
    const img = new Image();
    img.src = src;
    img.onload = () => {
      sprites[idx] = img;
      loadedCount++;
      if (loadedCount === spriteSources.length) {
        resize();
        draw();
        setPaused(prefersReducedMotion);
        if (!prefersReducedMotion) {
          lastTime = performance.now();
          rafId = requestAnimationFrame(loop);
        }
      }
    };
  });
})();
