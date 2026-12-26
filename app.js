/* Leah Rae Fine Art. Plain JavaScript, no libraries.
   To add a painting: run tools/make_assets.py, then add an entry to ART with its Shopify variant id. */
{
const STORE = 'https://leahrae-art.myshopify.com', PRICE = 20;
/* bobs: [centre x, centre y, radius x, radius y, sway x, sway y, speed] in 0..1 of the image. Each one drifts on its own. */
const ART = {
  canyon: { title: 'Canyon Cruise', variant: 46066327322851, border: '.39 × 2.6 in', w: 942, h: 1104, ripple: 0, flow: .02,
    lead: 'A white and orange sports car coming through a canyon.', alt: 'Painting of a white and orange sports car on a canyon road',
    colors: ['#df6b19', '#e39761', '#b8472e', '#805964', '#dad3c1', '#489cb8', '#217d94', '#163357'],
    bobs: [[.425, .535, .285, .14, .0004, .0011, 15]],
    spots: [['The car', .425, .54, 1.75, 'Orange roof and hood over pale blue and white bodywork, with blue glass.'], ['The rock face', .26, .2, 2, 'The canyon walls are broken into flat blocks of orange, rust and mauve.'], ['The road', .5, .84, 1.9, 'Teal, navy and burnt orange stripes sweep down through the foreground.'], ['The signature', .945, .965, 4, 'Signed in white in the bottom right corner.']] },
  float: { title: 'Float', variant: 46066283577571, border: '.39 × 2.1 in', w: 1102, h: 1345, ripple: 1, flow: .016,
    lead: 'Five hot air balloons over a mountain valley.', alt: 'Painting of five hot air balloons over mountains, pine trees and a river',
    colors: ['#b24956', '#e3b777', '#e4dab2', '#409370', '#154e4d', '#7dcbcd', '#1188a9', '#006ba5'],
    bobs: [[.333, .236, .15, .2, .003, .008, .8], [.102, .475, .09, .12, .004, .007, 1.05], [.594, .41, .065, .09, .005, .008, 1.2], [.743, .588, .05, .07, .004, .006, 1.35], [.855, .335, .26, .43, .002, .0055, .6]],
    spots: [['The big balloon', .84, .3, 1.8, 'Patches of blue, green, red and gold run down to a deep red mouth and basket.'], ['The peak', .5, .61, 2.2, 'Mint on the lit side, deep teal in the shade, with mist at the base.'], ['The river', .47, .9, 2.2, 'One bright blue bend between the orange hills and dark plants.'], ['The signature', .965, .965, 4, 'Signed in white in the bottom right corner.']] },
  tempest: { title: 'Gathering Tempest', variant: 46066323849443, border: '.39 × 2.3 in', w: 1102, h: 1301, ripple: 1, flow: .018, beam: [.722, .222],
    lead: 'A lighthouse on the rocks as a storm rolls in.', alt: 'Painting of a red and white lighthouse on a rocky shore under a stormy purple sky',
    colors: ['#c5b7ad', '#b98189', '#ad3c62', '#723b63', '#867095', '#4c5794', '#103268', '#4d92aa'],
    bobs: [[.153, .628, .05, .07, .003, .0035, 1.1]],
    spots: [['The lantern', .725, .23, 2.7, 'The warm yellow light is the brightest spot against a dark blue sky.'], ['The clouds', .2, .46, 2, 'Storm clouds stack up in indigo and mauve below a bank of cream.'], ['The sailboat', .155, .63, 3.4, 'A small teal sail and its reflection on pink water.'], ['The signature', .965, .965, 4, 'Signed in white in the bottom right corner.']] }
};
const IDS = Object.keys(ART), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const press = (els, on) => els.forEach(e => e.setAttribute('aria-pressed', e === on));

/* Images go through fetch so canvas can read their pixels; opened as a local file, it falls back to a plain load. */
const cache = {};
const load = src => cache[src] ??= (async () => {
  let url = src; try { const r = await fetch(src); if (r.ok) url = URL.createObjectURL(await r.blob()); } catch {}
  const i = new Image(); await new Promise((ok, no) => { i.onload = ok; i.onerror = no; i.src = url; }); return i;
})();

/* ---------- Brush: a row of bristles in solid color, used by the easel ---------- */
function brush(ctx, a, b, size, style, vary) {
  const len = Math.hypot(b.x - a.x, b.y - a.y); if (len < .5) return;
  const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len, n = Math.max(7, Math.round(size / 4));
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const seed = Math.sin(i * 91.7) * .5 + .5, o = (i / (n - 1) - .5) * size, edge = Math.abs(o) / size * 2;
    if (Math.random() < edge * edge * .14) continue;
    ctx.strokeStyle = vary ? vary[i % vary.length] : style;
    ctx.lineWidth = size / n * (1.5 + seed);
    const e = (seed - .5) * size * .18, ux = (b.x - a.x) / len * e, uy = (b.y - a.y) / len * e;
    ctx.beginPath(); ctx.moveTo(a.x + nx * o - ux, a.y + ny * o - uy); ctx.lineTo(b.x + nx * o + ux, b.y + ny * o + uy); ctx.stroke();
  }
}
/* Every touch point since the last frame; Safari can return an empty list, so fall back to the event itself */
const points = e => { const l = e.getCoalescedEvents?.(); return l?.length ? l : [e]; };
const picks = (box, fn, multi) => { box.innerHTML = IDS.map(i => `<button data-id="${i}" aria-pressed="false" aria-label="${ART[i].title}"><img src="img/${i}-s.jpg" alt=""></button>`).join(''); const b = [...box.children]; b.forEach(e => e.onclick = () => { if (!multi) press(b, e); fn(e.dataset.id, e); }); return b; };

