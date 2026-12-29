// The valley behind the page, a place the boat travels through: banks, forest,
// houses, lanterns and the boat are real shapes under the page's own camera,
// painted with light recorded in the 3D set; the mountains and the sky are
// pictures far behind them. It knows nothing about money: the page says how far
// the boat is and which lanterns are where.

const V = 'assets/valley/';
const FROM = 33, TO = 283; // the trip, metres up the river
const MAST = .62, BAKED = { yaw: -.14, roll: -.052 }; // how the boat stood when its light was recorded
const SHOT = 130; // where the far pictures were taken from
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
// The middle of the river and its half width, the same curves the 3D set was built on.
const middle = (y) => smooth(20, 120, y) * (16 * Math.sin(y / 62 + .4) - 6) * (1 - smooth(205, 330, y));

// ── light: the same three moments as in the 3D set, linear, and the same grading
const LOOKS = {
  night: { ev: 1.15, sat: 1.10, con: 1.05, lift: [0, .006, .016], wb: [.90, 1, 1.08], light: [.15, .26, .50], fog: [.012, .034, .082], fogs: [.105, .085, .095] },
  dawn: { ev: 1.05, sat: 1.18, con: 1.06, lift: [.002, .002, .010], wb: [1, 1, 1.02], light: [.40, .33, .50], fog: [.085, .105, .21], fogs: [.80, .34, .18] },
  sun: { ev: .28, sat: 1.16, con: 1.05, lift: [.004, .003, .006], wb: [1.02, 1, .99], light: [.98, .80, .82], fog: [.26, .30, .40], fogs: [1.75, .78, .26] },
};
const curve = (v) => (v * (.22 * v + .03) + .002) / (v * (.22 * v + .30) + .06) - .002 / .06;
function grade(rgb, q) {
  const x = rgb.map((v, i) => v * 2 ** q.ev * q.wb[i]), w = curve(9), l = Math.max(1e-6, x[0] * .2126 + x[1] * .7152 + x[2] * .0722);
  const y = x.map((v) => { const a = Math.max(0, .62 * curve(v * 1.9) / w + .38 * Math.min(v / l * curve(l * 1.9) / w, 1.15)); return clamp(((a <= .0031308 ? 12.92 * a : 1.055 * a ** (1 / 2.4) - .055) - .42) * q.con + .42); }).map((v, i) => v + q.lift[i]);
  const m = y[0] * .2126 + y[1] * .7152 + y[2] * .0722;
  return y.map((v) => clamp(m + (v - m) * q.sat));
}
const EARTH = { grass: [.034, .041, .020], dry: [.085, .075, .032], duff: [.012, .017, .010], dirt: [.115, .094, .070], stones: [.062, .058, .051], tar: [.050, .050, .053], line: [.46, .30, .07], mark: [.36, .36, .34] };
const LIT = Object.fromEntries(Object.entries(LOOKS).map(([n, q]) => [n, { fog: grade(q.fog, q), fogs: grade(q.fogs, q), ...Object.fromEntries(Object.entries(EARTH).map(([k, c]) => [k, grade(c.map((v, i) => v * q.light[i]), q)])) }]));
LIT.night.deep = [.030, .070, .150]; LIT.dawn.deep = [.095, .110, .190]; LIT.sun.deep = [.200, .190, .240];

// ── shaders
const SEE = `precision highp float;uniform vec3 eye;uniform vec2 dir;uniform vec4 lens;
vec4 see(vec3 p){vec2 q=p.xy-eye.xy;float d=dot(q,vec2(-dir.y,dir.x)),x=dot(q,dir);return vec4(x*lens.x+lens.z*d,(p.z-eye.z)*lens.y+lens.w*d,d*1.001334-4.00267,d);}`;
const HAZE = `uniform vec3 fogA,fogS;uniform float fogK;
vec4 haze(vec3 p,vec3 e){vec3 v=p-e;float d=length(v);float s=max(0.,v.y/max(d,1.));return vec4(mix(fogA,fogS,pow(s,9.)),1.-exp(-d*fogK*mix(1.25,.5,smoothstep(2.,200.,p.z))));}`;
const LAMPS = `uniform vec4 lampP[6];uniform vec3 lampC[6];
vec3 lamplight(vec3 p,vec3 n,float wrap){vec3 c=vec3(0.);for(int i=0;i<6;i++){vec3 l=lampP[i].xyz-p;float d=dot(l,l);c+=lampC[i]*lampP[i].w*max(0.,dot(n,l)/sqrt(d)*(1.-wrap)+wrap)/(1.+d*.055+d*d*.0006);}return c;}`;
const BEAMS = `uniform vec4 car[5];uniform float beamK;
float beams(vec3 p){float s=0.;for(int i=0;i<5;i++){vec2 o=p.xy-car[i].xy;float d=length(o)+.01,f=max(0.,dot(o/d,car[i].zw));f*=f;f*=f;s+=f*f*f*smoothstep(2.,6.5,d)*8./(1.+d*.10+d*d*.012);}return s*beamK;}`;
const LAMPLIT = 'vec3(1.,.84,.60)';
// two pictures of one thing in different light, mixed as light and not as paint
const PAIR = `vec4 pair(sampler2D a,sampler2D b,vec2 u,float t){vec4 x=texture2D(a,u),y=texture2D(b,u);return sqrt(mix(x*x,y*y,t));}`;

const FLAT = `attribute vec2 a;varying vec2 ndc;void main(){ndc=a*2.-1.;gl_Position=vec4(ndc,0.,1.);}`;
const BACK = `precision highp float;varying vec2 ndc;uniform vec3 eye;uniform vec2 dir;uniform vec4 lens;uniform float mirror,mixt,stars,sunE,sunK,t;uniform vec3 sunC;uniform sampler2D skyA,skyB,landA,landB,midA,midB;${PAIR}
float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
vec4 far(sampler2D a,sampler2D b,float top,float at,float tw,float te){float d=at-eye.y;float z=eye.z+d*te;if(mirror>0.)z=-z;vec2 q=vec2(eye.x+d*tw,z-8.2)/(at-${SHOT}.);vec2 u=vec2((q.x+1.3)/2.6,(top-q.y)/(top+.022));if(u.y<0.)return vec4(0.);u.y=min(u.y,.997);return pair(a,b,u,mixt);}
void main(){float X=(ndc.x-lens.z)/lens.x,E=(ndc.y-lens.w)/lens.y;vec2 w=vec2(X*dir.x-dir.y,X*dir.y+dir.x);float tw=w.x/w.y,te=E/w.y,up=mirror>0.?-te:te;
vec3 c=pair(skyA,skyB,vec2((tw+1.3)/2.6,clamp((.95-up)/.972,0.,1.)),mixt).rgb;
if(stars>0.){vec2 g=vec2(tw,up)*70.;vec2 i=floor(g);float h=h21(i);if(h>.80){vec2 o=vec2(h21(i+7.),h21(i+13.))*.7+.15;float d=length(g-i-o);c+=vec3(.85,.92,1.)*smoothstep(.075,.0,d)*(h-.80)*5.*stars*smoothstep(.06,.35,up)*(.75+.25*sin(t*1.7+h*90.));}}
float ds=length(vec2(tw,up-sunE));float g=exp(-ds*ds*90.)*.13+exp(-ds*12.)*.15;c+=sunC*g*sunK;c=mix(c,vec3(1.,.97,.86),smoothstep(.0205,.0170,ds)*sunK);
vec4 l=far(landA,landB,.60,1500.,tw,te);c=l.rgb+c*(1.-l.a);c+=sunC*(exp(-ds*ds*110.)*.15+exp(-ds*9.)*.07)*sunK;
l=far(midA,midB,.30,700.,tw,te);c=l.rgb+c*(1.-l.a);c+=sunC*exp(-ds*ds*70.)*.12*sunK;gl_FragColor=vec4(c,1.);}`;

