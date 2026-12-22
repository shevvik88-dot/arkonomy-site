// Copied from the app repository (src/lib/riverScene.js). Change it there, then copy it here.
// src/lib/riverScene.js
//
// The river on Home (owner 2026-12-22): the way to payday seen from behind a
// small ark. Pure canvas drawing — every figure comes from
// shared/paydayPath.js, nothing is calculated about money here.
//
//   width of the water = money that day · a bill = rapids, narrower after it,
//   with its place on the bank · mist = date or amount is a guess ·
//   dry bed = not enough · the sun and the city = payday.
//
// Colours below are an illustration's paint box (each pair: night, dawn), not
// interface colours — those stay in utils/colors.js.

const ease = (v) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };
const rnd = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`;
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const bend = (d) => 1.5 * Math.sin(d * .55 + .6) + .7 * Math.sin(d * 1.13);
const pg = (g, u, a) => { g.beginPath(); a.forEach((p, i) => (i ? g.lineTo(p[0] * u, p[1] * u) : g.moveTo(p[0] * u, p[1] * u))); g.closePath(); g.fill(); };
const SKY = [[[8, 20, 42], [16, 45, 78], [44, 92, 118]], [[24, 62, 104], [226, 132, 92], [250, 212, 140]]];
// The scene is laid out for a two-week stretch: 14 steps of river to payday.
export const STEPS = 14;
export const stepsPerDay = (days) => STEPS / Math.max(7, days);

// Canvas roundRect needs iOS 16; the app runs from iOS 15.
function pill(g, x, y, w, h, r) {
  if (g.roundRect) { g.roundRect(x, y, w, h, r); return; }
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// Which bank and how far from the water; the home and its car share a yard.
const LEFT = new Set(["home", "car", "tower"]);
const OFFSET = { home: 2.1, car: 1.62, tower: 1.86, cinema: 1.75, bank: 1.7, turbine: 1.8, jetty: 1.3 };
const SIZE = { tower: .85, turbine: .95 };
const MAX_PLACES = 4; // more than that and the nearest one gets lost: the rest are buoys

// Drawn from the ground up in units of u. L(night, dawn) picks the colour
// (stroke with a third argument); n = 1 at night. Returns the height.
const PLACE = {
  tower(g,u,L,n,now){
    L('#33485a','#8d8a80');pg(g,u,[[-.3,.02],[.44,.02],[.36,-.1],[-.22,-.1]]);
    L('#5b7082','#b9b3a4');g.fillRect(-.24*u,-.26*u,.2*u,.24*u);L('#7d92a4','#ddd3bd');g.fillRect(-.24*u,-.29*u,.22*u,.04*u);
    L('#8fa3b5','#8f8c8a',1);g.lineCap='round';const T=1.95,X=(k,s)=>.14+s*(.15*(1-k)+.022);
    g.lineWidth=Math.max(1,u*.028);g.beginPath();[-1,1].forEach(q=>{g.moveTo(X(0,q)*u,0);g.lineTo(X(1,q)*u,-T*u)});g.stroke();
    g.lineWidth=Math.max(.6,u*.013);g.beginPath();for(let i=0;i<9;i++){const p=i/9,q=(i+1)/9;g.moveTo(X(p,-1)*u,-T*p*u);g.lineTo(X(q,1)*u,-T*q*u);g.moveTo(X(p,1)*u,-T*p*u);g.lineTo(X(q,-1)*u,-T*q*u);g.moveTo(X(q,-1)*u,-T*q*u);g.lineTo(X(q,1)*u,-T*q*u)}g.stroke();g.lineCap='butt';
    L('#c3d0db','#f6efe0');[[.02,1.9],[.1,1.94],[.2,1.94],[.27,1.9]].forEach(([x,y])=>g.fillRect((x-.02)*u,-y*u,.045*u,.24*u));g.beginPath();g.arc(.05*u,-1.42*u,.075*u,0,7);g.fill();
    L('#54697c','#aaa394',1);g.lineWidth=Math.max(.5,u*.008);g.beginPath();for(let i=0;i<=10;i++){g.moveTo((-.32+i*.08)*u,.04*u);g.lineTo((-.32+i*.08)*u,-.09*u)}g.moveTo(-.32*u,-.08*u);g.lineTo(.48*u,-.08*u);g.stroke();
    const p=.5+.5*Math.sin(now*3);g.fillStyle='#ff6b57';g.globalAlpha=.22*p;g.beginPath();g.arc(.14*u,-2.02*u,.15*u,0,7);g.fill();g.globalAlpha=.6+.4*p;g.beginPath();g.arc(.14*u,-2.02*u,.032*u,0,7);g.fill();g.globalAlpha=1;return 2.1},
  home(g,u,L,n,now){
    const S=(p,q)=>[-.8*p,-.13*p+(-.86-.01*p+.13*p)*q];
    // lawn and drive
    L('#1d4350','#7f9a55');g.beginPath();g.ellipse(.12*u,.03*u,1.35*u,.15*u,0,0,7);g.fill();
    L('#5c6d7c','#cdbda4');pg(g,u,[[.84,-.01],[1.3,-.01],[1.62,.17],[.92,.17]]);
    // smoke
    for(let i=0;i<5;i++){const f=(i/5+now*.09)%1;g.globalAlpha=.26*(1-f);L('#c8d4de','#fff');g.beginPath();g.arc((-.26+.22*f+.03*Math.sin(now+i))*u,(-1.46-.55*f)*u,(.035+.1*f)*u,0,7);g.fill()}g.globalAlpha=1;
    L('#5a3b38','#a5583f');g.fillRect(-.33*u,-1.42*u,.14*u,.36*u);L('#7b5450','#d88a62');g.fillRect(-.23*u,-1.42*u,.04*u,.36*u);L('#8fa0af','#efe2cc');g.fillRect(-.35*u,-1.45*u,.18*u,.045*u);
    // side wall in shade, front wall toward the sun
    L('#3b5066','#c39f86');pg(g,u,[S(0,0),S(1,0),S(1,1),S(0,1)]);L('#61788d','#f6e6ca');pg(g,u,[[0,0],[.78,0],[.78,-.86],[.39,-1.26],[0,-.86]]);
    L('#2f4256','#a98672',1);g.lineWidth=Math.max(.4,u*.006);g.globalAlpha=.5;g.beginPath();for(let i=1;i<9;i++){const a=S(0,i/9),b=S(1,i/9);g.moveTo(a[0]*u,a[1]*u);g.lineTo(b[0]*u,b[1]*u);g.moveTo(0,-.86*i/9*u);g.lineTo(.78*u,-.86*i/9*u)}g.stroke();g.globalAlpha=1;
    // roof with an overhang and white trim
    L('#26333f','#7b4a45');pg(g,u,[[-.07,-.8],[.39,-1.31],[-.4,-1.24],[-.9,-.79]]);L('#1c2731','#603a3a',1);g.lineWidth=Math.max(.4,u*.007);g.globalAlpha=.6;g.beginPath();for(let i=1;i<6;i++){const k=i/6;g.moveTo((-.07+.46*k)*u,(-.8-.51*k)*u);g.lineTo((-.9+.5*k)*u,(-.79-.45*k)*u)}g.stroke();g.globalAlpha=1;
    L('#b9c8d5','#fffaf0',1);g.lineWidth=Math.max(1,u*.04);g.lineJoin='miter';g.beginPath();g.moveTo(-.08*u,-.79*u);g.lineTo(.39*u,-1.3*u);g.lineTo(.86*u,-.79*u);g.stroke();
    // garage wing
    L('#566c81','#ecd7b6');pg(g,u,[[.78,0],[1.36,0],[1.36,-.48],[.78,-.48]]);L('#222e3a','#6c4140');pg(g,u,[[.7,-.46],[.86,-.72],[1.3,-.72],[1.44,-.46]]);
    L('#93a6b6','#fff8ea');g.fillRect(.86*u,-.38*u,.42*u,.38*u);L('#6d8192','#d9c7a8',1);g.lineWidth=Math.max(.5,u*.01);g.beginPath();for(let i=1;i<4;i++){g.moveTo(.86*u,-.095*i*u);g.lineTo(1.28*u,-.095*i*u)}g.stroke();
    // windows: frame, warm glass, mullions, curtains
    const W=(x,y,w,h,on)=>{L('#c4d2de','#fffdf6');g.fillRect((x-.02)*u,(y-.02)*u,(w+.04)*u,(h+.05)*u);g.fillStyle=on?mix([255,206,112],[178,206,214],1-n):mix([34,52,70],[150,186,200],1-n);g.fillRect(x*u,y*u,w*u,h*u);
      if(on&&n>.25){g.fillStyle='#fff2c4';g.globalAlpha=.5*n;g.fillRect(x*u,y*u,w*.22*u,h*u);g.fillRect((x+w*.78)*u,y*u,w*.22*u,h*u);g.globalAlpha=1}
      L('#c4d2de','#fffdf6');g.fillRect((x+w/2-.006)*u,y*u,.012*u,h*u);g.fillRect(x*u,(y+h/2-.006)*u,w*u,.012*u)};
    W(.09,-.76,.2,.24,1);W(.49,-.76,.2,.24,0);W(.32,-1.05,.14,.14,1);W(.5,-.34,.2,.22,1);
    [[.2,.52,1],[.62,.52,0],[.2,.1,1],[.62,.1,1]].forEach(([p,q,on])=>{const a=S(p,q),b=S(p+.22,q),c=S(p+.22,q+.27),d=S(p,q+.27);L('#9fb1c0','#e9dcc6');pg(g,u,[[a[0]+.02,a[1]+.02],[b[0]-.02,b[1]+.02],[c[0]-.02,c[1]-.02],[d[0]+.02,d[1]-.02]]);g.fillStyle=on?mix([238,184,96],[150,176,184],1-n):mix([30,46,62],[132,164,176],1-n);pg(g,u,[a,b,c,d])});
    // porch
    L('#7a8d9d','#e5d5bb');pg(g,u,[[-.02,.03],[.46,.03],[.46,-.02],[-.02,-.02]]);L('#6b3a34','#a2473c');g.fillRect(.17*u,-.38*u,.15*u,.36*u);g.fillStyle='#ffdf9a';g.globalAlpha=.35+.6*n;g.beginPath();g.arc(.38*u,-.32*u,.022*u,0,7);g.fill();g.globalAlpha=.18*n;g.beginPath();g.arc(.38*u,-.32*u,.13*u,0,7);g.fill();g.globalAlpha=1;
    L('#c4d2de','#fffdf6');[0,.42].forEach(x=>g.fillRect(x*u,-.44*u,.03*u,.45*u));L('#26333f','#7b4a45');pg(g,u,[[-.06,-.42],[.5,-.42],[.44,-.54],[0,-.54]]);
    // garden
    [[-.62,.0,.12],[-.4,.03,.1],[-.12,.04,.09],[.56,.03,.09],[.7,.02,.08],[1.46,.0,.13]].forEach(([x,y,r],i)=>{L(i%2?'#1c4a4c':'#174043',i%2?'#5f9450':'#4b8248');g.beginPath();g.ellipse(x*u,(y-r*.55)*u,r*u,r*.8*u,0,0,7);g.fill();L('#28605c','#93bb62');g.globalAlpha=.7;g.beginPath();g.ellipse((x+r*.25)*u,(y-r*.8)*u,r*.6*u,r*.42*u,0,0,7);g.fill();g.globalAlpha=1});return 1.5},
  car(g,u,L,n){ // the family car in the driveway
    const c=u*1.02,B=(f)=>{g.beginPath();f();g.fill()};g.fillStyle='#04101c';g.globalAlpha=.35;B(()=>g.ellipse(0,.015*c,.5*c,.045*c,0,0,7));g.globalAlpha=1;
    const gr=g.createLinearGradient(0,-.3*c,0,0);gr.addColorStop(0,mix([196,84,68],[236,104,80],1-n));gr.addColorStop(.5,mix([150,50,44],[206,66,52],1-n));gr.addColorStop(1,mix([84,26,30],[132,36,38],1-n));g.fillStyle=gr;
    B(()=>{g.moveTo(-.47*c,-.06*c);g.bezierCurveTo(-.49*c,-.15*c,-.46*c,-.19*c,-.38*c,-.2*c);g.bezierCurveTo(-.3*c,-.215*c,-.25*c,-.32*c,-.12*c,-.33*c);g.bezierCurveTo(.02*c,-.34*c,.1*c,-.32*c,.19*c,-.21*c);g.bezierCurveTo(.32*c,-.195*c,.44*c,-.18*c,.47*c,-.12*c);g.bezierCurveTo(.485*c,-.08*c,.48*c,-.05*c,.46*c,-.04*c);g.lineTo(-.45*c,-.04*c);g.closePath()});
    g.fillStyle=mix([32,48,64],[120,158,172],1-n);B(()=>{g.moveTo(-.3*c,-.205*c);g.bezierCurveTo(-.24*c,-.28*c,-.2*c,-.305*c,-.11*c,-.31*c);g.lineTo(-.06*c,-.31*c);g.lineTo(-.06*c,-.2*c);g.closePath()});B(()=>{g.moveTo(-.035*c,-.31*c);g.bezierCurveTo(.04*c,-.31*c,.08*c,-.295*c,.15*c,-.2*c);g.lineTo(-.035*c,-.2*c);g.closePath()});
    g.strokeStyle='#ffffff';g.globalAlpha=.35;g.lineWidth=Math.max(.5,c*.008);g.beginPath();g.moveTo(-.44*c,-.165*c);g.bezierCurveTo(-.2*c,-.18*c,.2*c,-.175*c,.45*c,-.135*c);g.stroke();g.globalAlpha=.4;g.strokeStyle='#2a0d10';g.beginPath();g.moveTo(-.05*c,-.2*c);g.lineTo(-.04*c,-.05*c);g.moveTo(.16*c,-.195*c);g.lineTo(.13*c,-.05*c);g.stroke();g.globalAlpha=1;
    [-.28,.29].forEach(x=>{g.fillStyle='#0d151e';B(()=>g.arc(x*c,-.05*c,.078*c,0,7));L('#8fa0ae','#dfe3e2');B(()=>g.arc(x*c,-.05*c,.046*c,0,7));g.fillStyle='#27333f';for(let i=0;i<5;i++)B(()=>g.arc((x+.03*Math.cos(i*1.257))*c,(-.05+.03*Math.sin(i*1.257))*c,.009*c,0,7))});
    g.fillStyle='#fff1c0';B(()=>g.ellipse(.445*c,-.125*c,.022*c,.014*c,.3,0,7));g.fillStyle='#ff5a48';B(()=>g.ellipse(-.462*c,-.14*c,.014*c,.024*c,0,0,7));return .42},
  cinema(g,u,L,n,now){
    L('#1d4350','#7f9a55');g.beginPath();g.ellipse(0,.05*u,1.15*u,.16*u,0,0,7);g.fill();
    L('#273645','#5e4746');[-.6,.55].forEach(x=>g.fillRect(x*u,-.5*u,.05*u,.5*u));L('#1b2733','#46343a',1);g.lineWidth=Math.max(.6,u*.02);g.beginPath();g.moveTo(-.57*u,0);g.lineTo(-.2*u,-.46*u);g.moveTo(.57*u,0);g.lineTo(.2*u,-.46*u);g.stroke();
    L('#1b2733','#46343a');g.fillRect(-.78*u,-1.28*u,1.56*u,.88*u);
    // on screen: a boat at sunrise
    const X=-.73*u,Y=-1.23*u,w=1.46*u,h=.78*u,k=.9+.1*Math.sin(now*2.3)*Math.sin(now*1.1);let q=g.createLinearGradient(0,Y,0,Y+h);q.addColorStop(0,'#5a86b8');q.addColorStop(.6,'#f2b27c');q.addColorStop(.61,'#3f6f8f');q.addColorStop(1,'#24435e');g.globalAlpha=k;g.fillStyle=q;g.fillRect(X,Y,w,h);
    g.fillStyle='#ffe9ae';g.beginPath();g.arc(.24*u,Y+h*.6,.13*u,3.1416,6.2832);g.fill();g.fillStyle='#fff4dc';pg(g,u,[[-.22,-.72],[-.22,-1.02],[-.02,-.72]]);g.fillStyle='#4a2a22';pg(g,u,[[-.32,-.7],[.02,-.7],[-.05,-.62],[-.25,-.62]]);g.globalAlpha=1;
    // string lights
    L('#5b6f80','#8a7468',1);g.lineWidth=Math.max(.5,u*.01);g.beginPath();g.moveTo(-1.05*u,.02*u);g.lineTo(-1.05*u,-.62*u);g.moveTo(1.05*u,.02*u);g.lineTo(1.05*u,-.62*u);g.moveTo(-1.05*u,-.6*u);g.quadraticCurveTo(-.9*u,-.62*u,-.78*u,-1.02*u);g.moveTo(1.05*u,-.6*u);g.quadraticCurveTo(.9*u,-.62*u,.78*u,-1.02*u);g.stroke();
    g.fillStyle='#ffd98a';for(let i=1;i<6;i++)[-1,1].forEach(e=>{const f=i/6,x=e*((1-f)*(1-f)*1.05+2*f*(1-f)*.9+f*f*.78),y=-((1-f)*(1-f)*.6+2*f*(1-f)*.62+f*f*1.02);g.globalAlpha=.5+.5*n;g.beginPath();g.arc(x*u,y*u,.02*u,0,7);g.fill()});g.globalAlpha=1;
    // people on blankets
    [[-.52,.02,'#c2594b'],[-.08,.05,'#4f7ea0'],[.42,.02,'#c99a4a']].forEach(([x,y,c])=>{g.fillStyle=c;pg(g,u,[[x-.2,y+.05],[x+.2,y+.05],[x+.15,y-.02],[x-.15,y-.02]]);L('#0f1c28','#33262e');[-.07,.06].forEach(o=>{g.beginPath();g.arc((x+o)*u,(y-.17)*u,.038*u,0,7);g.fill();g.beginPath();g.ellipse((x+o)*u,(y-.05)*u,.06*u,.1*u,0,3.1416,6.2832);g.fill();g.fillRect((x+o-.06)*u,(y-.055)*u,.12*u,.05*u)})});return 1.42},
  bank(g,u,L,n){ // card payments
    L('#1d4350','#7f9a55');g.beginPath();g.ellipse(0,.03*u,.95*u,.12*u,0,0,7);g.fill();
    L('#41566a','#c9b08e');g.fillRect(-.66*u,-.1*u,1.32*u,.12*u);L('#546b80','#dcc6a4');g.fillRect(-.6*u,-.18*u,1.2*u,.09*u);
    L('#2c3f52','#a88467');g.fillRect(-.54*u,-.78*u,1.08*u,.6*u);g.fillStyle='#ffd98a';g.globalAlpha=.3+.6*n;g.fillRect(-.1*u,-.52*u,.2*u,.34*u);g.globalAlpha=1;
    [-.48,-.29,.17,.36].forEach(x=>{L('#8aa0b3','#fff3dc');g.fillRect(x*u,-.76*u,.12*u,.58*u);L('#6b8194','#e2cba6');g.fillRect(x*u,-.76*u,.035*u,.58*u)});
    L('#6a8196','#f2dfbd');g.fillRect(-.62*u,-.88*u,1.24*u,.12*u);L('#566c81','#e2c69c');pg(g,u,[[-.68,-.88],[0,-1.2],[.68,-.88]]);L('#e8c97d','#e8c97d');g.beginPath();g.arc(0,-.99*u,.055*u,0,7);g.fill();return 1.28},
  turbine(g,u,L,n,now){ // electricity, gas, water
    L('#1d4350','#7f9a55');g.beginPath();g.ellipse(0,.02*u,.5*u,.08*u,0,0,7);g.fill();
    L('#8fa3b5','#fffaf0');pg(g,u,[[-.045,0],[.045,0],[.02,-1.45],[-.02,-1.45]]);
    for(let i=0;i<3;i++){const a=now*.7+i*2.094,c=Math.cos(a),q=Math.sin(a);pg(g,u,[[-q*.03,-1.45+c*.03],[c*.3-q*.035,-1.45+q*.3+c*.035],[c*.62,-1.45+q*.62],[c*.3+q*.012,-1.45+q*.3-c*.012],[q*.03,-1.45-c*.03]])}
    L('#c4d2de','#e8d7b8');g.beginPath();g.arc(0,-1.45*u,.045*u,0,7);g.fill();L('#41566a','#c9b08e');g.fillRect(.14*u,-.2*u,.24*u,.2*u);L('#546b80','#e6d5b4');g.fillRect(.12*u,-.23*u,.28*u,.045*u);return 1.55},
  jetty(g,u,L,n){ // anything else: a small dock with a lantern
    L('#4a382f','#a57b55');g.fillRect(-.5*u,-.12*u,1*u,.09*u);L('#35271f','#7b5638');[-.45,-.15,.15,.42].forEach(x=>g.fillRect(x*u,-.06*u,.05*u,.16*u));
    L('#35271f','#7b5638');g.fillRect(.32*u,-.72*u,.04*u,.62*u);g.fillStyle='#ffd98a';g.globalAlpha=.25*n;g.beginPath();g.arc(.34*u,-.74*u,.2*u,0,7);g.fill();g.globalAlpha=1;g.beginPath();pill(g,.285*u,-.8*u,.11*u,.13*u,.02*u);g.fill();
    L('#6b4a35','#c2925f');g.fillRect(-.3*u,-.34*u,.26*u,.22*u);L('#54382a','#a87a4c');g.fillRect(-.3*u,-.24*u,.26*u,.03*u);return .86},
};

// The ark from behind: stern toward you, bow to the horizon; its sail is the logo.
function ark(g, k, turn, now, t, logo) {
  const P = (x, y) => [x * k, y * k];
  const bow = .04 + turn;
  const poly = (a, fill) => { g.fillStyle = fill; g.beginPath(); a.forEach((p, i) => (i ? g.lineTo(...P(...p)) : g.moveTo(...P(...p)))); g.closePath(); g.fill(); };
  const rim = () => { g.beginPath(); g.moveTo(...P(-.37, -.2)); g.quadraticCurveTo(...P(-.34 + bow * .6, -.42), ...P(bow, -.54)); g.quadraticCurveTo(...P(.34 + bow * .6, -.42), ...P(.37, -.2)); };
  rim(); g.quadraticCurveTo(...P(0, -.1), ...P(-.37, -.2)); g.fillStyle = '#4a2a1d'; g.fill();
  rim(); g.strokeStyle = '#e8c97d'; g.lineWidth = k * .045; g.lineJoin = 'round'; g.stroke();
  g.strokeStyle = '#5b3524'; g.beginPath(); g.moveTo(...P(bow * .5, -.26)); g.lineTo(...P(bow * .5, -1.43)); g.stroke();
  const S = .98, ox = bow * .5, oy = -.38;
  poly([[ox, oy - S * .95], [ox - S * .42, oy - .02], [ox + S * .42, oy - .02]], mix([244, 232, 206], [255, 240, 212], t));
  poly([[ox, oy - S * .95], [ox + S * .42, oy - .02], [ox + S * .02, oy - .02]], mix([222, 204, 170], [250, 218, 170], t));
  if (logo?.naturalWidth) g.drawImage(logo, (ox - S * .5) * k, (oy - S * .975) * k, S * k, S * k);
  const f = .03 * Math.sin(now * 5);
  poly([[ox, -1.45], [ox + .24, -1.39 + f], [ox, -1.32]], '#e8875a');
  g.fillStyle = '#7a4630'; g.beginPath(); g.moveTo(...P(-.38, -.22)); g.quadraticCurveTo(...P(0, -.11), ...P(.38, -.22)); g.quadraticCurveTo(...P(.36, .02), ...P(.2, .1)); g.quadraticCurveTo(...P(0, .14), ...P(-.2, .1)); g.quadraticCurveTo(...P(-.36, .02), ...P(-.38, -.22)); g.fill();
  g.strokeStyle = '#54301f'; g.lineWidth = k * .02;
  [-.09, 0].forEach((y) => { g.beginPath(); g.moveTo(...P(-.34, y - .03)); g.quadraticCurveTo(...P(0, y + .06), ...P(.34, y - .03)); g.stroke(); });
  g.strokeStyle = '#e8c97d'; g.lineWidth = k * .05; g.beginPath(); g.moveTo(...P(-.39, -.22)); g.quadraticCurveTo(...P(0, -.11), ...P(.39, -.22)); g.stroke();
}

// The path in river steps: a smooth balance for the shape of the water. At
// whole days it equals path.balanceAt(day) — a bill is fully out on its day.
export function sceneOf(path) {
  const k = stepsPerDay(path.days);
  const end = path.days * k;
  const fall = Math.min(.55, .8 * k);
  const out = (x, day) => ease((x - (day * k - fall)) / fall);
  // With a bill due on payday the paycheck comes in just after it, so the
  // water first shows what the bill leaves.
  const payAt = path.payday && (path.beforePayday < 0 || path.bills.some((b) => b.day === path.days)) ? end + fall : end;
  const balance = (x) => path.balance - path.daily * Math.min(path.days, Math.max(0, x / k))
    - path.bills.reduce((s, b) => s + b.amount * (b.day === 0 ? 1 : out(x, b.day)), 0)
    + (path.payday ? path.payday.amount * ease((x - (payAt - fall)) / fall) : 0);
  // Sides: a home, its car and the tower along the road; the rest across the
  // water or wherever the last payment on that side is further away.
  const last = { [-1]: -9, 1: -9 };
  const items = path.bills.map((b) => {
    const at = b.day * k;
    let side = LEFT.has(b.place) ? -1 : at - last[1] >= 1.2 || last[1] <= last[-1] ? 1 : -1;
    // Same day, same bank: step back a little so signs and roofs don't merge.
    const D = last[side] > -9 && at - last[side] < .9 ? last[side] + .9 : at;
    last[side] = D;
    return { ...b, at, D, side };
  });
  // Where the boat stands on a day whose balance is path.balanceAt(day).
  const stop = (day) => (day >= path.days && path.beforePayday >= 0 ? payAt : day * k);
  return { k, end, stop, balance, items, full: path.full, payday: path.payday, fall };
}

// view: { x: steps from today, now, still, logo, font, sign: { bg, gold, ink, text }, label(item), paydayLabel, centre?, horizon? }
// Returns tap targets: [{ key, box: [x0, y0, x1, y1] }].
export function drawRiver(g, w, h, scene, view) {
  const { x: X, now: clock, still, logo } = view;
  const now = still ? 0 : clock;
  const { k, end, balance, items, full } = scene;
  // Dawn comes with payday: how far it is from where the boat stands.
  const away = (end - X) / k;
  const t = scene.payday ? ease(1 - away / 14) ** 1.4 : .18;
  const gr = Math.min(1, t * 1.25);
  // Wide screens (the site uses this scene as a page background): the size
  // follows the height, and the river can stand off-centre beside the text.
  const S = Math.min(w, h * 1.25);
  const hy = h * (view.horizon ?? .47), by = hy + (h - hy) * .6226, vx = w * (view.centre ?? .5), U = S * .33, bed = U * 1.14;
  const L = (a, b, stroke) => { const c = mix(hex(a), hex(b), t); if (stroke) g.strokeStyle = c; else g.fillStyle = c; };
  const grad = (y0, y1, stops) => { const s = g.createLinearGradient(0, y0, 0, y1); stops.forEach(([p, a, b]) => s.addColorStop(p, mix(a, b, t))); return s; };
  const sc = (z) => 1 / (1 + z * .42);
  const yy = (z) => hy + (by - hy) * sc(z);
  const cx = (z) => vx + (bend(X + z) - bend(X)) * U * .34 * sc(z) * Math.min(1, Math.abs(z) * .6) / (1 + (Math.max(0, z) / 8) ** 3);
  const at = (z) => balance(Math.max(0, X + z));
  const half = (b) => (b <= 0 ? 0 : U * (.05 + .95 * Math.min(1.12, b / full)));
  const calm = (z) => Math.min(1, sc(z) * 1.6) ** 2;
  const wf = (z, side) => { const b = at(z); return half(b) + (b > 0 ? U * .022 * Math.sin((X + z) * 9 + side) * calm(z) : 0); };
  const zs = [];
  for (let y = h + 24; y > hy + 1; y -= Math.max(1.5, (y - hy) * .035)) zs.push(((by - hy) / (y - hy) - 1) / .42);
  const band = (l, r, fill) => {
    g.beginPath();
    zs.forEach((z, i) => (i ? g.lineTo(cx(z) + l(z) * sc(z), yy(z)) : g.moveTo(cx(z) + l(z) * sc(z), yy(z))));
    for (let i = zs.length - 1; i >= 0; i--) g.lineTo(cx(zs[i]) + r(zs[i]) * sc(zs[i]), yy(zs[i]));
    g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
  };

  // ── sky, sun, mountains, the city the paycheck comes from ──
  g.fillStyle = grad(0, hy, [[0, SKY[0][0], SKY[1][0]], [.6, SKY[0][1], SKY[1][1]], [1, SKY[0][2], SKY[1][2]]]); g.fillRect(0, 0, w, hy + 2);
  g.fillStyle = '#fff';
  for (let i = 0; i < 40; i++) { g.globalAlpha = (1 - t) * (.35 + .4 * Math.abs(Math.sin(i * 7.3 + now * .4))); const s = (i * i) % 7 ? 1.2 : 2; g.fillRect((i * 197.3) % w, (i * i * 31.7 + i * 53) % (hy * .8), s, s); }
  g.globalAlpha = 1;
  const sr = S * .08, sy = hy + sr * .5 - sr * 1.25 * t;
  if (scene.payday) {
    [[2.6, .1], [1.7, .17]].forEach(([m, a]) => { g.globalAlpha = a * (.35 + .65 * t); g.fillStyle = '#ffe2a0'; g.beginPath(); g.arc(vx, sy, sr * m, 0, 7); g.fill(); });
    g.globalAlpha = 1; g.fillStyle = mix([238, 168, 100], [255, 228, 156], t); g.beginPath(); g.arc(vx, sy, sr, 0, 7); g.fill();
  }
  const M = Math.max(w, 420);
  const peaks = (list, a, b, la, lb) => list.forEach(([u, H, W]) => {
    const px = vx + u * M, top = hy - H * h, ww = W * M, b0 = hy + 2, d = px < vx ? 1 : -1;
    g.fillStyle = mix(a, b, t); g.beginPath(); g.moveTo(px - ww, b0); g.lineTo(px, top); g.lineTo(px + ww, b0); g.fill();
    g.fillStyle = mix(la, lb, t); g.beginPath(); g.moveTo(px + ww * d, b0); g.lineTo(px, top); g.lineTo(px + ww * .13 * d, top + (b0 - top) * .42); g.lineTo(px + ww * .06 * d, top + (b0 - top) * .66); g.lineTo(px + ww * .24 * d, b0); g.fill();
  });
  peaks([[-.45, .13, .24], [-.2, .1, .15], [.22, .11, .16], [.47, .14, .24]], [30, 66, 100], [166, 104, 104], [42, 86, 122], [222, 148, 116]);
  if (scene.payday) [-1, 1].forEach((sd) => {
    let bx = sr * 1.2;
    for (let i = 0; i < 9; i++) {
      const bw = M * (.014 + .013 * rnd(i + sd * 20 + 40)), bh = h * .085 * (.3 + .75 * rnd(i * 3 + sd * 9 + 60)) * (1 - i * .05), x0 = vx + (sd > 0 ? bx : -bx - bw);
      g.fillStyle = mix([17, 42, 70], [120, 78, 92], t); g.fillRect(x0, hy - bh, bw, bh + 2);
      g.fillStyle = mix([28, 62, 94], [226, 150, 116], t); g.fillRect(sd > 0 ? x0 : x0 + bw * .72, hy - bh, bw * .28, bh + 2);
      g.fillStyle = '#ffd98a';
      for (let a = 0; a < 2; a++) for (let b = 0; b < Math.floor(bh / 6); b++) if (rnd(a * 5 + b * 11 + i * 17 + sd) > .5) { g.globalAlpha = .85 - .6 * t; g.fillRect(x0 + 1.5 + a * (bw - 2) / 2, hy - bh + 3 + b * 6, 1.4, 2.2); }
      g.globalAlpha = 1; bx += bw * (1.02 + .5 * rnd(i + 3));
    }
  });

  // ── valley, road, river bed, water ──
  g.fillStyle = grad(hy, h, [[0, [24, 58, 84], [150, 142, 88]], [.35, [16, 42, 64], [70, 98, 66]], [1, [7, 18, 34], [20, 40, 44]]]); g.fillRect(0, hy, w, h - hy);
  const road = (o, hw, fill) => band(() => -(o + hw) * bed, () => -(o - hw) * bed, fill);
  road(1.28, .115, mix([52, 72, 90], [206, 186, 150], t)); road(1.28, .095, mix([34, 48, 63], [112, 104, 104], t));
  g.fillStyle = mix([196, 190, 160], [255, 240, 206], t);
  for (let i = Math.floor((X - 1) * 5); i < (X + 7) * 5; i++) {
    const z = i / 5 - X, z2 = z + .09; if (z < -1) continue;
    g.beginPath(); g.moveTo(cx(z) - 1.287 * bed * sc(z), yy(z)); g.lineTo(cx(z) - 1.273 * bed * sc(z), yy(z)); g.lineTo(cx(z2) - 1.273 * bed * sc(z2), yy(z2)); g.lineTo(cx(z2) - 1.287 * bed * sc(z2), yy(z2)); g.fill();
  }
  const edge = (z) => bed + U * .03 * Math.sin((X + z) * 7) * calm(z);
  band((z) => -edge(z), edge, grad(hy, h, [[0, [70, 100, 118], [206, 150, 122]], [1, [44, 62, 80], [104, 80, 88]]]));
  for (let i = Math.floor((X - 1.2) * 6); i < (X + 7) * 6; i++) {
    const z = i / 6 - X; if (z < -1.1) continue;
    const q = sc(z), R = U * (.018 + .026 * rnd(i + 9)) * q; if (R < .8) continue;
    g.fillStyle = mix([34, 50, 68], [84, 64, 76], t); g.beginPath(); g.ellipse(cx(z) + (i % 2 ? 1 : -1) * (.12 + .95 * rnd(i)) * bed * q, yy(z), R * 1.5, R * .8, 0, 0, 7); g.fill();
  }
  const water = () => band((z) => -wf(z, 0), (z) => wf(z, 2));
  water();
  g.fillStyle = grad(hy, h, [[0, [146, 176, 176], [255, 214, 150]], [.22, [66, 140, 158], [238, 160, 118]], [.6, [30, 96, 130], [146, 110, 128]], [1, [12, 52, 88], [62, 72, 112]]]); g.fill();
  g.strokeStyle = '#ffffff66'; g.lineWidth = 1.2;
  [-1, 1].forEach((sd) => { g.beginPath(); let on = false; zs.forEach((z) => { if (at(z) <= 0) { on = false; return; } const x = cx(z) + sd * wf(z, sd < 0 ? 0 : 2) * sc(z); if (on) g.lineTo(x, yy(z)); else g.moveTo(x, yy(z)); on = true; }); g.stroke(); });
  g.save(); water(); g.clip();
  for (let i = 0; i < 28; i++) {
    const z = ((i * .37 - now * .25) % 9 + 9) % 9 - .75, q = sc(z), lit = i % 2;
    const x = lit ? vx + (cx(z) - vx) * .55 + U * .12 * (rnd(i) - .5) * q : cx(z) + (rnd(i) - .5) * 1.8 * half(at(z)) * q, len = U * (lit ? .16 + .2 * rnd(i + 4) : .1 + .12 * rnd(i + 4)) * q;
    g.globalAlpha = (lit ? .25 + .55 * t : .28) * Math.min(1, (z + .75) * 2); g.fillStyle = lit ? '#ffe3a6' : '#ffffff'; g.fillRect(x - len, yy(z), len * 2, Math.max(1, 2.2 * q));
  }
  g.fillStyle = '#fff';
  items.forEach((b) => {
    if (b.day === 0) return;
    const share = b.amount / full, n = Math.ceil(12 + Math.min(1, share * 2) * 60), H = half(balance(b.at - scene.fall));
    for (let i = 0; i < n; i++) {
      const z = b.at - scene.fall + scene.fall * rnd(i) - X; if (z < -1 || z > 10) continue;
      const q = sc(z), R = U * (.02 + .028 * rnd(i + 3) + .012 * Math.sin(now * 3 + i)) * q * (share > .1 ? 1.2 : .8);
      g.globalAlpha = (.55 + .35 * rnd(i + 7)) * Math.max(0, Math.min(1, 1.05 + z * 1.3));
      g.beginPath(); g.ellipse(cx(z) + ((i * .618) % 1 * 2 - 1) * H * q, yy(z), Math.max(.6, R * 1.6), Math.max(.4, R * .7), 0, 0, 7); g.fill();
    }
  });
  g.globalAlpha = 1; g.restore();

  // ── both banks, far to near ──
  const ahead = items.filter((b) => b.D - X > -.93).sort((a, b) => a.D - b.D);
  const built = new Set(ahead.slice(0, MAX_PLACES).map((b) => b.key));
  const top = {};
  const things = [];
  const place = (b) => {
    const z = b.D - X; if (z > 13) return;
    const q = sc(z), u = U * .5 * q * (SIZE[b.place] || 1), near = Math.min(1, Math.max(0, z) / .9);
    if (Math.min(1, (z + .93) * 3) < 1) return;
    if (!built.has(b.key)) { // a buoy for what doesn't fit yet
      const x = cx(z) + b.side * half(at(z)) * .82 * q; g.fillStyle = '#e8875a'; g.beginPath(); g.arc(x, yy(z), Math.max(1.6, U * .035 * q), 0, 7); g.fill(); return;
    }
    const mg = u * ((b.place === 'home' ? 1.92 : b.place === 'cinema' ? 2.1 : 1.6) * near - .95);
    let x = cx(z) + b.side * bed * OFFSET[b.place] * q;
    if (b.side < 0) x = Math.max(mg, x); else x = Math.min(w - mg, x);
    const y = yy(z) + u * .02;
    if (b.place === 'car') { L('#4b5d6c', '#c2b196'); g.beginPath(); g.moveTo(cx(z) - 1.4 * bed * q, y + u * .1); g.lineTo(cx(z) - 1.4 * bed * q, y - u * .08); g.lineTo(x - u * .6, y - u * .12); g.lineTo(x - u * .72, y + u * .07); g.fill(); }
    g.save(); g.translate(x, y); const H = PLACE[b.place](g, u, L, 1 - t, now); g.restore();
    top[b.key] = { x: x + (b.place === 'home' ? u * .3 : 0), base: y, y: y - u * H, u };
    if (b.approx) mist(x, y, u, b.day);
  };
  // A guessed date or amount stands in the mist (principle 7: say how sure we are).
  const mist = (x, y, u, seed) => {
    for (let i = 0; i < 5; i++) {
      const mx = x + (i - 2) * u * .5 + u * .12 * Math.sin(now * .35 + i * 2 + seed), my = y - u * (.12 + .2 * (i % 3)), R = u * (.55 + .2 * rnd(i + seed));
      const s = g.createRadialGradient(mx, my, 0, mx, my, R), c = mix([150, 176, 194], [255, 232, 206], t).slice(4, -1);
      s.addColorStop(0, `rgba(${c},.62)`); s.addColorStop(1, `rgba(${c},0)`); g.fillStyle = s; g.beginPath(); g.ellipse(mx, my, R, R * .62, 0, 0, 7); g.fill();
    }
  };
  ahead.forEach((b) => things.push([b.D, () => place(b)]));
  const homes = ahead.filter((b) => b.place === 'home');
  let lastPole = null;
  const pole = (D) => {
    if (homes.some((b) => D > b.D - 1.9 && D < b.D + .6)) { lastPole = null; return; }
    const z = D - X, q = sc(z), x = cx(z) - 1.46 * bed * q, y = yy(z), H = U * .62 * q;
    L('#2a3b4b', '#6a4d42', 1); g.lineWidth = Math.max(.8, U * .014 * q); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - H); g.moveTo(x - H * .15, y - H * .9); g.lineTo(x + H * .15, y - H * .9); g.stroke();
    if (lastPole) { g.lineWidth = Math.max(.5, U * .004 * q); g.globalAlpha = .7; const [px, py, pH] = lastPole; [-1, 1].forEach((e) => { g.beginPath(); g.moveTo(px + e * pH * .14, py - pH * .9); g.quadraticCurveTo((px + x) / 2, (py - pH * .9 + y - H * .9) / 2 + H * .16, x + e * H * .14, y - H * .9); g.stroke(); }); g.globalAlpha = 1; }
    lastPole = [x, y, H];
  };
  for (let i = Math.ceil((X - .9) / 1.1); i * 1.1 < X + 11; i++) things.push([i * 1.1, () => pole(i * 1.1)]);
  things.sort((a, b) => b[0] - a[0]);
  const pine = (i, sd) => {
    const D = i / 4.6, z = D - X, q = sc(z), n = i * 2 + (sd > 0 ? 1 : 0), off = bed * (1.12 + (i % 3 ? 1.5 : 3) * rnd(n) ** 1.6);
    if ((sd < 0 && off < bed * 1.6) || ahead.some((b) => built.has(b.key) && b.side === sd && D > b.D - 1.5 && D < b.D + .3 && off < bed * 3.2)) return;
    const x = cx(z) + sd * off * q, y = yy(z), H = U * (.3 + .24 * rnd(n + 5)) * q; if (H < 2.5 || x < -H || x > w + H) return;
    const v = rnd(n + 11), a = Math.min(1, (z + .95) * 3);
    const tier = (from, to) => { for (let j = 0; j < 3; j++) { const b = y - H * j * .27, r = H * (.24 - j * .05); g.beginPath(); g.moveTo(x + from * r, b); g.lineTo(x, b - H * .46); g.lineTo(x + to * r, b); g.fill(); } };
    g.globalAlpha = a; g.fillStyle = mix([14, 40, 60], [30 + 22 * v, 92 + 26 * v, 62 + 8 * v], gr); tier(-1, 1);
    g.fillStyle = mix([120, 160, 170], [186, 206, 96], gr); g.globalAlpha = a * (.08 + .44 * gr); tier(0, -sd); g.globalAlpha = 1;
  };
  for (let i = Math.floor((X + 11) * 4.6); i / 4.6 - X > -.95; i--) {
    while (things.length && things[0][0] > i / 4.6) things.shift()[1]();
    pine(i, -1); pine(i, 1);
  }
  while (things.length) things.shift()[1]();

  // ── the ark ──
  const K = S * .115, dry = at(0) <= 0, turn = Math.max(-.2, Math.min(.2, (bend(X + .9) - bend(X)) * .16));
  const lean = dry ? -.24 : .05 * Math.sin(now * 1.3) + .1 * (bend(X + .4) - bend(X - .1)), y0 = by + (dry || still ? 0 : 1.2 * Math.sin(now * 1.6));
  if (!dry) {
    g.save(); water(); g.clip(); g.strokeStyle = '#fff'; g.lineCap = 'round';
    [-1, 1].forEach((sd) => [0, 1].forEach((n) => { g.globalAlpha = n ? .3 : .6; g.lineWidth = n ? 1.2 : 2; g.beginPath(); for (let f = 0; f <= 1; f += .1) { const x = vx + sd * K * (.26 + f * (1.05 + n * .5)), y = y0 + K * (.05 + f * (.95 - n * .15)) + 1.2 * Math.sin(f * 9 - now * 3); if (f) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); }));
    g.globalAlpha = .22; g.translate(vx, y0 + K * .1); g.scale(1, -.55); g.rotate(-lean); ark(g, K, turn, now, t, logo); g.restore();
  }
  g.save(); g.translate(vx, y0); g.rotate(lean); ark(g, K, turn, now, t, logo); g.restore();
  if (!dry) { g.fillStyle = '#fff'; g.globalAlpha = .75; g.beginPath(); g.ellipse(vx, y0 + K * .1, K * .3, K * .035, 0, 0, 7); g.fill(); g.globalAlpha = 1; }

  // ── signs: nearest first, a sign that doesn't fit is left out ──
  const hits = [], took = [[vx - K * .7, y0 - K * 1.5, vx + K * .7, y0 + K * .3]];
  const sign = (text, x, y, stick, gold) => {
    g.font = `${gold ? 800 : 600} 12px ${view.font}`; g.textAlign = 'center';
    const m = g.measureText(text).width / 2 + 9, c = Math.max(m + 4, Math.min(w - m - 4, x)), r = [c - m, y - 24, c + m, y];
    if (took.some((o) => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] + 3 && r[3] > o[1] - 3)) return null;
    took.push(r);
    if (stick) { g.strokeStyle = '#ffffffcc'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + stick); g.stroke(); }
    g.fillStyle = gold ? view.sign.gold : view.sign.bg; g.beginPath(); pill(g, r[0], r[1], m * 2, 24, 8); g.fill();
    g.fillStyle = gold ? view.sign.ink : view.sign.text; g.fillText(text, c, r[1] + 16); return r;
  };
  ahead.filter((b) => built.has(b.key) && top[b.key] && b.at - X > -.02).forEach((b) => {
    const p = top[b.key], r = b.place === 'car' ? sign(view.label(b), p.x, p.base + p.u * .1 + 28, 0) : sign(view.label(b), p.x, p.y - 8, 8);
    const box = [p.x - Math.max(24, p.u), Math.min(p.y, r ? r[1] : p.y), p.x + Math.max(24, p.u), Math.max(p.base, r ? r[3] : p.base)];
    if (r) { box[0] = Math.min(box[0], r[0]); box[2] = Math.max(box[2], r[2]); }
    hits.push({ key: b.key, box });
  });
  if (scene.payday && end - X > .3) { const z = end - X; sign(view.paydayLabel, cx(z), yy(z) - 10, 10, true); }
  return hits;
}