/* ---------- Hero: paint color into the line drawing ---------- */
{
  const cv = $('#reveal'), c = cv.getContext('2d'), W = cv.width, H = cv.height;
  let art, line, now, run = 0, last;
  const cover = (img, ctx) => { const s = Math.max(W / img.width, H / img.height); ctx.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s); };
  /* Clips to the bristle shapes and draws the painting itself through them.
     Avoids canvas patterns: they can come out solid black on phones. */
  function reveal(a, b, size) {
    const len = Math.hypot(b.x - a.x, b.y - a.y); if (len < .5 || !art) return;
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, n = Math.round(size / 4);
    c.save(); c.beginPath();
    for (let i = 0; i < n; i++) {
      const seed = Math.sin(i * 91.7) * .5 + .5, o = (i / (n - 1) - .5) * size, edge = Math.abs(o) / size * 2;
      if (Math.random() < edge * edge * .14) continue;
      const w = size / n * (1.5 + seed) / 2, e = w + (seed - .5) * size * .18, l = o - w, r = o + w;
      const x0 = a.x - ux * e, y0 = a.y - uy * e, x1 = b.x + ux * e, y1 = b.y + uy * e;
      c.moveTo(x0 - uy * l, y0 + ux * l); c.lineTo(x1 - uy * l, y1 + ux * l); c.lineTo(x1 - uy * r, y1 + ux * r); c.lineTo(x0 - uy * r, y0 + ux * r); c.closePath();
    }
    c.clip(); cover(art, c); c.restore();
  }
  const blank = () => { c.fillStyle = '#fbf6ff'; c.fillRect(0, 0, W, H); cover(line, c); };
  /* A loose zigzag from top to bottom, the way you would block in a sky */
  const path = []; for (let y = -30, k = 0; y < H + 90; y += 62, k++) for (let t = 0; t <= 1; t += .125) path.push({ x: (k % 2 ? 1 - t : t) * (W + 120) - 60, y: y + t * 40 + Math.sin(t * 9 + k) * 16 });
  const seg = i => reveal(path[i - 1], path[i], 118);
  function auto(from, to, speed) {
    const me = ++run; let i = Math.max(1, from | 0); to = Math.min(path.length - 1, to | 0);
    if (still) { for (; i <= to; i++) seg(i); return; }
    const tick = () => { if (me !== run) return; for (let k = 0; k < speed && i <= to; k++) seg(i++); if (i <= to) requestAnimationFrame(tick); }; tick();
  }
  async function show(id, first) {
    now = id; run++;
    const [a, l] = await Promise.all([load(`img/${id}.jpg`), load(`img/${id}-line.png`)]); if (now !== id) return;
    art = a; line = l; blank();
    const n = path.length; if (first) { for (let i = 1; i < n * .36; i++) seg(i); auto(n * .36, n * .62, 1); } else auto(1, n * .62, 2);
  }
  const at = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; };
  cv.addEventListener('pointermove', e => { if (!art) return; for (const ev of points(e)) { const p = at(ev); if (last && Math.hypot(p.x - last.x, p.y - last.y) > 5) { reveal(last, p, 104); last = p; } last ??= p; } });
  cv.addEventListener('pointerdown', e => { last = at(e); reveal({ x: last.x - 30, y: last.y }, { x: last.x + 30, y: last.y + 6 }, 104); });
  for (const ev of ['pointerleave', 'pointerup', 'pointercancel']) cv.addEventListener(ev, () => last = null);
  $('#fill').onclick = () => art && auto(1, path.length, 3);
  $('#wipe').onclick = () => { run++; if (line) blank(); };
  const b = picks($('#heroPicks'), id => show(id)); press(b, b[1]); show('float', true);
}

/* ---------- Painting rooms: WebGL depth, drift, zoom and color picking ---------- */
const VS = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x,-p.y)*.5+.5;gl_Position=vec4(p,0,1);}';
const FS = `precision highp float;varying vec2 v;
uniform sampler2D art,map,line;uniform float t,zoom,mo,flow,ripple,pickOn,asp;uniform vec2 ptr,mid;uniform vec3 pick,beam;uniform vec4 bob[5];uniform vec3 sway[5];
vec3 yuv(vec3 c){float y=dot(c,vec3(.299,.587,.114));return vec3(y*.75,(c.b-y)*.95,(c.r-y)*1.15);}
void main(){
  vec2 uv=mid+(v-.5)/zoom;
  float d=texture2D(map,uv).r; uv+=ptr*(d-.35)*.034*mo;
  for(int i=0;i<5;i++){if(bob[i].z<=0.)continue;vec2 q=(uv-bob[i].xy)/bob[i].zw;float k=smoothstep(1.32,.96,length(q));float a=t*sway[i].z+float(i)*1.9;uv-=vec2(sin(a*.7)*sway[i].x,sin(a)*sway[i].y)*k*mo;}
  vec2 f=(texture2D(map,uv).gb*255.-128.)/127.; f*=step(.02,length(f));
  float wet=ripple*max(0.,-f.x); uv.x+=sin(uv.y*150.+t*1.7)*.0016*wet*mo; uv.y+=sin(uv.x*42.+t*1.3)*.0012*wet*mo;
  float a=fract(t*.11),b=fract(a+.5);
  vec3 c=mix(texture2D(art,uv-f*(a-.5)*flow*mo).rgb,texture2D(art,uv-f*(b-.5)*flow*mo).rgb,abs(2.*a-1.));
  if(beam.z>0.){vec2 q=(uv-beam.xy)*vec2(1.,asp);float s=t*.55,cs=cos(s),r=max(0.,sin(s)),x=q.x*sign(cs),L=abs(cs)*.95;
    float w=.013+x*.17,cone=step(.022,x)*smoothstep(w,w*.55,abs(q.y+x*.07))*smoothstep(L,L*.15,x)*smoothstep(.1,.5,abs(cs));
    c+=vec3(1.,.86,.55)*mo*(cone*.36+pow(r,5.)*exp(-dot(q,q)*150.)*.6+exp(-dot(q,q)*900.)*.18);}
  float hit=1.-smoothstep(.085,.15,distance(yuv(c),yuv(pick)));
  vec3 paper=mix(vec3(.984,.965,1.),vec3(.27,.21,.3),texture2D(line,uv).a);
  gl_FragColor=vec4(mix(c,mix(paper,c,hit),pickOn),1.);
}`;
const yuv = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const y = .299 * r + .587 * g + .114 * b; return [y * .75, (b - y) * .95, (r - y) * 1.15]; };
const near = (p, q) => Math.hypot(...yuv(p).map((x, i) => x - yuv(q)[i])) < .12;