const GROUND_V = `${SEE}${BEAMS}varying float bm;attribute vec3 p;attribute vec3 n;attribute vec2 k;uniform float mirror;varying vec3 w,nn;varying vec2 q;void main(){w=p;nn=n;q=k;bm=beams(p);vec3 o=p;if(mirror>0.)o.z=-o.z;gl_Position=see(o);}`;
const GROUND_F = `precision highp float;varying float bm;varying vec3 w,nn;varying vec2 q;uniform vec3 eye,sunward,grass,dry,duff,dirt,stones;uniform float mirror;uniform sampler2D grain;${HAZE}${LAMPS}
void main(){if(mirror>0.&&w.z<0.)discard;float a=texture2D(grain,w.xy*.21).b,b=texture2D(grain,w.xy*.027).b,c1=texture2D(grain,w.xy*.83).b,e=a*.6+c1*.4;vec3 n=normalize(nn);
vec3 c=mix(grass,dry,clamp((b-.42)*2.2+.35*(a-.5),0.,1.)*.8);c*=.52+.96*e;c=mix(c,duff*(.6+.8*e),q.y*.82);
float z=w.z+(a-.5)*.9;c=mix(stones*(.35+1.3*c1),c,smoothstep(.45,1.15,z));float r=smoothstep(.35,.75,q.x+(a-.5)*.5);c=mix(c,dirt*(.55+.9*e),r);
c*=clamp(.80+.55*(dot(n,sunward)-.45),.45,1.35);c*=mix(.38,1.,smoothstep(-.02,.34,w.z));vec3 l=lamplight(w+vec3(0.,0.,.2),n,.25)+bm*${LAMPLIT}*.8;c=c*(1.+1.6*l)+l*.050*(.5+e);
vec4 f=haze(w,eye);gl_FragColor=vec4(mix(c,f.rgb,f.a),1.);}`;

const PLANT_V = `${SEE}attribute vec3 p;attribute vec4 k;attribute vec2 a;uniform float mirror,t;varying vec2 uv;varying vec4 f;varying vec3 lamp;varying float shade,low,hgt,tree;${HAZE}${LAMPS}${BEAMS}
void main(){tree=step(k.x,5.5);float h=tree>.5?k.y/10.:k.y/40.,wd=h*(tree>.5?.5:.75);vec3 b=vec3(p.x/70.,p.y/55.,p.z/200.);float c=tree>.5?k.x:k.x-6.;float u=k.w>.5?1.-a.x:a.x;
uv=tree>.5?vec2((c+u)/6.,(1.-a.y)*.6655+.0005):vec2((c+u)/8.,.6675+(1.-a.y)*.3315);low=a.y;shade=k.z/230.;float s=sin(t*.9+b.x*.7+b.y*.3)*a.y*a.y;
vec3 o=b;o.xy+=dir*((a.x-.5)*wd+s*(tree>.5?.010*h:.035));o.z+=a.y*h;hgt=o.z;f=haze(b+vec3(0.,0.,h*.4),eye);lamp=lamplight(b+vec3(0.,-.5,h*a.y*.6),vec3(0.,-1.,0.),.55)+beams(b)*${LAMPLIT}*.35*exp(-a.y*h*.5);if(mirror>0.)o.z=-o.z;gl_Position=see(o);}`;
const PLANT_F = `precision highp float;varying vec2 uv;varying vec4 f;varying vec3 lamp;varying float shade,low,hgt,tree;uniform sampler2D one,two;uniform float g,mirror;${PAIR}
void main(){if(mirror>0.&&hgt<0.)discard;vec4 c=pair(one,two,uv,g);if(c.a<.03)discard;c*=tree>.5?1.:smoothstep(0.,.06,low)*smoothstep(-.04,.10,hgt);c.rgb*=shade*mix(tree>.5?.42:.62,1.,smoothstep(0.,.55,low));c.rgb=c.rgb*(1.+2.2*lamp)+lamp*c.a*.045;c.rgb=mix(c.rgb,f.rgb*c.a,f.a);gl_FragColor=c;}`;

// Boat, lanterns, houses: shapes with recorded light, turned and rocked by the page.
const BODY_V = `${SEE}attribute vec3 p;attribute vec2 k;attribute vec2 a;attribute vec4 n;uniform mat3 rot,was;uniform vec3 at,sunward;uniform vec4 axles;uniform float unit,t,swing,mirror,boat,shine;varying vec2 uv,kk;varying float up,lit;varying vec3 w,nn;
void main(){vec3 q=p*unit,side=n.xyz;if(n.w>.006){float c=cos(axles.w),s=sin(axles.w);mat2 r=mat2(c,-s,s,c);vec2 o=vec2(n.w>.014?axles.y:axles.x,axles.z);q.yz=r*(q.yz-o)+o;side.yz=r*side.yz;}if(boat>0.){float s=swing*k.x,c=cos(s);s=sin(s);vec2 m=q.xy-vec2(0.,${MAST});q.xy=vec2(m.x*c-m.y*s,m.x*s+m.y*c)+vec2(0.,${MAST});
if(k.y>.495){float g=(k.y-.5)*2.;q.y+=g*.16*sin(t*6.5-g*6.);q.z+=g*.05*sin(t*5.1-g*4.);}else q+=side*k.y*(.11*sin(t*1.9+q.z*1.3)+.05*sin(t*4.3-q.z*2.1+q.x*2.));}
kk=k*shine;vec3 o=rot*q+at;up=o.z;w=o;nn=rot*side;lit=dot(nn,sunward)-dot(was*side,sunward);if(mirror>0.)o.z=-o.z;uv=a;gl_Position=see(o);}`;
const BODY_F = `precision highp float;uniform vec3 tint,sunC,sunDir;uniform float sunK;varying vec2 uv,kk;varying float up,lit;varying vec3 w,nn;uniform vec3 eye;uniform sampler2D one,two;uniform float g,t,afloat,mirror,calm;${HAZE}${PAIR}
void main(){float h=up;if(afloat>0.){h-=.035*sin(w.x*3.1+t*1.7)+.028*sin(w.y*4.3-t*2.1+w.x);if(h<0.)discard;}else if(mirror>0.&&up<0.)discard;vec3 c=pair(one,two,uv,g).rgb;c*=mix(vec3(1.),vec3(.74,.70,.68),calm*smoothstep(.2,.5,c.g-c.r));c*=1.+clamp(lit,-.7,.9)*mix(.55,.45,g);
if(kk.y>0.){c*=mix(vec3(1.),tint,kk.x);vec3 v=normalize(w-eye),n=normalize(nn);n=dot(n,v)>0.?-n:n;vec3 r=reflect(v,n);float f=.045+.955*pow(1.-max(0.,dot(-v,n)),5.);
vec3 sky=mix(mix(fogA,fogS,pow(max(0.,r.y),3.)),fogA*vec3(.62,.72,1.),smoothstep(.05,.8,r.z))*1.35;sky*=smoothstep(-.10,.08,r.z)*.92+.08;c=mix(c,sky,min(.95,f*kk.y*2.2));c+=sunC*pow(max(0.,dot(r,sunDir)),90.)*sunK*kk.y*.9;}
if(afloat>0.){c*=mix(.45,1.,smoothstep(0.,.17,h));c+=mix(vec3(.30,.36,.50),vec3(.9,.7,.55),g)*exp(-h*h*1600.)*(.30+.30*sin(w.x*9.+w.y*7.+t*2.));}vec4 f=haze(w,eye);gl_FragColor=vec4(mix(c,f.rgb,f.a),1.);}`;

