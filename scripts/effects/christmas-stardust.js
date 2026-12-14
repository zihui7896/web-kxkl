import * as THREE from '../vendor/three.module.js';

const TAU = Math.PI * 2;

// A single point cloud keeps each needle, light and spark identifiable across morphs.
export function createStardust({ world, mobile, weights, random }) {
  const position = [], galaxy = [], heart = [], traits = [];
  const count = mobile ? 26500 : 55000;
  const jitter = () => random() + random() + random() - 1.5;

  function add(x, y, z, kind, size, tint) {
    position.push(x, y, z);
    traits.push(kind, size, tint, random());

    const r = Math.sqrt(random());
    const arm = TAU * Math.floor(random() * 3) / 3;
    const a = arm + r * 6 + jitter() * .8;
    const gx = 8.4 * r * Math.cos(a);
    const gz = 8.4 * r * Math.sin(a);
    galaxy.push(gx, jitter() * (1.6 - r) + .60 * gz + .25 * gx, gz);

    const t = random() * TAU;
    const shell = kind === 1 ? 1 : .33 + .67 * Math.pow(random(), .36);
    const hx = 16 * Math.sin(t) ** 3;
    const hy = 13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t);
    heart.push(.326 * hx * shell + jitter() * .15, .326 * hy * shell + .8, jitter() * 2.6 * (1.1 - shell));
  }

  // Each tier fans into arched boughs, with smaller fronds along both sides.
  const tiers = 13;
  for (let layer = 1; layer <= tiers; layer++) {
    const depth = layer / tiers;
    const radius = .2 + 4.65 * depth;
    const branches = Math.round(9 + depth * 16);
    const needles = Math.round(count * (.25 + 1.5 * depth) / tiers / branches);
    for (let branch = 0; branch < branches; branch++) {
      const bearing = (branch + random() * .35) * TAU / branches + layer * 2.4;
      const length = radius * (.87 + random() * .15);
      const drop = .58 + depth * .85 + random() * .35;
      const base = 6.32 - depth * 11.5 + jitter() * .27;
      for (let i = 0; i < needles; i++) {
        const u = .16 + .84 * Math.sqrt(random());
        const frond = Math.floor(u * 12) / 12;
        const spread = Math.pow(random(), 1.5) * (random() < .5 ? 1 : -1);
        const r = length * (.55 * frond + .45 * u) + jitter() * .09;
        const a = bearing + .23 * u + spread * (.31 - .19 * u) + jitter() * .025;
        const y = base + drop * (1 - u) ** 1.6 + .28 * u ** 9 + Math.abs(spread) * .23 + jitter() * .17;
        const light = random();
        const size = light > .992 ? 4.5 + random() * 5 : .55 + random() ** 2 * 1.9;
        const tint = light > .977 ? 1 : .09 + .51 * u + random() * .28;
        add(r * Math.cos(a), y, r * Math.sin(a), 0, size, tint);
      }
    }
  }

  // Filaments form a loose, braided spiral. Its travelling glints run independently of the tree.
  const lights = mobile ? 4800 : 10500;
  for (let i = 0; i < lights; i++) {
    const strand = i % 5;
    const u = Math.sqrt(strand === 1 ? (i + .5) / lights : random());
    const offset = strand * TAU / 5;
    const width = strand === 0 ? .37 : strand === 1 ? .004 : .044;
    const a = u * TAU * 4.55 + 1.1;
    const r = .12 + u * 5.12 + .08 * Math.cos(u * 50 + offset) + width * jitter();
    const y = 6.34 - 11.9 * u + .105 * Math.sin(u * 50 + offset) + width * jitter();
    const size = i % 73 === 0 ? 7 : strand === 1 ? 1.6 : .65 + random() * 1.28;
    add(r * Math.cos(a), y, r * Math.sin(a), 1, size, u);
  }

  // Fallen sparks orbit the foot of the tree, with a soft core and broken outer rings.
  for (let i = 0; i < count * .15; i++) {
    const a = random() * TAU;
    const r = i % 3 ? 4.6 + .34 * (i % 4) + jitter() * .10 : Math.sqrt(random()) * 5.8;
    add(r * Math.cos(a), -5.6 + jitter() * .095, r * Math.sin(a), 2, random() * 1.8 + .45, random());
  }
  // Soft pools of light behind selected sparks, using the same projection and motion.
  for (let i = 0; i < 165; i++) {
    const u = Math.sqrt(random());
    const a = u * TAU * 4.55 + 1.1;
    const r = .12 + u * 5.12;
    add(r * Math.cos(a), 6.34 - 11.9 * u, r * Math.sin(a), 3, 10 + random() * 11, u);
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, data] of Object.entries({position, galaxy, heart, traits})) {
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, name === 'traits' ? 4 : 3));
  }
  const uniforms = {
    weights: {value: weights},
    clock: {value: 0},
    night: {value: 1},
    pixelScale: {value: 1},
    aspect: {value: 1},
    cursor: {value: new THREE.Vector2(4, 4)},
    pulse: {value: new THREE.Vector3(0, 0, -5)},
    intro: {value: 0},
  };
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
  });
  const cloud = new THREE.Points(geometry, material);
  cloud.frustumCulled = false;
  world.add(cloud);
  return {
    uniforms,
    setNight(value) {
      uniforms.night.value = Number(value);
      material.blending = value ? THREE.AdditiveBlending : THREE.NormalBlending;
      material.needsUpdate = true;
    },
  };
}