class Room {
  constructor(el, id) {
    Object.assign(this, { el, id, a: ART[id], z: 1.05, zt: 1.05, m: [.5, .5], mt: [.5, .5], p: [0, 0], pt: [0, 0], mo: still ? 0 : 1, mot: still ? 0 : 1, pk: 0, pkt: 0, color: [0, 0, 0], t: IDS.indexOf(id) * 3, on: false });
    this.view = el.querySelector('.view'); this.tell = el.querySelector('.tell'); this.chips = [...el.querySelectorAll('.chips button')]; this.sw = [...el.querySelectorAll('.swatches button')]; this.ctell = el.querySelector('.ctell');
    this.chips.forEach((b, i) => b.onclick = () => { press(this.chips, b); const s = i ? this.a.spots[i - 1] : null; this.look(s); });
    this.sw.forEach((b, i) => b.onclick = () => this.isolate(this.pkt && b.ariaPressed === 'true' ? null : this.a.colors[i], b));
    this.mbtn = el.querySelector('.motion'); this.mbtn.onclick = () => { this.mot = this.mot ? 0 : 1; this.mbtn.textContent = this.mot ? 'Hold it still' : 'Let it move'; };
    this.view.addEventListener('pointermove', e => { const r = this.view.getBoundingClientRect(); this.pt = [(e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1]; });
    this.view.addEventListener('pointerleave', () => this.pt = [0, 0]);
    this.view.addEventListener('click', e => this.pickAt(e));
    this.start().catch(() => { this.chips.forEach(b => b.disabled = false); });
  }
  look(s) {
    this.zt = s ? s[3] : 1.05; const h = .5 / this.zt; this.mt = s ? [clamp(s[1], h, 1 - h), clamp(s[2], h, 1 - h)] : [.5, .5];
    this.tell.textContent = s ? s[4] : 'Move over the painting to look around in it.';
    if (!this.gl) { const i = this.view.querySelector('img'); i.style.transition = 'transform .8s'; i.style.transformOrigin = `${this.mt[0] * 100}% ${this.mt[1] * 100}%`; i.style.transform = `scale(${this.zt})`; }
    if (still) { this.z = this.zt; this.m = [...this.mt]; }
  }
  isolate(hex, btn) {
    this.sw.forEach(b => b.setAttribute('aria-pressed', b === btn && !!hex)); this.pkt = hex ? 1 : 0; if (still) this.pk = this.pkt;
    if (!hex) { this.ctell.textContent = 'Pick a color, or tap the painting, to see everywhere it shows up.'; return; }
    this.color = typeof hex === 'string' ? rgb(hex) : hex; let n = 0, d = this.px; if (d) for (let i = 0; i < d.length; i += 4) if (near([d[i], d[i + 1], d[i + 2]], this.color)) n++;
    const pct = d ? Math.round(n / (d.length / 4) * 100) : 0;
    this.ctell.textContent = !d ? 'Tap the color again to bring the painting back.' : pct < 1 ? 'This color covers less than 1% of the painting. Tap again to bring the rest back.' : `This color covers about ${pct}% of the painting. Tap again to bring the rest back.`;
  }
  pickAt(e) {
    if (this.pkt) return this.isolate(null); if (!this.px) return;
    const r = this.view.getBoundingClientRect(), x = this.m[0] + ((e.clientX - r.left) / r.width - .5) / this.z, y = this.m[1] + ((e.clientY - r.top) / r.height - .5) / this.z;
    const i = (clamp(y * this.ph | 0, 0, this.ph - 1) * this.pw + clamp(x * this.pw | 0, 0, this.pw - 1)) * 4; this.isolate([...this.px.slice(i, i + 3)]);
  }
  async start() {
    const [art, map, line] = await Promise.all(['.jpg', '-map.png', '-line.png'].map(s => load(`img/${this.id}${s}`)));
    try { this.pw = 160; this.ph = Math.round(160 * art.height / art.width); const c = document.createElement('canvas'); c.width = this.pw; c.height = this.ph; const x = c.getContext('2d'); x.drawImage(art, 0, 0, this.pw, this.ph); this.px = x.getImageData(0, 0, this.pw, this.ph).data; } catch {}
    const cv = this.view.querySelector('canvas'), gl = cv.getContext('webgl', { antialias: false, preserveDrawingBuffer: false }); if (!gl) return;
    const pr = gl.createProgram(); for (const [ty, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const o = gl.createShader(ty); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); gl.attachShader(pr, o); }
    gl.linkProgram(pr); gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr); gl.useProgram(pr); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const U = n => gl.getUniformLocation(pr, n); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    [['art', art], ['map', map], ['line', line]].forEach(([n, i], k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.uniform1i(U(n), k); });
    this.a.bobs.forEach((b, i) => { gl.uniform4f(U(`bob[${i}]`), ...b.slice(0, 4)); gl.uniform3f(U(`sway[${i}]`), ...b.slice(4)); });
    gl.uniform1f(U('flow'), this.a.flow); gl.uniform1f(U('ripple'), this.a.ripple); gl.uniform1f(U('asp'), this.a.h / this.a.w); gl.uniform3f(U('beam'), ...(this.a.beam || [0, 0]), this.a.beam ? 1 : 0);
    this.u = Object.fromEntries(['t', 'zoom', 'mo', 'ptr', 'mid', 'pick', 'pickOn'].map(n => [n, U(n)]));
    this.ro = new ResizeObserver(() => { const s = Math.min(devicePixelRatio, 2); cv.width = this.view.clientWidth * s; cv.height = this.view.clientHeight * s; gl.viewport(0, 0, cv.width, cv.height); if (!this.on) this.draw(0); }); this.gl = gl; this.ro.observe(this.view);
    this.io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !this.on) { this.on = true; this.last = performance.now(); requestAnimationFrame(n => this.tick(n)); } else if (!e.isIntersecting) this.on = false; }); this.io.observe(this.view);
    this.draw(0); this.view.classList.add('live');
  }
  tick(n) { if (!this.on) return; const dt = Math.min(.05, (n - this.last) / 1000); this.last = n; this.draw(dt); requestAnimationFrame(k => this.tick(k)); }
  draw(dt) {
    const g = this.gl, k = 1 - Math.exp(-dt * 4.5), L = (a, b) => a + (b - a) * k; this.t += dt;
    this.z = L(this.z, this.zt); this.mo = L(this.mo, this.mot); this.pk = L(this.pk, this.pkt); for (const i of [0, 1]) { this.m[i] = L(this.m[i], this.mt[i]); this.p[i] = L(this.p[i], this.pt[i]); }
    g.uniform1f(this.u.t, this.t); g.uniform1f(this.u.zoom, this.z); g.uniform1f(this.u.mo, this.mo); g.uniform1f(this.u.pickOn, this.pk); g.uniform2f(this.u.ptr, ...this.p); g.uniform2f(this.u.mid, ...this.m); g.uniform3f(this.u.pick, ...this.color.map(v => v / 255)); g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }
}
$('#paintings').innerHTML = IDS.map(i => { const a = ART[i]; return `<section class="room" data-id="${i}" aria-labelledby="t-${i}"><div class="wrap">
  <div class="view" style="--ar:${a.w / a.h}"><img src="img/${i}.jpg" width="${a.w}" height="${a.h}" alt="${a.alt}"><canvas aria-hidden="true"></canvas></div>
  <div><h2 id="t-${i}">${a.title}</h2><p class="lead">${a.lead}</p>
  <h3>Look closer</h3><div class="chips"><button aria-pressed="true">Whole painting</button>${a.spots.map(s => `<button aria-pressed="false">${s[0]}</button>`).join('')}</div><p class="tell" aria-live="polite">Move over the painting to look around in it.</p>
  <h3>Follow a color</h3><div class="swatches">${a.colors.map((c, k) => `<button style="--c:${c}" aria-pressed="false" aria-label="Show color ${k + 1} of ${a.colors.length}, ${c}"></button>`).join('')}</div><p class="tell ctell" aria-live="polite">Pick a color, or tap the painting, to see everywhere it shows up.</p>
  <div class="buy"><button class="btn add" data-id="${i}">Add the print, $${PRICE}</button><button class="link motion">${still ? 'Let it move' : 'Hold it still'}</button></div></div></div></section>`; }).join('');