const WATER_V = `${SEE}attribute vec2 a;varying vec3 w;void main(){float y=eye.y+2.5+a.y*a.y*a.y*980.;float r=30.+(y-eye.y)*1.1;w=vec3(eye.x+(a.x*2.-1.)*r,y,0.);gl_Position=see(w);}`;
const WATER_F = `precision highp float;varying vec3 w;uniform vec3 eye,deep,sunC,sunDir;uniform vec2 res;uniform vec4 wake,lens;uniform float t,sunK,g,head;uniform sampler2D ripple,refl;${HAZE}${LAMPS}
float sm(float a,float b,float x){return smoothstep(a,b,x);}
void main(){if(w.y>470.){float hw=(12.5+58.*sm(335.,540.,w.y))*(1.-sm(850.,945.,w.y));if(abs(w.x)>hw+1.5)discard;}
vec3 v=w-eye;float d=length(v);vec2 p=w.xy;
vec2 s=(texture2D(ripple,p*vec2(.047,.026)+vec2(t*.004,t*.011)).rg-.5)*.9+(texture2D(ripple,p*vec2(.139,.083)+vec2(-t*.012,t*.027)).rg-.5)*.75+(texture2D(ripple,p*vec2(.41,.27)+vec2(t*.03,t*.05)).rg-.5)*.45;
// the wake opens behind the boat and bends the way the boat came
float wk=0.;vec2 o=vec2(p.x-wake.x,wake.y-p.y);if(o.y>-1.&&wake.z>0.){o.x+=wake.w*max(o.y,0.)*exp(-max(o.y,0.)*.03);float q=max(o.y,0.),arm=abs(abs(o.x)-(.55+q*.27));wk=(exp(-arm*arm/(.03+.016*q))*exp(-q*.075)+.6*exp(-o.x*o.x*1.4)*exp(-q*.35))*smoothstep(-1.,.3,o.y)*wake.z;s+=wk*vec2(sign(o.x)*.35,-.3)*(.6+.8*sin(q*2.6-t*5.));}
float amp=.085;vec3 n=normalize(vec3(-s*amp*2.2,1.));vec3 vd=v/d;float c=max(.02,-vd.z);
vec2 u=gl_FragCoord.xy/res;vec2 off=vec2(s.x*.65,s.y*.6-sqrt(s.y*s.y+.018)*.8)*amp*lens.y*.62;off.x*=lens.x/lens.y;
vec3 r=vec3(0.);float ws=0.;for(int i=0;i<7;i++){float q=(float(i)-3.)/3.,wt=1.2-abs(q);vec2 z=clamp(u+off*(1.+q*.75)+vec2(s.x*.004*q,q*.011),.002,.998);r+=texture2D(refl,z).rgb*wt;ws+=wt;}r/=ws;
float fr=.16+.84*pow(1.-clamp(dot(-vd,n),0.,1.),3.2);vec3 col=mix(deep,r,clamp(fr,0.,.94));
vec3 rd=reflect(vd,n);float sp=max(0.,dot(rd,sunDir));col+=sunC*(pow(sp,420.)*1.5+pow(sp,60.)*.16)*sunK;
for(int i=0;i<6;i++){vec3 l=lampP[i].xyz-w;float q=dot(l,l);l/=sqrt(q);col+=lampC[i]*min(1.4,lampP[i].w)*(pow(max(0.,dot(rd,l)),190.)*1.1+pow(max(0.,dot(rd,l)),26.)*.07)/(1.+q*.0016);}
col+=mix(vec3(.34,.44,.60),vec3(1.,.86,.72),g)*wk*(.35+1.1*abs(s.x+s.y));
vec4 f=haze(w,eye);gl_FragColor=vec4(mix(col,f.rgb,f.a*.85),1.);}`;

// The road along the left bank: two lanes, soft shoulders, the shade under every car and its lights ahead.
const ROAD_V = `${SEE}attribute vec3 p;attribute vec2 k;uniform float mirror;varying vec3 w;varying vec2 q;void main(){w=p;q=k;vec3 o=p;if(mirror>0.)o.z=-o.z;gl_Position=see(o);}`;
const ROAD_F = `precision highp float;varying vec3 w;varying vec2 q;uniform vec3 eye,tar,line,mark,dirt;uniform sampler2D grain;${HAZE}${LAMPS}${BEAMS}
void main(){float a=texture2D(grain,w.xy*.21).b,b=texture2D(grain,w.xy*.9).b,x=abs(q.x),far=length(w-eye),px=far*.0015;float edge=(1.-smoothstep(4.1,4.7,x+(a-.5)*1.1))*(1.-smoothstep(505.,532.,q.y));if(edge<.02)discard;
float track=exp(-pow((abs(x-1.65)-.78)*3.2,2.));vec3 c=tar*(.66+.62*b)*(.90+.25*a)*(1.-.13*track);c=mix(c,dirt*(.5+.8*b),smoothstep(3.55,3.9,x+(a-.5)*.3));
float fine=1./(1.+px*5.),dash=smoothstep(.075+px,.055-px*.2,x)*smoothstep(-.1,.1,sin(q.y*.70)+.15);float side=smoothstep(.065+px,.045-px*.2,abs(x-3.28));c=mix(c,line,dash*(.80+.3*a)*fine);c=mix(c,mark,side*(.62+.4*a)*fine);
for(int i=0;i<5;i++){vec2 o=w.xy-car[i].xy;vec2 u=vec2(dot(o,car[i].zw),dot(o,vec2(car[i].w,-car[i].z)));c*=1.-.72*smoothstep(3.1,1.9,abs(u.x))*smoothstep(1.35,.65,abs(u.y));}
vec3 l=lamplight(w+vec3(0.,0.,.2),vec3(0.,0.,1.),.25)+beams(w)*${LAMPLIT};c=c*(1.+1.6*l)+l*.050*(.5+b);vec4 h=haze(w,eye);gl_FragColor=vec4(mix(c,h.rgb,h.a),1.)*edge;}`;

// A live flame: a card that always faces the camera, its tongues are noise running up.
const FIRE_V = `${SEE}attribute vec2 a;uniform vec3 at;uniform float mirror;varying vec2 uv;void main(){uv=a;vec3 o=at;o.xy+=dir*(a.x-.5)*3.2;o.z+=a.y*3.6;if(mirror>0.)o.z=-o.z;gl_Position=see(o);}`;
const FIRE_F = `precision highp float;varying vec2 uv;uniform float t;uniform sampler2D grain;
float tongue(float x,float y,float s,float k){float n=texture2D(grain,vec2(x*.16+s,y*.13-t*.21*k)).b*.65+texture2D(grain,vec2(x*.37+s*2.,y*.27-t*.40*k)).b*.35;x+=(n-.5)*1.5*y;float tall=.62+.62*(texture2D(grain,vec2(t*.055*k+s,s)).b-.5);float v=y/tall;float w=.36*pow(max(0.,1.-v),.72)*smoothstep(-.10,.16,v);return clamp((w-abs(x))/.13,0.,1.)*step(v,1.);}
void main(){float x=(uv.x-.5)*2.,y=uv.y;float a=tongue(x,y,.13,1.),b=tongue(x*1.25+.22,y*1.35,.57,1.15),c=tongue(x*1.25-.24,y*1.45,.81,.9);float f=max(a,max(b,c)*.9);float hot=tongue(x*1.75,y*1.75,.13,1.);
vec3 col=mix(vec3(.95,.22,.03),vec3(1.,.60,.13),f*(1.-y*.75));col=mix(col,vec3(1.,.93,.62),hot*.9);float al=f*(1.-.35*y);
for(int i=0;i<7;i++){float k=float(i),q=fract(t*(.22+.035*k)+k*.37);vec2 s=vec2((fract(k*.618)-.5)*.5+sin(q*7.+k*2.)*.16*q,.16+q*.80);vec2 d=(uv*vec2(2.,1.)-vec2(1.,0.)-s)*vec2(1.6,3.6);float e=exp(-dot(d,d)*900.)*(1.-q)*1.6;col+=vec3(1.,.55,.18)*e;al=max(al,min(1.,e));}
gl_FragColor=vec4(col*al,al*.72);}`;

