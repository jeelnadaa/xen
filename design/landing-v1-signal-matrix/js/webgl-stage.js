/**
 * Xen — Hero WebGL2 Optical Flow & Shader Stage (M-02)
 * Conditional rAF loop (sleeps when paused, offscreen, hidden, or reduced motion),
 * safe WebGL2 -> fresh 2D canvas fallback, ResizeObserver sizing, context-loss safe.
 */

export function initWebGLStage() {
  let canvas = document.getElementById('hero-webgl');
  if (!canvas) return;

  const splitSlider = document.getElementById('stage-split-slider');
  const splitValueEl = document.getElementById('stage-split-value');
  const pauseBtn = document.getElementById('stage-pause-btn');
  const modeButtons = document.querySelectorAll('[data-stage-mode]');
  const hudEl = document.getElementById('stage-fps-hud');

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let split = 0.54;
  let mode = 'rife'; // 'rife' | 'upscale' | 'vectors'
  let userPaused = reducedMotionQuery.matches;
  let offscreen = false;
  let pointerX = 0.5;
  let pointerY = 0.5;
  let pointerVel = 0.0;
  let time = 0;
  let rafId = null;
  let lastTs = performance.now();

  let cssW = canvas.clientWidth || 640;
  let cssH = canvas.clientHeight || 400;

  const img = new Image();
  img.src = 'assets/afterlight.jpg';
  let imageReady = false;
  img.onload = () => {
    imageReady = true;
    uploadTextureIfNeeded();
    drawFrame(0);
  };

  let gl = null;
  let program = null;
  let tex = null;
  let texUploaded = false;
  let uniforms = {};
  let hasWebGL = false;
  let ctx2d = null;

  function compileShader(glCtx, type, src) {
    const sh = glCtx.createShader(type);
    glCtx.shaderSource(sh, src);
    glCtx.compileShader(sh);
    if (!glCtx.getShaderParameter(sh, glCtx.COMPILE_STATUS)) {
      glCtx.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function setupWebGL(targetCanvas) {
    const glCtx = targetCanvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' });
    if (!glCtx) return false;
    const vsSrc = `#version 300 es
      in vec2 aPos;
      out vec2 vUv;
      void main() {
        vUv = aPos * 0.5 + 0.5;
        vUv.y = 1.0 - vUv.y;
        gl_Position = vec4(aPos, 0.0, 1.0);
      }`;
    const fsSrc = `#version 300 es
      precision highp float;
      in vec2 vUv;
      uniform sampler2D uTex;
      uniform float uHasTex;
      uniform float uTime;
      uniform float uSplit;
      uniform float uMode;
      uniform vec2 uPointer;
      uniform float uVel;
      uniform vec2 uRes;
      out vec4 outColor;

      void main() {
        vec2 uv = vUv;
        float wave = sin(uv.y * 12.0 + uTime * 2.2) * 0.002 * (0.25 + uVel);
        vec2 sampleUv = uv + (uv.x > uSplit ? vec2(wave, 0.0) : vec2(0.0));

        vec3 base;
        if (uHasTex > 0.5) {
          base = texture(uTex, clamp(sampleUv, 0.0, 1.0)).rgb;
        } else {
          float g = 0.14 + 0.12 * sin(uv.x * 6.0 + uTime) * cos(uv.y * 5.0 - uTime * 0.7);
          base = vec3(g * 0.4, g * 0.85, g * 0.75);
        }

        if (uv.x < uSplit) {
          base = mix(base, vec3(dot(base, vec3(0.299, 0.587, 0.114))), 0.18);
          float scan = 0.94 + 0.06 * sin(uv.y * uRes.y * 0.65);
          base *= scan;
        } else {
          vec2 px = 1.0 / max(uRes, vec2(1.0));
          if (uHasTex > 0.5) {
            float sharpAmt = (uMode > 0.8 && uMode < 1.5) ? 0.95 : 0.65;
            vec3 n = texture(uTex, clamp(sampleUv + vec2(0.0, px.y), 0.0, 1.0)).rgb;
            vec3 s = texture(uTex, clamp(sampleUv - vec2(0.0, px.y), 0.0, 1.0)).rgb;
            vec3 e = texture(uTex, clamp(sampleUv + vec2(px.x, 0.0), 0.0, 1.0)).rgb;
            vec3 w = texture(uTex, clamp(sampleUv - vec2(px.x, 0.0), 0.0, 1.0)).rgb;
            vec3 sharp = base * 1.52 - 0.13 * (n + s + e + w);
            base = mix(base, clamp(sharp, 0.0, 1.0), sharpAmt);
          }

          if (uMode < 0.8 || uMode > 1.5) {
            vec2 cell = fract(uv * vec2(18.0, 11.0)) - 0.5;
            vec2 cellId = floor(uv * vec2(18.0, 11.0)) / vec2(18.0, 11.0);
            vec2 toPtr = uPointer - cellId;
            float dist = length(toPtr);
            vec2 flow = normalize(toPtr + vec2(0.0001)) * (0.25 + 0.18 * sin(uTime * 1.8 + cellId.x * 9.0));
            float proj = dot(cell, flow);
            float perp = abs(cell.x * flow.y - cell.y * flow.x);
            float lineMask = smoothstep(0.035, 0.01, perp) * step(0.0, proj) * step(proj, 0.34);
            float dotMask = smoothstep(0.055, 0.03, length(cell));
            vec3 vecColor = mix(vec3(0.18, 0.90, 0.60), vec3(0.82, 0.60, 0.13), smoothstep(0.45, 0.05, dist));
            float overlayStrength = uMode > 1.5 ? 0.88 : 0.42;
            base = mix(base, vecColor, (lineMask + dotMask * 0.5) * overlayStrength);
          }
        }

        float div = smoothstep(0.004, 0.001, abs(uv.x - uSplit));
        base = mix(base, vec3(0.18, 0.90, 0.60), div);
        outColor = vec4(base, 1.0);
      }`;

    const vs = compileShader(glCtx, glCtx.VERTEX_SHADER, vsSrc);
    const fs = compileShader(glCtx, glCtx.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return false;
    const prog = glCtx.createProgram();
    glCtx.attachShader(prog, vs);
    glCtx.attachShader(prog, fs);
    glCtx.linkProgram(prog);
    if (!glCtx.getProgramParameter(prog, glCtx.LINK_STATUS)) return false;

    const buf = glCtx.createBuffer();
    glCtx.bindBuffer(glCtx.ARRAY_BUFFER, buf);
    glCtx.bufferData(glCtx.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), glCtx.STATIC_DRAW);
    const loc = glCtx.getAttribLocation(prog, 'aPos');
    glCtx.enableVertexAttribArray(loc);
    glCtx.vertexAttribPointer(loc, 2, glCtx.FLOAT, false, 0, 0);

    const texture = glCtx.createTexture();
    glCtx.bindTexture(glCtx.TEXTURE_2D, texture);
    glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_WRAP_S, glCtx.CLAMP_TO_EDGE);
    glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_WRAP_T, glCtx.CLAMP_TO_EDGE);
    glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_MIN_FILTER, glCtx.LINEAR);
    glCtx.texParameteri(glCtx.TEXTURE_2D, glCtx.TEXTURE_MAG_FILTER, glCtx.LINEAR);

    gl = glCtx;
    program = prog;
    tex = texture;
    texUploaded = false;
    uniforms = {
      uTex: glCtx.getUniformLocation(prog, 'uTex'),
      uHasTex: glCtx.getUniformLocation(prog, 'uHasTex'),
      uTime: glCtx.getUniformLocation(prog, 'uTime'),
      uSplit: glCtx.getUniformLocation(prog, 'uSplit'),
      uMode: glCtx.getUniformLocation(prog, 'uMode'),
      uPointer: glCtx.getUniformLocation(prog, 'uPointer'),
      uVel: glCtx.getUniformLocation(prog, 'uVel'),
      uRes: glCtx.getUniformLocation(prog, 'uRes')
    };
    return true;
  }

  function initContexts() {
    hasWebGL = setupWebGL(canvas);
    if (!hasWebGL) {
      // Replace canvas so getContext('2d') never fails after a prior webgl2 context attempt
      const fresh = canvas.cloneNode(false);
      canvas.replaceWith(fresh);
      canvas = fresh;
      attachPointerListener(canvas);
      ctx2d = canvas.getContext('2d');
    }
  }

  function uploadTextureIfNeeded() {
    if (!gl || !tex || !imageReady || texUploaded) return;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    texUploaded = true;
  }

  function syncCanvasSize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(cssW * dpr));
    const h = Math.max(1, Math.floor(cssH * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function draw2D() {
    if (!ctx2d) return;
    const { width: w, height: h } = canvas;
    ctx2d.clearRect(0, 0, w, h);
    if (imageReady) {
      // Aspect-cover draw
      const ir = img.width / Math.max(1, img.height);
      const cr = w / Math.max(1, h);
      let dw = w, dh = h, dx = 0, dy = 0;
      if (ir > cr) {
        dw = h * ir;
        dx = (w - dw) * 0.5;
      } else {
        dh = w / ir;
        dy = (h - dh) * 0.5;
      }
      ctx2d.drawImage(img, dx, dy, dw, dh);
    } else {
      ctx2d.fillStyle = '#0D1317';
      ctx2d.fillRect(0, 0, w, h);
    }
    const splitX = w * split;
    ctx2d.fillStyle = 'rgba(11, 15, 18, 0.35)';
    ctx2d.fillRect(0, 0, splitX, h);

    if (mode !== 'upscale') {
      const cols = 14;
      const rows = 9;
      ctx2d.strokeStyle = mode === 'vectors' ? '#D09820' : '#2EE69A';
      ctx2d.lineWidth = 1.5;
      for (let r = 1; r < rows; r++) {
        for (let c = 1; c < cols; c++) {
          const x = (c / cols) * w;
          if (x < splitX) continue;
          const y = (r / rows) * h;
          const ang = Math.atan2(pointerY * h - y, pointerX * w - x) + Math.sin(time + c) * 0.2;
          ctx2d.beginPath();
          ctx2d.moveTo(x, y);
          ctx2d.lineTo(x + Math.cos(ang) * 12, y + Math.sin(ang) * 12);
          ctx2d.stroke();
        }
      }
    }
    ctx2d.strokeStyle = '#2EE69A';
    ctx2d.lineWidth = 2;
    ctx2d.beginPath();
    ctx2d.moveTo(splitX, 0);
    ctx2d.lineTo(splitX, h);
    ctx2d.stroke();
  }

  function drawFrame(dt) {
    syncCanvasSize();
    if (!userPaused && !offscreen && !reducedMotionQuery.matches && !document.hidden) {
      time += dt;
    }
    pointerVel *= 0.92;

    if (hasWebGL && gl && !gl.isContextLost()) {
      uploadTextureIfNeeded();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.uniform1i(uniforms.uTex, 0);
      gl.uniform1f(uniforms.uHasTex, texUploaded ? 1.0 : 0.0);
      gl.uniform1f(uniforms.uTime, time);
      gl.uniform1f(uniforms.uSplit, split);
      gl.uniform1f(uniforms.uMode, mode === 'vectors' ? 2.0 : mode === 'upscale' ? 1.0 : 0.5);
      gl.uniform2f(uniforms.uPointer, pointerX, pointerY);
      gl.uniform1f(uniforms.uVel, pointerVel);
      gl.uniform2f(uniforms.uRes, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else if (ctx2d) {
      draw2D();
    }
  }

  function shouldAnimate() {
    return !userPaused && !offscreen && !document.hidden && !reducedMotionQuery.matches;
  }

  function startLoop() {
    if (rafId !== null) return;
    lastTs = performance.now();
    const tick = (ts) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      drawFrame(dt);
      if (shouldAnimate() || pointerVel > 0.02) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };
    rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function attachPointerListener(el) {
    el.addEventListener('pointermove', (e) => {
      const rect = el.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
      const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
      pointerVel = Math.min(1.5, Math.hypot(nx - pointerX, ny - pointerY) * 28);
      pointerX = nx;
      pointerY = ny;
      if (rafId === null) startLoop();
    });
  }

  initContexts();
  attachPointerListener(canvas);

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    stopLoop();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    texUploaded = false;
    setupWebGL(canvas);
    drawFrame(0);
    if (shouldAnimate()) startLoop();
  });

  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      if (cr) {
        cssW = cr.width;
        cssH = cr.height;
        drawFrame(0);
      }
    });
    ro.observe(canvas.parentElement || canvas);
  }

  if (splitSlider) {
    splitSlider.addEventListener('input', () => {
      split = Number(splitSlider.value) / 100;
      if (splitValueEl) splitValueEl.textContent = `${splitSlider.value}%`;
      splitSlider.setAttribute('aria-valuetext', `${splitSlider.value} percent comparison split`);
      drawFrame(0);
    });
  }

  function updateHud() {
    if (!hudEl) return;
    const labels = {
      rife: '23.976 → <strong>144.00 fps</strong> · RIFE T2 · 1.8 ms (sim)',
      upscale: '720p → <strong>2160p</strong> · FSRCNNX + CAS · 0.9 ms (sim)',
      vectors: 'Optical Flow · <strong>75% Scale</strong> · 0 dropped (sim)'
    };
    hudEl.innerHTML = labels[mode] || labels.rife;
  }

  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.stageMode;
      modeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      updateHud();
      drawFrame(0);
    });
  });

  function syncPauseBtn() {
    if (!pauseBtn) return;
    pauseBtn.setAttribute('aria-pressed', String(userPaused));
    pauseBtn.textContent = userPaused ? 'Play Motion' : 'Pause Motion';
  }

  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      userPaused = !userPaused;
      syncPauseBtn();
      if (shouldAnimate()) startLoop();
      else stopLoop();
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else if (shouldAnimate()) startLoop();
  });

  reducedMotionQuery.addEventListener('change', () => {
    if (reducedMotionQuery.matches) {
      userPaused = true;
      stopLoop();
      drawFrame(0);
    } else {
      userPaused = false;
      startLoop();
    }
    syncPauseBtn();
  });

  const io = new IntersectionObserver((entries) => {
    offscreen = !entries[0]?.isIntersecting;
    if (offscreen) stopLoop();
    else if (shouldAnimate()) startLoop();
  });
  io.observe(canvas);

  syncPauseBtn();
  updateHud();
  drawFrame(0);
  if (shouldAnimate()) startLoop();
}