const rooms = $$('.room').map(e => new Room(e, e.dataset.id));

/* ---------- Prints: tilt, semi gloss sheen, flip ---------- */
$('#cards').innerHTML = IDS.map(i => { const a = ART[i]; return `<article><div class="sheetbox"><button class="sheet" aria-label="Flip ${a.title} to see it hanging in a room"><span class="face a"><img src="img/${i}.jpg" alt="${a.title} print with its white border" loading="lazy"><span class="gloss"></span></span><span class="face b"><img src="img/${i}-room.jpg" alt="${a.title} print hanging above a sideboard" loading="lazy"></span></button><span class="dim x">13 in</span><span class="dim y">19 in</span></div>
  <div class="info"><h3>${a.title}</h3><p>Border: ${a.border}</p><div class="row"><button class="btn small add" data-id="${i}">Add to bag</button><button class="link flip">Flip it over</button></div></div></article>`; }).join('');
$$('#cards article').forEach(a => {
  const s = a.querySelector('.sheet'), f = a.querySelector('.flip'); let back = 0, rx = 0, ry = 0;
  const put = () => s.style.transform = `rotateX(${rx}deg) rotateY(${ry + back * 180}deg)`;
  const turn = () => { back ^= 1; rx = ry = 0; s.classList.remove('track'); s.classList.toggle('back', !!back); put(); f.textContent = back ? 'Back to the print' : 'Flip it over'; }; s.onclick = f.onclick = turn;
  if (!still) s.parentNode.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const r = s.parentNode.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; rx = (.5 - y) * 13; ry = (x - .5) * 17; s.style.setProperty('--gx', x * 100 + '%'); s.style.setProperty('--gy', y * 100 + '%'); s.style.setProperty('--go', 1); put(); setTimeout(() => s.matches(':hover') && s.classList.add('track'), 500); });
  s.parentNode.addEventListener('pointerleave', () => { rx = ry = 0; s.classList.remove('track'); s.style.setProperty('--go', .25); put(); });
});

