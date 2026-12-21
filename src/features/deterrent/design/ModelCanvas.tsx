import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type Ref } from 'react';
import { cn } from '@/lib/utils';
import type { Mesh, ModelView, Vec3 } from './mesh';

/** The tokens a model may be painted with. They follow the active theme. */
const MATERIALS = {
  violet: '--category-purple',
  blue: '--category-blue',
  amber: '--category-amber',
  red: '--category-red',
  green: '--category-green',
  slate: '--category-slate',
  metal: '--muted-foreground',
  light: '--foreground',
  hole: '--background',
  wall: '--border-strong',
} as const;
export type Material = keyof typeof MATERIALS;

export interface ModelPart {
  mesh: Mesh;
  material: Material;
  move?: Vec3;
  stretch?: Vec3;
  /** Turn round the cable, radians. */
  spin?: number;
  /** Below 1 the part is darker than its token, for large background shapes. */
  shade?: number;
}

export type View = ModelView;

const VERTEX = `
attribute vec3 point; attribute vec3 normal;
uniform vec3 centre; uniform vec3 move; uniform vec3 stretch; uniform vec4 turn; uniform vec2 spin; uniform vec3 fit;
varying vec3 face;
vec3 rolled(vec3 v) { return vec3(v.x, v.y * spin.x - v.z * spin.y, v.y * spin.y + v.z * spin.x); }
vec3 seen(vec3 v) {
  float depth = -v.x * turn.y + v.z * turn.x;
  return vec3(v.x * turn.x + v.z * turn.y, v.y * turn.z - depth * turn.w, v.y * turn.w + depth * turn.z);
}
void main() {
  vec3 at = seen(rolled(point * stretch) + move - centre);
  face = seen(rolled(normal));
  gl_Position = vec4(at.xy * fit.xy, -at.z * fit.z, 1.0);
}`;
const FRAGMENT = `
precision mediump float;
uniform vec3 colour; varying vec3 face;
void main() {
  vec3 n = normalize(face);
  if (n.z < 0.0) n = -n;
  float light = 0.42 + 0.5 * max(0.0, dot(n, normalize(vec3(-0.35, 0.75, 0.6)))) + 0.14 * n.z;
  gl_FragColor = vec4(colour * light, 1.0);
}`;

/** Any CSS colour as three values from 0 to 1. */
function readColours(): Record<Material, Vec3> {
  const style = getComputedStyle(document.documentElement);
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const entries = Object.entries(MATERIALS).map(([key, token]) => {
    if (!context) return [key, [0.5, 0.5, 0.5]];
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = style.getPropertyValue(token).trim();
    context.fillRect(0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    return [key, [r / 255, g / 255, b / 255]];
  });
  return Object.fromEntries(entries) as Record<Material, Vec3>;
}

/** A small WebGL renderer for flat coloured parts in an orthographic view. */
function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, preserveDrawingBuffer: true });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const uniforms = { centre: at('centre'), move: at('move'), stretch: at('stretch'), turn: at('turn'), spin: at('spin'), fit: at('fit'), colour: at('colour') };
  const buffers = new Map<Mesh, { points: WebGLBuffer | null; normals: WebGLBuffer | null }>();
  const upload = (values: number[]) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.STATIC_DRAW);
    return buffer;
  };
  const bind = (name: string, buffer: WebGLBuffer | null) => {
    const slot = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 0, 0);
  };
  return {
    draw(parts: ModelPart[], view: View, span: readonly [number, number], colours: Record<Material, Vec3>) {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const [width, height] = [canvas.clientWidth, canvas.clientHeight];
      if (!width || !height) return;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const scale = Math.min(width / span[0], height / span[1]) * view.zoom;
      gl.uniform3f(uniforms.fit, (2 * scale) / width, (2 * scale) / height, 0.4 / Math.max(...span));
      gl.uniform3f(uniforms.centre, ...view.centre);
      gl.uniform4f(uniforms.turn, Math.cos(view.yaw), Math.sin(view.yaw), Math.cos(view.pitch), Math.sin(view.pitch));
      for (const part of parts) {
        let stored = buffers.get(part.mesh);
        if (!stored) buffers.set(part.mesh, (stored = { points: upload(part.mesh.positions), normals: upload(part.mesh.normals) }));
        bind('point', stored.points);
        bind('normal', stored.normals);
        gl.uniform3f(uniforms.move, ...(part.move ?? [0, 0, 0]));
        gl.uniform3f(uniforms.stretch, ...(part.stretch ?? [1, 1, 1]));
        gl.uniform2f(uniforms.spin, Math.cos(part.spin ?? 0), Math.sin(part.spin ?? 0));
        const [red, green, blue] = colours[part.material];
        const shade = part.shade ?? 1;
        gl.uniform3f(uniforms.colour, red * shade, green * shade, blue * shade);
        gl.drawArrays(gl.TRIANGLES, 0, part.mesh.positions.length / 3);
      }
    },
    release() {
      for (const { points, normals } of buffers.values()) {
        gl.deleteBuffer(points);
        gl.deleteBuffer(normals);
      }
      buffers.clear();
      gl.deleteProgram(program);
    },
  };
}

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 5;
export const clampZoom = (zoom: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));

