import * as T from 'three';
// Small repeatable material maps keep the file self-contained. Values are linear.
const maps = new Map();
export function surface(name) {
  if (maps.has(name)) return maps.get(name);
  const rock = name === 'rock',
    rubber = name === 'rubber',
    n = 128;
  const grain = new Uint8Array(n * n * 4),
    height = new Uint8Array(n * n * 4),
    rough = new Uint8Array(n * n * 4);
  let seed = 119;
  const noise = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const idx = (j * n + i) * 4,
        x = (i / n) * Math.PI * 2,
        y = (j / n) * Math.PI * 2;
      const dust =
        0.32 +
        0.14 * Math.sin(4 * x + 2 * Math.sin(y)) +
        0.15 * Math.cos(y * 8 + 2 * Math.cos(x)) +
        0.36 * noise();
      const line = !rock && j % 13 === 0 && i % 37 < 9 ? 1 : 0;
      const base = rock ? 175 + 74 * dust : rubber ? 150 + 94 * dust : 221 + 31 * dust - line * 35;
      grain.set([base, base, base, 255], idx);
      const h = 36 + 158 * dust + noise() * 34 - line * 26;
      height.set([h, h, h, 255], idx);
      rough.set([218, 167 + dust * 83, 228, 255], idx);
    }
  const texture = (bytes) => {
    const tex = new T.DataTexture(bytes, n, n);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipMapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    tex.userData.shared = true;
    return tex;
  };
  const params = {
    map: texture(grain),
    bumpMap: texture(height),
    bumpScale: rock ? 0.037 : rubber ? 0.009 : 0.0018,
    roughnessMap: texture(rough),
  };
  maps.set(name, params);
  return params;
}
// Draw in linear light. Isolate highlights, blur at quarter resolution, then grade once.
export function finish(renderer) {
  if (renderer.soft) return (scene, camera) => renderer.render(scene, camera);
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const make = () =>
    new T.WebGLRenderTarget(1, 1, {
      type: hdr ? T.HalfFloatType : T.UnsignedByteType,
      depthBuffer: false,
    });
  const source = make(),
    a = make(),
    b = make();
  source.depthBuffer = true;
  source.samples = Math.min(2, renderer.capabilities.maxSamples);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    plane = new T.Mesh(new T.PlaneGeometry(2, 2));
  plane.frustumCulled = false;
  const screen = new T.Scene();
  screen.add(plane);
  const vec = new T.Vector2(),
    size = new T.Vector2();
  function pass(body) {
    return new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        image: { value: null },
        glow: { value: a.texture },
        stepUV: { value: vec },
        threshold: { value: hdr ? 1.16 : 0.89 },
      },
      vertexShader: 'varying vec2 u; void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:
        'varying vec2 u;uniform sampler2D image;uniform sampler2D glow;uniform vec2 stepUV;uniform float threshold;void main(){\n' +
        body +
        '\n}',
    });
  }
  const bright = pass(
    'vec3 col=vec3(0.);for(int i=0;i<4;i++){vec3 c=texture2D(image,u+stepUV*vec2(i<2?-1.:1.,mod(float(i),2.)*2.-1.)).rgb;float peak=max(c.r,max(c.g,c.b));col+=c*smoothstep(threshold,threshold+.21,peak);}gl_FragColor=vec4(col*.25,1.);',
  );
  const blur = pass(
    'vec3 c=texture2D(image,u).rgb*.227027;for(int i=-1;i<=1;i+=2){vec2 d=stepUV*float(i);c+=texture2D(image,u+d*1.384615).rgb*.316216;c+=texture2D(image,u+d*3.230769).rgb*.070270;}gl_FragColor=vec4(c,1.);',
  );
  const grade = pass(
    'vec4 base=texture2D(image,u);vec3 g=texture2D(glow,u).rgb;vec3 c=base.rgb;float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.08)*mix(vec3(.94,1.,1.085),vec3(1.055,1.012,.954),smoothstep(.03,.73,l));c=max(c,vec3(0.));c=(c*(1.+.17*c))/(1.+.48*c);c+=g*.61;c*=1.04-.32*dot(u-.5,u-.5);gl_FragColor=vec4(c,clamp(base.a+dot(g,vec3(.52)),0.,1.));\n#include <colorspace_fragment>',
  );
  function run(mat, tex, out) {
    plane.material = mat;
    mat.uniforms.image.value = tex;
    renderer.setRenderTarget(out);
    renderer.render(screen, camera);
  }
  return (scene, cam) => {
    renderer.getDrawingBufferSize(size);
    const w = Math.ceil(size.x / 4),
      h = Math.ceil(size.y / 4);
    source.setSize(size.x, size.y);
    a.setSize(w, h);
    b.setSize(w, h);
    renderer.setRenderTarget(source);
    renderer.render(scene, cam);
    vec.set(1 / size.x, 1 / size.y);
    run(bright, source.texture, a);
    vec.set(1 / w, 0);
    run(blur, a.texture, b);
    vec.set(0, 1 / h);
    run(blur, b.texture, a);
    run(grade, source.texture, null);
  };
}
