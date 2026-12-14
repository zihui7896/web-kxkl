import * as THREE from '../../vendor/three.module.js';
import { FLOWERS } from './geometry.js?v=veil-22';

const vertexShader = `
attribute vec2 petalUV;
uniform float progress, layer, angle, variation, breadth, inner, rose;
varying vec2 uvPetal;
varying vec3 viewPos;
varying float opening;

const float PI = 3.14159265;

void main() {
  float u = petalUV.x;
  float v = petalUV.y;
  uvPetal = vec2(u, v);
  float seed = angle * 3.87 + layer * 1.47;
  // A bend travels from the base to the rim. The two sides release at
  // slightly different times; the easing also makes scrubbing reversible.
  float delay = .051 * layer + .065 * variation + .05 * sin(seed);
  float localTime = progress - .15 * v - .045 * u * v * sin(seed);
  opening = smoothstep(delay - .15, .68 + .53 * delay, localTime);
  float flex = 4. * opening * (1. - opening);
  float lobe = sqrt(max(0., 1. - u*u));
  float margin = smoothstep(.52, 1., v);
  float curl = sin(PI * v * .88) * flex;
  float arch = 1. - (.24 - .034 * rose) * (1. - lobe);
  float scallop = .010 * sin(9.*u + seed) + .004 * sin(21.*u - seed)
                + .002 * sin(38.*u + seed * 2.);
  float t = v * (arch + (.018 * variation + scallop * (1. - .77*rose)) * margin);
  float fold = sin(u * 6. + t * 1.8 + seed) + .32 * sin(u * 14. - t * 2. + seed);
  float a = angle;
  float r, y;

  if (layer < 2.) {
    // The outer veil hangs from the receptacle, then turns up along the sides.
    float reach = (2.31 - .46 * layer) * (1. + .105 * variation);
    float lift = .58 + .38 * layer + .32 * cos(seed) + .68 * (1. - opening);
    float bend = sin(PI * t);
    r = reach * mix(.81, 1., opening) * t * (1. + .15 * bend);
    r += .07 * curl * cos(t * 3. + seed);
    r -= .085 * margin * cos(u * 4. + seed + 2. * opening);
    y = lift * t*t - (.24 - .13 * layer) * bend;
    y += t * (.27 * u*u + .24 * u * variation + .082 * fold);
    y += margin * (.13 * sin(u * 4. + seed) - .26 * opening * lobe + .027 * sin(u * 15. + seed));
    y += flex * t * .13 * sin(PI * t + seed + 2.2 * opening);
    y += t * t * .10 * sin(5. * t + u * 4. + 3.1 * opening + seed);
    y += t * .13 * sin(PI * t * 2. + seed + opening * 1.5);
    a += u * breadth * (.45 + .55 * sin(PI * v * .78)) + .21 * t * variation;
    a += flex * .06 * t * sin(seed + t * 2.);
  } else {
    // A shallow bowl encloses the heart. The upper lip curls progressively
    // without making the whole petal turn about a rigid hinge.
    float radius = mix(1.05, .14, inner) * (1. + .033 * variation);
    float shoulder = mix(2.57, 2.74, inner) - opening * mix(.64, .32, inner);
    shoulder -= rose * (.21 + .16 * inner);
    float arc = t * shoulder;
    float foot = inner * .57;
    float height = 1.75 + .045 * variation + .043 * sin(seed) + .055 * sin(PI * inner) - .17 * inner * inner;
    height += rose * (.13 * inner - .12);
    height -= (1. - inner) * opening * (.32 + .13 * rose);
    y = mix(foot, height, (1. - cos(arc)) / (1. - cos(shoulder)));
    r = radius * sin(arc) * (1. + .19 * opening * (1. - inner));
    float roll = smoothstep(.69, 1., v) * (.44 + .56 * opening);
    float scroll = u * (.115 + rose * (.072 + .16 * inner));
    r *= 1. + scroll * v + .036 * u * variation;
    r += radius * (fold * .028 * t + roll * (.06 + .12 * rose) * (1. - inner));
    y += (.023 + .018 * inner) * fold * t * (1. - .76 * rose);
    y += margin * (.035 * u * variation - .045 * rose * cos(3.*u + seed));
    y -= roll * (.064 + .11 * rose) * (1. - inner) * lobe;
    y += .05 * flex * t * sin(2. * u + seed + opening * PI);
    r += .045 * curl * cos(u * 3. + seed) * radius;
    a += u * breadth * (.79 + .21 * sin(v * 2.4));
    a += (.13 + rose * (.37 + .59 * inner)) * t + .085 * variation * t;
    a += margin * (.075 + .13 * rose) * opening;
  }
  vec3 p = vec3(cos(a) * r, y, sin(a) * r);
  vec4 view = modelViewMatrix * vec4(p, 1.);
  viewPos = view.xyz;
  gl_Position = projectionMatrix * view;
}`;

