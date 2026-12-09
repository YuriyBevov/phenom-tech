import {
  BufferAttribute,
  CanvasTexture,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';

const TILE_SIZE = 2.6;
const EFFECT_RADIUS = 280;
const RECOVERY_MS = 360;
const ENTRY_MS = 90;
const TOUCH_INTERVAL_MS = 22;
const TRAIL_SIZE = 18;

const vertexShader = /* glsl */ `
  attribute vec4 tile;
  uniform vec2 stageSize;
  uniform vec2 handSize;
  uniform vec2 handOrigin;
  uniform float radius;
  uniform float seconds;
  uniform vec3 touches[${TRAIL_SIZE}];
  uniform int touchCount;
  varying vec2 textureUv;
  varying float fragmentOpacity;

  void main() {
    vec2 uv = mix(tile.xy, tile.zw, position.xy);
    vec2 centerUv = (tile.xy + tile.zw) * 0.5;
    vec2 center = centerUv * handSize;
    vec2 local = (uv - centerUv) * handSize;
    float strength = 0.0;
    vec2 direction = vec2(0.0);

    for (int i = 0; i < ${TRAIL_SIZE}; i++) {
      if (i >= touchCount) break;
      vec2 delta = center - touches[i].xy;
      float distance = length(delta);
      float influence = (1.0 - smoothstep(radius * 0.18, radius, distance)) * touches[i].z;
      strength = max(strength, influence);
      direction += delta / max(9.0, distance) * influence * influence;
    }

    fragmentOpacity = 1.0;
    if (strength > 0.0) {
      float seed = fract(sin(dot(tile.xy, vec2(189.71, 162.27))) * 43258.55);
      float variation = fract(sin(dot(tile.xy, vec2(311.17, 74.23))) * 25937.11);
      float travel = pow(strength, mix(0.7, 2.0, variation));
      float phase = seed * 6.2831853;
      float bend = sin(travel * 3.1415927) * (variation * 2.6 - 1.3);
      float angle = phase + bend;
      vec2 scatter = vec2(cos(angle), sin(angle));
      vec2 away = direction / max(0.3, length(direction));
      float driftTime = seconds * mix(2.5, 6.2, variation);
      vec2 drift = vec2(sin(driftTime + phase), cos(driftTime * 0.82 - phase));
      float reach = mix(13.0, 110.0, variation * variation);
      center += travel * (scatter * reach + away * 23.0 + drift * mix(4.0, 19.0, seed));

      float rotation = travel * ((seed - 0.5) * 5.2 + drift.x * 0.85);
      float sine = sin(rotation);
      float cosine = cos(rotation);
      local = mat2(cosine, sine, -sine, cosine) * local;
      local *= mix(1.0, mix(0.34, 1.14, seed), travel);
      fragmentOpacity = 1.0 - travel * mix(0.04, 0.55, variation);
    }

    textureUv = vec2(uv.x, 1.0 - uv.y);
    vec2 clip = (handOrigin + center + local) / stageSize * 2.0 - 1.0;
    gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D image;
  varying vec2 textureUv;
  varying float fragmentOpacity;

  void main() {
    gl_FragColor = texture2D(image, textureUv);
    gl_FragColor.a *= fragmentOpacity;
    #include <colorspace_fragment>
  }
`;

function readAlpha(image) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  return { canvas, width, height, pixels: context.getImageData(0, 0, width, height).data };
}

