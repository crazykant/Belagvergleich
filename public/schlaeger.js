// Der Schläger auf der Bühne: Holz, Belag und Schatten stammen aus einem Foto. Der Belag ist ein biegsames Blatt
// aus Schwamm und Obergummi, das sich abziehen und neu aufkleben lässt. Ohne WebGL bleibt das Foto stehen.
import { FELD_PRAEGUNG } from './praegung.js';
import { BELAG, FELD, SCHLAEGER } from './umriss.js';

const DICKE = 30, SCHWAMM = .55, HOEHE = 4300, BLATT = 22, LICHT = [.3, -.42, .86];
const KOPF = `#version 300 es
precision highp float; precision highp int;
uniform vec4 uKam; uniform vec2 uGroesse; uniform vec2 uKipp; uniform vec3 uDreh; uniform float uHoch;
vec3 welt(vec3 p){ float c=cos(uDreh.x),s=sin(uDreh.x); p=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c); p.z+=uHoch; return vec3(p.x*uKipp.x-p.y*uKipp.y,p.x*uKipp.y+p.y*uKipp.x,p.z); }
vec4 bild(vec3 w){ float q=(${HOEHE}.-w.z)/${HOEHE}.; vec2 s=(uKam.xy+w.xy*uKam.z)/uGroesse*2.-1.; vec2 m=vec2(.0); return vec4(((s-m)/q+m)*vec2(1,-1)*q,-w.z/6000.*q,q); }
`;
const VS_BLATT = KOPF + `
layout(location=0) in vec3 a; // x, y, 0..1 Höhe im Blatt
uniform int uModus; uniform vec2 uD; uniform vec3 uBieg; uniform vec4 uFrei; uniform vec3 uSchatten; uniform float uSeite; uniform float uTief;
out vec2 vP; out vec3 vN; out float vZ; out float vK; out vec3 vW;
void main(){
  vec2 p=a.xy; vec3 n=vec3(0,0,1),q=vec3(p,0); float h=a.z*${DICKE}.;
  if(uModus>0){ float vz=uModus==1?-1.:1., t=dot(p,uD), s=vz*(t-uBieg.x);
    if(s>0.){ float th=min(s/uBieg.y,uBieg.z), r=s-uBieg.y*th, l=uBieg.y*sin(th)+r*cos(th);
      n=vec3(-vz*sin(th)*uD,cos(th)); q=vec3(p-uD*t+uD*(uBieg.x+vz*l),uBieg.y*(1.-cos(th))+r*sin(th)); } }
  q+=n*h; float c=cos(uFrei.w),s=sin(uFrei.w); q.xy=mat2(c,s,-s,c)*q.xy; n.xy=mat2(c,s,-s,c)*n.xy; q+=uFrei.xyz;
  vZ=q.z; q.z+=${BLATT}.; q.x*=uSeite; q.z*=uSeite; n.x*=uSeite; n.z*=uSeite; if(uSeite<0.) {}
  vec3 w=welt(q); float cc=cos(uDreh.x),ss=sin(uDreh.x); n=vec3(n.x*cc+n.z*ss,n.y,-n.x*ss+n.z*cc); vN=vec3(n.x*uKipp.x-n.y*uKipp.y,n.x*uKipp.y+n.y*uKipp.x,n.z);
  vP=p; vK=a.z; vW=w;
  if(uSchatten.z>0.){ float z=max(w.z-${BLATT}.,0.); w=vec3(w.xy+z*uSchatten.xy,0); }
  gl_Position=bild(w); gl_Position.z-=uTief*gl_Position.w;
}`;
const FS_BLATT = `#version 300 es
precision highp float; precision highp int;
in vec2 vP; in vec3 vN; in float vZ; in float vK; in vec3 vW; out vec4 o;
uniform sampler2D uFarbe,uDruck,uSM; uniform int uTeil; uniform vec4 uFeld,uPraeg; uniform vec2 uAufl; uniform vec3 uSchwamm; uniform float uNoppen,uPx,uGlanz,uSelbst,uStufe;
float hoch(vec2 p){ return textureLod(uDruck,(p-uPraeg.xy)/(uPraeg.zw-uPraeg.xy),uStufe).r; }
vec2 steil(vec2 p,float e){ return vec2(hoch(p+vec2(e,0))-hoch(p-vec2(e,0)),hoch(p+vec2(0,e))-hoch(p-vec2(0,e))); }
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  if(uTeil==9){ o=vec4(smoothstep(10.,70.,vZ)*(1.-.75*smoothstep(260.,1300.,vZ))/15.); return; }
  vec3 L=normalize(vec3(${LICHT})), n=normalize(vN); if(!gl_FrontFacing&&uTeil!=2) n=n; 
  float sch=texture(uSM,gl_FragCoord.xy/uAufl).r*(1.-smoothstep(40.,190.,vZ))*uSelbst;
  vec3 c;
  if(uTeil==0){ // Oberseite
    vec2 uv=(vP-uFeld.xy)/(uFeld.zw-uFeld.xy); c=texture(uFarbe,uv).rgb;
    if(uNoppen>0.){ float g=uNoppen; vec2 q=vP/g; q.x+=.5*mod(floor(q.y/.866),2.); vec2 z=vec2(fract(q.x)-.5,(fract(q.y/.866)-.5)*.866); float r=length(z), aa=clamp(uPx/g,.02,.5), k=1.-smoothstep(.33-aa,.33+aa,r);
      float m=.74+.34*k+.30*k*dot(z,L.xy*2.2)*smoothstep(.5,.1,aa); c*=mix(mix(m,.86,smoothstep(.22,.5,aa)),1.,smoothstep(-8.,4.,vP.y-uPraeg.y-22.)); }
    else c*=1.+(hash(floor(vP*.55))-.5)*.05;
    vec3 nr=n; float kante=0.;
    if(vP.y>uPraeg.y){ // Prägung: Kanten zum Licht hin hell, zur anderen Seite dunkel, dazu ein kurzer Schatten
      vec2 g=.6*steil(vP,1.5)+.4*steil(vP,3.4); nr=normalize(n-vec3(g,0)*1.5); kante=length(g);
      vec2 zl=normalize(L.xy); c*=1.-.30*clamp(hoch(vP+zl*4.)-hoch(vP),0.,1.); }
    float li=dot(n,L)/L.z, lr=dot(nr,L)/L.z; vec3 r=reflect(-L,nr); float gl=pow(max(r.z,0.),14.)-pow(max(reflect(-L,vec3(0,0,1)).z,0.),14.);
    c=c*mix(.32,1.,clamp(li,0.,1.35))*mix(1.,clamp(lr/max(li,.05),0.,1.3),.55)+max(gl,0.)*uGlanz*vec3(1,.97,.95)+kante*max(uGlanz,.1)*(.45+.65*step(c.r,.3))*vec3(1,.88,.86);
  } else if(uTeil==1){ // Schwammseite
    float p1=hash(floor(vP*.34)),p2=hash(floor(vP*.17)+7.); c=uSchwamm*(1.-.11*step(.82,p1)-.06*step(.88,p2)); float li=dot(-n,L)/L.z; c*=mix(.66,1.02,clamp(li,0.,1.1));
  } else { // Schnittkante: Schwamm unten, Gummi oben
    c=vK<${SCHWAMM}?uSchwamm*.86:texture(uFarbe,(vP-uFeld.xy)/(uFeld.zw-uFeld.xy)).rgb*.72; c*=mix(.62,1.,smoothstep(0.,.25,vK));
  }
  c*=1.-.58*sch; o=vec4(c,1);
}`;
const VS_FLAECHE = KOPF + `
layout(location=0) in vec3 a; uniform vec3 uSchatten; uniform vec4 uFeld; uniform int uArt; out vec2 vUv; out float vK; out vec3 vN;
float dick(float y){ return mix(${BLATT}.,82.,smoothstep(560.,640.,y)); }
void main(){ float h=dick(a.y); vec3 q=vec3(a.xy,uArt==2?mix(-h,h,a.z):(a.z>.5?h:-h)); if(uArt==3) q=vec3(a.xy,0);
  vec3 w=welt(q); if(uArt==3) w=vec3(a.x*uKipp.x-a.y*uKipp.y,a.x*uKipp.y+a.y*uKipp.x,0);
  if(uSchatten.z>0.){ float z=max(w.z,0.); w=vec3(w.xy+z*uSchatten.xy,0); }
  vUv=(a.xy-uFeld.xy)/(uFeld.zw-uFeld.xy); vK=a.z; vN=vec3(0,0,sin(uDreh.x)); gl_Position=bild(w); }`;
