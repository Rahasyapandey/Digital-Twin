import { randGen, floor } from '../../shared/math.js';
import { cpuRenderer } from './software.js';
import { vertex, fragment } from './shaders.js';

function textureData() {
  const fillNoise = randGen(70),
    arr = new Uint8Array(512 * 512);
  for (let i = 0; i < arr.length; i++) arr[i] = floor(fillNoise() * 256);
  return arr;
}
function makeRenderer(surface, landscape) {
  const gl = surface.getContext('webgl', {
    alpha: false,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  if (!gl) return cpuRenderer(surface, landscape);
  const program = gl.createProgram();
  for (const [format, src] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const sh = gl.createShader(format);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program, sh);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const loc = (n) => gl.getUniformLocation(program, n);
  const attrib = ['pos', 'color', 'kind'].map((k) => gl.getAttribLocation(program, k));
  const bg = gl.createBuffer(),
    dynamic = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bg);
  gl.bufferData(gl.ARRAY_BUFFER, landscape, gl.STATIC_DRAW);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.LUMINANCE,
    512,
    512,
    0,
    gl.LUMINANCE,
    gl.UNSIGNED_BYTE,
    textureData(),
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  function bind(buf) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    attrib.forEach((a, i) => {
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, i === 2 ? 1 : 3, gl.FLOAT, false, 28, i * 12);
    });
  }
  return (cam, objects) => {
    gl.viewport(0, 0, surface.width, surface.height);
    gl.clearColor(0.04, 0.075, 0.09, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    for (const [n, k] of [
      ['eye', 'eye'],
      ['side', 'right'],
      ['forward', 'forward'],
      ['up', 'up'],
      ['vehicle', 'vehicle'],
    ])
      gl.uniform3fv(loc(n), cam[k]);
    gl.uniform3fv(loc('lightPos[0]'), cam.lampList.flat());
    gl.uniform1f(loc('focal'), cam.f);
    gl.uniform1f(loc('dust'), cam.dust);
    gl.uniform1f(loc('cabin'), cam.cab);
    bind(bg);
    gl.drawArrays(gl.TRIANGLES, 0, landscape.length / 7);
    bind(dynamic);
    gl.bufferData(gl.ARRAY_BUFFER, objects.data, gl.STREAM_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, objects.opaque);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, objects.opaque, objects.data.length / 7 - objects.opaque);
    gl.depthMask(true);
  };
}

export { makeRenderer, textureData };