const surfaceShader = `
uniform vec3 petalColor, edgeColor;
uniform float layer, inner, rose, variation;
varying vec2 uvPetal;
varying vec3 viewPos;
varying float opening;
void main() {
  float u = uvPetal.x, t = uvPetal.y;
  vec3 N = normalize(cross(dFdx(viewPos), dFdy(viewPos)));
  vec3 V = normalize(-viewPos);
  float rim = pow(1. - abs(dot(N, V)), 2.);
  float key = .5 + .5 * dot(N, normalize(vec3(-.52, .76, .39)));
  float fiber = u * 118. + .75 * sin(6.*t + 9.*u);
  float vein = cos(fiber) * (1. - smoothstep(.9, 3., fwidth(fiber)));
  float rib = .5 + .5 * sin(u * 26. + 2.3*t + variation);
  float feather = smoothstep(.88, 1., t);
  float border = 1. - smoothstep(0., max(.001, fwidth(t) * 1.5), 1.-t);
  vec3 color;
  float alpha = 1.;
  if (layer < 2.) {
    float silk = smoothstep(.28, 1., t);
    color = mix(petalColor, edgeColor, .32 + key * .49 + .24 * rim);
    color += rose * (.10 + .16 * feather) * vec3(.5,.9,1.);
    alpha = .05 + layer * .054 + .39 * rim + .21 * feather + .16 * border;
    alpha += silk * (.07 * rib + .08 * key);
    alpha *= smoothstep(.012, .26, t);
  } else {
    float glow = smoothstep(.20, 1., t);
    float shadow = .68 + .29 * glow - inner * (.072 + .104 * rose);
    float facing = .62 * key + .22 * rim + .12 * rib + .04 * variation;
    float lightness = .18 + .42 * facing + .36 * glow + .025 * vein;
    color = mix(petalColor, edgeColor, lightness - rose * .21);
    color *= shadow + .07 * key + .03 * opening;
    color += (.087 + .055 * rose) * pow(rim, .7) + feather * (.022 + .054 * rose);
    color = mix(color, petalColor, border * .42);
    if (layer < 5.) {
      alpha = (.55 + .13 * (layer - 2.) + .17 * glow + .06 * rim);
      alpha *= smoothstep(.02, .32, t) * (1. - .72 * smoothstep(.76, 1., abs(u)));
    }
  }
  gl_FragColor = vec4(color, alpha);
}`;

const strandShader = `
uniform vec3 edgeColor, petalColor;
uniform float layer, rose;
varying vec2 uvPetal;
void main() {
  float seam = step(.9999, uvPetal.y);
  float veil = 1. - step(1.5, layer);
  float thread = .76 + .24 * sin(uvPetal.x * 47. + layer);
  float alpha = mix(.032, .23, veil) * thread + seam * .12;
  vec3 tint = mix(petalColor, edgeColor, veil * .77 + .10 + rose * .08);
  gl_FragColor = vec4(tint, alpha * smoothstep(.06, .37, uvPetal.y));
}`;

// The same UV grids can be shared by every petal. Per-petal uniforms change
// the shape without allocating fresh vertices for every frame or every layer.
function createGrid(strands) {
  const columns = strands ? 48 : 96;
  const rows = 48;
  const uv = [], indices = [];
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      uv.push(col / columns * 2 - 1, row / rows);
      const a = row * (columns + 1) + col;
      const b = a + columns + 1;
      if (strands) {
        if (row < rows) indices.push(a, b);
        if (row === rows && col < columns) indices.push(a, a + 1);
      } else if (row < rows && col < columns) {
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(uv.length / 2 * 3), 3));
  geometry.setAttribute('petalUV', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  return geometry;
}

export function makeVeilPetals(progressUniform, kind = 'lotus') {
  const group = new THREE.Group();
  const config = FLOWERS[kind];
  const surface = createGrid(false);
  const strands = createGrid(true);
  // Leave a gap over the stem, as in the opening frame of the film.
  const guardAngles = [2.06, 3.18, 4.18, 5.12, .02];
  const rose = kind === 'rose';
  const colors = {
    petalColor: {value: new THREE.Color(...config.color)},
    edgeColor: {value: new THREE.Color(...config.edge)}
  };
  config.counts.forEach((count, layer) => {
    const veil = layer < 2;
    const inner = Math.max(0, (layer - 2) / (config.counts.length - 3));
    for (let i = 0; i < count; i++) {
      const variation = Math.sin(i * 13.73 + layer * 3.37 + .83);
      const angle = layer === 0
        ? guardAngles[i]
        : i / count * 2 * Math.PI + layer * 2.39996 + variation * .102;
      const coverage = veil ? .91 : 1.46;
      const uniforms = {
        ...colors,
        progress: progressUniform,
        layer: {value: layer},
        angle: {value: angle},
        variation: {value: variation},
        breadth: {value: Math.PI / count * coverage * (1 + .08 * variation)},
        inner: {value: inner},
        rose: {value: Number(rose)}
      };
      const material = new THREE.ShaderMaterial({
        uniforms, vertexShader, fragmentShader: surfaceShader, side: THREE.DoubleSide,
        transparent: layer < 5, depthWrite: layer >= 5, forceSinglePass: true,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1
      });
      const mesh = new THREE.Mesh(surface, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = 8 - layer;
      const lines = new THREE.LineSegments(strands, new THREE.ShaderMaterial({
        uniforms, vertexShader, fragmentShader: strandShader, transparent: true, depthWrite: false
      }));
      lines.frustumCulled = false;
      lines.renderOrder = mesh.renderOrder + .1;
      mesh.add(lines);
      group.add(mesh);
    }
  });
  return group;
}