/* ---------- Wall: 1 unit = 1 inch ---------- */
{
  const svg = $('#room'), FR = { 'No frame': null, Black: ['#1d1a20', '#3a3540'], Oak: ['#b98a58', '#d8b083'], White: ['#fdfcff', '#d9d3df'] }, WL = { Lilac: '#e5cffa', White: '#f4f1f6', Plum: '#5b3d6b', 'Canyon peach': '#eab08a', 'Balloon aqua': '#9fd6d6', 'Storm blue': '#33477f' };
  const st = { frame: 'Black', wall: 'Lilac', eve: false, own: null, k: 1, pos: { canyon: [44.5, 9], float: [65, 9], tempest: [85.5, 9] }, on: new Set(['float']) };
  const furniture = `<rect y="61" width="130" height="7" fill="#a58671"/><rect y="58.4" width="130" height="2.6" fill="#fff" opacity=".8"/><path d="M0 61H130V61.4H0ZM0 58.1H130V58.4H0Z" fill="#0002"/>
   <ellipse cx="65" cy="63.6" rx="46" ry="1.2" fill="#0003"/>
   <g><path d="M27 58 26 63.4H27.4L29 58ZM103 58 104 63.4H102.6L101 58Z" fill="#7a5138"/><rect x="22" y="40.6" width="86" height="18" rx=".6" fill="#c79a6f"/><rect x="21.3" y="39.6" width="87.4" height="1.6" rx=".4" fill="#dcb389"/><path d="M22 41.2H108V42H22Z" fill="#0002"/><path d="M43.5 42.6V57.4M65 42.6V57.4M86.5 42.6V57.4" stroke="#8b6040" stroke-width=".25"/><g fill="#5d3f2a"><circle cx="42" cy="49" r=".4"/><circle cx="63.5" cy="49" r=".4"/><circle cx="66.5" cy="49" r=".4"/><circle cx="88" cy="49" r=".4"/></g></g>
   <g transform="translate(-6.2 5.2)"><path d="M33.6 34.4C31.6 31.4 32.2 27.6 34.6 26.4H36.2C38.6 27.6 39.2 31.4 37.2 34.4Z" fill="#fbf6ff"/><path d="M36.2 26.4C38.6 27.6 39.2 31.4 37.2 34.4H35.4C37.4 31 37.4 28.4 35.6 26.4Z" fill="#b795d3"/><g transform="translate(28.2 14) scale(.0123)" fill="none" stroke="#201824" stroke-width="22" stroke-linecap="round"><use href="#leaf" fill="#409370"/><use href="#petals" fill="#fff"/><use href="#stems"/></g></g>
   <g transform="translate(4 5.2)"><rect x="50" y="32.5" width="11" height="1.9" rx=".2" fill="#723b63"/><rect x="51" y="30.9" width="9.4" height="1.6" rx=".2" fill="#1188a9"/><rect x="51.6" y="29.6" width="8" height="1.3" rx=".2" fill="#e3b777"/></g>
   <g transform="translate(26 5.2)"><ellipse cx="75" cy="34" rx="3" ry=".6" fill="#201824"/><path d="M74.6 34V23H75.4V34Z" fill="#201824"/><path d="M71.6 14.5H78.4L81 24H69Z" fill="var(--shade)"/><path d="M76.5 14.5H78.4L81 24H78Z" fill="#0001"/></g>`;
  const visible = () => { const r = svg.getBoundingClientRect(), s = Math.max(r.width / 130, r.height / 68), w = r.width / s, h = r.height / s; return [65 - w / 2, 34 - h / 2, 65 + w / 2, 34 + h / 2, s, r]; };
  function print(id) {
    const [x, y] = st.pos[id], f = FR[st.frame], b = f ? .9 : 0, a = ART[id], iw = 12.22, ih = iw * a.h / a.w;
    return `<g class="p" data-id="${id}" tabindex="0" role="img" aria-label="${a.title} on the wall. Use arrow keys to move it." transform="translate(${x} ${y}) scale(${st.k})"><g transform="translate(-6.5 0)">
      <rect x="${-b + .5}" y="${-b + .9}" width="${13 + b * 2}" height="${19 + b * 2}" fill="#000" opacity=".2"/>${f ? `<rect x="${-b}" y="${-b}" width="${13 + b * 2}" height="${19 + b * 2}" fill="${f[0]}"/><path d="M${-b} ${-b}H${13 + b}L13 0H0V19L${-b} ${19 + b}Z" fill="${f[1]}"/>` : ''}
      <rect width="13" height="19" fill="#fff"/><image href="img/${id}.jpg" x=".39" y="${(19 - ih) / 2}" width="${iw}" height="${ih}"/>${f ? '<path d="M0 0H7L2 19H0Z" fill="#fff" opacity=".07"/>' : ''}</g></g>`;
  }
  const draw = () => { const w = WL[st.wall];
    svg.innerHTML = `<defs><radialGradient id="lamp" gradientUnits="userSpaceOnUse" cx="101" cy="25" r="52"><stop stop-color="#ffdf9e" stop-opacity=".62"/><stop offset=".35" stop-color="#ffc978" stop-opacity=".2"/><stop offset="1" stop-color="#ffc978" stop-opacity="0"/></radialGradient></defs>` +
      (st.own ? `<image href="${st.own}" width="130" height="68" preserveAspectRatio="xMidYMid slice"/>` : `<rect width="130" height="68" fill="${w}"/>${st.eve ? '' : '<g fill="#fff" opacity=".22"><path d="M4 0H22L51 58H33Z"/><path d="M25 0H43L72 58H54Z"/></g>'}<g style="--shade:${st.eve ? '#ffe3a8' : '#fff'}">${furniture}</g>`) + [...st.on].map(print).join('') +
      (st.eve && !st.own ? `<g pointer-events="none"><rect width="130" height="68" fill="#1b1238" opacity=".42" style="mix-blend-mode:multiply"/><rect width="130" height="68" fill="url(#lamp)" style="mix-blend-mode:screen"/></g>` : ''); };
  const move = (id, x, y) => { const v = visible(), hw = 7.4 * st.k; st.pos[id] = [clamp(x, v[0] + hw, v[2] - hw), clamp(y, v[1] + 1, v[3] - 20 * st.k)]; const g = svg.querySelector(`[data-id=${id}]`); g?.setAttribute('transform', `translate(${st.pos[id].join(' ')}) scale(${st.k})`); };
  let drag;
  svg.addEventListener('pointerdown', e => { const g = e.target.closest('.p'); if (!g) return; const id = g.dataset.id, v = visible(); drag = { id, dx: st.pos[id][0] - e.clientX / v[4], dy: st.pos[id][1] - e.clientY / v[4], s: v[4] }; svg.setPointerCapture(e.pointerId); g.parentNode.insertBefore(g, st.eve && !st.own ? svg.lastElementChild : null); });
  svg.addEventListener('pointermove', e => { if (drag) move(drag.id, e.clientX / drag.s + drag.dx, e.clientY / drag.s + drag.dy); });
  for (const ev of ['pointerup', 'pointercancel']) svg.addEventListener(ev, () => drag = null);
  svg.addEventListener('keydown', e => { const id = e.target.dataset?.id, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (id && d) { e.preventDefault(); move(id, st.pos[id][0] + d[0], st.pos[id][1] + d[1]); } });
  /* Space whatever is hanging evenly around the middle of the wall */
  const lineup = () => { const o = IDS.filter(i => st.on.has(i)), v = visible(), gap = Math.min(20.5 * st.k, (v[2] - v[0] - 16 * st.k) / Math.max(1, o.length - 1)); o.forEach((i, k) => st.pos[i] = [65 + (k - (o.length - 1) / 2) * gap, 10]); draw(); };
  const hb = picks($('#hang'), (id, b) => { st.on.has(id) ? st.on.delete(id) : st.on.add(id); b.setAttribute('aria-pressed', st.on.has(id)); lineup(); }, true); hb.forEach(b => b.setAttribute('aria-pressed', st.on.has(b.dataset.id)));
  const seg = (box, list, cur, fn) => { box.innerHTML = list.map(l => `<button aria-pressed="${l === cur}">${l}</button>`).join(''); const b = [...box.children]; b.forEach((e, i) => e.onclick = () => { press(b, e); fn(list[i]); }); }; window.seg = seg;
  seg($('#frames'), Object.keys(FR), st.frame, f => { st.frame = f; draw(); }); seg($('#light'), ['Day', 'Evening'], 'Day', l => { st.eve = l === 'Evening'; draw(); });
  $('#walls').innerHTML = Object.entries(WL).map(([n, c]) => `<button style="--c:${c}" aria-label="${n}" title="${n}" aria-pressed="${n === st.wall}"></button>`).join(''); const wb = [...$('#walls').children]; wb.forEach(b => b.onclick = () => { press(wb, b); st.wall = b.title; draw(); });
  $('#lineup').onclick = lineup; const own = u => { st.own = u; $('#sizer').hidden = $('#drawn').hidden = !u; if (!u) { st.k = 1; $('#size').value = 100; } lineup(); };
  $('#photo').onchange = e => { const f = e.target.files[0]; if (f) own(URL.createObjectURL(f)); e.target.value = ''; }; $('#drawn').onclick = () => own(null); $('#size').oninput = e => { st.k = e.target.value / 100; draw(); };
  lineup();
}