interface ModelCanvasProps {
  /** What the model shows, for screen readers. */
  label: string;
  parts: ModelPart[];
  view: View;
  /** Width and height in model units that fit the frame at zoom 1. */
  span: readonly [number, number];
  /** Turns, zooms and resets come through here. Without it the model is a still picture. */
  onView?: (view: View) => void;
  onReset?: () => void;
  canvasRef?: Ref<HTMLCanvasElement>;
  className?: string;
}

/**
 * A 3D model on a canvas. Drag or use the arrow keys to turn it, hold ctrl or cmd and scroll to zoom,
 * and press Home to reset. Colours come from the design tokens, so it follows the theme.
 */
export function ModelCanvas({ label, parts, view, span, onView, onReset, canvasRef, className }: ModelCanvasProps) {
  const own = useRef<HTMLCanvasElement | null>(null);
  const renderer = useRef<ReturnType<typeof createRenderer>>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [paint, setPaint] = useState(0);
  const colours = useRef<Record<Material, Vec3> | null>(null);
  const latest = useRef({ view, onView });
  latest.current = { view, onView };

  useEffect(() => {
    const canvas = own.current;
    if (!canvas) return;
    const created = createRenderer(canvas);
    renderer.current = created;
    if (!created) {
      setFailed(true);
      return;
    }
    const redraw = () => setPaint((value) => value + 1);
    const retheme = () => {
      colours.current = readColours();
      redraw();
    };
    retheme();
    const size = new ResizeObserver(redraw);
    size.observe(canvas);
    const theme = new MutationObserver(retheme);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    const wheel = (event: WheelEvent) => {
      const { view: current, onView: change } = latest.current;
      if (!change || !(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      change({ ...current, zoom: clampZoom(current.zoom * Math.exp(-event.deltaY / 300)) });
    };
    canvas.addEventListener('wheel', wheel, { passive: false });
    return () => {
      size.disconnect();
      theme.disconnect();
      canvas.removeEventListener('wheel', wheel);
      created.release();
      renderer.current = null;
    };
  }, []);

  useEffect(() => {
    if (colours.current) renderer.current?.draw(parts, view, span, colours.current);
  }, [parts, view, span, paint]);

  const turn = (yaw: number, pitch: number) => onView?.({ ...view, yaw: view.yaw + yaw, pitch: Math.max(-1.5, Math.min(1.5, view.pitch + pitch)) });
  const keys = useMemo<Record<string, [number, number]>>(() => ({ ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }), []);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Home') onReset?.();
    else if (keys[event.key]) turn(...keys[event.key]);
    else return;
    event.preventDefault();
  };
  const onPointerMove = (event: PointerEvent) => {
    if (!drag.current) return;
    turn((event.clientX - drag.current.x) * 0.01, (event.clientY - drag.current.y) * 0.01);
    drag.current = { x: event.clientX, y: event.clientY };
  };

  if (failed) return <div role="img" aria-label={label} className={cn('flex items-center justify-center p-4 text-center text-xs text-muted-foreground', className)}>This browser cannot show the 3D model.</div>;
  return (
    <canvas
      ref={(node) => {
        own.current = node;
        if (typeof canvasRef === 'function') canvasRef(node);
        else if (canvasRef) canvasRef.current = node;
      }}
      role="img"
      aria-label={onView ? `${label}. Drag or use the arrow keys to turn the model. Press Home to reset it.` : label}
      tabIndex={onView ? 0 : undefined}
      onKeyDown={onView && onKeyDown}
      onPointerDown={
        onView &&
        ((event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY };
        })
      }
      onPointerMove={onView && onPointerMove}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      className={cn('block w-full', onView && 'cursor-grab touch-pan-y active:cursor-grabbing focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary', className)}
    />
  );
}
