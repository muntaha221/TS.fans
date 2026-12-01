import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

const IMG_VERTEX_SHADER = `
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main() {
    v_uv = vec2(a_position.x * 0.5 + 0.5, 1.0 - (a_position.y * 0.5 + 0.5));
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

const IMG_FRAGMENT_SHADER = `
  precision mediump float;

  varying vec2 v_uv;

  uniform sampler2D u_tex1;
  uniform sampler2D u_tex2;
  uniform vec2 u_res;
  uniform vec2 u_imgRes1;
  uniform vec2 u_imgRes2;
  uniform float u_mix;
  uniform float u_time;
  uniform vec2 u_mouse;
  uniform float u_hover;
  uniform float u_dispersion;

  vec2 coverUv(vec2 uv, vec2 res, vec2 imgRes) {
    float rScreen = res.x / max(res.y, 1.0);
    float rImg = imgRes.x / max(imgRes.y, 1.0);
    vec2 scale = rScreen > rImg
      ? vec2(1.0, rImg / rScreen)
      : vec2(rScreen / rImg, 1.0);
    return (uv - 0.5) * scale + 0.5;
  }

  void main() {
    vec2 uv = v_uv;

    // Cursor-driven liquid surface displacement
    vec2 delta = uv - u_mouse;
    float dist = length(delta);
    float ripple = sin(dist * 24.0 - u_time * 4.2) * exp(-dist * 5.2) * u_hover * 0.022;

    // Gentle ambient underwater silk drift
    float ambientWave = sin(uv.y * 8.0 + u_time * 1.4) * 0.0025 + cos(uv.x * 6.0 - u_time * 1.1) * 0.0025;

    // Transition warp curve peaking mid-crossfade
    float waveMask = sin(u_mix * 3.14159265);
    vec2 transWarp = vec2(
      sin(uv.y * 10.0 + u_time * 2.0) * 0.045,
      cos(uv.x * 9.0 - u_time * 1.8) * 0.035
    ) * waveMask;

    vec2 offset = normalize(delta + 0.0001) * ripple + vec2(ambientWave) + transWarp;

    vec2 uv1 = coverUv(uv + offset * (1.0 + u_mix * 0.8), u_res, u_imgRes1);
    vec2 uv2 = coverUv(uv - offset * (1.0 + (1.0 - u_mix) * 0.8), u_res, u_imgRes2);

    // Chromatic RGB aberration on hover & shader transition
    float split = (u_hover * 0.0045 + waveMask * 0.014) * u_dispersion;

    vec4 t1 = vec4(
      texture2D(u_tex1, clamp(uv1 + vec2(split, 0.0), 0.001, 0.999)).r,
      texture2D(u_tex1, clamp(uv1, 0.001, 0.999)).g,
      texture2D(u_tex1, clamp(uv1 - vec2(split, 0.0), 0.001, 0.999)).b,
      1.0
    );

    vec4 t2 = vec4(
      texture2D(u_tex2, clamp(uv2 + vec2(split, 0.0), 0.001, 0.999)).r,
      texture2D(u_tex2, clamp(uv2, 0.001, 0.999)).g,
      texture2D(u_tex2, clamp(uv2 - vec2(split, 0.0), 0.001, 0.999)).b,
      1.0
    );

    vec4 color = mix(t1, t2, smoothstep(0.0, 1.0, u_mix));

    // Specular caustic cursor highlight
    float highlight = exp(-dist * 4.5) * u_hover * 0.14;
    color.rgb += vec3(0.88, 0.86, 1.0) * highlight;

    gl_FragColor = color;
  }