const GLOW_V = `attribute vec2 a;uniform vec4 box;uniform float z;varying vec2 uv;void main(){uv=a;gl_Position=vec4(box.xy+a*box.zw,z,1.);}`;
const GLOW_F = `precision mediump float;varying vec2 uv;uniform vec4 tint;void main(){vec2 d=uv*2.-1.;float r=dot(d,d),g=max(0.,1.-r);gl_FragColor=vec4(tint.rgb*tint.a*(g*g*g*.42+exp(-r*24.)*.50),0.);}`;

const turned = (yaw, pitch, roll) => { // z · x · y, by columns
  const [a, b, c, d, e, f] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  return [a * e - b * d * f, b * e + a * d * f, -c * f, -b * c, a * c, d, a * f + b * d * e, b * f - a * d * e, c * e];
};
// Shapes come as text (tools/valley/squeeze.py): columns of numbers in base 90, one plane of digits after another,
// each number the difference from the one before. A column without a step holds plain counts.
export function columns({ cols, text }) {
  let at = 0;
  return cols.map(([n, planes, step, first]) => {
    const v = new Int32Array(n);
    for (let p = 0, k = 1; p < planes; p++, k *= 90) for (let i = 0; i < n; i++) { const c = text.charCodeAt(at++) - 35; v[i] += (c - (c > 4) - (c > 57)) * k; }
    if (step) for (let i = 0, q = 0; i < n; i++) { q += v[i] & 1 ? -(v[i] + 1) / 2 : v[i] / 2; v[i] = q * step + first; }
    return v;
  });
}

// A shape for the body shader: 16 bytes a point; a face asks for a new point (0) or for one so many back.
export function solid(m) {
  const [ask, x, y, z, k, l, u, v, a, b, c, w] = columns(m), n = x.length, points = new ArrayBuffer(n * 16), d = new DataView(points), faces = new Uint16Array(ask.length);
  for (let i = 0; i < n; i++) { const o = i * 16; [x, y, z].forEach((q, j) => d.setInt16(o + j * 2, q[i], true)); d.setUint16(o + 8, u[i], true); d.setUint16(o + 10, v[i], true); d.setUint8(o + 6, k[i]); d.setUint8(o + 7, l[i]); [a, b, c, w].forEach((q, j) => d.setInt8(o + 12 + j, q[i])); }
  for (let i = 0, top = 0; i < faces.length; i++) { faces[i] = top - ask[i]; if (!ask[i]) top++; }
  return { points, faces };
}

function program(gl, vs, fs, slots) {
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const p = gl.createProgram(), parts = [make(gl.VERTEX_SHADER, vs), make(gl.FRAGMENT_SHADER, fs)];
  parts.forEach((q) => gl.attachShader(p, q)); slots.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
  const at = {}; // asked only once the pictures are here: until then the phone builds them all side by side
  const check = () => { if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(parts.map((q) => gl.getShaderInfoLog(q)).join('') || gl.getProgramInfoLog(p) || 'shader'); };
  return { p, check, u: (n) => (n in at ? at[n] : (at[n] = gl.getUniformLocation(p, n))) };
}
const load = (src) => new Promise((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => no(new Error(src.slice(0, 80))); i.src = src; });
// AVIF is a good third smaller; a phone that cannot show this two-pixel one gets WebP.
const kind = load('data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAAHwAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNvAAAAFGlzcGUAAAAAAAAAAgAAAAIAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAABdpcG1hAAAAAAAAAAEAAQQBAoMEAAAAJ21kYXQSAAoIGAA2iAhoNCAyER7Hh4VZ3///4sAAAJA1jjw0').then((i) => (i.width === 2 ? 'avif' : 'webp'), () => 'webp');
const picture = async (name) => load(`${V}${name}.${await kind}`);

// Soft noise that repeats: its slopes for the water, its height for the ground.
function ripples(n = 256) {
  const h = new Float32Array(n * n);
  for (const [cells, amp, seed] of [[8, 1, 1], [16, .6, 2], [32, .36, 3], [64, .2, 4]]) {
    const dots = new Float64Array(cells * cells); for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) { const v = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; dots[y * cells + x] = v - Math.floor(v); }
    const r = (x, y) => dots[(y % cells) * cells + x % cells];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n * cells, v = y / n * cells, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
      h[y * n + x] += amp * ((r(i, j) * (1 - s) + r(i + 1, j) * s) * (1 - q) + (r(i, j + 1) * (1 - s) + r(i + 1, j + 1) * s) * q);
    }
  }
  const out = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const o = (y * n + x) * 4, g = (a, b) => clamp(.5 + (a - b) * 2.6) * 255;
    out[o] = g(h[y * n + (x + 1) % n], h[y * n + (x + n - 1) % n]); out[o + 1] = g(h[((y + 1) % n) * n + x], h[((y + n - 1) % n) * n + x]); out[o + 2] = clamp((h[y * n + x] / 2.16 - .5) * 1.9 + .5) * 255; out[o + 3] = 255;
  }
  return out;
}

// Where names go so that they cover neither the boat nor each other. Nearest
// first; a name keeps its spot while the spot is free, then glides to the next one.
// items: [{ el, a (a lantern from draw), high, must }], width in css px.
export function layNames(items, boat, width) {
  const taken = [], hull = [boat.x - 2.4 * boat.m, boat.y - 8 * boat.m, boat.x + 3.3 * boat.m, boat.y + boat.m];
  const hits = (q, o) => q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1];
  for (const it of items) {
    const { el, a, high } = it, wide = el.offsetWidth, m = (a.gap - 10) / .55, edge = a.side > 0 ? width - wide - 8 : 8, mid = Math.max(8, Math.min(width - wide - 8, a.x - wide / 2));
    const above = a.y - 1.1 * m - high - 5, below = a.y + 2.7 * m + 4;
    const spots = [[a.side > 0 ? a.x + a.gap : a.x - a.gap - wide, a.y - high / 2], [mid, above], [edge, above], [mid, below], [edge, below]];
    const free = (i, evenBoat) => { const [x, y] = spots[i], q = [x, y, x + wide, y + high]; return x >= 7 && x <= width - wide - 7 && Math.abs(x + wide / 2 - a.x) < wide / 2 + a.gap + 24 && !taken.some((o) => hits([q[0] - 4, q[1] - 3, q[2] + 4, q[3] + 3], o)) && (evenBoat || !hits(q, hull)); };
    const was = el.spot ?? -1, order = was >= 0 ? [was, 0, 1, 2, 3, 4] : [0, 1, 2, 3, 4];
    const i = a.d < 8 ? undefined : order.find((n) => free(n)) ?? (it.must ? order.find((n) => free(n, true)) : undefined);
    if (i === undefined) { el.spot = -1; it.at = null; continue; }
    const [x, y] = spots[i], from = was >= 0 && el.at ? el.at : [x - a.x, y - a.y], to = [x - a.x, y - a.y]; // offsets glide, the lantern itself is followed exactly
    el.spot = i; el.at = [from[0] + (to[0] - from[0]) * .16, from[1] + (to[1] - from[1]) * .16]; taken.push([x, y, x + wide, y + high]);
    it.at = [a.x + el.at[0], a.y + el.at[1]];
  }
  return items;
}

