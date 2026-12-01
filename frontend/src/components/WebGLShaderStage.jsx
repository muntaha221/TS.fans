import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SHADER_VARIANTS } from '../data/shaderVariants';

gsap.registerPlugin(ScrollTrigger);

const VERTEX_SHADER = `
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 v_uv;

  uniform vec2 u_resolution;
  uniform float u_time;
  uniform float u_scroll;
  uniform float u_velocity;
  uniform vec2 u_mouse;
  uniform float u_pulse;

  uniform vec3 u_bgColor;
  uniform vec3 u_colorA;
  uniform vec3 u_colorB;
  uniform vec3 u_colorC;

  uniform float u_turbulence;
  uniform float u_waveScale;
  uniform float u_caustic;
  uniform float u_prism;
  uniform float u_glow;
  uniform float u_speed;

  vec2 hash22(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);

    float a = dot(hash22(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0));
    float b = dot(hash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
    float c = dot(hash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
    float d = dot(hash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));

    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 0.5 + 0.5;
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.55;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += amp * noise(p);
      p = rot * p * 2.05 + vec2(2.3, 7.1);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = v_uv;
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);
    vec2 st = (uv - 0.5) * vec2(aspect, 1.0);

    float t = u_time * u_speed + u_scroll * 3.4;
    vec2 p = st * u_waveScale;
    p.y -= u_scroll * 0.9;

    // Interactive pointer fluid lens + ripple
    vec2 m = (u_mouse - 0.5) * vec2(aspect, 1.0);
    vec2 toMouse = st - m;
    float mDist = length(toMouse);
    float mAura = exp(-mDist * 2.1);
    float mRipple = sin(mDist * 18.0 - u_time * 3.4) * exp(-mDist * 3.6) * 0.14;
    p += normalize(toMouse + 0.0001) * (mAura * 0.24 + mRipple);

    // High-contrast domain-warped fluid field
    float n1 = fbm(p * 0.82 + vec2(t * 0.22, -t * 0.16));
    float n2 = fbm(p * 1.18 - vec2(t * 0.18, t * 0.24) + n1 * u_turbulence);
    float fluid = smoothstep(0.28, 0.72, n2);

    // Undulating luminous silk ribbons across viewport
    float waveWarp1 = sin(st.x * 2.3 + t * 0.78 + n1 * 4.2) * 0.34;
    float waveWarp2 = cos(st.x * 1.9 - t * 0.64 + n2 * 4.5) * 0.38;
    float waveWarp3 = sin((st.x - st.y) * 2.8 + t * 0.92 + fluid * 2.4) * 0.25;

    float rib1 = exp(-abs(st.y * 1.95 + waveWarp1 - 0.16) * 3.8);
    float rib2 = exp(-abs(st.y * 1.85 - waveWarp2 + 0.22) * 4.1);
    float rib3 = exp(-abs((st.x * 0.45 + st.y * 1.45) + waveWarp3) * 4.6);

    // Chromatic prism shift along ribbon crests
    float prismEdge = exp(-abs(st.y * 1.95 + waveWarp1 - 0.16 - 0.04 * u_prism) * 5.2);

    // Refractive liquid water caustic net
    float cField = abs(sin((p.x + n1 * 2.6) * 3.1 + t * 0.82) * cos((p.y + n2 * 2.6) * 3.1 - t * 0.68));
    float causticNet = pow(1.0 - clamp(cField, 0.0, 1.0), 4.2) * u_caustic;

    // Lighter twilight luminous base gradient
    float topGlow = smoothstep(0.0, 1.0, 1.0 - abs(uv.y - 0.38));
    vec3 col = u_bgColor * (1.05 + topGlow * 0.25);

    // Blend rich atmospheric fluid fields
    col = mix(col, u_colorA * 0.56 + u_bgColor * 0.44, fluid * 0.65);

    // Layer glowing undulating silk ribbons (controlled luminance so white text stays crisp)
    col += u_colorA * rib1 * 0.30 * u_glow;
    col += u_colorB * rib2 * 0.30 * u_glow;
    col += u_colorC * rib3 * 0.20 * u_glow;
    col += mix(u_colorB, u_colorC, 0.6) * prismEdge * 0.16 * u_prism;

    // Add shimmering water caustics
    col += mix(u_colorB, u_colorC, 0.5) * causticNet * 0.24 * u_glow;

    // Interactive cursor luminescence & variant-switch sweeping pulse wave
    float pulseRing = exp(-pow(mDist - (1.0 - u_pulse) * 2.8, 2.0) * 7.0) * u_pulse;
    col += mix(u_colorB, u_colorC, 0.55) * mAura * 0.20 * u_glow;
    col += u_colorC * pulseRing * 0.34;

    // Scroll velocity boost
    col += u_colorB * min(u_velocity, 1.0) * (causticNet * 0.20 + rib1 * 0.14);

    // Soft shoulder tone-mapping keeps luminous highlights silky without blowing out to pure white
    col = col / (col + vec3(0.58)) * 1.18;

    // Gentle vignette that keeps twilight brightness open
    float vig = 1.0 - smoothstep(0.55, 1.45, length(uv - 0.5)) * 0.24;
    col *= vig;

    gl_FragColor = vec4(clamp(col, 0.0, 0.88), 1.0);
  }
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('WebGL shader compile warning:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

const WebGLShaderStage = ({ variant = 'pearl' }) => {
  const canvasRef = useRef(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  const initialPreset = SHADER_VARIANTS[variant] || SHADER_VARIANTS.pearl;

  const uniformsRef = useRef({
    bgR: initialPreset.bgColor[0],
    bgG: initialPreset.bgColor[1],
    bgB: initialPreset.bgColor[2],
    aR: initialPreset.colorA[0],
    aG: initialPreset.colorA[1],
    aB: initialPreset.colorA[2],
    bR: initialPreset.colorB[0],
    bG: initialPreset.colorB[1],
    bB: initialPreset.colorB[2],
    cR: initialPreset.colorC[0],
    cG: initialPreset.colorC[1],
    cB: initialPreset.colorC[2],
    turbulence: initialPreset.turbulence,
    waveScale: initialPreset.waveScale,
    caustic: initialPreset.caustic,
    prism: initialPreset.prism,
    glow: initialPreset.glow,
    speed: initialPreset.speed,
    scroll: 0,
    velocity: 0,
    mouseX: 0.5,
    mouseY: 0.45,
    pulse: 0,
  });

  useEffect(() => {
    const preset = SHADER_VARIANTS[variant] || SHADER_VARIANTS.pearl;
    const u = uniformsRef.current;

    gsap.to(u, {
      bgR: preset.bgColor[0],
      bgG: preset.bgColor[1],
      bgB: preset.bgColor[2],
      aR: preset.colorA[0],
      aG: preset.colorA[1],
      aB: preset.colorA[2],
      bR: preset.colorB[0],
      bG: preset.colorB[1],
      bB: preset.colorB[2],
      cR: preset.colorC[0],
      cG: preset.colorC[1],
      cB: preset.colorC[2],
      turbulence: preset.turbulence,
      waveScale: preset.waveScale,
      caustic: preset.caustic,
      prism: preset.prism,
      glow: preset.glow,
      speed: preset.speed,
      duration: 1.35,
      ease: 'power3.inOut',
      overwrite: 'auto',
    });

    gsap.fromTo(
      u,
      { pulse: 1 },
      { pulse: 0, duration: 1.2, ease: 'power2.out', overwrite: false }
    );
  }, [variant]);

  useEffect(() => {
    const u = uniformsRef.current;

    const quickMouseX = gsap.quickTo(u, 'mouseX', { duration: 0.75, ease: 'power3.out' });
    const quickMouseY = gsap.quickTo(u, 'mouseY', { duration: 0.75, ease: 'power3.out' });
    const quickVelocity = gsap.quickTo(u, 'velocity', { duration: 0.5, ease: 'power2.out' });

    const onPointerMove = (e) => {
      quickMouseX(e.clientX / Math.max(window.innerWidth, 1));
      quickMouseY(1.0 - e.clientY / Math.max(window.innerHeight, 1));
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const st = ScrollTrigger.create({
      trigger: document.documentElement,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      onUpdate: (self) => {
        u.scroll = self.progress;
        const speed = Math.min(Math.abs(self.getVelocity()) / 1500, 1.0);
        quickVelocity(speed);
      },
    });

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      st.kill();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl =
      canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' }) ||
      canvas.getContext('experimental-webgl', { alpha: false, antialias: false });

    if (!gl) {
      setWebglUnsupported(true);
      return;
    }

    const vShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vShader || !fShader) {
      setWebglUnsupported(true);
      return;
    }

    const program = gl.createProgram();
    gl.attachShader(program, vShader);
    gl.attachShader(program, fShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setWebglUnsupported(true);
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
      resolution: gl.getUniformLocation(program, 'u_resolution'),
      time: gl.getUniformLocation(program, 'u_time'),
      scroll: gl.getUniformLocation(program, 'u_scroll'),
      velocity: gl.getUniformLocation(program, 'u_velocity'),
      mouse: gl.getUniformLocation(program, 'u_mouse'),
      pulse: gl.getUniformLocation(program, 'u_pulse'),
      bgColor: gl.getUniformLocation(program, 'u_bgColor'),
      colorA: gl.getUniformLocation(program, 'u_colorA'),
      colorB: gl.getUniformLocation(program, 'u_colorB'),
      colorC: gl.getUniformLocation(program, 'u_colorC'),
      turbulence: gl.getUniformLocation(program, 'u_turbulence'),
      waveScale: gl.getUniformLocation(program, 'u_waveScale'),
      caustic: gl.getUniformLocation(program, 'u_caustic'),
      prism: gl.getUniformLocation(program, 'u_prism'),
      glow: gl.getUniformLocation(program, 'u_glow'),
      speed: gl.getUniformLocation(program, 'u_speed'),
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.floor(window.innerWidth * dpr);
      const height = Math.floor(window.innerHeight * dpr);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = null;
    let isHidden = document.hidden;
    const startTime = performance.now();

    const renderFrame = (now) => {
      const elapsed = reducedMotion ? 1.5 : (now - startTime) * 0.001;
      const u = uniformsRef.current;

      gl.uniform2f(locs.resolution, canvas.width, canvas.height);
      gl.uniform1f(locs.time, elapsed * 0.92);
      gl.uniform1f(locs.scroll, u.scroll);
      gl.uniform1f(locs.velocity, u.velocity);
      gl.uniform2f(locs.mouse, u.mouseX, u.mouseY);
      gl.uniform1f(locs.pulse, u.pulse);
      gl.uniform3f(locs.bgColor, u.bgR, u.bgG, u.bgB);
      gl.uniform3f(locs.colorA, u.aR, u.aG, u.aB);
      gl.uniform3f(locs.colorB, u.bR, u.bG, u.bB);
      gl.uniform3f(locs.colorC, u.cR, u.cG, u.cB);
      gl.uniform1f(locs.turbulence, u.turbulence);
      gl.uniform1f(locs.waveScale, u.waveScale);
      gl.uniform1f(locs.caustic, u.caustic);
      gl.uniform1f(locs.prism, u.prism);
      gl.uniform1f(locs.glow, u.glow);
      gl.uniform1f(locs.speed, u.speed);

      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (!reducedMotion && !isHidden) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const onVisibilityChange = () => {
      isHidden = document.hidden;
      if (!isHidden && !reducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      } else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    rafId = requestAnimationFrame(renderFrame);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vShader);
      gl.deleteShader(fShader);
    };
  }, []);

  if (webglUnsupported) {
    return (
      <div
        className="fixed inset-0 z-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 85% 60% at 25% 15%, rgba(139, 124, 246, 0.35), transparent 65%), radial-gradient(ellipse 75% 55% at 80% 30%, rgba(115, 209, 250, 0.28), transparent 65%), #181f39',
        }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full z-0 pointer-events-none block"
    />
  );
};

export default WebGLShaderStage;
