/* 飘雪背景 —— WebGL2 着色器（移植自 Shadertoy "Just snow" by Andrew Baldwin）
 * 多层视差雪花 + 景深，纯过程化生成，不依赖纹理。
 * 背景图由 CSS 变量 --app-bg-image 控制，画布透明叠加在背景图之上。
 * 不支持 WebGL2 时自动隐藏画布，由 .bg-fallback 静态模糊图兜底。
 */
(function () {
  var canvas = document.getElementById('bgCanvas');
  if (!canvas) return;

  var gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: false });
  if (!gl) {
    canvas.style.display = 'none';
    document.body.classList.add('no-webgl');
    return;
  }

  /* ===== 顶点着色器 ===== */
  var VS = '#version 300 es\n' +
    'in vec4 a_position;\n' +
    'void main() { gl_Position = a_position; }\n';

  /* ===== 片元着色器（"Just snow" 原样保留；仅最终 alpha 取 acc，使无雪处透明、叠加在背景图上） ===== */
  var FS = '#version 300 es\n' +
    'precision highp float;\n' +
    'uniform vec3 iResolution;\n' +
    'uniform float iTime;\n' +
    'uniform vec4 iMouse;\n' +
    'out vec4 fragColor;\n' +
    '// Copyright (c) 2013 Andrew Baldwin (twitter: baldand, www: http://thndl.com)\n' +
    '// License = Attribution-NonCommercial-ShareAlike (http://creativecommons.org/licenses/by-nc-sa/3.0/deed.en_US)\n' +
    '\n' +
    '// "Just snow"\n' +
    '// Simple (but not cheap) snow made from multiple parallax layers with randomly positioned\n' +
    '// flakes and directions. Also includes a DoF effect. Pan around with mouse.\n' +
    '\n' +
    '#define LIGHT_SNOW // Comment this out for a blizzard\n' +
    '\n' +
    '#ifdef LIGHT_SNOW\n' +
    '\t#define LAYERS 50\n' +
    '\t#define DEPTH .5\n' +
    '\t#define WIDTH .3\n' +
    '\t#define SPEED .6\n' +
    '#else // BLIZZARD\n' +
    '\t#define LAYERS 200\n' +
    '\t#define DEPTH .1\n' +
    '\t#define WIDTH .8\n' +
    '\t#define SPEED 1.5\n' +
    '#endif\n' +
    '\n' +
    'void mainImage( out vec4 fragColor, in vec2 fragCoord )\n' +
    '{\n' +
    '\tconst mat3 p = mat3(13.323122,23.5112,21.71123,21.1212,28.7312,11.9312,21.8112,14.7212,61.3934);\n' +
    '\tvec2 uv = iMouse.xy/iResolution.xy + vec2(1.,iResolution.y/iResolution.x)*fragCoord.xy / iResolution.xy;\n' +
    '\tvec3 acc = vec3(0.0);\n' +
    '\tfloat dof = 5.*sin(iTime*.1);\n' +
    '\tfor (int i=0;i<LAYERS;i++) {\n' +
    '\t\tfloat fi = float(i);\n' +
    '\t\tvec2 q = uv*(1.+fi*DEPTH);\n' +
    '\t\tq += vec2(q.y*(WIDTH*mod(fi*7.238917,1.)-WIDTH*.5),SPEED*iTime/(1.+fi*DEPTH*.03));\n' +
    '\t\tvec3 n = vec3(floor(q),31.189+fi);\n' +
    '\t\tvec3 m = floor(n)*.00001 + fract(n);\n' +
    '\t\tvec3 mp = (31415.9+m)/fract(p*m);\n' +
    '\t\tvec3 r = fract(mp);\n' +
    '\t\tvec2 s = abs(mod(q,1.)-.5+.9*r.xy-.45);\n' +
    '\t\ts += .01*abs(2.*fract(10.*q.yx)-1.); \n' +
    '\t\tfloat d = .6*max(s.x-s.y,s.x+s.y)+max(s.x,s.y)-.01;\n' +
    '\t\tfloat edge = .005+.05*min(.5*abs(fi-5.-dof),1.);\n' +
    '\t\tacc += vec3(smoothstep(edge,-edge,d)*(r.x/(1.+.02*fi*DEPTH)));\n' +
    '\t}\n' +
    '\tfragColor = vec4(vec3(acc), clamp(acc.r, 0.0, 1.0));\n' +
    '}\n' +
    'void main() { mainImage(fragColor, gl_FragCoord.xy); }\n';

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error('[bg-snow] shader compile error:', gl.getShaderInfoLog(s));
    }
    return s;
  }

  var program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VS));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(program);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1
  ]), gl.STATIC_DRAW);

  var aPos = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  var uRes = gl.getUniformLocation(program, 'iResolution');
  var uTime = gl.getUniformLocation(program, 'iTime');
  var uMouse = gl.getUniformLocation(program, 'iMouse');

  /* 鼠标/触摸不偏移雪花：iMouse 恒为 0，动画纯由时间驱动（避免与界面操作冲突） */
  var targetFPS = 30;
  var frameInterval = 1000 / targetFPS;
  var last = 0;
  var start = performance.now();
  var dpr = Math.min(window.devicePixelRatio || 1, 2);

  function render(time) {
    var elapsed = time - last;
    if (elapsed < frameInterval) {
      requestAnimationFrame(render);
      return;
    }
    last = time - (elapsed % frameInterval);

    var w = Math.max(1, Math.floor(window.innerWidth * dpr));
    var h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniform3f(uRes, canvas.width, canvas.height, 1.0);
    gl.uniform1f(uTime, (time - start) / 1000.0);
    gl.uniform4f(uMouse, 0.0, 0.0, 0.0, 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    requestAnimationFrame(render);
  }
  requestAnimationFrame(render);
})();