/* ---------- Easel: a canvas fitted onto the paper in the photo ---------- */
{
  const desk = $('#desk'), stage = $('#stage'), paper = $('#paper'), cv = $('#paint'), c = cv.getContext('2d'), g = $('#guide').getContext('2d'), W = 600, H = 800;
  const Q = [[334, 236], [717, 215], [761, 676], [402, 747]]; // paper corners in photo pixels
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = Q, dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, dn = dx1 * dy2 - dx2 * dy1;
  const G = (sx * dy2 - dx2 * sy) / dn, K = (dx1 * sy - sx * dy1) / dn, m = [x1 - x0 + G * x1, x3 - x0 + K * x3, x0, y1 - y0 + G * y1, y3 - y0 + K * y3, y0, G, K, 1];
  paper.style.transform = `matrix3d(${m[0] / W},${m[3] / W},0,${G / W},${m[1] / H},${m[4] / H},0,${K / H},0,0,1,0,${x0},${y0},0,1)`;
  let S = 1;
  /* Wide screens frame the easel and both color wheels; narrow ones frame the easel */
  const fit = () => { const w = desk.clientWidth, h = desk.clientHeight, wide = w > 860, v = wide ? [190, 30, 1330, 800] : [250, 60, 850, 800]; S = Math.max(w / 1869, h / 1103, Math.min(w / (v[2] - v[0]), h / (v[3] - v[1]))); const px = clamp(w / 2 - (v[0] + v[2]) / 2 * S, w - 1869 * S, 0), py = clamp(h / 2 - (v[1] + v[3]) / 2 * S, h - 1103 * S, 0); stage.style.transform = `translate(${px}px,${py}px) scale(${S})`; };
  const deskRO = new ResizeObserver(fit); deskRO.observe(desk); fit();
  const photo = e => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / S, (e.clientY - r.top) / S]; };
  const at = e => { const [X, Y] = photo(e), [a, b, cc, d, ee, f] = m, A = a - G * X, B = b - K * X, C = X - cc, D = d - G * Y, E = ee - K * Y, F = Y - f, q = A * E - B * D; return { x: (C * E - B * F) / q * W, y: (A * F - C * D) / q * H }; };
  let color = '#df6b19', size = 54, last, shades = [], hist = [], topic = 'Flower';
  const mix = hex => { color = hex; const v = rgb(hex); shades = [0, 7, -6, 3, -10, 10, -3].map(k => `rgb(${v.map(x => clamp(x + k, 0, 255)).join()})`); };
  const shot = () => { hist.push(c.getImageData(0, 0, W, H)); if (hist.length > 14) hist.shift(); };
  cv.addEventListener('pointerdown', e => { shot(); last = at(e); cv.setPointerCapture(e.pointerId); c.fillStyle = color; brush(c, { x: last.x - size * .2, y: last.y }, { x: last.x + size * .2, y: last.y + 2 }, size, 0, shades); });
  cv.addEventListener('pointermove', e => { if (!last) return; for (const ev of points(e)) { const p = at(ev); if (Math.hypot(p.x - last.x, p.y - last.y) > 3) { brush(c, last, p, size, 0, shades); last = p; } } });
  for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, () => last = null);
  $('#undo').onclick = () => { const h = hist.pop(); h ? c.putImageData(h, 0, 0) : say('Nothing left to undo'); };
  const FL = { petals: ['M385 445C370 340 320 250 225 248C165 248 130 300 95 328C75 346 62 370 68 386C110 402 190 410 240 412C300 414 345 430 380 450Z', 'M385 450C430 410 440 340 439 300C438 240 405 205 367 205C320 205 292 245 292 285C292 340 345 400 380 450Z', 'M384 452C355 405 325 391 290 391C240 391 204 440 204 478C204 510 225 528 250 527C290 523 345 485 388 456Z'] };
  const all = () => $$('#petals path,#leaf,#stems path').map(p => new Path2D(p.getAttribute('d')));
  const onFlower = (x, f) => { x.save(); x.translate(42, 150); x.scale(.45, .45); f(x); x.restore(); };
  async function sheet(t) {
    topic = t; g.clearRect(0, 0, W, H); if (t === 'Blank') return;
    if (t === 'Flower') return onFlower(g, x => { x.strokeStyle = '#201824'; x.lineWidth = 7; x.lineCap = 'round'; all().forEach(p => x.stroke(p)); });
    const l = await load(`img/${{ Canyon: 'canyon', Balloons: 'float', Lighthouse: 'tempest' }[t]}-line.png`); if (topic !== t) return; const s = Math.min((W - 50) / l.width, (H - 50) / l.height); g.drawImage(l, (W - l.width * s) / 2, (H - l.height * s) / 2, l.width * s, l.height * s);
  }
  const fresh = () => { shot(); c.clearRect(0, 0, W, H); }; $('#clear').onclick = fresh;
  const cols = [...new Set(IDS.flatMap(i => ART[i].colors))]; $('#paints').innerHTML = [...cols, '#201824', '#ffffff'].map(k => `<button style="--c:${k}" data-c="${k}" aria-label="Paint ${k}" aria-pressed="${k === color}"></button>`).join(''); const pb = [...$('#paints').children]; pb.forEach(b => b.onclick = () => { press(pb, b); mix(b.dataset.c); });
  seg($('#brushes'), ['Fine', 'Medium', 'Wide'], 'Medium', b => size = { Fine: 16, Medium: 54, Wide: 110 }[b]);
  seg($('#papers'), ['Flower', 'Canyon', 'Balloons', 'Lighthouse', 'Blank'], 'Flower', t => { fresh(); sheet(t); });
  /* The two color wheels on the wall work as paint pots */
  const WHEELS = [[861, 197], [1171, 199]], ring = ([x, y]) => WHEELS.some(w => { const d = Math.hypot(x - w[0], y - w[1]); return d > 57 && d < 97; }); let px;
  load('img/studio.jpg').then(i => { const o = document.createElement('canvas'); o.width = 1869; o.height = 400; const x = o.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); try { x.getImageData(0, 0, 1, 1); px = x; } catch {} });
  stage.addEventListener('pointermove', e => { if (e.target !== cv) stage.style.cursor = px && ring(photo(e)) ? 'pointer' : ''; });
  stage.addEventListener('click', e => { const p = photo(e); if (e.target === cv || !px || !ring(p)) return; const d = px.getImageData(p[0] - 3, p[1] - 3, 6, 6).data, v = [0, 1, 2].map(k => { let s = 0; for (let i = k; i < d.length; i += 4) s += d[i]; return Math.round(s / 36); }); mix('#' + v.map(n => n.toString(16).padStart(2, '0')).join('')); press(pb, null); say('Brush loaded from the color wheel'); });
  mix(color); sheet('Flower');
  /* Start with one petal already painted */
  onFlower(c, x => { const v = shades; x.save(); x.clip(new Path2D(FL.petals[0])); for (let y = 250; y < 430; y += 46) brush(x, { x: 50, y: y + 30 }, { x: 400, y }, 78, 0, v); x.restore(); mix('#ad3c62'); x.save(); x.clip(new Path2D(FL.petals[1])); for (let k = 290; k < 460; k += 46) brush(x, { x: k, y: 190 }, { x: k + 20, y: 460 }, 78, 0, shades); x.restore(); mix('#df6b19'); });
}

