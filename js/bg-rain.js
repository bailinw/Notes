/* Lume 风格雨滴水珠背景 —— WebGL2 着色器移植版（无依赖）
 * 背景图地址从 CSS 变量 --app-bg-image 读取，纯 CSS 即可换图。
 * 不支持 WebGL2 时自动隐藏画布，由 .bg-fallback 静态模糊图兜底。
 */
(function () {
  var canvas = document.getElementById('bgCanvas');
  if (!canvas) return;

  var gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: false });
  if (!gl) {
    canvas.style.display = 'none';
    document.body.classList.add('no-webgl');
    return;
  }

  function getBgImage() {
    var v = (getComputedStyle(document.documentElement).getPropertyValue('--app-bg-image') || '').trim();
    if (!v || v === 'none') return '';
    var m = v.match(/url\(["']?(.*?)["']?\)/);
    return m ? m[1] : v;
  }

  /* ===== 顶点着色器 ===== */
  var VS = '#version 300 es\n' +
    'in vec4 a_position;\n' +
    'void main() { gl_Position = a_position; }\n';

  /* ===== 片元着色器（移植自 Lume RainBackground） ===== */
  var FS = '#version 300 es\n' +
    'precision highp float;\n' +
    'uniform vec3 iResolution;\n' +
    'uniform float iTime;\n' +
    'uniform vec4 iMouse;\n' +
    'uniform sampler2D iChannel0;\n' +
    'out vec4 fragColor;\n' +
    '#define S(a, b, t) smoothstep(a, b, t)\n' +
    '#define USE_POST_PROCESSING\n' +
    'vec3 N13(float p) {\n' +
    '   vec3 p3 = fract(vec3(p) * vec3(.1031,.11369,.13787));\n' +
    '   p3 += dot(p3, p3.yzx + 19.19);\n' +
    '   return fract(vec3((p3.x + p3.y)*p3.z, (p3.x+p3.z)*p3.y, (p3.y+p3.z)*p3.x));\n' +
    '}\n' +
    'float N(float t) { return fract(sin(t*12345.564)*7658.76); }\n' +
    'float Saw(float b, float t) { return S(0., b, t)*S(1., b, t); }\n' +
    'vec2 DropLayer2(vec2 uv, float t) {\n' +
    '    vec2 UV = uv;\n' +
    '    uv.y += t*0.75;\n' +
    '    vec2 a = vec2(6., 1.);\n' +
    '    vec2 grid = a*2.;\n' +
    '    vec2 id = floor(uv*grid);\n' +
    '    float colShift = N(id.x);\n' +
    '    uv.y += colShift;\n' +
    '    id = floor(uv*grid);\n' +
    '    vec3 n = N13(id.x*35.2+id.y*2376.1);\n' +
    '    vec2 st = fract(uv*grid)-vec2(.5, 0.0);\n' +
    '    float x = n.x-.5;\n' +
    '    float y = UV.y*20.;\n' +
    '    float wiggle = sin(y+sin(y));\n' +
    '    x += wiggle*(.5-abs(x))*(n.z-.5);\n' +
    '    x *= .7;\n' +
    '    float ti = fract(t+n.z);\n' +
    '    y = (Saw(.85, ti)-.5)*.9+.5;\n' +
    '    vec2 p = vec2(x, y);\n' +
    '    float d = length((st-p)*a.yx);\n' +
    '    float mainDrop = S(.4, .0, d);\n' +
    '    float r = sqrt(S(1., y, st.y));\n' +
    '    float cd = abs(st.x-x);\n' +
    '    float trail = S(.23*r, .15*r*r, cd);\n' +
    '    float trailFront = S(-.02, .02, st.y-y);\n' +
    '    trail *= trailFront*r*r;\n' +
    '    y = UV.y;\n' +
    '    float trail2 = S(.2*r, .0, cd);\n' +
    '    float droplets = max(0., (sin(y*(1.-y)*120.)-st.y))*trail2*trailFront*n.z;\n' +
    '    y = fract(y*10.)+(st.y-.5);\n' +
    '    float dd = length(st-vec2(x, y));\n' +
    '    droplets = S(.3, 0., dd);\n' +
    '    float m = mainDrop+droplets*r*trailFront;\n' +
    '    return vec2(m, trail);\n' +
    '}\n' +
    'float StaticDrops(vec2 uv, float t) {\n' +
    '    uv *= 40.;\n' +
    '    vec2 id = floor(uv);\n' +
    '    uv = fract(uv)-.5;\n' +
    '    vec3 n = N13(id.x*107.45+id.y*3543.654);\n' +
    '    vec2 p = (n.xy-.5)*.7;\n' +
    '    float d = length(uv-p);\n' +
    '    float fade = Saw(.025, fract(t+n.z));\n' +
    '    float c = S(.3, 0., d)*fract(n.z*10.)*fade;\n' +
    '    return c;\n' +
    '}\n' +
    'vec2 Drops(vec2 uv, float t, float l0, float l1, float l2) {\n' +
    '    float s = StaticDrops(uv, t)*l0;\n' +
    '    vec2 m1 = DropLayer2(uv, t)*l1;\n' +
    '    vec2 m2 = DropLayer2(uv*1.85, t)*l2;\n' +
    '    float c = s+m1.x+m2.x;\n' +
    '    c = S(.3, 1., c);\n' +
    '    return vec2(c, max(m1.y*l0, m2.y*l1));\n' +
    '}\n' +
    'void mainImage( out vec4 fragColor, in vec2 fragCoord )\n' +
    '{\n' +
    '    vec2 uv = (fragCoord.xy-.5*iResolution.xy) / iResolution.y;\n' +
    '    vec2 UV = fragCoord.xy/iResolution.xy;\n' +
    '    vec3 M = iMouse.xyz/iResolution.xyz;\n' +
    '    float T = iTime+M.x*2.;\n' +
    '    float t = T*.2;\n' +
    '    float rainAmount = iMouse.z>0. ? M.y : sin(T*.05)*.3+.7;\n' +
    '    float maxBlur = mix(3., 6., rainAmount);\n' +
    '    float minBlur = 2.;\n' +
    '    float zoom = 0.0;\n' +
    '    uv *= 0.4;\n' +
    '    float staticDrops = S(-.5, 1., rainAmount)*2.;\n' +
    '    float layer1 = S(.25, .75, rainAmount);\n' +
    '    float layer2 = S(.0, .5, rainAmount);\n' +
    '    vec2 c = Drops(uv, t, staticDrops, layer1, layer2);\n' +
    '    vec2 e = vec2(.001, 0.);\n' +
    '    float cx = Drops(uv+e, t, staticDrops, layer1, layer2).x;\n' +
    '    float cy = Drops(uv+e.yx, t, staticDrops, layer1, layer2).x;\n' +
    '    vec2 n = vec2(cx-c.x, cy-c.x);\n' +
    '    float focus = mix(maxBlur-c.y, minBlur, S(.1, .2, c.x));\n' +
    '    vec3 col = textureLod(iChannel0, UV+n, focus).rgb;\n' +
    '    #ifdef USE_POST_PROCESSING\n' +
    '    t = (T+3.)*.5;\n' +
    '    float colFade = sin(t*.2)*.5+.5;\n' +
    '    col *= mix(vec3(1.), vec3(.8, .9, 1.3), colFade);\n' +
    '    float fade = S(0., 3., T);\n' +
    '    float lightning = 0.0;\n' +
    '    col *= 1.+lightning*fade;\n' +
    '    col *= 1.-dot(UV-=.5, UV);\n' +
    '    col *= fade;\n' +
    '    #endif\n' +
    '    fragColor = vec4(col, 1.);\n' +
    '}\n' +
    'void main() { mainImage(fragColor, gl_FragCoord.xy); }\n';

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error('[bg-rain] shader compile error:', gl.getShaderInfoLog(s));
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
  var uCh = gl.getUniformLocation(program, 'iChannel0');

  var texture = gl.createTexture();
  var texReady = false;
  var img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = function () {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    texReady = true;
  };
  img.onerror = function () {
    canvas.style.display = 'none';
    document.body.classList.add('no-webgl');
  };
  var src = getBgImage();
  if (src) {
    img.src = src;
  } else {
    canvas.style.display = 'none';
    document.body.classList.add('no-webgl');
  }

  /* 鼠标/触摸不影响雨滴：iMouse 恒为 0，动画纯由时间驱动 */
  var targetFPS = 30;
  var frameInterval = 1000 / targetFPS;
  var last = 0;
  var start = performance.now();
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);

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
    if (texReady) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(uCh, 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    requestAnimationFrame(render);
  }
  requestAnimationFrame(render);
})();