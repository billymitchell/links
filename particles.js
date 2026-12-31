// A field of particles on a folded, flowing surface. All coordinates are local
// to the canvas, which runs a little past the header. Keep the page usable even when WebGL is disabled.
(() => {
  const header = document.querySelector('header');
  const canvas = header.querySelector('canvas');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false });
  // iOS has no Low Power Mode API, but it refuses to autoplay even a silent
  // video while the mode is on. A tiny black clip tells us which state we're in.
  const probe = 'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAMpbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAAZAAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAlN0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAAZAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAABAAAAAQAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAGQAAAAAAABAAAAAAHLbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAoAAAAEABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABdm1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAATZzdGJsAAAAtnN0c2QAAAAAAAAAAQAAAKZhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAABAAEABIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAALGF2Y0MBQsAK/+EAFWdCwAraewEQAAADABAAAAMAoPEiagEABGjOPIAAAAAQcGFzcAAAAAEAAAABAAAAFGJ0cnQAAAAAAAAz9AAAM/QAAAAYc3R0cwAAAAAAAAABAAAAAgAACAAAAAAUc3RzcwAAAAAAAAABAAAAAQAAABxzdHNjAAAAAAAAAAEAAAABAAAAAgAAAAEAAAAcc3RzegAAAAAAAAAAAAAAAgAAApAAAAAJAAAAFHN0Y28AAAAAAAAAAQAAA1kAAABidWR0YQAAAFptZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAAC1pbHN0AAAAJal0b28AAAAdZGF0YQAAAAEAAAAATGF2ZjYwLjE2LjEwMQAAAAhmcmVlAAACoW1kYXQAAAJ6BgX//3bcRem95tlIt5Ys2CDZI+7veDI2NCAtIGNvcmUgMTY0IHIzMTA4IDMxZTE5ZjkgLSBILjI2NC9NUEVHLTQgQVZDIGNvZGVjIC0gQ29weWxlZnQgMjAwMy0yMDIzIC0gaHR0cDovL3d3dy52aWRlb2xhbi5vcmcveDI2NC5odG1sIC0gb3B0aW9uczogY2FiYWM9MCByZWY9MSBkZWJsb2NrPTE6MDowIGFuYWx5c2U9MHgxOjB4MSBtZT1oZXggc3VibWU9MiBwc3k9MSBwc3lfcmQ9MS4wMDowLjAwIG1peGVkX3JlZj0wIG1lX3JhbmdlPTE2IGNocm9tYV9tZT0xIHRyZWxsaXM9MCA4eDhkY3Q9MCBjcW09MCBkZWFkem9uZT0yMSwxMSBmYXN0X3Bza2lwPTEgY2hyb21hX3FwX29mZnNldD0wIHRocmVhZHM9MSBsb29rYWhlYWRfdGhyZWFkcz0xIHNsaWNlZF90aHJlYWRzPTAgbnI9MCBkZWNpbWF0ZT0xIGludGVybGFjZWQ9MCBibHVyYXlfY29tcGF0PTAgc3RpdGNoYWJsZT0xIGNvbnN0cmFpbmVkX2ludHJhPTAgYmZyYW1lcz0wIHdlaWdodHA9MCBrZXlpbnQ9MjUwIGtleWludF9taW49NSBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTEwIHJjPWNyZiBtYnRyZWU9MSBjcmY9MjMuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAAA5liIQE////D0UAASa/gAAAAAVBmiAS9Q==';
  let lowPower = false;
  let paused = motion.matches;
  let visible = true, frame = 0, last = 0, time = 0;
  let x = 0, y = 0, tx = 0, ty = 0, impulse = 0, touch = 0;
  let draw;

  function createRenderer() {
    const program = gl.createProgram();
    function shader(type, source) {
      const part = gl.createShader(type);
      gl.shaderSource(part, source);
      gl.compileShader(part);
      if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part));
      gl.attachShader(program, part);
      gl.deleteShader(part);
    }
    shader(gl.VERTEX_SHADER, `
      attribute vec4 seed;
      uniform float t, scale;
      uniform vec3 pointer;
      varying vec4 tint;

      float hash(vec2 p) {
        vec3 a = fract(p.xyx * vec3(.1031,.1030,.0973));
        a += dot(a,a.yzx + 33.33);
        return fract((a.x+a.y)*a.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.0),f.x),f.y)-.5;
      }
      void main() {
        float u = seed.x, v = seed.y, s = seed.z, k = seed.w;
        float phase = t*.54;
        float depth = 1.0/(1.0-.28*v);
        float drift = sin(3.2*u+2.6*v+phase);
        float fold = sin(4.6*u-2.8*v-phase+drift);
        float grain = noise(vec2(3.0*u+phase,3.3*v+drift)) +
                      .35*noise(vec2(9.0*u,9.0*v-phase));
        float height = .15*drift+.105*fold+.16*grain;
        vec2 p = vec2(u+.05*fold, height-.28*v)*depth;
        p.y -= .67;
        p += pointer.xy*vec2(.09,.08)*depth;
        float distanceToTouch = length(p-pointer.xy);
        p.y += .16*pointer.z*exp(-2.7*distanceToTouch)*sin(distanceToTouch*15.0-t*5.0);
        // Scatter a fraction of the surface into suspended, slowly drifting dust.
        float dust = pow(s,9.0);
        p.y += dust*(.5+.35*sin(phase+k*28.0)+.12*v);
        p.x += .12*dust*cos(k*18.0+phase);
        p += vec2(k-.5,s-.5)*.013;
        float shade = smoothstep(-1.0,1.0,p.x+.38*fold);
        vec3 color = mix(vec3(.09,.67,.294),vec3(.02,.502,.761),shade);
        color = mix(color,vec3(.50,.714,.863),.35*smoothstep(.08,.27,height));
        float light = (.35+.55*k)*(.75+.25*fold)*(1.0-.58*dust);
        light *= 1.0-.84*smoothstep(-.34,.02,p.y);
        tint = vec4(color,light);
        gl_Position = vec4(p,0.0,1.0);
        gl_PointSize = max(1.0,scale*(1.0+1.7*k*k)*depth);
      }`);
    shader(gl.FRAGMENT_SHADER, `
      precision mediump float;
      varying vec4 tint;
      void main() {
        vec2 delta = gl_PointCoord*2.0-1.0;
        float coverage = 1.0-smoothstep(.15,1.0,dot(delta,delta));
        gl_FragColor = vec4(tint.rgb,tint.a*coverage);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const attr = gl.getAttribLocation(program,'seed');
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr,4,gl.FLOAT,false,0,0);
    const clock = gl.getUniformLocation(program,'t');
    const pointer = gl.getUniformLocation(program,'pointer');
    const scale = gl.getUniformLocation(program,'scale');
    let count = 0;
    return () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const ratio = Math.min(devicePixelRatio || 1,2);
      const width = Math.round(w*ratio), height = Math.round(h*ratio);
      if (!count || canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0,0,width,height);
        const cols = Math.max(130,Math.min(340,Math.round(w*.42)));
        const rows = Math.max(62,Math.min(140,Math.round(h*.14)));
        count = cols*rows;
        const seeds = new Float32Array(count*4);
        for (let i=0;i<count;i++) {
          seeds[i*4] = ((i%cols)/cols-.5)*3.0;
          seeds[i*4+1] = 2*Math.floor(i/cols)/rows-1;
          seeds[i*4+2] = Math.random();
          seeds[i*4+3] = Math.random();
        }
        gl.bufferData(gl.ARRAY_BUFFER,seeds,gl.STATIC_DRAW);
        gl.uniform1f(scale,ratio*Math.max(1.25,w/cols*.64));
      }
      gl.uniform1f(clock,time);
      gl.uniform3f(pointer,x,y,impulse);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS,0,count);
    };
  }

  function render(now) {
    frame = 0;
    if (document.hidden || !visible || !draw) return;
    const dt = last ? Math.min((now-last)/1000,.06) : 0;
    last = now;
    if (!paused) {
      time += dt;
      const ease = 1-Math.exp(-6*dt);
      x += (tx-x)*ease;
      y += (ty-y)*ease;
      impulse *= Math.exp(-1.6*dt);
      if (touch && now-touch>700) tx = ty = 0;
      frame = requestAnimationFrame(render);
    }
    draw();
  }
  function refresh() {
    cancelAnimationFrame(frame);
    last = 0;
    frame = requestAnimationFrame(render);
  }
  function settle() {
    const next = motion.matches || lowPower;
    if (next !== paused) { paused = next; refresh(); }
  }
  function checkPower() {
    if (document.hidden || !matchMedia('(pointer: coarse)').matches) return;
    const video = document.createElement('video');
    video.muted = video.playsInline = true;
    video.setAttribute('muted','');
    video.setAttribute('playsinline','');
    video.src = probe;
    const done = low => { lowPower = low; video.removeAttribute('src'); video.load(); settle(); };
    const attempt = video.play();
    if (attempt) attempt.then(()=>done(false),error=>done(error.name==='NotAllowedError'));
  }
  function interact(e) {
    if (paused || e.target.closest('a')) return;
    const rect = canvas.getBoundingClientRect();
    tx = 2*(e.clientX-rect.left)/rect.width-1;
    ty = 1-2*(e.clientY-rect.top)/rect.height;
    touch = e.pointerType==='touch' ? performance.now() : 0;
    impulse = e.type==='pointerdown' ? 2 : Math.max(1,impulse);
  }
  function init() {
    if (!gl) return;
    try {
      draw = createRenderer();
      refresh();
      checkPower();
    } catch (error) {
      console.warn('Particle renderer unavailable',error);
    }
  }
  motion.addEventListener('change',settle);
  header.addEventListener('pointermove',interact,{passive:true});
  header.addEventListener('pointerdown',interact,{passive:true});
  header.addEventListener('pointerleave',()=>{ if (!touch) tx = ty = 0; });
  document.addEventListener('visibilitychange',()=>{ refresh(); checkPower(); });
  new ResizeObserver(refresh).observe(canvas);
  new IntersectionObserver(([entry])=>{ visible = entry.isIntersecting; refresh(); }).observe(canvas);
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    draw = null;
    cancelAnimationFrame(frame);
  });
  canvas.addEventListener('webglcontextrestored',init);
  init();
})();