/* ---------- Mosaic: triangles that ripple from one painting to the next ---------- */
{
  const cv = $('#mosaic'), c = cv.getContext('2d'); let tri = [], px = {}, cur = 1, waves = [], run = false, seen = false, hover = null;
  const at = (id, x, y) => { const p = px[id]; if (!p) return rgb(ART[id].colors[(x * 97 + y * 31 | 0) % 8]); const i = (clamp(y * p.h | 0, 0, p.h - 1) * p.w + clamp(x * p.w | 0, 0, p.w - 1)) * 4; return [p.d[i], p.d[i + 1], p.d[i + 2]]; };
  function build() {
    const w = cv.clientWidth, h = cv.clientHeight, s = Math.min(devicePixelRatio, 2); cv.width = w * s; cv.height = h * s; c.setTransform(s, 0, 0, s, 0, 0);
    const a = clamp(w / 22, 34, 70), b = a * .87; tri = []; const sc = (id) => { const r = ART[id].w / ART[id].h, W = Math.max(w, h * r); return [W, W / r]; };
    for (let j = -1; j * b < h + b; j++) for (let i = -2; i * a / 2 < w + a; i++) { const up = (i + j) & 1, x = i * a / 2, y = j * b, P = up ? [[x, y + b], [x + a / 2, y], [x + a, y + b]] : [[x, y], [x + a, y], [x + a / 2, y + b]], cx = x + a / 2, cy = y + b * (up ? .66 : .34), n = (Math.sin(i * 12.9 + j * 78.2) * 43758.5 % 1) * 14;
      tri.push({ P, cx, cy, c: IDS.map(id => { const [W, H] = sc(id); return at(id, (cx + (W - w) / 2) / W, (cy + (H - h) * .4) / H).map(v => clamp(v + n, 0, 255)); }), k: cur, f: cur, t: 1 }); }
    paint();
  }
  function paint() { for (const q of tri) { const e = q.t, a = q.c[q.f], b = q.c[q.k], d = hover ? Math.max(0, 1 - Math.hypot(q.cx - hover[0], q.cy - hover[1]) / 190) : 0, s = 1.02 - Math.sin(Math.PI * e) * .55 - d * d * .34, col = a.map((v, i) => v + (b[i] - v) * e | 0); c.fillStyle = `rgb(${col})`; c.beginPath(); q.P.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](q.cx + (x - q.cx) * s, q.cy + (y - q.cy) * s)); c.fill(); } }
  let prev; function tick(n) { const dt = Math.min(.05, (n - prev) / 1000); prev = n; for (const w of waves) { w.r += dt * 1150; for (const q of tri) if (q.k !== w.k && w.n > (q.w || 0) && Math.hypot(q.cx - w.x, q.cy - w.y) < w.r) { q.f = q.k; q.k = w.k; q.t = 0; q.w = w.n; } } waves = waves.filter(w => w.r < 3200); let busy = waves.length || hover; for (const q of tri) if (q.t < 1) { q.t = Math.min(1, q.t + dt * 2.4); busy = true; }
    c.fillStyle = '#201824'; c.fillRect(0, 0, cv.clientWidth, cv.clientHeight); paint(); if (busy && seen) requestAnimationFrame(tick); else run = false; }
  const go = () => { if (!run) { run = true; prev = performance.now(); requestAnimationFrame(tick); } }; let no = 0;
  cv.addEventListener('click', e => { cur = (cur + 1) % 3; if (still) { tri.forEach(q => { q.f = q.k = cur; }); return paint(); } waves.push({ x: e.offsetX, y: e.offsetY, r: 0, k: cur, n: ++no }); go(); });
  if (!still) { cv.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') { hover = [e.offsetX, e.offsetY]; go(); } }); cv.addEventListener('pointerleave', () => { hover = null; go(); }); }
  const mio = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) go(); }); mio.observe(cv);
  Promise.all(IDS.map(async id => { const i = await load(`img/${id}-s.jpg`), o = document.createElement('canvas'); o.width = 90; o.height = Math.round(90 * i.height / i.width); const x = o.getContext('2d'); x.drawImage(i, 0, 0, o.width, o.height); try { px[id] = { d: x.getImageData(0, 0, o.width, o.height).data, w: o.width, h: o.height }; } catch {} })).finally(() => { const mro = new ResizeObserver(build); mro.observe(cv); });
}