// Payday is always named. Its sign rises over the bills' names; where there is
// no room above, the names further away give way and it stands beside the nearest.
export function layGoal(el, goal, names, { top, floor, high, width, still }) {
  const wide = el.offsetWidth, last = Math.max(8, width - wide - 8), home = Math.max(8, Math.min(last, goal.x - wide / 2)), low = Math.max(top, goal.y - 34);
  const inWay = (x, y) => names.filter(({ el: n, at }) => at && at[1] > top && at[1] < floor && Math.abs(at[1] - y) < high + 3 && at[0] < x + wide + 6 && at[0] + n.offsetWidth > x - 6);
  const clear = (x, y) => inWay(x, y).forEach((it) => { if (it !== names[0]) it.at = null; });
  let x = home, y = low;
  for (let n = 0; n < 4 && inWay(x, y).length; n++) y = Math.min(...inWay(x, y).map((it) => it.at[1])) - high - 4;
  if (y < top) {
    y = low; clear(x, y);
    if (inWay(x, y).length) {
      const [left] = names[0].at, beside = [left + names[0].el.offsetWidth + 8, left - wide - 8].filter((v) => v >= 8 && v <= last).sort((a, b) => Math.abs(a - home) - Math.abs(b - home));
      if (!beside.length) { el.off = null; return null; }
      x = beside[0]; clear(x, y);
    }
  }
  const to = [x - home, y - low], from = !still && el.off || to;
  el.off = [from[0] + (to[0] - from[0]) * .16, from[1] + (to[1] - from[1]) * .16];
  return [home + el.off[0], low + el.off[1]];
}

// Where the buildings of the set stand; `like` reuses a building in another place.
const PLACES = [{ like: 'house', x: -29, y: 122, z: 1.6 }, { like: 'yard' }, { like: 'tent' }, { like: 'pier' }, { like: 'town' }, { like: 'light' }, { like: 'house', x: 27, y: 240, z: 1.6, turn: -.98 },
  { like: 'pickup', x: -23.2, y: 111.2, z: 1.5, turn: .75, tint: [.20, .27, .36] }, { like: 'sedan', x: -34.5, y: 308.6, z: 1.42, turn: -1.1, tint: [.62, .60, .56] }];
const FIRE = [16, 160.5, 1.33]; // the camp fire
// Traffic: each car runs on by itself, up the river on the right, down it on the left. [kind, colour, direction, where it starts]
const CARS = [['sedan', [.82, .10, .08], 1, 92], ['suv', [.92, .93, .95], 1, 214], ['pickup', [.16, .22, .30], 1, 352], ['sedan', [.42, .45, .49], 1, 470], ['suv', [.13, .15, .18], -1, 158], ['sedan', [.93, .92, .89], -1, 262], ['pickup', [.60, .13, .09], -1, 400], ['suv', [.20, .33, .52], -1, 515]];
const ROLL = .40; // the most a wheel turns from one picture to the next: past half the way to the next spoke it would seem to run backwards
const LANE = 1.68, PACE = 9.5, ROAD = [-46, 530]; // metres from the middle, metres a second, the stretch they run on
// Lights that fall on the banks and the water around them.
// x, y, height, strength, colour, how wide the glow is, whether it flickers
const HEARTHS = [[-23.5, 116.5, 3.2, 26, [1, .58, .24], 6], [21, 240, 3.2, 24, [1, .58, .24], 6], [16, 160.5, 2.1, 20, [1, .46, .14], 5.5, 1], [-7.5, 289.6, 3.9, 18, [1, .62, .26], 4], [-21, 308, 5, 30, [1, .60, .26], 9], [15.5, 318, 12.1, 16, [1, .76, .42], 9]];