const vertex = `
  attribute vec3 galaxy, heart;
  attribute vec4 traits;
  uniform vec3 weights, pulse;
  uniform vec2 cursor;
  uniform float clock, night, pixelScale, aspect, intro;
  varying vec3 tint;
  varying float intensity, flare;

  void main() {
    float kind = traits.x, size = traits.y, hue = traits.z, seed = traits.w;
    float phase = seed * 62.83;
    float blink = .5 + .5 * sin(clock * (1.2 + seed * 2.) + phase);
    float twinkle = pow(blink, 8.);
    float arrival = smoothstep(.0, .51, intro - seed * .16 - (position.y + 6.) * .023);
    vec3 p = position;
    if (kind == 2.) {
      float spin = clock * (.07 + .03 * hue);
      p.xz = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * p.xz;
    }
    p += sin(p.zxy * 2. + clock + phase) * .024;
    p = p * weights.x + galaxy * weights.y + heart * weights.z * (1. + .016 * sin(clock * 3.));
    float flight = (1. - arrival) * weights.x;
    p += vec3(sin(phase + flight * 2.8), cos(phase * .65), cos(phase + flight * 2.8)) * flight * (8. + seed * 8.);

    vec4 view = modelViewMatrix * vec4(p, 1.);
    vec4 clip = projectionMatrix * view;
    vec2 ratio = vec2(aspect, 1.);
    vec2 at = clip.xy / clip.w;
    vec2 delta = (at - cursor) * ratio;
    float bend = exp(-dot(delta, delta) * 78.);
    float age = clock - pulse.z;
    vec2 offset = (at - pulse.xy) * ratio;
    float wave = exp(-pow(abs(length(offset) - age * .86) * 10., 2.)) * max(0., 1. - age * .53);
    clip.xy += clip.w * (delta * bend * .85 + offset / max(.015, length(offset)) * wave * (.014 + .048 * seed)) / ratio;
    gl_Position = clip;

    float front = smoothstep(-3.2, 3.2, view.z + length(modelViewMatrix[3].xyz));
    vec3 gold = vec3(1., .63, .23);
    vec3 ice = mix(vec3(.016,.13,.32), vec3(.39,1.,.87), hue * hue);
    tint = hue > .95 ? gold : ice;
    float strength = .24 + .38 * front + .30 * twinkle;
    flare = step(4., size);
    if (kind > .5 && kind < 1.5) {
      float sweep = pow(.5 + .5 * cos(hue * 34. + 2.4 * clock), 12.);
      tint = mix(gold, vec3(1.,.86,.53), sweep);
      strength = (.27 + .54 * front + .5 * twinkle + .56 * sweep) * (.16 + .84 * front);
    } else if (kind == 2.) {
      tint = hue > .64 ? gold : vec3(.19,.6,1.);
      strength = .10 + .36 * twinkle;
    }
    if (kind == 3.) {
      tint = gold;
      strength = (.085 + .27 * twinkle) * front * night * weights.x;
      flare = 0.;
    } else if (flare > .5) {
      tint = seed < .6 ? vec3(1.,.69,.27) : vec3(.64,.93,1.);
      strength = .36 + 1.5 * twinkle;
    }
    tint = mix(tint, mix(vec3(1.,.14,.35), vec3(1.,.65,.35), seed), weights.z * .91);
    tint = mix(tint, vec3(.46,.53,1.), weights.y * .55);
    float shimmer = wave * (.16 + .54 * twinkle) + bend * .36;
    tint = mix(tint, vec3(1., .72, .28), min(1., shimmer));
    if (night < .5) {
      tint *= vec3(.26,.58,.76);
      if (kind == 1. || hue > .95) tint = vec3(.88,.51,.13);
      strength *= 1.55;
    }
    intensity = strength * (1. + .12 * wave + .08 * bend) * (1. - flight * .72);
    intensity *= 1. - .42 * weights.z - .27 * weights.y;
    gl_PointSize = clamp(size * pixelScale / -view.z * (1. + .37 * twinkle + .07 * wave), 1., 62.);
  }
`;

const fragment = `
  varying vec3 tint;
  varying float intensity, flare;
  void main() {
    vec2 p = gl_PointCoord * 2. - 1.;
    float r2 = dot(p,p);
    if (r2 > 1.) discard;
    float glow = exp(-5. * r2);
    if (flare > .5) {
      float rays = exp(-55. * min(abs(p.x),abs(p.y))) * (1. - sqrt(r2));
      glow = .16 * glow + exp(-84. * r2) + .66 * rays;
    }
    gl_FragColor = vec4(tint, glow * intensity);
  }
`;
