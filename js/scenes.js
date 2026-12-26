/* Deep-space scenes, one per part of the day, rendered live. Every world is made of grains: loose dust at first, packed tight once the work is done. */
window.Scenes = (() => {
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

  /* Read by the book and dashboard: table, dot, veil, ink, sun [x, y down, radius, colour] = the thing to look at.
     sky: space, nebula, second nebula, nebula strength. at: [x, y up, radius] in page heights (x to 1.5).
     kind 0 living world, 1 gas giant, 2 rocky moon. light points at the star. ring: [inner, outer, tip, roll, strength]. ext: reach of the dust. */
  const S = {
    m: { table: '#f1dcc0', dot: '#4f8fd0', veil: '#0d1a33', ink: '#eef5ff', sun: [.41, .505, .05, '#fff1cf'], sky: ['#02040b', '#10264d', '#3a2430', .5],
      prog: 'planet', kind: 0, at: [.40, -.62, 1.12], light: [.22, .78, -.22], tilt: 1.5, spin: .006, seed: 3, zoom: 2.6, c: ['#0a1c3c', '#1c4c72', '#3c5a34', '#a58a5e'], air: '#4f9dff', flare: [.615, .492, 1], ext: 1.14, clouds: 1 },
    r: { table: '#ece2c4', dot: '#d98a3c', veil: '#160f12', ink: '#fff3e2', sun: [.31, .47, .1, '#ffd9a0'], sky: ['#030205', '#2b1622', '#14233a', .55],
      prog: 'hole', at: [.47, .53, .0365], inc: .135, roll: -.22, c: ['#7a1c04', '#ff8a2c', '#fff0d2'], ext: .40 },
    l: { table: '#efe0bb', dot: '#3f8fc4', veil: '#081c33', ink: '#eaf7ff', sun: [.31, .46, .2, '#cdefff'], sky: ['#01040b', '#0c2c4c', '#143c4a', .6],
      prog: 'planet', kind: 1, at: [.485, .54, .235], light: [-.72, .42, .55], tilt: -.42, spin: .012, seed: 11, c: ['#123f8c', '#2f79cf', '#79bdf0', '#d6f0ff'], air: '#63b4ff', ring: [1.55, 2.05, .30, -.42, .34], ext: .52, calm: .75 },
    s: { table: '#eee0bd', dot: '#4f9d72', veil: '#0a211d', ink: '#effbf0', sun: [.31, .47, .3, '#e8ffd9'], sky: ['#010605', '#0d3530', '#2b3a1c', .5],
      prog: 'planet', kind: 0, at: [.465, .53, .335], light: [-.62, .46, .64], tilt: .40, spin: .014, seed: 27, zoom: 1.15, c: ['#0a2440', '#1f5f7c', '#40663a', '#ad9468'], air: '#62c8d8', ext: .37, clouds: .9, moon: [.93, .80, .034] },
    e: { table: '#f0d29d', dot: '#d8902c', veil: '#24130a', ink: '#fff1dc', sun: [.31, .49, .3, '#ffe0a8'], sky: ['#050202', '#3a1d10', '#26162c', .5],
      prog: 'planet', kind: 1, at: [.465, .51, .345], light: [-.66, .30, .68], tilt: .14, spin: .016, seed: 5, c: ['#84503a', '#bd8a63', '#e4cfae', '#f8eedb'], air: '#ffb066', ext: .38, spot: 1, moon: [.90, .70, .022] },
    c: { table: '#eccfb8', dot: '#b0557f', veil: '#2a0f26', ink: '#ffeef6', sun: [.27, .60, .16, '#ffd2dd'], sky: ['#07020a', '#8a2a5e', '#2f3f8c', 1.7],
      prog: 'planet', kind: 1, at: [.41, .41, .168], light: [.70, .52, .48], tilt: .52, spin: .014, seed: 19, c: ['#5a1b4c', '#b5507f', '#f0a3a8', '#ffe2d2'], air: '#ff8fc0', ring: [1.35, 2.35, .24, .36, .8], ext: .42 },
    v: { table: '#d9c8bf', dot: '#5b4a94', veil: '#171329', ink: '#f6f0ff', sun: [.31, .47, .3, '#fbf3e4'], sky: ['#030208', '#2a2050', '#1c2a4c', .55],
      prog: 'planet', kind: 2, at: [.465, .53, .335], light: [-.86, .34, .30], tilt: .2, spin: .004, seed: 8, c: ['#3c3942', '#77717a', '#aca6a6', '#e6e0da'], air: '#000000', ext: .36 },
    h: { table: '#a9a7b4', dot: '#24356f', veil: '#0b1230', ink: '#eef3ff', sun: [.31, .48, .2, '#ffeec4'], sky: ['#01020a', '#14235c', '#33204c', .6],
      prog: 'planet', kind: 1, at: [.475, .52, .198], light: [-.58, .40, .70], tilt: -.36, spin: .014, seed: 41, c: ['#a87c46', '#d8b57c', '#f1dcae', '#fff6de'], air: '#ffe0a0', ring: [1.28, 2.32, .36, -.36, 1], ext: .56, calm: .6, moon: [1.02, .78, .016] },
    y: { table: '#efe3cc', dot: '#e0822c', veil: '#23100a', ink: '#fff2df', sun: [.31, .47, .28, '#fff0c0'], sky: ['#060201', '#4a1c0c', '#30143a', .6],
      prog: 'star', at: [.465, .53, .265], c: ['#8a1602', '#ff7a18', '#fff2c4'], ext: .42 },
    z: { table: '#d8c3b2', dot: '#1b1b2b', veil: '#0d1024', ink: '#f2f3ff', sun: [.31, .47, .1, '#dfe6ff'], sky: ['#020209', '#2a2470', '#5a2148', 1.0],
      prog: 'hole', at: [.47, .53, .031], inc: .50, roll: .34, c: ['#2b2fa8', '#8fb0ff', '#fffaf2'], ext: .37 }
  };
  for (const k in S) S[k].night = 1;

  /* ---- shaders ---- */
  const VS = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
  /* q is the page in heights, 0..1.5 by 0..1, y up. N: r, g soft noise, b white. V: two 3D noises, each beside its next slice. */
  const HEAD = `precision highp float;varying vec2 v;uniform sampler2D N,V;uniform vec4 win;uniform vec2 res,lean;uniform float t,px;
  uniform vec3 at,s0,s1,s2,c0,c1,c2,c3,air,light;uniform float neb,seed;
  vec2 n2(vec3 x){vec3 p=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec4 r=texture2D(V,(p.xy+vec2(37.,17.)*p.z+f.xy+.5)/256.);return mix(r.xz,r.yw,f.z);}
  float n3(vec3 x){return n2(x).x;}
  const mat3 R3=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
  float fb(vec3 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n3(p);p=R3*p*2.03+3.1;a*=.5;}return s;}
  float f3(vec3 p){float s=0.,a=.55;for(int i=0;i<3;i++){s+=a*n3(p);p=R3*p*2.1+1.7;a*=.5;}return s;}
  vec3 film(vec3 c){c*=.82;return clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);}
  float grid(vec2 q,float n,float keep,float size,out vec4 h){vec2 g=q*n,i=floor(g);h=texture2D(N,(mod(i,512.)+.5)/512.);h.r=fract(h.b*37.31);h.g=fract(h.b*91.7);h.a=fract(h.b*17.13);
    vec2 d=(fract(g)-.15-.7*h.rg)/n;float r=length(d)*res.y/(win.w*px);return step(h.b,keep)*exp(-r*r/(size*(.35+h.a*h.a*1.4)));}
  vec3 tint(float h){return h<.55?mix(vec3(.72,.82,1.),vec3(1.),h*1.8):mix(vec3(1.),vec3(1.,.78,.52),(h-.55)*2.2);}
  vec3 sky(vec2 q){
    vec2 w=texture2D(N,q*.23+.17+seed*.13).rg-.5;vec2 k=q*vec2(.34,.40)+w*.34+seed*.21;
    float a=texture2D(N,k).r*.62+texture2D(N,k*2.7+w*.3).r*.25+texture2D(N,k*7.1).r*.13,b=texture2D(N,k.yx*.9+.43).g*.7+texture2D(N,k*3.7).r*.3;
    float dust=smoothstep(.42,.68,texture2D(N,k*1.6+.7).r*.7+texture2D(N,k*5.3+w).r*.3),calm=mix(1.,.6,smoothstep(.45,1.5,q.x));
    vec3 c=s0+(s1*pow(smoothstep(.26,.88,a),1.5)*1.35+s2*pow(smoothstep(.32,.88,b),1.6)*1.)*neb*(1.-.38*dust)*calm+s1*neb*.10;
    float band=exp(-pow((q.y-.62+.38*(q.x-.6)+w.x*.35)*3.4,2.));vec4 h;float s;q+=seed*1.7;
    s=grid(q,210.,.05+.13*band,.5,h);c+=s*.42*tint(h.r)*(.5+.5*a);
    s=grid(q+3.7,84.,.055+.03*band,.8,h);c+=s*.85*tint(h.r)*(.72+.28*sin(t*(.7+h.g*1.7)+h.r*40.));
    s=grid(q+8.1,17.,.035,2.6,h);c+=s*1.5*tint(h.r)*(.86+.14*sin(t*.8+h.g*40.));
    return c;
  }`;
  const PLANET = HEAD + `uniform float kind,clouds,spot,soft,zoom;uniform mat3 body;uniform vec4 ring,flare,moon;uniform vec3 rn;
  float lane(float r){float x=(r-ring.x)/(ring.y-ring.x);if(x<0.||x>1.)return 0.;
    float f=texture2D(N,vec2(x*.52+seed*.07,.37)).r*.5+texture2D(N,vec2(x*2.3,.11)).r*.3+texture2D(N,vec2(x*8.7,.71)).r*.2;
    float gap=1.-.93*smoothstep(.022,.010,abs(x-.70))-.6*smoothstep(.008,.002,abs(x-.90));
    return smoothstep(0.,.05,x)*smoothstep(1.,.975,x)*mix(.30,1.,smoothstep(.12,.36,x))*smoothstep(.24,.62,f)*gap*ring.z;}
  vec3 bands(vec3 P,float e){
    vec3 w=vec3(P.x*2.2,P.y*9.,P.z*2.2);float a=n3(w+seed)-.5,b=f3(vec3(P.x*5.,P.y*22.,P.z*5.)+a*2.6+seed)-.5;
    float y=P.y+(a*.055+b*.050)*(1.-soft*.8);vec3 S=normalize(vec3(-.22,-.34,.90));float g=0.;
    if(spot>0.){vec2 z=vec2(dot(P,normalize(cross(vec3(0.,1.,0.),S))),P.y-S.y)*vec2(1.,1.9);g=smoothstep(.27,.0,length(z))*step(0.,dot(P,S));y+=g*g*.10*sin(length(z)*26.-t*.10+atan(z.y,z.x)*2.);}
    float k=texture2D(N,vec2(y*.42+seed*.31,.23)).r*.62+texture2D(N,vec2(y*1.45,.57+seed*.1)).r*.38;
    float fine=f3(vec3(P.x*7.,P.y*60.,P.z*7.)+b*4.);k+=(fine-.42)*.13*(1.-soft*.6);
    vec3 c=mix(c0,c1,smoothstep(.30,.46,k));c=mix(c,c2,smoothstep(.44,.58,k));c=mix(c,c3,smoothstep(.57,.72,k)*.85);
    c=mix(c,mix(c0,vec3(.72,.20,.07),.7),smoothstep(.35,.85,g)*.75);return mix(c,mix(c0,c1,.6),smoothstep(.62,1.,abs(P.y))*.55);}
  /* bowls with raised rims; returns height change as a push on the normal */
  vec4 craters(vec3 P,float n){vec3 g=P*n,i=floor(g);vec4 o=vec4(0.);for(int k=0;k<8;k++){vec3 c=i+vec3(mod(float(k),2.),mod(floor(float(k)*.5),2.),floor(float(k)*.25))+step(.5,fract(g))-.5-.5;
      vec2 h=texture2D(V,(c.xy+vec2(37.,17.)*c.z+.5)/256.).xz;vec3 m=c+.5+(vec3(h,fract(h.x*17.+h.y*5.))-.5)*.62;vec3 d=g-m;float s=.16+.26*h.y*h.y,r=length(d)/s;if(r<1.55&&h.x>.30){
        float bowl=smoothstep(1.,.35,r)*smoothstep(0.,.45,r),lip=smoothstep(1.55,1.02,r)*smoothstep(.86,1.02,r);o.xyz+=d/(s*r+1e-3)*(-bowl*.95+lip*.8);o.w+=lip*.35-smoothstep(1.,.6,r)*.22+smoothstep(.22,.0,r)*.12;}}return o;}
  void main(){
    vec2 q=(win.xy+v*win.zw)*vec2(1.5,1.)+lean*vec2(.55,.4);float e=1.3*win.w/res.y;vec4 o=vec4(0.);vec3 L=light;
    vec2 d=(q-at.xy)/at.z;float rr=dot(d,d),r=sqrt(rr),E=e/at.z,cover=smoothstep(1.+E*.5,1.-E*.5,r);
    if(cover>0.){
      vec3 n=vec3(d,sqrt(max(0.,1.-rr))),P=body*n,m=n;float mu=n.z,nl=dot(n,L),day=smoothstep(-.05,.12,nl),gloss=0.,cl=0.;vec3 c,night=vec3(0.);
      if(kind<.5){
        vec3 Z=P*zoom,w=vec3(n3(Z*1.9+seed),n3(Z*1.9+seed+9.),n3(Z*1.9+seed+21.))-.5,B=Z*1.6+w*.7+seed;float h=fb(B)*.86+fb(B*5.3+2.)*.14,sea=.492;
        vec3 u=normalize(vec3(n.z,0.,-n.x)+1e-4),y=cross(n,u);float z=.012,hu=fb(B+body*u*z*1.6*zoom)*.86+fb(B*5.3+2.+body*u*z*8.5*zoom)*.14,hv=fb(B+body*y*z*1.6*zoom)*.86+fb(B*5.3+2.+body*y*z*8.5*zoom)*.14,land=smoothstep(-.004,.006,h-sea);
        m=normalize(n-land*((hu-h)*u+(hv-h)*y)/z*.13/zoom);float lat=abs(P.y),wet=f3(Z*3.1+w+seed*2.)*.75+fb(Z*11.)*.25,up=(h-sea)*7.;
        c=mix(c0,c1,smoothstep(sea-.045,sea,h)*.85);vec3 g=mix(c2*.75,c3,smoothstep(.36,.60,wet+lat*-.25+up*.12));g=mix(g,vec3(.30,.24,.18),smoothstep(.55,1.1,up));g=mix(g,vec3(.92),smoothstep(1.05,1.5,up+lat*.35));
        c=mix(c,g*(.8+.5*wet),land);c=mix(c,vec3(.90,.95,1.),smoothstep(.76,.86,lat+(h-.5)*.7));gloss=(1.-land)*(1.-smoothstep(.74,.82,lat));
        vec3 K=Z*vec3(2.3,3.1,2.3)+w*.9+vec3(t*.008,0.,0.);float f=f3(K*1.1+4.),k0=fb(K*1.25+f*1.1)*.72+fb(K*6.1+f*2.)*.28,mass=smoothstep(.38,.62,f3(Z*1.5+seed+5.));cl=smoothstep(.62-.18*mass,.80-.12*mass,k0+.03*sin(P.y*11.))*clouds;
        float sh=smoothstep(.62-.18*mass,.80-.12*mass,fb((K+body*L*.05)*1.25+f*1.1)*.72+.137);c*=1.-.5*sh*clouds*(1.-cl);c=mix(c,vec3(.95,.97,1.),cl*.94);
        float city=smoothstep(.60,.78,n3(Z*52.))*smoothstep(.45,.70,n3(Z*9.+seed))*land*(1.-cl);night=vec3(1.,.62,.26)*city*smoothstep(.02,-.14,nl)*.95;
        m=normalize(mix(m,n,cl*.8));
      }else if(kind<1.5){c=bands(P,E);}
      else{
        float h=fb(P*2.1+seed),mare=smoothstep(.42,.58,f3(P*1.25+seed+3.));vec4 k=craters(P,3.1)*1.1+craters(P+5.3,6.7)*.9+craters(P+1.7,14.)*.7+craters(P+8.9,31.)*.45;
        float g=fb(P*9.);c=mix(c0,c2,mare*.75+h*.25);c=mix(c,c3,clamp(k.w*.6,0.,.6))*(.72+.62*g);
        vec3 u=normalize(vec3(n.z,0.,-n.x)+1e-4),y=cross(n,u);float z=.01,gu=fb((P+body*u*z)*9.),gv=fb((P+body*y*z)*9.);
        m=normalize(n+(k.xyz*body)*.34-((gu-g)*u+(gv-g)*y)/z*.030);nl=dot(m,L);day=smoothstep(-.02,.05,dot(n,L));
      }
      float lit=max(0.,dot(m,L));lit=kind>1.5?pow(lit,.75)*1.05:lit;
      if(ring.w>0.){float k=-dot(n,rn)/dot(L,rn);if(k>0.)lit*=1.-.86*lane(length(n+L*k));}
      c=(kind<.5?pow(c,vec3(1.55)):c*c)*(lit*day*(kind<.5?2.5:3.0)+.10*(.35+.65*mu))+night;if(kind>.5&&kind<1.5)c*=pow(max(mu,.02),.32)*1.15;
      vec3 H=normalize(L+vec3(0.,0.,1.));c+=gloss*(1.-cl)*day*(pow(max(0.,dot(n,H)),90.)*.55+pow(max(0.,dot(n,H)),18.)*.05)*vec3(1.,.93,.8);
      float f=pow(1.-mu,3.2),a=smoothstep(-.30,.45,dot(n,L));c+=air*f*a*1.5+air*pow(1.-mu,1.1)*.16*a+vec3(1.,.36,.10)*f*exp(-pow(dot(n,L)*7.,2.))*(kind<.5?.9:.0);
      if(moon.z>0.&&kind<1.5){vec3 g=normalize(vec3(moon.xy-at.xy,.1));}
      o=vec4(c,1.)*cover;
    }
    if(r>1.-E){float g=dot(vec3(d/r,0.),L),a=smoothstep(-.45,.65,g),x=max(0.,r-1.);o.rgb+=(1.-cover)*air*a*(1.15*exp(-x*(kind<.5?46.:30.))+.20*exp(-x*7.));if(flare.z>0.)o.rgb+=(1.-cover)*vec3(1.,.55,.25)*exp(-x*70.)*exp(-dot(q-flare.xy,q-flare.xy)*16.)*1.3;}
    if(ring.w>0.){float z=-dot(d,rn.xy)/rn.z;vec3 p=vec3(d,z);float R=length(p),a=lane(R);if(a>0.&&(r>1.||z>0.)){
      float b=dot(p,L),sh=b<0.?smoothstep(.97,1.05,length(p-L*b)):1.,k=texture2D(N,vec2(R*1.9,.9)).r;
      vec3 c=mix(c1,c3,smoothstep(.3,.65,k));c=c*c*(abs(dot(rn,L))*1.5+.75)*1.55*(sh*.84+.16);a*=.96;o=vec4(o.rgb*(1.-a)+c*a,o.a*(1.-a)+a);}}
    if(moon.z>0.){vec2 g=(q-moon.xy)/moon.z;float k=length(g),a=smoothstep(1.+e/moon.z,1.-e/moon.z,k);if(a>0.){vec3 n=vec3(g,sqrt(max(0.,1.-k*k)));vec3 c=vec3(.50,.47,.44)*(.55+.8*fb(n*3.+seed));o=mix(o,vec4(c*c*max(0.,dot(n,L))*3.4,1.),a);}}
    float n=texture2D(N,gl_FragCoord.xy/512.).b;gl_FragColor=vec4(film(o.rgb)+(n-.5)/200.,o.a);
  }`;
  /* light bent by gravity: each pixel's ray is stepped through curved space, collecting the glowing disc wherever it crosses it */
  const HOLE = HEAD + `uniform float inc;uniform vec2 roll;
  vec4 disc(vec3 p,vec3 d){float r=length(p.xz);if(r<2.6||r>9.6)return vec4(0.);float a=atan(p.z,p.x)/6.28318,w=.30*pow(2.6/r,1.5),A=fract(t*.05),B=fract(A+.5),k=abs(A*2.-1.);
    vec2 u=vec2(a-w*A*20.*.16,r),x=vec2(a-w*B*20.*.16+.37,r);
    float f=mix(texture2D(N,u*vec2(2.,.21)).r*.5+texture2D(N,u*vec2(5.,.83)).r*.30+texture2D(N,u*vec2(9.,2.3)).r*.20,texture2D(N,x*vec2(2.,.21)).r*.5+texture2D(N,x*vec2(5.,.83)).r*.30+texture2D(N,x*vec2(9.,2.3)).r*.20,k);
    f=smoothstep(.26,.70,f);float s=sqrt(.5/r)*1.0,g=sqrt(1.-1.35/r)/(1.+s*dot(normalize(vec3(-p.z,0.,p.x)),d)),T=pow(2.75/r,.85)*g;
    vec3 c=mix(c0,c1,smoothstep(.16,.52,T));c=mix(c,c2,smoothstep(.50,1.05,T));float e=smoothstep(2.6,3.1,r)*smoothstep(9.6,5.2,r);
    return vec4(c*(pow(g,3.2)*pow(2.9/r,1.7)*(.30+1.9*f)*4.2),clamp(e*(.25+1.15*f),0.,.97))*vec4(vec3(e),1.);}
  void main(){
    vec2 q=(win.xy+v*win.zw)*vec2(1.5,1.)+lean*vec2(.5,.35),s=(q-at.xy)/at.z;s=vec2(s.x*roll.x+s.y*roll.y,s.y*roll.x-s.x*roll.y);float b=length(s);vec4 o=vec4(0.);
    if(b<15.){
      float ci=cos(inc+lean.y*3.),si=sin(inc+lean.y*3.);vec3 f=-vec3(0.,si,ci),up=vec3(0.,ci,-si),d=normalize(f*30.+vec3(1.,0.,0.)*s.x+up*s.y),p=-f*30.,p0=d;p+=d*16.;
      vec3 h=cross(p,d);float h2=dot(h,h),glow=0.,hit=0.;vec3 c=vec3(0.);float a=0.;
      for(int i=0;i<110;i++){float r2=dot(p,p),r=sqrt(r2);if(r<1.){hit=1.;break;}if(r>14.5&&dot(p,d)>0.)break;
        float dt=clamp(r*.13-.06,.045,1.1);d-=1.5*h2*p/(r2*r2*r)*dt;vec3 n=p+d*dt;
        if(p.y*n.y<0.){vec4 k=disc(mix(p,n,p.y/(p.y-n.y)),normalize(d));c+=(1.-a)*k.rgb*k.a;a+=(1.-a)*k.a;if(a>.985)break;}
        glow+=dt*exp(-abs(p.y)*2.6)*smoothstep(2.,3.2,length(p.xz))*exp(-length(p.xz)*.42);p=n;}
      float k=smoothstep(15.,9.5,b);vec3 bg=vec3(0.);d=normalize(d);
      if(hit<.5&&a<.985){float z=max(.12,dot(d,f));vec2 w=(vec2(d.x,dot(d,up))/z-s/30.)*15.;vec2 Q=s+w*k;Q=vec2(Q.x*roll.x-Q.y*roll.y,Q.y*roll.x+Q.x*roll.y);bg=sky(at.xy+Q*at.z)*step(.12,dot(d,f));}
      c+=mix(c1,c2,.25)*glow*.50*(1.-a);float m=max(a,hit);o=vec4(film(c)+bg*(1.-a)*k,.5*max(k,m)+.5*m);
    }
    o.rgb+=film(c1*.10*exp(-b*.16)*(1.-min(1.,o.a*2.))+c1*.05*exp(-b*.09));
    float n=texture2D(N,gl_FragCoord.xy/512.).b;gl_FragColor=vec4(o.rgb+(n-.5)/200.,o.a);
  }`;
  const STAR = HEAD + `uniform mat3 body;
  void main(){
    vec2 q=(win.xy+v*win.zw)*vec2(1.5,1.)+lean*vec2(.5,.35),d=(q-at.xy)/at.z;float r=length(d),E=1.3*win.w/res.y/at.z,cover=smoothstep(1.+E,1.-E,r);vec3 c=vec3(0.);
    if(cover>0.){vec3 n=vec3(d,sqrt(max(0.,1.-r*r))),P=body*n;float mu=n.z;vec3 w=vec3(n3(P*3.+t*.03),n3(P*3.+7.-t*.02),n3(P*3.+13.))-.5;
      float big=fb(P*2.6+w*1.4+t*.012),cell=fb(P*13.+w*3.+vec3(0.,t*.05,0.)),vein=1.-abs(2.*fb(P*6.+w*2.6-t*.02)-.95)*2.2,sp=smoothstep(.30,.20,f3(P*3.4+5.))*smoothstep(.75,.35,abs(P.y));
      cell=cell*.6+fb(P*34.+w*2.)*.4;float T=.60+(big-.48)*.75+(cell-.48)*1.05+max(0.,vein)*.15-sp*.24;T*=.66+.42*pow(mu,.6);
      c=mix(c0*.35,c0,smoothstep(.0,.25,T));c=mix(c,c1,smoothstep(.20,.50,T));c=mix(c,c2,smoothstep(.50,.95,T));c=c*c*(1.1+3.*T*T)+c1*pow(1.-mu,2.2)*.9;}
    float x=max(0.,r-1.);vec2 u=d/max(r,.01);float ray=f3(vec3(u*3.2,x*.7-t*.025)),fine=f3(vec3(u*11.,x*1.6-t*.05)),arc=fb(vec3(u*4.5,x*7.-t*.04)+ray);
    vec3 o=c1*(exp(-x*9.)*.85+exp(-x*3.0)*.42*(.35+1.3*ray))+c0*exp(-x*1.8)*.5*(.3+1.4*ray*fine*2.);o+=mix(c0,c1,.6)*smoothstep(.50,.66,arc)*exp(-x*13.)*2.4;o+=c2*exp(-x*42.)*.9;
    c=mix(o,c+o*.0,cover);float n=texture2D(N,gl_FragCoord.xy/512.).b;gl_FragColor=vec4(film(c)+(n-.5)/200.,max(cover,smoothstep(1.35,1.,r)*.55));
  }`;
  /* F holds the finished scene (rgb over transparent sky). Unfinished parts are redrawn from it as grains in slow orbit. */
  const MIX = HEAD + `uniform sampler2D F,D;uniform vec2 ptr,grid2,fs;uniform float p,hot,ext,bent;uniform vec4 flare;
  vec4 pick(vec2 u){return texture2D(F,clamp((u-win.xy)/win.zw,vec2(.002),vec2(.998))*fs);}
  /* the world out of focus: fills the gaps between grains, so they never look black */
  vec3 haze(vec2 u,float r){vec3 s=pick(u).rgb;for(int i=0;i<10;i++){float a=float(i)*2.4,k=r*sqrt((float(i)+1.)/10.);s+=pick(u+vec2(cos(a),sin(a)*1.5)*k).rgb;}return s/11.;}
  void main(){
    vec2 u=win.xy+v*win.zw,q=u*vec2(1.5,1.),d=(u-ptr)*vec2(1.5,1.),c=q-at.xy;float dp=length(d),K=hot*exp(-dp*dp*30.),D0=length(c);
    vec3 bg=sky(q+lean*.12);vec4 n0=texture2D(N,u*vec2(.8,.55)+vec2(t*.006,-t*.004));vec2 W=n0.gr-.5;
    float way=(c.x*.80-c.y*.45)/ext*.5+.5,E=clamp(way*.62+.19+(n0.r-.5)*.42+(texture2D(N,u*vec2(2.9,2.)).g-.5)*.34,0.,1.);
    float set=clamp((p*1.42-E)/.42,0.,1.)*(1.-.85*smoothstep(.10,.7,K));vec4 f=pick(u);float veil=bent>.5?min(1.,f.a*2.):f.a,body=bent>.5?max(0.,f.a*2.-1.):f.a;vec3 col;
    { /* finished worlds stay made of grains: packed tight and sharp instead of loose */
      float loose=1.-set;vec2 m=W*vec2(.026,.036)*loose;
      float th=-t*.028,cs=cos(th),sn=sin(th);vec2 z=(c-m*vec2(1.5,1.));z=vec2(z.x*cs-z.y*sn,z.x*sn+z.y*cs);
      vec4 g=texture2D(D,z*grid2+seed*.37);vec2 r=g.gb*2.-1.,h=u-m-r*dot(r,r)*vec2(1.,1.5)*.010*loose;
      h-=(d/(dp+.04)*(.2+g.a)+r*.7)*vec2(.667,1.)*.15*K; /* the cursor knocks each grain outward by its own amount */
      vec4 a=pick(h);float grow=.4*clamp(set*1.25+(g.a-.5)*.35*smoothstep(0.,.12,set),0.,1.),lum=max(a.r,max(a.g,a.b))*(bent>.5?smoothstep(.0,.35,a.a*2.-1.):1.),n=fract(g.a*7.13+g.g*3.71);
      float dens=mix(.62+.3*lum,1.3,smoothstep(0.,.5,grow))*(1.-.6*K),rad=mix(.30+.20*g.g,1.2,smoothstep(.1,.9,grow));
      float dotp=smoothstep(-.10,.10,g.r-1.+rad)*step(n,dens);
      vec3 dust=bg*(1.-veil)+mix(f.rgb,mix(haze(u,.026)*(.82-.22*K)+mix(c0,c1,.7)*.13,f.rgb*.8,.75*smoothstep(.15,.95,set)),smoothstep(.0,.6,body));
      vec3 ink=a.rgb*mix(1.05+.75*g.g,.88+.62*g.g,smoothstep(.2,.85,set))+.07*loose*body;dust=mix(dust,max(dust,ink),dotp*smoothstep(.05,.13,lum));
      float stray=.30*exp(-max(0.,D0-ext*.72)*9.)*(1.-smoothstep(.25,.6,body)*step(.12,at.z))*loose*smoothstep(1.,.2,p);dust+=mix(c1,c2,g.g)*smoothstep(.60,.80,g.r)*step(1.-stray,n)*(.35+.5*g.a);
      col=dust;
    }
    if(flare.z>0.){vec2 g=q+lean*vec2(.55,.4)-flare.xy;float r=length(g);vec3 w=vec3(1.,.80,.55);col+=(1.-col)*(w*(.75*exp(-r*r*900.)+.34*exp(-r*11.)+.10*exp(-r*3.))+vec3(1.,.93,.82)*.5*exp(-abs(g.y)*260.)*exp(-abs(g.x)*7.))*flare.z*(.55+.45*p);}
    gl_FragColor=vec4(col+(texture2D(N,gl_FragCoord.xy/512.).b-.5)/160.,1.);
  }`;

  /* ---- WebGL ---- */
  const cv = document.createElement('canvas'), SRC = { planet: PLANET, hole: HOLE, star: STAR, mix: MIX };
  const win = [0, 0, 1, 1], M = new Float32Array(9);
  let gl = null, lost = false, P = {}, now = null, room = null, fbo = null, fw = 0, fh = 0;
  const held = { k: '', w: 0, h: 0, t: 0, lx: 0, ly: 0 };

  /* programs compile in the background; asking about one early would stall the page */
  function program(src) {
    const p = gl.createProgram();
    for (const [k, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, src]]) { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); return { p, u: null, key: '' };
  }
  function use(name) {
    const e = P[name]; if (now == e) return e.u; now = e; gl.useProgram(e.p);
    if (!e.u) {
      if (!gl.getProgramParameter(e.p, gl.LINK_STATUS) && !gl.isContextLost()) console.error(name, gl.getProgramInfoLog(e.p), ...gl.getAttachedShaders(e.p).map(o => gl.getShaderInfoLog(o)));
      e.u = {}; for (let i = gl.getProgramParameter(e.p, gl.ACTIVE_UNIFORMS) || 0; i--;) { const n = gl.getActiveUniform(e.p, i).name; e.u[n] = gl.getUniformLocation(e.p, n); }
      ['F', 'N', 'D', 'V'].forEach((n, i) => e.u[n] && gl.uniform1i(e.u[n], i));
    }
    return e.u;
  }
  function texture(unit, wrap, src, w, h) {
    const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); return x;
  }
  /* tiling noise and dust, baked once: one lookup instead of dozens of hashes per pixel */
  function bake() {
    const n = 512, r = rnd(77), N = new Uint8Array(n * n * 4), D = new Uint8Array(n * n * 4), V = new Uint8Array(256 * 256 * 4), f = new Float32Array(n * n);
    const soft = (ch, octaves) => {
      f.fill(0); let sum = 0;
      for (const [c, amp] of octaves) {
        const g = Float32Array.from({ length: c * c }, r); sum += amp;
        for (let y = 0; y < n; y++) { const v = y * c / n, j = v | 0, b = (v - j) ** 2 * (3 - 2 * (v - j)), j0 = j * c, j1 = (j + 1) % c * c;
          for (let x = 0; x < n; x++) { const w = x * c / n, i = w | 0, a = (w - i) ** 2 * (3 - 2 * (w - i)), i1 = (i + 1) % c, p = g[j0 + i] + (g[j0 + i1] - g[j0 + i]) * a, q = g[j1 + i] + (g[j1 + i1] - g[j1 + i]) * a; f[y * n + x] += (p + (q - p) * b) * amp; } }
      }
      for (let i = 0; i < f.length; i++) N[i * 4 + ch] = f[i] / sum * 255;
    };
    soft(0, [[4, .5], [8, .28], [16, .15], [32, .08], [64, .04]]); soft(1, [[4, .6], [9, .3], [19, .1]]);
    for (let i = 2; i < N.length; i += 4) N[i] = r() * 256;
    for (const ch of [0, 2]) { for (let i = ch; i < V.length; i += 4) V[i] = r() * 256; for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) V[(y * 256 + x) * 4 + ch + 1] = V[(((y + 17) & 255) * 256 + ((x + 37) & 255)) * 4 + ch]; }
    // dust: every texel belongs to its nearest grain
    const m = 128, X = Float32Array.from({ length: m * m }, () => .5 + (r() - .5) * .95), Y = Float32Array.from(X, () => .5 + (r() - .5) * .95), Q = Uint8Array.from({ length: m * m * 3 }, () => r() * 256);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const gx = (x + .5) / 4, gy = (y + .5) / 4; let best = 9, id = 0;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const cx = (gx | 0) + i, cy = (gy | 0) + j, k = (cy & 127) * m + (cx & 127), dx = cx + X[k] - gx, dy = cy + Y[k] - gy, d = dx * dx + dy * dy; if (d < best) { best = d; id = k; } }
      const o = (y * n + x) * 4; D[o] = 255 * Math.max(0, 1 - Math.sqrt(best)); D[o + 1] = Q[id * 3]; D[o + 2] = Q[id * 3 + 1]; D[o + 3] = Q[id * 3 + 2];
    }
    texture(1, gl.REPEAT, N, n, n); texture(2, gl.REPEAT, D, n, n); texture(3, gl.REPEAT, V, 256, 256);
  }
  function init() {
    P = {}; for (const k in SRC) P[k] = program(SRC[k]);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    bake(); now = room = fbo = null; fw = fh = 0; held.k = ''; lost = false;
  }
  function start() {
    if (gl) return !lost;
    gl = cv.getContext('webgl', { antialias: false, depth: false }); if (!gl) return false;
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
    cv.addEventListener('webglcontextrestored', init);
    init(); return true;
  }

  /* the canvas only grows: book and thumbnails differ in size, and resizing costs more than drawing */
  function fit(w, h) { if (cv.width < w) cv.width = w; if (cv.height < h) cv.height = h; }
  /* the one off-screen picture every scene is finished in before its dust is drawn */
  function target(w, h) {
    if (fw < w || fh < h) { if (room) gl.deleteTexture(room); fw = Math.max(fw, w); fh = Math.max(fh, h); room = texture(0, gl.CLAMP_TO_EDGE, null, fw, fh); fbo ??= gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, room, 0); }
    else gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  }
  /* pages that are not 3:2 crop the scene: tall ones centre on its subject, wide ones trim top and bottom */
  function frame(s, w, h) { const r = w / h / 1.5; win[2] = Math.min(1, r); win[3] = Math.min(1, 1 / r); win[0] = Math.max(0, Math.min(1 - win[2], s.sun[0] - win[2] / 2)); win[1] = (1 - win[3]) * .5; }
  const col = (u, h) => { if (u) { const c = rgb(h); gl.uniform3f(u, c[0], c[1], c[2]); } };

  /* what never changes within a scene is sent once per program */
  function scene(k, name) {
    const u = use(name), s = S[k]; if (P[name].key == k) return u; P[name].key = k;
    s.sky.slice(0, 3).forEach((c, i) => col(u['s' + i], c)); s.c.forEach((c, i) => col(u['c' + i], c)); if (s.air) col(u.air, s.air);
    gl.uniform3f(u.at, s.at[0], s.at[1], s.at[2]); gl.uniform1f(u.neb, s.sky[3]); gl.uniform1f(u.seed, s.seed || s.at[2] * 90);
    const f = s.flare || [0, 0, 0]; gl.uniform4f(u.flare ?? null, f[0], f[1], f[2], 0); gl.uniform1f(u.ext ?? null, s.ext); gl.uniform1f(u.bent ?? null, s.prog == 'hole' ? 1 : 0);
    if (name == 'planet') {
      const [x, y, z] = s.light, n = Math.hypot(x, y, z), g = s.ring || [1, 1, 1, 0, 0], m = s.moon || [0, 0, 0]; gl.uniform3f(u.light, x / n, y / n, z / n);
      gl.uniform4f(u.ring, g[0], g[1], g[4], g[4]); gl.uniform3f(u.rn, -Math.sin(g[3]) * Math.cos(g[2]), Math.cos(g[3]) * Math.cos(g[2]), Math.sin(g[2]));
      gl.uniform4f(u.moon, m[0], m[1], m[2], 0); gl.uniform1f(u.kind, s.kind); gl.uniform1f(u.clouds, s.clouds || 0); gl.uniform1f(u.spot, s.spot || 0); gl.uniform1f(u.soft, s.calm || 0); gl.uniform1f(u.zoom, s.zoom || 1);
    }
    if (name == 'hole') { gl.uniform1f(u.inc, s.inc); gl.uniform2f(u.roll, Math.cos(s.roll), Math.sin(s.roll)); }
    return u;
  }
  function shared(u, w, h, o, px) { gl.uniform4f(u.win, win[0], win[1], win[2], win[3]); gl.uniform2f(u.res, w, h); gl.uniform2f(u.lean, o.lx || 0, o.ly || 0); gl.uniform1f(u.t, o.t || 0); gl.uniform1f(u.px, px); }

  /* the finished world, redrawn at most 30 times a second, planets 15: they turn less than a pixel between frames */
  function world(k, w, h, o, px, t) {
    const lx = o.lx || 0, ly = o.ly || 0, s = S[k];
    if (held.k == k && held.w == w && held.h == h && Math.abs(t - held.t) < (s.prog == 'planet' ? .06 : .03) && Math.abs(lx - held.lx) + Math.abs(ly - held.ly) < .0003) return;
    held.k = k; held.w = w; held.h = h; held.t = t; held.lx = lx; held.ly = ly;
    target(w, h); gl.viewport(0, 0, w, h); const u = scene(k, s.prog); shared(u, w, h, o, px);
    if (u.body) { // columns take a view-space point into the turning globe's own space
      const a = (s.tilt || .15), b = t * (s.spin || .012) + lx * 5, i = .22 + (s.ring ? s.ring[2] - .22 : 0), ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), ci = Math.cos(i), si = Math.sin(i);
      const r = [ca, sa, 0, -sa * ci, ca * ci, si, sa * si, -ca * si, ci]; // rows: the globe's right, up and near axes
      for (let c = 0; c < 3; c++) { M[c * 3] = r[c] * cb - r[6 + c] * sb; M[c * 3 + 1] = r[3 + c]; M[c * 3 + 2] = r[c] * sb + r[6 + c] * cb; }
      gl.uniformMatrix3fv(u.body, false, M);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function render(k, w, h, o) {
    if (!gl || lost) return false;
    const px = o.px || 1, t = o.t || 0; fit(w, h); frame(S[k], w, h); world(k, w, h, o, px, t);
    gl.viewport(0, cv.height - h, w, h); const u = scene(k, 'mix'); shared(u, w, h, o, px); const z = 410 * px;
    gl.uniform2f(u.fs, w / fw, h / fh); gl.uniform2f(u.grid2, w / win[2] / 1.5 / z, h / win[3] / z); gl.uniform2f(u.ptr, win[0] + (o.x ?? -9) * win[2], win[1] + (o.y ?? -9) * win[3]); gl.uniform1f(u.hot, o.hot || 0); gl.uniform1f(u.p, o.p);
    gl.drawArrays(gl.TRIANGLES, 0, 3); return true;
  }
  /* the finished scene as its own canvas; painted simply where there is no WebGL */
  function still(k, w, h) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), s = S[k]; c.width = w; c.height = h;
    if (render(k, w, h, { t: 3, p: 1, px: Math.max(.6, h / 800) })) { g.drawImage(cv, 0, 0, w, h, 0, 0, w, h); return c; }
    frame(s, w, h); const u = h / win[3], X = (s.at[0] - win[0] * 1.5) * u, Y = h - (s.at[1] - win[1]) * u, R = s.at[2] * u, r = rnd(9), fill = (q, f) => { g.fillStyle = f; q(); g.fill(); }, blob = (x, y, a, b, f) => fill(() => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); }, f);
    const grad = (x, y, a, b, stops) => { const q = g.createRadialGradient(x, y, a, X, Y, b); stops.forEach(([o, f]) => q.addColorStop(o, f)); return q; };
    g.fillStyle = s.sky[0]; g.fillRect(0, 0, w, h); g.fillStyle = grad(X, Y, 0, h * 1.1, [[0, s.sky[1] + 'aa'], [1, s.sky[1] + '00']]); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) { g.globalAlpha = .2 + r() * .7; blob(r() * w, r() * h, .4 + r() ** 4 * 1.6, .4 + r() ** 4 * 1.6, '#fff8ee'); } g.globalAlpha = 1;
    if (s.prog == 'hole') {
      const disc = (a, b) => { g.save(); g.translate(X, Y); g.rotate(-s.roll); g.beginPath(); g.ellipse(0, 0, R * 9.4, R * 9.4 * Math.max(.16, Math.sin(s.inc)), 0, a, b); g.ellipse(0, 0, R * 3, R * 3 * Math.max(.16, Math.sin(s.inc)), 0, b, a, true); const q = g.createRadialGradient(0, 0, R * 2.6, 0, 0, R * 9.4); [[0, s.c[2]], [.3, s.c[1]], [1, s.c[0] + '00']].forEach(([o, f]) => q.addColorStop(o, f)); g.fillStyle = q; g.fill(); g.restore(); };
      disc(Math.PI, 6.2832); blob(X, Y, R * 5.4, R * 5.4, grad(X, Y, R * 2.7, R * 5.4, [[0, s.c[2]], [.25, s.c[1]], [1, s.c[1] + '00']])); blob(X, Y, R * 2.75, R * 2.75, '#000'); disc(0, Math.PI); return c;
    }
    const [lx, ly] = s.light || [0, 0], a = s.air || s.c[1], ring = (from, to) => { if (!s.ring) return; const [i, o, tip, roll, k] = s.ring; g.save(); g.translate(X, Y); g.rotate(-roll); g.globalAlpha = k * .8; g.lineWidth = R * (o - i); g.strokeStyle = s.c[2]; g.beginPath(); g.ellipse(0, 0, R * (i + o) / 2, R * (i + o) / 2 * Math.sin(tip), 0, from, to); g.lineWidth *= .55; g.stroke(); g.restore(); };
    ring(Math.PI, 6.2832); if (a != '#000000') blob(X, Y, R * 1.25, R * 1.25, grad(X, Y, R * .95, R * 1.25, [[0, a + '99'], [1, a + '00']]));
    blob(X, Y, R, R, s.prog == 'star' ? grad(X, Y, 0, R, [[0, s.c[2]], [.7, s.c[1]], [1, s.c[0]]]) : grad(X + lx * R * .7, Y - ly * R * .7, 0, R * 1.25, [[0, s.c[2]], [.45, s.c[1]], [.8, s.c[0]], [1, '#000']])); ring(0, Math.PI); return c;
  }
  return {
    S, start, render, still, canvas: cv,
    /* the table is plain now; false tells the caller there is nothing to copy */
    /* frees the off-screen picture and the canvas; the next render makes them again */
    release() { if (room && !lost) gl.deleteTexture(room); room = null; held.k = ''; fw = fh = 0; cv.width = cv.height = 1; }
  };
})();