export async function openValley(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: true, powerPreference: 'low-power' });
  if (!gl) return null;
  const P = {
    back: program(gl, FLAT, BACK, ['a']), ground: program(gl, GROUND_V, GROUND_F, ['p', 'n', 'k']), plant: program(gl, PLANT_V, PLANT_F, ['p', 'k', 'a']),
    body: program(gl, BODY_V, BODY_F, ['p', 'k', 'a', 'n']), water: program(gl, WATER_V, WATER_F, ['a']), glow: program(gl, GLOW_V, GLOW_F, ['a']), road: program(gl, ROAD_V, ROAD_F, ['p', 'k']), fire: program(gl, FIRE_V, FIRE_F, ['a']),
  };
  const buffer = (data, type = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, data, gl.STATIC_DRAW); return b; };
  const quad = buffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
  // the water: a grid, finer near the camera
  const wg = []; const WX = 10, WY = 40; for (let j = 0; j < WY; j++) for (let i = 0; i <= WX; i++) { if (!i && j) wg.push(0, (j) / WY); wg.push(i / WX, j / WY, i / WX, (j + 1) / WY); if (i === WX && j < WY - 1) wg.push(1, (j + 1) / WY); }
  const sea = buffer(new Float32Array(wg));
  const texture = (src, { mip = false, size = null } = {}) => {
    const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !size);
    if (size) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size[0], size[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const wrap = mip === 'wrap' ? gl.REPEAT : gl.CLAMP_TO_EDGE; for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    return x;
  };
  const T = { grain: texture(ripples(), { mip: 'wrap', size: [256, 256] }) }, B = {};
  const attrs = (list, stride) => { for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i); list.forEach(([n, type, norm, off], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, norm, stride, off); }); };

  const pics = (look) => Promise.all(['sky', 'land', 'mid', ...(look === 'dawn' ? [] : ['plants', 'props', 'harbour', 'boat'])].map(async (n) => { const i = await picture(`${n}-${look}`); T[`${n}-${look}`] = texture(i, { mip: ['plants', 'props', 'harbour', 'boat'].includes(n) }); }));
  async function shapes() {
    const [land, boat, props, harbour] = await Promise.all([import('./valley/land.js'), import('./valley/boat-shape.js'), import('./valley/props-shape.js'), import('./valley/harbour-shape.js')]);
    // banks
    const [gx, gz, paintA, paintB, ...grown] = columns(land), rows = land.rows.length, cols = land.across, v = new ArrayBuffer(rows * cols * 28), f = new Float32Array(v), u8 = new Uint8Array(v);
    const at = (j, i) => { const o = i * rows + j; return [gx[o] / 70, land.rows[j], gz[o] / 200]; };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const o = j * cols + i, a = at(j, i), l = at(j, Math.max(0, i - 1)), r = at(j, Math.min(cols - 1, i + 1)), d = at(Math.max(0, j - 1), i), e = at(Math.min(rows - 1, j + 1), i);
      const s = [r[0] - l[0], r[1] - l[1], r[2] - l[2]], q = [e[0] - d[0], e[1] - d[1], e[2] - d[2]], n = [s[1] * q[2] - s[2] * q[1], s[2] * q[0] - s[0] * q[2], s[0] * q[1] - s[1] * q[0]], m = Math.hypot(...n) || 1;
      f.set([...a, n[0] / m, n[1] / m, n[2] / m], o * 7); u8[o * 28 + 24] = paintA[i * rows + j]; u8[o * 28 + 25] = paintB[i * rows + j];
    }
    const ix = []; for (let j = rows - 2; j >= 0; j--) for (let i = 0; i < cols - 1; i++) { if (i === cols / 2 - 1) continue; const o = j * cols + i; ix.push(o, o + 1, o + cols, o + 1, o + cols + 1, o + cols); }
    B.ground = buffer(v); B.groundI = buffer(new Uint16Array(ix), gl.ELEMENT_ARRAY_BUFFER); B.groundN = ix.length;
    // what grows, far to near
    const [px, py, pz, ...look] = grown, n = px.length, pv = new ArrayBuffer(n * 48), pw = new DataView(pv), pi = new Uint16Array(n * 6); B.plantY = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      B.plantY[i] = py[i] / 55;
      for (let c = 0; c < 4; c++) { const w = (i * 4 + c) * 12; pw.setInt16(w, px[i], true); pw.setInt16(w + 2, py[i], true); pw.setInt16(w + 4, pz[i], true); for (let b = 0; b < 4; b++) pw.setUint8(w + 6 + b, look[b][i]); pw.setUint8(w + 10, c & 1); pw.setUint8(w + 11, c >> 1); }
      pi.set([0, 1, 2, 1, 3, 2].map((k) => i * 4 + k), i * 6);
    }
    // The water mirrors trees only: grass is lost in the ripples, and a phone has less to draw.
    const tall = []; for (let i = 0; i < n; i++) if (look[0][i] < 6) tall.push(i);
    const ti = new Uint16Array(tall.length * 6); tall.forEach((k, i) => ti.set(pi.subarray(k * 6, k * 6 + 6), i * 6));
    B.list = { all: { y: B.plantY, i: buffer(pi, gl.ELEMENT_ARRAY_BUFFER) }, trees: { y: Float32Array.from(tall, (k) => B.plantY[k]), i: buffer(ti, gl.ELEMENT_ARRAY_BUFFER) } };
    B.plants = buffer(pv);
    for (const [k, m] of [['boat', boat], ['props', props], ['harbour', harbour]]) { const { points, faces } = solid(m); B[k] = buffer(points); B[`${k}I`] = buffer(faces, gl.ELEMENT_ARRAY_BUFFER); B[`${k}N`] = faces.length; }
    B.parts = Object.fromEntries([['props', props], ['harbour', harbour]].flatMap(([set, m]) => Object.entries(m.parts).map(([k, v]) => [k, { ...v, set }])));
    // the road: a strip with soft sides
    const way = land.road, rv = []; way.forEach(([y, x, z], j) => { const [a, b] = [way[Math.max(0, j - 1)], way[Math.min(way.length - 1, j + 1)]], m = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[0] - a[0]) / m, ny = -(b[1] - a[1]) / m; for (const s of [-5, 5]) rv.push(x + nx * s, y + ny * s, z + .02, s, y); });
    B.road = buffer(new Float32Array(rv)); B.roadN = way.length * 2; B.way = way;
  }
  const ready = Promise.all([shapes(), pics('night')]).then(() => { Object.values(P).forEach((q) => q.check()); B.ready = true; api.changed?.(); Promise.all([pics('dawn'), pics('sun')]).then(() => { B.lit = true; api.changed?.(); }, () => {}); });
  ready.catch(() => {});

  const bind = (pr, list) => { gl.useProgram(pr.p); list.forEach(([n, x], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(pr.u(n), i); }); };
  const rolls = CARS.map(() => 0); // how far each car's wheels have turned
  let clock = 0, seenAt = null; // the traffic's own time: it stands while nothing is drawn, so cars never jump
  let glass = null; // what the water mirrors, drawn at half size
  const mirrorOf = (W, H) => {
    if (glass && glass.w === W && glass.h === H) return glass;
    if (glass) { gl.deleteTexture(glass.tex); gl.deleteFramebuffer(glass.fb); gl.deleteRenderbuffer(glass.depth); }
    const tex = texture(null, { size: [W, H] }), fb = gl.createFramebuffer(), depth = gl.createRenderbuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return (glass = { tex, fb, depth, w: W, h: H });
  };

  const api = {
    changed: null,
    ready,
    along: (p) => FROM + (TO - FROM) * clamp(p),
    // s: { w, h (css px), ratio, p, dawn, now, still, focusX, horizon?, zoom?, speed, lamps: [{ p, side, paid, size }] }
    // Returns where each lantern, the boat and payday are on the screen, in css px.
    draw(s) {
      if (!B.ready) return null;
      const { w, h, ratio } = s, W = Math.round(w * ratio), H = Math.round(h * ratio);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      const now = s.still ? 0 : s.now, dawn = B.lit ? clamp(s.dawn) : 0, tall = 1 - smooth(.85, 1.25, w / h);
      const [A, Z, mixt] = dawn < .5 ? ['night', 'dawn', dawn * 2] : ['dawn', 'sun', dawn * 2 - 1], both = (n) => LIT[A][n].map((v, i) => lerp(v, LIT[Z][n][i], mixt)), night = 1 - smooth(.15, .85, dawn);

      // ── the way of the boat: it swings to each lantern in turn, on the free side of its boom
      const OUT = 5.6, beside = (l) => l.side * (OUT - (l.side > 0 ? 4.1 : 3)), knots = [[0, 0]];
      s.lamps.forEach((l) => { const z = knots[knots.length - 1]; if (l.p > .985) return; if (l.p - z[0] < .05) { if (knots.length > 1) z[1] = (z[1] + beside(l)) / 2; } else knots.push([l.p, beside(l)]); }); // two bills on one day: between them
      knots.push([1, 1.5]);
      const way = (p) => { let i = 1; while (i < knots.length - 1 && p > knots[i][0]) i++; const [a, u] = knots[i - 1], [b, v] = knots[i], y = api.along(p); return [middle(y) + u + (v - u) * smooth(a, b, p), y]; };
      const [bx, by] = way(s.p), [x0, y0] = way(clamp(s.p - .012)), [x1, y1] = way(clamp(s.p + .012)), slope = (x1 - x0) / (y1 - y0);

      // ── the camera follows a little behind and looks where the river goes
      const f = lerp(1.374, .77, tall) * h * (s.zoom || 1), back = lerp(31, 37, tall), hz = (s.horizon ?? lerp(.44, .56, tall)) * h;
      const ey = by - back, ez = lerp(7.4, 10.5, tall), soft = (y) => (middle(y - 9) + middle(y) + middle(y + 9)) / 3, ex = soft(ey) * .8 + bx * .2 * smooth(0, .1, s.p), psi = -Math.atan((soft(by + 16) - ex) / (by + 16 - ey)) * .82;
      const cs = Math.cos(psi), sn = Math.sin(psi), mid = w * s.focusX, lens = [2 * f / w, 2 * f / h, mid / w * 2 - 1, 1 - 2 * hz / h];
      const at = (x, y, z = 0) => { const X = x - ex, Y = y - ey, d = Math.max(.5, -X * sn + Y * cs), r = X * cs + Y * sn; return { x: mid + f * r / d, y: hz + f * (ez - z) / d, m: f / d, d: -X * sn + Y * cs }; };

      const quick = clamp(s.speed), yaw = clamp(-Math.atan(slope) * 1.45, -.8, .8) - .12 * (1 - smooth(0, .05, s.p)) + .07 * Math.sin(now * .42) + .03 * Math.sin(now * .97 + 1);
      const pose = turned(yaw, .022 * Math.sin(now * 1.25 + .7) + .012 * Math.sin(now * 2.1) + .03 * quick, .045 + .038 * Math.sin(now * .95) + .02 * Math.sin(now * 1.63 + 2) + .07 * quick);
      const spot = [bx + .12 * Math.sin(now * .37), by, .09 + .05 * Math.sin(now * 1.15)], stern = [0, 1, 2].map((i) => spot[i] + pose[i] * -.62 + pose[3 + i] * -2.86 + pose[6 + i] * 1.58);
      const flick = 1 + .16 * Math.sin(now * 9.1) * Math.sin(now * 5.3 + 1) + .10 * Math.sin(now * 15.7 + 2);
      if (!s.still) { const step = seenAt === null ? 0 : clamp(s.now - seenAt, 0, .12); clock += step; seenAt = s.now; CARS.forEach(([kind], i) => { rolls[i] = (rolls[i] + Math.min(ROLL, PACE * step / B.parts[kind].axles[2])) % (Math.PI * 2); }); }
      const onRoad = (y) => { const r = B.way; let a = 0, b = r.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (r[m][0] < y) a = m; else b = m; } const k = clamp((y - r[a][0]) / (r[b][0] - r[a][0])); return [lerp(r[a][1], r[b][1], k), lerp(r[a][2], r[b][2], k)]; };
      const traffic = CARS.map(([kind, tint, way_, from], i) => {
        const long = ROAD[1] - ROAD[0], y = ROAD[0] + (((from - ROAD[0] + way_ * (PACE * clock + 5 * Math.sin(clock * .11 + i * 2))) % long) + long) % long, [ra, za] = onRoad(y - 2), [rb, zb] = onRoad(y + 2);
        const m = Math.hypot(rb - ra, 4), ahead = [way_ * (rb - ra) / m, way_ * 4 / m], right = [ahead[1], -ahead[0]];
        return { kind, tint, roll: rolls[i], y, up: way_ > 0, ahead, right, at: [(ra + rb) / 2 + right[0] * LANE, y + right[1] * LANE, (za + zb) / 2 + .03], rot: turned(-Math.atan((rb - ra) / 4) + (way_ > 0 ? 0 : Math.PI), way_ * Math.atan((zb - za) / 4), 0) };
      }).filter((c) => c.y > ey - 12 && c.y < ey + 360).sort((a, b) => a.y - b.y);
      const carsP = new Float32Array(20).fill(-900); traffic.slice(0, 5).forEach((c, i) => carsP.set([c.at[0], c.at[1], ...c.ahead], i * 4));
      const AMBER = [1, .60, .22], GREEN = [.19, .66, .44];
      const lights = s.lamps.map((l, i) => { const y = api.along(l.p), k = l.size || 1, z = .05 * Math.sin(now * 1.1 + i * 2.1); return { x: middle(y) + l.side * OUT, y, z, k, paid: l.paid, turn: Math.sin(now * .8 + i) * .03, i }; });
      const glows = [...lights.map((l) => ({ at: [l.x, l.y, 2.05 * l.k + l.z], e: (l.paid ? .55 : 1.0) * (.45 + .55 * night) * l.k, c: l.paid ? GREEN : AMBER })), { at: stern, e: .35 * (.4 + .6 * night), c: AMBER }, ...HEARTHS.map(([x, y, z, e, c, , live]) => ({ at: [x, y, z], e: e / 9 * (.25 + .75 * night) * (live ? flick : 1), c }))]
        .filter((g) => g.at[1] > ey - 4).sort((a, b) => a.at[1] - b.at[1]).slice(0, 6);
      const lampP = new Float32Array(24), lampC = new Float32Array(18); lampP.fill(-900); glows.forEach((g, i) => { lampP.set([...g.at, g.e], i * 4); lampC.set(g.c, i * 3); });

      const sunE = lerp(-.03, .116, smooth(.42, 1, dawn)), sunK = smooth(.40, .75, dawn), sunC = [1, .72, .38], keyN = [-.485, -.621, .616], keyS = [0, .995, .098], ks = smooth(.3, .7, dawn), sunward = keyN.map((v, i) => lerp(v, keyS[i], ks));
      const common = (pr, mirror) => {
        gl.uniform3f(pr.u('eye'), ex, ey, ez); gl.uniform2f(pr.u('dir'), cs, sn); gl.uniform4f(pr.u('lens'), ...lens); gl.uniform1f(pr.u('mirror'), mirror ? 1 : 0); gl.uniform1f(pr.u('t'), now); gl.uniform1f(pr.u('g'), dawn);
        gl.uniform3f(pr.u('fogA'), ...both('fog')); gl.uniform3f(pr.u('fogS'), ...both('fogs')); gl.uniform1f(pr.u('fogK'), 1 / 1500); gl.uniform3f(pr.u('sunward'), ...sunward); gl.uniform4fv(pr.u('lampP[0]'), lampP); gl.uniform3fv(pr.u('lampC[0]'), lampC); gl.uniform4fv(pr.u('car[0]'), carsP); gl.uniform1f(pr.u('beamK'), .62 * lerp(1, .10, smooth(.2, .9, dawn)));
      };
      const flat = () => { gl.bindBuffer(gl.ARRAY_BUFFER, quad); attrs([[2, gl.FLOAT, false, 0]], 8); };
      const body = (which, pics_, { rot, was, spot: o, unit, swing = 0, boat = 0, afloat = 0, calm = 0, from = 0, count, tint = null, axles = null, roll = 0 }, mirror) => {
        bind(P.body, [['one', T[`${pics_}-night`]], ['two', T[`${pics_}-sun`] || T[`${pics_}-night`]]]); common(P.body, mirror);
        gl.bindBuffer(gl.ARRAY_BUFFER, B[which]); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, B[`${which}I`]); attrs([[3, gl.SHORT, false, 0], [2, gl.UNSIGNED_BYTE, true, 6], [2, gl.UNSIGNED_SHORT, true, 8], [4, gl.BYTE, true, 12]], 16);
        gl.uniformMatrix3fv(P.body.u('rot'), false, rot); gl.uniformMatrix3fv(P.body.u('was'), false, was || rot); gl.uniform3f(P.body.u('at'), ...o); gl.uniform1f(P.body.u('unit'), unit); gl.uniform1f(P.body.u('swing'), swing); gl.uniform1f(P.body.u('boat'), boat); gl.uniform1f(P.body.u('afloat'), afloat); gl.uniform1f(P.body.u('calm'), calm); gl.uniform1f(P.body.u('shine'), tint ? 1 : 0);
        if (axles) gl.uniform4f(P.body.u('axles'), ...axles, roll);
        if (tint) { gl.uniform3f(P.body.u('tint'), ...tint); gl.uniform3f(P.body.u('sunC'), ...sunC); gl.uniform1f(P.body.u('sunK'), sunK); gl.uniform3f(P.body.u('sunDir'), 0, 1, sunE); }
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, from * 2);
      };
      const halo = (p, r, rgb, a, mirror, hidden = false) => { // hidden: things in front of the light cover it
        const q = at(p[0], p[1], mirror ? -p[2] : p[2]); if (q.d < 3) return; const R = r * q.m;
        gl.useProgram(P.glow.p); flat(); gl.uniform4f(P.glow.u('tint'), ...rgb, a * smooth(3, 9, q.d)); gl.uniform4f(P.glow.u('box'), (q.x - R) / w * 2 - 1, 1 - (q.y + R) / h * 2, R * 4 / w, R * 4 / h); gl.uniform1f(P.glow.u('z'), hidden ? 1.001334 - 4.00267 / (q.d - .5) : 0); gl.depthMask(false); if (!hidden) gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
      };
      // plants are sorted far to near: a stretch of the river is a stretch of the list
      const upTo = (list, y) => { let a = 0, b = list.y.length; while (a < b) { const m = (a + b) >> 1; if (list.y[m] > y) a = m + 1; else b = m; } return a; };
      const plants = (list, a, b, mirror) => {
        if (b <= a) return;
        bind(P.plant, [['one', T['plants-night']], ['two', T['plants-sun'] || T['plants-night']]]); common(P.plant, mirror);
        gl.bindBuffer(gl.ARRAY_BUFFER, B.plants); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, list.i); attrs([[3, gl.SHORT, false, 0], [4, gl.UNSIGNED_BYTE, false, 6], [2, gl.UNSIGNED_BYTE, false, 10]], 12);
        gl.depthMask(false); gl.drawElements(gl.TRIANGLES, (b - a) * 6, gl.UNSIGNED_SHORT, a * 12); gl.depthMask(true);
      };
      const things = [...lights.filter((l) => l.y > ey + 3 && l.y < ey + 420), { boat: true, y: by }, ...traffic.filter((c) => c.y > ey + 5).map((c) => ({ car: c, y: c.y }))].sort((a, b) => b.y - a.y);

      const pass = (mirror) => {
        gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.depthMask(false);
        const lit = (n) => [T[`${n}-${A}`], T[`${n}-${Z}`] || T[`${n}-${A}`]], [sa, sb] = lit('sky'), [la, lb] = lit('land'), [ma, mb] = lit('mid');
        bind(P.back, [['skyA', sa], ['skyB', sb], ['landA', la], ['landB', lb], ['midA', ma], ['midB', mb]]); common(P.back, mirror); flat();
        gl.uniform1f(P.back.u('mixt'), mixt); gl.uniform1f(P.back.u('stars'), .8 * (1 - smooth(0, .35, dawn))); gl.uniform1f(P.back.u('sunE'), sunE); gl.uniform1f(P.back.u('sunK'), sunK); gl.uniform3f(P.back.u('sunC'), ...sunC); gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
        bind(P.ground, [['grain', T.grain]]); common(P.ground, mirror); for (const n of ['grass', 'dry', 'duff', 'dirt', 'stones']) gl.uniform3f(P.ground.u(n), ...both(n));
        gl.bindBuffer(gl.ARRAY_BUFFER, B.ground); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, B.groundI); attrs([[3, gl.FLOAT, false, 0], [3, gl.FLOAT, false, 12], [2, gl.UNSIGNED_BYTE, true, 24]], 28); gl.drawElements(gl.TRIANGLES, B.groundN, gl.UNSIGNED_SHORT, 0);
        for (const q of PLACES) { const b = B.parts[q.like], y = q.y ?? b.at[1]; if (y > ey - 14) body(b.set, b.set, { rot: turned(q.turn || 0, 0, 0), spot: [q.x ?? b.at[0], y, q.z ?? b.at[2]], unit: 1 / 1500, from: b.from, count: b.count, tint: q.tint, axles: b.axles }, mirror); }
        if (!mirror) for (const c of traffic) if (c.y > ey + 2) { const b = B.parts[c.kind]; body('harbour', 'harbour', { rot: c.rot, was: turned(0, 0, 0), spot: c.at, unit: 1 / 1500, from: b.from, count: b.count, tint: c.tint, axles: b.axles, roll: c.roll }, mirror); }
        if (!mirror) {
          bind(P.road, [['grain', T.grain]]); common(P.road, false); for (const n of ['tar', 'line', 'mark', 'dirt']) gl.uniform3f(P.road.u(n), ...both(n));
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindBuffer(gl.ARRAY_BUFFER, B.road); attrs([[3, gl.FLOAT, false, 0], [2, gl.FLOAT, false, 12]], 20); gl.drawArrays(gl.TRIANGLE_STRIP, 0, B.roadN); gl.disable(gl.BLEND);
        }
        if (!mirror) {
          bind(P.water, [['ripple', T.grain], ['refl', glass.tex]]); common(P.water, false); gl.uniform3f(P.water.u('deep'), ...both('deep')); gl.uniform2f(P.water.u('res'), W, H); gl.uniform1f(P.water.u('sunK'), sunK); gl.uniform3f(P.water.u('sunC'), ...sunC);
          const m = Math.hypot(1, sunE); gl.uniform3f(P.water.u('sunDir'), 0, 1 / m, sunE / m); gl.uniform4f(P.water.u('wake'), bx - slope * 2.6, by - 2.6, .12 + .5 * quick, slope);
          gl.bindBuffer(gl.ARRAY_BUFFER, sea); attrs([[2, gl.FLOAT, false, 0]], 8); gl.drawArrays(gl.TRIANGLE_STRIP, 0, wg.length / 2);
        }
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const list = mirror ? B.list.trees : B.list.all, endAt = upTo(list, ey + 4); let done = upTo(list, ey + (mirror ? 330 : 520));
        for (const o of things) {
          const to = Math.min(endAt, upTo(list, o.y)); plants(list, done, to, mirror); done = Math.max(done, to);
          if (o.car) { // tail lights of those going our way, headlights of those coming
            const c = o.car, q = (l, x, z) => [c.at[0] + c.right[0] * x + c.ahead[0] * l, c.at[1] + c.right[1] * x + c.ahead[1] * l, c.at[2] + z], [l, z, r, rgb, a] = c.up ? [-2.45, .85, .62, [1, .09, .04], .30 + .60 * night] : [2.5, .66, 1.7, [1, .88, .66], .30 + .70 * night];
            if (mirror) halo(q(l, 0, z), r * 1.7, rgb, a * .8, true, true); else for (const x of [-.66, .66]) halo(q(l, x, z), r, rgb, a, false, true);
          } else if (o.boat) {
            body('boat', 'boat', { rot: pose, was: turned(BAKED.yaw, 0, BAKED.roll), spot, unit: 1 / 4000, boat: 1, afloat: 1, swing: .07 * Math.sin(now * .55) + clamp(yaw * .4, -.16, .16) - .08 * quick, count: B.boatN }, mirror);
            halo(stern, 1.4, AMBER, .18 + .50 * night, mirror);
          } else {
            const b = B.parts[o.paid ? 'paid' : 'due']; body('props', 'props', { rot: turned(0, o.turn, o.turn * .7), spot: [o.x, o.y, o.z], unit: o.k / 1500, afloat: 1, calm: o.paid ? 1 : 0, from: b.from, count: b.count }, mirror);
            halo([o.x, o.y, 2.05 * o.k + o.z], 3 * o.k, o.paid ? GREEN : AMBER, (o.paid ? .12 : .20) + (o.paid ? .30 : .58) * night, mirror);
          }
        }
        plants(list, done, endAt, mirror);
        if (FIRE[1] > ey + 2) { bind(P.fire, [['grain', T.grain]]); common(P.fire, mirror); gl.uniform3f(P.fire.u('at'), ...FIRE); flat(); gl.depthMask(false); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true); }
        for (const [x, y, z, , c, r, live] of HEARTHS) if (y > ey + 6) halo([x, y, z], r * (live ? .9 + .1 * flick : 1), c, (.06 + .26 * night) * (live ? flick * 1.3 : 1), mirror);
      };
      const m = mirrorOf(W >> 1, H >> 1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, m.fb); gl.viewport(0, 0, m.w, m.h); pass(true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); pass(false);

      const goal = smooth(.70, .92, s.p), far_ = at(ex * .3, 1500, 85), pier = at(-8, 289, 9.2), boat = at(bx, by);
      return { lamps: lights.map((l) => { const a = at(l.x, l.y, 2.05 * l.k); return { x: a.x, y: a.y, gap: .55 * a.m * l.k + 10, side: s.lamps[l.i].side, d: a.d }; }), payday: { x: lerp(far_.x, pier.x, goal), y: lerp(far_.y, pier.y, goal) }, boat };
    },
  };
  return api;
}