function createTiles(alpha, displayWidth, displayHeight) {
  const { width, height, pixels } = alpha;
  const columns = Math.min(width, Math.ceil(displayWidth / TILE_SIZE));
  const rows = Math.min(height, Math.ceil(displayHeight / TILE_SIZE));
  const occupied = new Uint8Array(columns * rows);

  for (let y = 0; y < height; y++) {
    const row = Math.floor(y * rows / height) * columns;
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] > 0) {
        occupied[row + Math.floor(x * columns / width)] = 1;
      }
    }
  }

  const tiles = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      if (occupied[row * columns + column]) {
        tiles.push(column / columns, row / rows, (column + 1) / columns, (row + 1) / rows);
      }
    }
  }

  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([
    0, 0, 0,
    1, 0, 0,
    0, 1, 0,
    1, 1, 0,
  ]), 3));
  geometry.setIndex([0, 2, 1, 1, 2, 3]);
  geometry.setAttribute('tile', new InstancedBufferAttribute(new Float32Array(tiles), 4));
  geometry.instanceCount = tiles.length / 4;
  return geometry;
}

function rememberTouch(trail, x, y, now, strength) {
  const newest = trail[trail.length - 1];
  if (
    newest && now - newest.time < RECOVERY_MS
    && (now - newest.started < TOUCH_INTERVAL_MS || Math.hypot(x - newest.x, y - newest.y) < 6)
  ) {
    Object.assign(newest, { x, y, time: now, strength });
    return;
  }
  trail.push({ x, y, started: now, time: now, strength });
  if (trail.length > TRAIL_SIZE) trail.shift();
}

function updateTouchUniforms(hand, pointer, now) {
  const { origin, size, trail, uniforms } = hand;
  const x = pointer.x - origin.x;
  const y = pointer.y - origin.y;
  const outsideX = Math.max(0, -x, x - size.x);
  const outsideY = Math.max(0, -y, y - size.y);
  const nearHand = pointer.active && outsideX ** 2 + outsideY ** 2 < EFFECT_RADIUS ** 2;

  if (nearHand) {
    rememberTouch(trail, x, y, now, Math.min(1, (now - pointer.since) / ENTRY_MS));
  }

  while (trail.length && now - trail[0].time >= RECOVERY_MS) trail.shift();

  uniforms.touchCount.value = trail.length;
  trail.forEach((point, index) => {
    const remaining = 1 - (now - point.time) / RECOVERY_MS;
    uniforms.touches.value[index].set(point.x, point.y, point.strength * remaining ** 1.35);
  });

  return nearHand || trail.length > 0;
}

export function createHandParticles(canvas, images) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: false });
  if (!context) return null;

  const renderer = new WebGLRenderer({ canvas, context });
  renderer.setClearColor(0, 0);
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const stageSize = new Vector2();
  const seconds = { value: 0 };

  const hands = images.map((image, index) => {
    const alpha = readAlpha(image);
    // Keep texture dimensions independent of the fallback image's CSS size.
    const texture = new CanvasTexture(alpha.canvas);
    texture.colorSpace = SRGBColorSpace;
    const origin = new Vector2();
    const size = new Vector2();
    const uniforms = {
      image: { value: texture },
      stageSize: { value: stageSize },
      handSize: { value: size },
      handOrigin: { value: origin },
      radius: { value: EFFECT_RADIUS },
      seconds,
      touches: { value: Array.from({ length: TRAIL_SIZE }, () => new Vector3()) },
      touchCount: { value: 0 },
    };
    const material = new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new Mesh(new InstancedBufferGeometry(), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = index;
    scene.add(mesh);
    return { alpha, origin, size, uniforms, mesh, trail: [] };
  });

  return {
    resize(width, height, boxes) {
      stageSize.set(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(width, height, false);
      hands.forEach((hand, index) => {
        const box = boxes[index];
        hand.size.set(box.width, box.height);
        hand.mesh.geometry.dispose();
        hand.mesh.geometry = createTiles(hand.alpha, box.width, box.height);
        hand.trail.length = 0;
      });
    },
    render(boxes, pointer, now) {
      seconds.value = now / 1000;
      let animated = false;
      hands.forEach((hand, index) => {
        const { x, y } = boxes[index];
        hand.origin.set(x, y);
        animated = updateTouchUniforms(hand, pointer, now) || animated;
      });
      renderer.render(scene, camera);
      return animated;
    },
  };
}