/* ---------- Bag: remembered on this device, checked out on Shopify ---------- */
let bag = {}; try { bag = JSON.parse(localStorage.getItem('lr-bag')) || {}; } catch {}
let sayT; function say(m) { const s = $('#say'); s.textContent = m; s.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => s.classList.remove('on'), 2200); }
function draw() {
  const ids = IDS.filter(i => bag[i] > 0), n = ids.reduce((s, i) => s + bag[i], 0), d = $('#bag'); try { localStorage.setItem('lr-bag', JSON.stringify(bag)); } catch {}
  $('#count').textContent = n; $('#bagbtn').setAttribute('aria-label', `Bag, ${n} item${n === 1 ? '' : 's'}`); d.classList.toggle('empty', !n);
  $('#items').innerHTML = n ? ids.map(i => `<div class="item"><img src="img/${i}-s.jpg" alt=""><div><h3>${ART[i].title}</h3>$${bag[i] * PRICE}</div><div class="qty"><button data-i="${i}" data-d="-1" aria-label="One less ${ART[i].title}">−</button><span>${bag[i]}</span><button data-i="${i}" data-d="1" aria-label="One more ${ART[i].title}">+</button></div></div>`).join('') : '<p>Nothing in here yet. Add a print and it will show up here.</p>';
  $('#sum').textContent = '$' + n * PRICE; $('#checkout').href = `${STORE}/cart/${ids.map(i => ART[i].variant + ':' + bag[i]).join(',')}`;
}
$('#items').onclick = e => { const b = e.target.closest('button'); if (!b) return; const { i, d } = b.dataset; bag[i] = clamp((bag[i] || 0) + +d, 0, 20); draw(); $(`#items [data-i=${i}][data-d="${d}"]`)?.focus(); };
$$('.add').forEach(b => b.onclick = () => { const i = b.dataset.id; bag[i] = clamp((bag[i] || 0) + 1, 0, 20); draw(); say(`${ART[i].title} is in your bag`); const g = $('#bagbtn'); g.classList.remove('bump'); void g.offsetWidth; g.classList.add('bump'); });
$('#bagbtn').onclick = () => $('#bag').showModal(); $('#closebag').onclick = () => $('#bag').close(); $('#bag').onclick = e => { if (e.target === e.currentTarget) { const r = e.target.getBoundingClientRect(); if (e.clientX < r.left) e.target.close(); } };
draw();

/* ---------- Menu ---------- */
const nav = $('#nav'), menu = $('#menu'), setNav = o => { nav.classList.toggle('open', o); menu.setAttribute('aria-expanded', o); menu.textContent = o ? 'Close' : 'Menu'; };
menu.onclick = () => setNav(!nav.classList.contains('open')); nav.onclick = () => setNav(false);
const inView = new Set(), navIO = new IntersectionObserver(es => { es.forEach(e => inView[e.isIntersecting ? 'add' : 'delete'](e.target.id)); const id = [...inView].pop(); nav.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.hash === '#' + id)); }, { rootMargin: '-45% 0px -50%' });
['home', 'paintings', 'prints', 'wall', 'studio', 'about'].forEach(i => navIO.observe($('#' + i)));
}