const FS_FLAECHE = `#version 300 es
precision highp float; precision highp int; in vec2 vUv; in float vK; in vec3 vN; out vec4 o; uniform sampler2D uFarbe,uSM; uniform vec2 uAufl; uniform int uArt; uniform float uStark,uHell,uSelbst;
void main(){ float s=texture(uSM,gl_FragCoord.xy/uAufl).r; if(uArt!=3) s*=uSelbst;
  if(uArt==3){ float r=texture(uFarbe,vUv).r*uStark; o=vec4(0,0,0,1.-(1.-r)*(1.-.62*s)); return; }
  if(uArt==2){ vec3 c=mix(vec3(.80,.60,.40),vec3(.93,.75,.54),step(.5,fract(vK*2.5))); o=vec4(c*.85,1); return; }
  vec4 t=texture(uFarbe,vUv); if(uArt==9){ if(t.a<.5) discard; o=vec4(1./15.); return; }
  o=vec4(t.rgb*t.a*(1.-.58*s)*uHell,t.a); }`;

const sanft = (t) => t < .5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2, aus = (t) => 1 - (1 - t) ** 3, ein = (t) => t * t, k01 = (t) => Math.min(1, Math.max(0, t)), misch = (a, b, t) => a + (b - a) * t;
const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
export const laden = (weg) => new Promise((gut, schlecht) => { const b = new Image(); b.onload = () => gut(b); b.onerror = schlecht; b.src = weg; });