`;

function compileImgShader(gl, type, src) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function createPlaceholderTexture(gl) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([24, 30, 56, 255])
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

const WebGLImageShader = ({ images = [], activeIndex = 0, className = '' }) => {
  const wrapperRef = useRef(null);
  const canvasRef = useRef(null);
  const [fallbackMode, setFallbackMode] = useState(false);

  const glStateRef = useRef({
    gl: null,
    textures: [],
    imgSizes: [],
    prevIdx: 0,
    nextIdx: 0,
    uniforms: {
      mix: 1,
      mouseX: 0.5,
      mouseY: 0.5,
      hover: 0,
      dispersion: 1,
    },
  });

  // Initialize WebGL context and preload local images as textures
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    const glState = glStateRef.current;
    if (!canvas || !wrapper || images.length === 0) return;

    const gl =
      canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'high-performance' }) ||
      canvas.getContext('experimental-webgl');

    if (!gl) {
      setFallbackMode(true);
      return;
    }

    const vShader = compileImgShader(gl, gl.VERTEX_SHADER, IMG_VERTEX_SHADER);
    const fShader = compileImgShader(gl, gl.FRAGMENT_SHADER, IMG_FRAGMENT_SHADER);
    if (!vShader || !fShader) {
      setFallbackMode(true);
      return;
    }

    const program = gl.createProgram();
    gl.attachShader(program, vShader);
    gl.attachShader(program, fShader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setFallbackMode(true);
      return;
    }

    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const locs = {
      tex1: gl.getUniformLocation(program, 'u_tex1'),
      tex2: gl.getUniformLocation(program, 'u_tex2'),
      res: gl.getUniformLocation(program, 'u_res'),
      imgRes1: gl.getUniformLocation(program, 'u_imgRes1'),
      imgRes2: gl.getUniformLocation(program, 'u_imgRes2'),
      mix: gl.getUniformLocation(program, 'u_mix'),
      time: gl.getUniformLocation(program, 'u_time'),
      mouse: gl.getUniformLocation(program, 'u_mouse'),
      hover: gl.getUniformLocation(program, 'u_hover'),
      dispersion: gl.getUniformLocation(program, 'u_dispersion'),
    };

    const textures = images.map(() => createPlaceholderTexture(gl));
    const imgSizes = images.map(() => [1200, 1500]);
    const loadedSet = new Set();

    const loadImageAt = (i) => {
      if (loadedSet.has(i) || !images[i]) return;
      loadedSet.add(i);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!glState.gl) return;
        const tex = textures[i];
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        imgSizes[i] = [img.naturalWidth || 1200, img.naturalHeight || 1500];
      };
      img.src = images[i];
    };

    // Load only the primary frame immediately; defer secondary frames to keep LCP fast
    loadImageAt(0);
    glState.loadImageAt = loadImageAt;

    glState.gl = gl;
    glState.textures = textures;
    glState.imgSizes = imgSizes;

    const resize = () => {
      const rect = wrapper.getBoundingClientRect();
      const dpr = window.innerWidth < 768 ? 0.9 : Math.min(window.devicePixelRatio || 1, 1.25);
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrapper);

    let isVisible = true;
    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    io.observe(wrapper);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = null;
    const start = performance.now();

    const render = (now) => {
      if (isVisible && !document.hidden) {
        const t = reducedMotion ? 0 : (now - start) * 0.001;
        const idx1 = glState.prevIdx % textures.length;
        const idx2 = glState.nextIdx % textures.length;

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, textures[idx1]);
        gl.uniform1i(locs.tex1, 0);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, textures[idx2]);
        gl.uniform1i(locs.tex2, 1);

        gl.uniform2f(locs.res, canvas.width, canvas.height);
        gl.uniform2f(locs.imgRes1, imgSizes[idx1][0], imgSizes[idx1][1]);
        gl.uniform2f(locs.imgRes2, imgSizes[idx2][0], imgSizes[idx2][1]);
        gl.uniform1f(locs.mix, glState.uniforms.mix);
        gl.uniform1f(locs.time, t);
        gl.uniform2f(locs.mouse, glState.uniforms.mouseX, glState.uniforms.mouseY);
        gl.uniform1f(locs.hover, glState.uniforms.hover);
        gl.uniform1f(locs.dispersion, glState.uniforms.dispersion);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      glState.gl = null;
      textures.forEach((t) => gl.deleteTexture(t));
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vShader);
      gl.deleteShader(fShader);
    };
  }, [images]);

  // GSAP liquid crossfade transition when activeIndex changes
  useEffect(() => {
    const state = glStateRef.current;
    if (state.loadImageAt) {
      state.loadImageAt(activeIndex);
    }
    if (activeIndex === state.nextIdx) return;

    state.prevIdx = state.nextIdx;
    state.nextIdx = activeIndex;
    state.uniforms.mix = 0;

    gsap.to(state.uniforms, {
      mix: 1,
      duration: 1.15,
      ease: 'power3.inOut',
      overwrite: 'auto',
    });
  }, [activeIndex]);

  const handlePointerMove = (e) => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (e.clientX - rect.left) / Math.max(rect.width, 1);
    const y = (e.clientY - rect.top) / Math.max(rect.height, 1);

    gsap.to(glStateRef.current.uniforms, {
      mouseX: x,
      mouseY: y,
      hover: 1,
      duration: 0.45,
      ease: 'power2.out',
    });
  };

  const handlePointerLeave = () => {
    gsap.to(glStateRef.current.uniforms, {
      hover: 0,
      duration: 0.8,
      ease: 'power3.out',
    });
  };

  const activeSrc = images[activeIndex] || images[0] || '/hero.jpg';

  return (
    <div
      ref={wrapperRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative w-full h-full overflow-hidden ${className}`}
    >
      {fallbackMode ? (
        <img
          src={activeSrc}
          alt="Taylor Swift"
          className="w-full h-full object-cover transition-opacity duration-700"
        />
      ) : (
        <canvas ref={canvasRef} className="w-full h-full block" />
      )}
    </div>
  );
};

export default WebGLImageShader;