export async function buehne(canvas, { lage }) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, stencil: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const [holz, rot, schwarz, schatten] = await Promise.all(['schlaeger-holz.webp', 'belag-rot.webp', 'belag-schwarz.webp', 'schatten.png'].map((n) => laden('bild/' + n)));

  const programm = (vs, fs) => {
    const p = gl.createProgram();
    for (const [art, q] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(art); gl.shaderSource(s, q); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  const PB = programm(VS_BLATT, FS_BLATT), PF = programm(VS_FLAECHE, FS_FLAECHE);
  const textur = (q, { mip = false, vorher } = {}) => {
    const t = vorher ?? gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, q); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
    return t;
  };
  const T = { holz: textur(holz, { mip: true }), rot: textur(rot), schwarz: textur(schwarz), schatten: textur(schatten) };
  const netz = (punkte, index) => {
    const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(punkte), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW); gl.bindVertexArray(null); return { v, n: index.length };
  };
  const paare = (l) => Array.from({ length: l.length / 2 }, (_, i) => [l[2 * i], l[2 * i + 1]]);
  const scheibe = (rand, z) => { const N = rand.length, R = 40, p = [0, 0, z], q = []; for (let r = 1; r <= R; r++) for (const [x, y] of rand) p.push(x * r / R, y * r / R, z); const id = (r, i) => r ? 1 + (r - 1) * N + (i % N) : 0; for (let i = 0; i < N; i++) { q.push(0, id(1, i), id(1, i + 1)); for (let r = 1; r < R; r++) q.push(id(r, i), id(r + 1, i), id(r + 1, i + 1), id(r, i), id(r + 1, i + 1), id(r, i + 1)); } return netz(p, q); };
  const wand = (rand) => { const p = [], q = [], N = rand.length; rand.forEach(([x, y], i) => { p.push(x, y, 0, x, y, 1); const j = (i + 1) % N; q.push(2 * i, 2 * j, 2 * j + 1, 2 * i, 2 * j + 1, 2 * i + 1); }); return netz(p, q); };
  const tafel = ([x0, y0, x1, y1], z) => { const p = [], q = [], n = 48; for (let i = 0; i <= n; i++) p.push(x0, y0 + (y1 - y0) * i / n, z, x1, y0 + (y1 - y0) * i / n, z); for (let i = 0; i < n; i++) q.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2); return netz(p, q); };
  const rb = paare(BELAG), rs = paare(SCHLAEGER);
  const N = { oben: scheibe(rb, 1), unten: scheibe(rb, 0), wand: wand(rb), vorn: tafel(FELD.schlaeger, 1), hinten: tafel(FELD.schlaeger, 0), rand: wand(rs), boden: tafel(FELD.schatten, 0) };

  // Schattenkarte: 15 leicht versetzte Würfe, je höher das Blatt, desto weicher
  const SM = { w: 0, h: 0, t: gl.createTexture(), f: gl.createFramebuffer(), r: gl.createRenderbuffer() };
  const wuerfe = Array.from({ length: 15 }, (_, i) => { const a = i * 2.39996, r = Math.sqrt((i + .5) / 15); return [-.16 + Math.cos(a) * r * .22, .26 + Math.sin(a) * r * .22]; });

  const seite = { v: null, r: null }, Z = { drehung: 0, vorn: 'v', flug: [], kipp: 0, laeuft: 0, tempo: 1, naechster: null, kommt: null };
  let B = 1, H = 1, K = { x: 0, y: 0, s: 1, w: 0, ende: 1 }, px = 1;

  // Höhenkarte der Prägung, nur für den Streifen am Fuß des Belags
  const PF_ = FELD_PRAEGUNG, leinwand = document.createElement('canvas'); leinwand.width = 2048; leinwand.height = Math.round(2048 * (PF_[3] - PF_[1]) / (PF_[2] - PF_[0]));
  const stift = leinwand.getContext('2d'), f = leinwand.width / (PF_[2] - PF_[0]);
  const drucke = (zeichne) => { stift.setTransform(1, 0, 0, 1, 0, 0); stift.globalCompositeOperation = 'source-over'; stift.fillStyle = '#000'; stift.fillRect(0, 0, leinwand.width, leinwand.height); stift.globalCompositeOperation = 'lighter'; stift.setTransform(f, 0, 0, f, -PF_[0] * f, -PF_[1] * f); zeichne(stift); return textur(leinwand, { mip: true }); };

  const blatt = (b, welche, sicht, schattenwurf) => {
    const { u } = PB, s = welche === 'v' ? 1 : -1; gl.useProgram(PB.p); gemein(u);
    gl.uniform1f(u.uSeite, s); gl.uniform1i(u.uModus, sicht.modus ?? 0); gl.uniform2f(u.uD, ...(sicht.d ?? [0, -1])); gl.uniform3f(u.uBieg, ...(sicht.bieg ?? [0, 1, 0])); gl.uniform4f(u.uFrei, ...(sicht.frei ?? [0, 0, 0, 0])); gl.uniform1f(u.uTief, 0);
    gl.uniform4f(u.uFeld, ...FELD.belag); gl.uniform2f(u.uAufl, canvas.width, canvas.height); gl.uniform4f(u.uPraeg, ...PF_); gl.uniform1f(u.uStufe, Math.max(0, Math.log2(f / (K.s * px)))); gl.uniform3f(u.uSchwamm, ...b.schwamm); gl.uniform1f(u.uNoppen, b.noppen ?? 0); gl.uniform1f(u.uPx, 1 / K.s); gl.uniform1f(u.uGlanz, b.glanz ?? .16); gl.uniform1f(u.uSelbst, sicht.modus === 2 || Z.dreh != null ? 0 : 1);
    [[0, T[welche === 'v' ? 'rot' : 'schwarz'], u.uFarbe], [1, b.druck, u.uDruck], [2, SM.t, u.uSM]].forEach(([i, t, l]) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, schattenwurf && i === 2 ? null : t); gl.uniform1i(l, i); });
    if (schattenwurf) { gl.uniform1i(u.uTeil, 9); return wuerfe.forEach((w, i) => { gl.stencilFunc(gl.NOTEQUAL, i + 1, 255); gl.uniform3f(u.uSchatten, ...w, 1); zeichne(N.unten); }); }
    gl.uniform3f(u.uSchatten, 0, 0, 0);
    gl.enable(gl.CULL_FACE); gl.frontFace(gl.CCW);
    gl.uniform1i(u.uTeil, 1); gl.cullFace(gl.FRONT); zeichne(N.unten);
    gl.disable(gl.CULL_FACE); gl.uniform1i(u.uTeil, 2); zeichne(N.wand);
    gl.enable(gl.CULL_FACE); gl.uniform1i(u.uTeil, 0); gl.cullFace(gl.BACK); zeichne(N.oben); gl.disable(gl.CULL_FACE);
  };
  const zeichne = (n) => { gl.bindVertexArray(n.v); gl.drawElements(gl.TRIANGLES, n.n, gl.UNSIGNED_SHORT, 0); };
  const gemein = (u) => { gl.uniform4f(u.uKam, K.x, K.y, K.s, 0); gl.uniform2f(u.uGroesse, B, H); gl.uniform2f(u.uKipp, Math.cos(K.w), Math.sin(K.w)); gl.uniform3f(u.uDreh, Z.drehung, 0, 0); gl.uniform1f(u.uHoch, Z.hoch ?? 0); };
  const flaeche = (n, art, t, feld, mehr = {}) => {
    const { u } = PF; gl.useProgram(PF.p); gemein(u); gl.uniform1i(u.uArt, art); gl.uniform4f(u.uFeld, ...feld); gl.uniform2f(u.uAufl, canvas.width, canvas.height); gl.uniform1f(u.uStark, mehr.stark ?? 1); gl.uniform1f(u.uHell, mehr.hell ?? 1); gl.uniform1f(u.uSelbst, Z.dreh != null ? 0 : 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u.uFarbe, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, art === 9 ? null : SM.t); gl.uniform1i(u.uSM, 1);
    if (art === 9) return wuerfe.forEach((w, i) => { gl.stencilFunc(gl.NOTEQUAL, i + 1, 255); gl.uniform3f(u.uSchatten, ...w, 1); zeichne(n); });
    gl.uniform3f(u.uSchatten, 0, 0, 0); zeichne(n);
  };

  function male() {
    if (gl.isContextLost()) return;
    const dreht = Z.dreh != null, s = Z.vorn;
    // 1 Schatten der angehobenen Teile
    const w = Math.max(64, Math.round(canvas.width / 3)), h = Math.max(64, Math.round(canvas.height / 3));
    if (SM.w !== w || SM.h !== h) { Object.assign(SM, { w, h }); gl.bindTexture(gl.TEXTURE_2D, SM.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); gl.bindRenderbuffer(gl.RENDERBUFFER, SM.r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, SM.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, SM.t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, SM.r); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, SM.f); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.enable(gl.STENCIL_TEST); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
    for (const x of Z.flug) { gl.clear(gl.STENCIL_BUFFER_BIT); blatt(x.b, s, x, true); }
    if (dreht) { gl.clear(gl.STENCIL_BUFFER_BIT); flaeche(N.vorn, 9, T.holz, FELD.schlaeger); }
    gl.disable(gl.STENCIL_TEST);
    // 2 Bild
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // Der Schläger endet an der Tischkante, darunter liegt das weiße Blatt mit dem Text. Nur ein fliegender Belag darf darüber.
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.max(0, Math.round((H - K.ende) * px)), canvas.width, canvas.height);
    flaeche(N.boden, 3, T.schatten, FELD.schatten, { stark: Z.ruhe ?? 1 });
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    if (dreht) flaeche(N.rand, 2, T.holz, FELD.schlaeger);
    flaeche(Math.cos(Z.drehung) >= 0 ? N.vorn : N.hinten, 1, T.holz, FELD.schlaeger, { hell: 1 - .35 * Math.abs(Math.sin(Z.drehung)) });
    gl.disable(gl.BLEND);
    for (const x of ['v', 'r']) if (seite[x] && seite[x] !== Z.kommt && (dreht || x === s)) blatt(seite[x], x, {});
    gl.disable(gl.SCISSOR_TEST);
    for (const x of Z.flug) blatt(x.b, s, x);
  }

  // Ablauf eines Wechsels. t läuft in Millisekunden
  const T0 = -590, T1 = 660;
  const ABZUG = 720, WEG = 210, AUF = 470, LAND = 330, DRUCK = 520, ENDE = AUF + LAND + DRUCK;
  const stelle = (t, alt, neu) => {
    const d = [.28, -.96]; Z.flug = [];
    if (alt && t < ABZUG + WEG) {
      const q = sanft(k01(t / ABZUG)), c = misch(T0, T1 + 40, q), r = misch(95, 210, q), th = misch(1.1, 2.62, k01(t / 260)), w = k01((t - ABZUG * .72) / (ABZUG * .28 + WEG));
      Z.flug.push({ b: alt, modus: 1, d, bieg: [c, r, th], frei: [ein(w) * 260, -ein(w) * 1500, ein(w) * 420, ein(w) * .22] });
    }
    if (neu && t >= AUF) {
      const l = aus(k01((t - AUF) / LAND)), p = sanft(k01((t - AUF - LAND * .82) / (DRUCK + LAND * .18))), c = misch(T0, T1, p);
      Z.flug.push({ b: neu, modus: 2, d: [0, -1], bieg: [c, 900, misch(.34, .10, p) * (1 - p * .2)], frei: [misch(1500, 0, l), misch(520, 0, l), misch(620, 0, l), misch(.5, 0, l)] });
    }
  };
  let lauf = 0;
  const spiele = (dauer, schritt) => new Promise((fertig) => {
    cancelAnimationFrame(lauf); let t = 0, vor = null;
    const bild = (jetzt) => { t += Math.min(48, vor == null ? 16 : jetzt - vor) * Z.tempo; vor = jetzt; if (t >= dauer) return fertig(); schritt(t); male(); lauf = requestAnimationFrame(bild); };
    lauf = requestAnimationFrame(bild);
  });

  const gleich = (a, b) => a?.schluessel === b?.schluessel;
  const loesche = (b) => b && gl.deleteTexture(b.druck);
  async function wechsle({ welche, belag, sofort }) {
    if (Z.laeuft) { Z.naechster = { welche, belag, sofort }; Z.tempo = 2.4; return Z.laeuft; }
    Z.laeuft = (async () => {
      const still = sofort || ruhig.matches || document.hidden, neu = gleich(seite[welche], belag) ? seite[welche] : belag && { ...belag, druck: drucke(belag.zeichne) };
      if (welche !== Z.vorn) {
        if (neu !== seite[welche]) { loesche(seite[welche]); seite[welche] = neu; }
        const von = Z.drehung, nach = von + Math.PI;
        if (!still) await spiele(760, (t) => { const q = sanft(t / 760), s = Math.sin(q * Math.PI); Z.dreh = q; Z.drehung = von + Math.PI * q; Z.hoch = s * 640; Z.ruhe = 1 - k01(s * 2.4); });
        Z.dreh = null; Z.drehung = nach % (2 * Math.PI); Z.hoch = 0; Z.ruhe = 1; Z.vorn = welche;
      } else if (neu !== seite[welche]) {
        const alt = seite[welche]; seite[welche] = Z.kommt = neu; // solange er kommt, klebt er noch nicht
        if (!still) await spiele(neu ? ENDE : ABZUG + WEG, (t) => stelle(t, alt, neu));
        Z.flug = []; Z.kommt = null; loesche(alt);
      }
      male();
    })();
    await Z.laeuft; Z.laeuft = 0; Z.tempo = 1;
    const n = Z.naechster; Z.naechster = null; if (n) return wechsle(n);
  }

  const groesse = () => {
    const r = canvas.getBoundingClientRect(); if (!r.width) return; px = Math.min(devicePixelRatio || 1, 2); B = r.width; H = r.height;
    canvas.width = Math.round(B * px); canvas.height = Math.round(H * px); const l = lage(B, H); K = { x: l.x, y: l.y, s: l.breite / 1106, w: l.winkel * Math.PI / 180, ende: l.ende ?? H }; male();
  };
  new ResizeObserver(groesse).observe(canvas); groesse();
  return { wechsle, male, groesse, stelle: (t, a, n) => { stelle(t, a, n); male(); }, Z, seite, drucke, gl };
}
