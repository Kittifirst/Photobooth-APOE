// ม้าหมุน 3 มิติสำหรับอัดวิดีโอ (ไม่ใช้ในตู้): ปั้นด้วยสูตรระยะห่าง (SDF) แล้วยิงแสงในการ์ดจอ
// แกน: x ขวา, y ขึ้น, z เข้าหาคนดู ; มุม 0 = ด้านหน้า ; ความสูงพื้น = 0
const CAROUSEL = { cam: [0, 4.2, 15], wide: 1280, base: 28, sector: 8, per: 10 };   // กล้อง, หลอดไฟฐาน, หลังคา 8 ด้าน ด้านละ 10 ดวง (7 บนป้าย 3 ระหว่างป้าย) ; ขนาดและตำแหน่งบนเวทีอยู่ที่ TRACK.view
const GLSL_HEAD = `#version 300 es
precision highp float;precision highp int;out vec4 O;uniform vec2 uRes;uniform float uTurn,uBulb[108],uBlink,uHug,uNod,uTilt,uGive,uBeat,uPink,uGlow,uT;uniform vec4 uRise;uniform vec3 uCam,uPos;uniform mat3 uSpin;uniform int uKind,uAA;
#define TAU 6.2831853
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float ell(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a*(a-1.)/b;}
float cap(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 q=p-a,d=b-a;float h=clamp(dot(q,d)/dot(d,d),0.,1.);return length(q-d*h)-mix(r1,r2,h);}
// กรวยปลายมนแบบแม่นยำ (ไม่มีสันที่รอยต่อ)
float cone(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 ba=b-a,pa=p-a;float l2=dot(ba,ba),rr=r1-r2,a2=l2-rr*rr,il=1./l2,y=dot(pa,ba),z=y-l2;vec3 xx=pa*l2-ba*y;float x2=dot(xx,xx),y2=y*y*l2,z2=z*z*l2,k=sign(rr)*rr*rr*x2;if(sign(z)*a2*z2>k)return sqrt(x2+z2)*il-r2;if(sign(y)*a2*y2<k)return sqrt(x2+y2)*il-r1;return (sqrt(x2*a2*il)+y*rr)*il-r1;}
float cyl(vec3 p,float r,float y0,float y1,float b){vec2 d=abs(vec2(length(p.xz),p.y-(y0+y1)*.5))-vec2(r,(y1-y0)*.5)+b;return min(max(d.x,d.y),0.)+length(max(d,0.))-b;}
float tor(vec3 p,float r,float w){return length(vec2(length(p.xz)-r,p.y))-w;}
// หัวใจนูน กว้างสูงราว 2 หน่วย หันหน้าไป +z
float heart(vec3 p,float s,float f){p/=s;p.z/=f;vec3 a=vec3(.42,.3,0),b=vec3(.03,-.74,0);float d=smin(cone(p,a,b,.5,.1),cone(vec3(-p.x,p.yz),a,b,.5,.1),.16);return d*s*min(1.,f)*.9;}
vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
float hash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
vec3 gFur=vec3(0);   // สีขนหมีที่จุดล่าสุด: x = แก้มแดง
`;
// วัสดุ: 0 ชมพู 1 ชมพูอ่อน 2 กุหลาบ 3 แดงมัน 4 ครีม 5 ขาว 6 ม่วง 7 ชมพูเข้ม 8 ทอง 9 ขนหมี 10 ในหูกับฝ่าเท้า 11 ดำ 12 แก้มม้า 13 ประกาย 14 คริสตัล 15 ไข่มุกไฟ 16 เหลืองทอง 17-19 หัวใจแก้ว 30+ หลอดไฟ
const GLSL_SCENE = `
vec2 horse(vec3 p,float id){ // x = หน้า, y = ขึ้น, z = ข้าง ; จุดศูนย์ = กลางลำตัว
 float bs=length(p-vec3(-.05,.15,0))-1.3;if(bs>.25)return vec2(bs,0.);
 float coat=id<.5?5.:id<1.5?0.:id<2.5?4.:5.,mane=id<.5?0.:id<1.5?4.:id<2.5?2.:6.,dress=id<.5?2.:id<1.5?6.:id<2.5?7.:2.;
 float s=p.z>0.?1.:-1.,z=abs(p.z);vec3 q=vec3(p.xy,z);
 float d=ell(p,vec3(.5,.29,.28));d=smin(d,length(p-vec3(.33,.04,0))-.285,.12);d=smin(d,length(p-vec3(-.33,.04,0))-.3,.12);
 d=smin(d,cap(p,vec3(.4,.14,0),vec3(.6,.6,0),.225,.165),.14);
 float hd=cap(p,vec3(.6,.75,0),vec3(.9,.6,0),.235,.155);hd=smin(hd,cap(q,vec3(.5,.9,.12),vec3(.47,1.08,.145),.07,.025),.05);d=smin(d,hd,.08);
 vec3 k1,k2,k3,k4;float lg,hf;
 if(s>0.){k1=vec3(.6,-.3,.16);k2=vec3(.5,-.56,.16);k3=vec3(-.5,-.4,.16);k4=vec3(-.72,-.58,.16);}else{k1=vec3(.47,-.42,.16);k2=vec3(.3,-.64,.16);k3=vec3(-.36,-.42,.16);k4=vec3(-.55,-.64,.16);}
 lg=min(smin(cap(q,vec3(.36,-.12,.14),k1,.14,.1),cap(q,k1,k2,.1,.08),.05),smin(cap(q,vec3(-.37,-.08,.14),k3,.17,.11),cap(q,k3,k4,.11,.08),.05));d=smin(d,lg,.09);
 vec3 e1=normalize(k2-k1),e2=normalize(k4-k3);hf=min(cap(q,k2+e1*.05,k2+e1*.1,.09,.1),cap(q,k4+e2*.05,k4+e2*.1,.09,.1));
 vec2 r=vec2(d,coat);float skin=d,sb=dot(p-vec3(.81,.645,0),vec3(.896,-.444,0));r=U(r,vec2(hf,8.));
 // แผงคอเป็นลอน และหางพลิ้ว
 float m=cap(p,vec3(.7,.98,0),vec3(.84,.9,.04),.1,.05);
 for(int i=0;i<6;i++){float u=float(i)/5.;vec3 c=vec3(.6-.4*u-.1*sin(u*3.14),1.0-.62*u,0.);m=smin(m,cap(q,c+vec3(0,0,.04),c+vec3(-.04,-.17,.15),.1,.055),.035);}
 vec3 tq=p;tq.z=abs(abs(p.z)-.045)-.0;float t=cap(p,vec3(-.56,.1,0),vec3(-.78,.22,0),.06,.1);
 t=smin(t,cap(tq,vec3(-.78,.22,.01),vec3(-.98,.04,.045),.09,.1),.05);t=smin(t,cap(tq,vec3(-.98,.04,.045),vec3(-1.0,-.24,.06),.1,.085),.05);t=smin(t,cap(tq,vec3(-1.0,-.24,.06),vec3(-.84,-.42,.06),.085,.03),.04);
 r=U(r,vec2(min(m,t),mane));
 // ผ้ารองอาน อาน หัวใจ สายรัด บังเหียน
 r=U(r,vec2(max(ell(p-vec3(-.02,.02,0),vec3(.36,.325,.31)),abs(p.x+.02)-.27+.3*max(0.,-p.y-.02)),4.));
 r=U(r,vec2(ell(p-vec3(-.02,.13,0),vec3(.25,.285,.3)),dress));
 r=U(r,vec2(smin(cap(p,vec3(.2,.34,0),vec3(.24,.46,0),.055,.045),cap(q,vec3(-.28,.43,0),vec3(-.24,.33,.13),.055,.04),.03),8.));
 r=U(r,vec2(heart(q-vec3(-.02,.1,.3),.125,.5),dress==2.?8.:3.));
 r=U(r,vec2(max(skin-.02,max(abs(p.x-.31-.1*p.y)-.026,p.y-.3)),8.));r=U(r,vec2(heart(q-vec3(.335,.07,.3),.07,.6),3.));
 r=U(r,vec2(max(skin-.016,max(abs(sb)-.02,length(p-vec3(.81,.645,0))-.3)),8.));
 r=U(r,vec2(ell(q-vec3(.735,.79,.198),vec3(.045,.066,.034)),11.));r=U(r,vec2(length(q-vec3(.752,.815,.226))-.016,13.));
 r=U(r,vec2(ell(q-vec3(.77,.655,.185),vec3(.055,.036,.028)),12.));r=U(r,vec2(ell(q-vec3(1.03,.62,.07),vec3(.016,.02,.016)),11.));
 return r;}
vec2 bear(vec3 p){ // ตัวเอก: นั่งหันหน้าไป +z สูงราว 1.9 หน่วย หัวโต
 float bs=length(p-vec3(0,.92,.12))-1.22;if(bs>.25)return vec2(bs,9.);
 float u=uHug,v=uGive;vec3 q=vec3(abs(p.x),p.yz);
 float d=ell(p-vec3(0,.43,0),vec3(.41,.46,.35));
 d=smin(d,ell(q-vec3(.37,.2,.3),vec3(.2,.235,.2)),.07);d=smin(d,length(p-vec3(0,.28,-.36))-.13,.05);
 vec3 H=vec3(0,.53+.06*v,.47-.03*u+.36*v),hn=H+vec3(.385-.1*u-.02*v,-.06+.03*u-.06*v,.05+.1*u-.05*v),sh=vec3(.35,.68,.06),el=mix(vec3(.52,.47,.26),vec3(.48,.5,.3),v);
 d=smin(d,smin(cap(q,sh,el,.13,.13),cap(q,el,hn,.13,.135),.07),.05);d=min(d,length(q-hn)-.145);
 vec2 r=vec2(d,9.);gFur.x=0.;
 vec3 h=p-vec3(0,.84,0);h.xy=rot(uTilt)*h.xy;h.yz=rot(-uNod)*h.yz;h.y-=.42;vec3 g=vec3(abs(h.x),h.yz);
 float hd=smin(ell(h-vec3(0,.04,0),vec3(.6,.5,.49)),ell(h-vec3(0,-.12,.02),vec3(.645,.39,.49)),.12);
 vec3 eq=g-vec3(.49,.43,-.04);eq.xy=rot(.6)*eq.xy;float ea=smax(ell(eq,vec3(.215,.215,.13)),-ell(eq-vec3(0,0,.15),vec3(.135,.135,.09)),.03);
 vec2 f=vec2(smin(hd,ea,.05),9.);f=U(f,vec2(ell(eq-vec3(0,0,.05),vec3(.145,.145,.055)),10.));
 f=U(f,vec2(ell(h-vec3(0,-.17,.42),vec3(.2,.145,.135)),5.));f=U(f,vec2(ell(h-vec3(0,-.085,.545),vec3(.075,.05,.045)),11.));
 vec2 mo=vec2(length(g.xy-vec2(.047,-.175))-.047,g.z-.545);if(g.y<-.165)f=U(f,vec2(length(mo)-.0105,11.));f=U(f,vec2(cap(h,vec3(0,-.12,.553),vec3(0,-.185,.553),.009,.009),11.));
 f=U(f,vec2(ell(h-vec3(0,-.236,.527),vec3(.04,.034,.022)),3.));
 // ตา: ตาขาว ตาดำ ประกายสองจุด ; หลับแล้วเป็นเส้นโค้งยิ้ม
 float b=uBlink;vec3 e=g-vec3(.255,.06,.43);e.xz=rot(-.36)*e.xz;
 if(b>.14){f=U(f,vec2(ell(e,vec3(.118,.145*b+.004,.055)),5.));f=U(f,vec2(ell(e-vec3(-.012,-.004,.02),vec3(.088,.117*b+.003,.05)),11.));
  vec3 w=h-vec3(.255*sign(h.x),.06,.43);w.xz=rot(-.36*sign(h.x))*w.xz;f=U(f,vec2(ell(w-vec3(.022,.048*b,.066),vec3(.03,.034*b+.002,.012)),13.));f=U(f,vec2(length(w-vec3(-.03,-.05*b,.064))-.014*b,13.));}
 else{float y=-e.y+.02;vec2 c=vec2(length(vec2(e.x,y+.05))-.095,e.z-.045);if(y>-.03)f=U(f,vec2(length(c)-.014,11.));}
 f=U(f,vec2(cap(g,vec3(.18,.322,.415),vec3(.275,.312,.39),.021,.016),11.));
 if(f.x<r.x){r=f;vec3 k=g-vec3(.42,-.12,.32);gFur.x=1.-smoothstep(.06,.2,length(k));}
 r=U(r,vec2(ell(q-vec3(.385,.2,.475),vec3(.125,.155,.045)),10.));
 vec3 c=p-H;c.yz=rot(.16)*c.yz;c.x/=1.-.05*u;c/=1.+.1*v;r=U(r,vec2(heart(c,.46,.6)*.93,3.));
 return r;}
// ก้นหอยทอง: เกลียวล็อการิทึม ปลายนอกที่มุม 0 เส้นเรียวลงเข้าใน
float vol(vec2 p,float s,float dir,float ro){p.x*=dir;p=rot(ro)*p;float l=max(length(p),1e-4),a=atan(p.y,p.x),k=floor((log(l/s)/.17-a)/TAU+.5),th=clamp(a+TAU*k,-10.5,0.);float R=s*exp(.17*th);return length(p-R*vec2(cos(th),sin(th)))-.13*R-.004;}
float scroll(vec3 p,float s){ // ลายทองสมมาตร กว้าง ~1 สูง ~.42 (หน่วยก่อนคูณ s)
 p/=s;vec2 q=vec2(abs(p.x),p.y);vec2 bx=vec2(max(q.x-.56,0.),max(abs(q.y-.16)-.28,0.));float bd=length(vec3(bx,max(abs(p.z)-.05,0.)));if(bd>.12)return bd*s;
 float d=vol(q-vec2(.2,.15),.145,1.,2.2);d=min(d,vol(q-vec2(.43,.07),.1,-1.,1.6));d=min(d,vol(q-vec2(.075,.335),.075,-1.,-1.2));d=min(d,vol(q-vec2(.345,.22),.06,1.,-.4));
 d=min(d,cap(vec3(q,0.),vec3(0,-.02,0),vec3(.5,-.03,0),.024,.012));d=min(d,cap(vec3(q,0.),vec3(.03,0,0),vec3(.06,.27,0),.028,.012));
 return (length(vec2(max(d+.012,0.),p.z))-.024)*s*.8;}
vec3 polar(float r,float y,float a,float n,float off,out float id){float w=TAU/n;id=floor(a/w-off+.5);float l=a-(id+off)*w;id=mod(id,n);return vec3(r*sin(l),y,r*cos(l));}
float roofY(float r){return 4.0+1.02*pow(clamp((2.38-r)/1.78,0.,1.),1.22);}
vec2 map(vec3 w){
 float R=length(w.xz),a0=atan(w.x,w.z),a=a0+uTurn,id;vec3 p=vec3(R*sin(a),w.y,R*cos(a)),l;vec2 r=vec2(1e3,0.);
 if(w.y<1.3){ // ฐาน: ชั้นล่างอยู่กับที่ ชั้นบนหมุน ; แท่นของหมีด้านหน้าอยู่กับที่
  r=U(r,vec2(cyl(w,2.46,0.,.36,.07),2.));r=U(r,vec2(cyl(p,2.2,.32,.72,.05),0.));r=U(r,vec2(cyl(p,2.1,.7,.765,.03),4.));
  r=U(r,vec2(min(min(tor(w-vec3(0,.35,0),2.43,.045),tor(w-vec3(0,.05,0),2.46,.05)),tor(p-vec3(0,.735,0),2.18,.042)),8.));
  l=polar(R,w.y,a0,24.,.5,id);r=U(r,vec2(heart(l-vec3(0,.2,2.46),.095,.55),8.));
  l=polar(R,w.y,a,28.,.5,id);r=U(r,vec2(length(l-vec3(0,.54,2.2))-.07,8.));r=U(r,vec2(length(l-vec3(0,.54,2.235))-.057,30.+id));
  vec3 s=w-vec3(0,0,2.45);r=U(r,vec2(cyl(s,.9,0.,.6,.06),2.));r=U(r,vec2(cyl(s,.84,.55,.66,.05),4.));r=U(r,vec2(min(tor(s-vec3(0,.57,0),.9,.04),tor(s-vec3(0,.06,0),.9,.05)),8.));
  float sr=length(s.xz),sa=atan(s.x,s.z);l=polar(sr,s.y,sa,16.,.5,id);r=U(r,vec2(length(l-vec3(0,.47,.9))-.045,15.));
 }else r=vec2(w.y-.8,4.);
 // เสากลาง
 float c=cyl(p,.215,.7,3.7,.01)+.012*sin(a*10.);c=smin(c,cyl(p,.42,.7,.9,.05),.1);c=min(c,min(tor(p-vec3(0,1.15,0),.24,.05),min(tor(p-vec3(0,1.98,0),.24,.05),tor(p-vec3(0,2.82,0),.25,.05))));r=U(r,vec2(c*.9,8.));
 if(w.y>2.6&&w.y<3.8){float k=.24+.62*smoothstep(3.,3.6,w.y);r=U(r,vec2(max(R-k,abs(w.y-3.35)-.4)*.7,mod(floor(a/TAU*12.),2.)<.5?0.:4.));}
 if(R<1.){l=polar(R,w.y,a,4.,0.,id);r=U(r,vec2(heart(l-vec3(0,2.42,.27),.25,.6),14.));r=U(r,vec2(heart(l-vec3(0,1.56,.24),.14,.6),3.));}
 // ม้า 4 ตัว: แต่ละจุดคิดเฉพาะตัวในเสี้ยวของมัน
 l=polar(R,w.y,a,4.,.5,id);int hi=int(id+.5);float ri=uRise[hi];vec3 h=l-vec3(0,1.78+ri,1.5);
 if(w.y<3.9){float pa=atan(h.x,h.z),po=(length(h.xz)-.05-.011*sin(pa*3.+w.y*17.))*.8;po=min(po,length(h-vec3(0,.8,0))-.085);r=U(r,vec2(max(po,abs(w.y-2.2)-1.5),8.));r=U(r,vec2(length(h-vec3(0,.93,0))-.055,3.));
  vec3 q=vec3(-h.x,h.y,h.z)/.88;q.xy=rot(.05)*q.xy;vec2 o=horse(q,id);o.x*=.88;float edge=abs(abs(l.x)-abs(l.z))*.7071+.25;if(o.x>edge)o.x=edge;r=U(r,o);}
 if(w.y<2.75){vec2 b=bear((w-vec3(0,.66,2.42))/.97);b.x*=.97;r=U(r,b);}
 if(w.y<2.6){r=U(r,vec2(max(2.75-w.y,.12),4.));return r;}
 // ไข่มุกไฟห้อยใต้ขอบหลังคา
 if(R>1.9){l=polar(R,w.y,a,16.,0.,id);float xb=clamp(floor(l.x/.09+.5),-5.,5.)*.09;r=U(r,vec2(length(l-vec3(xb,3.4-.17*(1.-xb*xb/.2),2.42))-.032,15.));
  l=polar(R,w.y,a,16.,.5,id);float n=3.+floor(hash(vec3(id,3.,7.))*4.),yb=clamp(floor((3.4-w.y)/.095+.5),0.,n);r=U(r,vec2(length(l-vec3(0,3.4-yb*.095,2.42))-.033,15.));}
 if(w.y>3.2){
  // ขอบหลังคา: วงกลมสีกุหลาบ ป้าย 8 ด้านหัวจั่ว ลายทอง หลอดไฟ
  r=U(r,vec2(cyl(p,2.36,3.5,4.0,.04),2.));r=U(r,vec2(min(tor(p-vec3(0,3.48,0),2.37,.04),tor(p-vec3(0,4.0,0),2.36,.042)),8.));
  l=polar(R,w.y,a,8.,0.,id);float ax=abs(l.x),yt=4.06+.24*(1.-ax/.66),ed=max(max(ax-.66,3.46-w.y),(w.y-yt)*.94),zz=abs(l.z-2.36)-.12;
  float bd=smax(ed,zz,.03);float in2=max(max(ax-.48,3.66-w.y),(w.y-yt+.16)*.94);r=U(r,vec2(bd,ed>-.035?8.:in2<0.?1.:in2<.03?5.:2.));
  float xi=clamp(floor(l.x/.19+.5),-3.,3.),bx=xi*.19,by=w.y<3.8?3.555:4.06+.24*(1.-abs(bx)/.66)-.1;if(abs(xi)>2.5&&w.y>3.66&&w.y<3.91)by=3.76;
  r=U(r,vec2((length(l-vec3(bx,by,2.49))-.05)*.8,30.+28.+id*10.+xi+3.));
  r=U(r,vec2(scroll(l-vec3(0,3.75,2.485),.78),8.));r=U(r,vec2(scroll(l-vec3(0,4.27,2.36),1.25),8.));r=U(r,vec2(heart(l-vec3(0,4.56,2.4),.1,.6),3.));
  float i2;l=polar(R,w.y,a,8.,.5,i2);xi=clamp(floor(l.x/.16+.5),-1.,1.);r=U(r,vec2(length(l-vec3(xi*.16,3.57,2.385))-.05,30.+28.+mod(i2,8.)*10.+8.+xi));
  r=U(r,vec2(scroll(l-vec3(0,3.74,2.37),.48),8.));
  // หลังคาลายทาง 24 ซี่
  float ry=roofY(R),rf=max((w.y-ry)*.8,max(R-2.37,3.9-w.y)),pid;l=polar(R,w.y,a,24.,.5,pid);float mk=mod(pid,4.);
  r=U(r,vec2(rf,mk<.5?2.:mk<1.5?4.:mk<2.5?16.:1.));
  // สายไฟพาดจากยอดลงขอบ
  if(R>.5){l=polar(R,w.y,a,8.,.5,id);float rb=clamp(floor(R/.105+.5),6.,22.)*.105,v=(rb-1.5)/.86;r=U(r,vec2(length(l-vec3(0,roofY(rb)+.07+.17*v*v,rb))-.042,15.));
   l=polar(R,w.y,a,8.,0.,id);rb=clamp(floor(R/.105+.5),6.,20.)*.105;r=U(r,vec2(length(l-vec3(0,roofY(rb)+.06+.1*v*v,rb))-.036,15.));}
  // ยอดหอเป็นชั้น ๆ แล้วหัวใจแดงที่เต้นได้
  float y=w.y,tr=.56+.12*smoothstep(4.98,5.2,y);float t1=max(R-tr,abs(y-5.07)-.14)*.8;r=U(r,vec2(t1,2.));r=U(r,vec2(tor(p-vec3(0,5.23,0),.68,.045),8.));r=U(r,vec2(cyl(p,.7,5.2,5.25,.02),4.));
  r=U(r,vec2(cyl(p,.46,5.22,5.4,.03)+.008*sin(a*12.),0.));r=U(r,vec2(tor(p-vec3(0,5.41,0),.45,.035),8.));r=U(r,vec2(cyl(p,.27,5.38,5.62,.02),15.));
  l=polar(R,w.y,a,8.,0.,id);r=U(r,vec2(length(l.xz-vec2(0,.28))-.022+max(abs(y-5.5)-.13,0.),8.));
  float ck=.46*clamp((5.9-y)/.28,0.,1.)+.02;r=U(r,vec2(max(R-ck,abs(y-5.75)-.14)*.5,7.));r=U(r,vec2(tor(p-vec3(0,5.62,0),.45,.03),8.));r=U(r,vec2(length(p-vec3(0,5.93,0))-.075,8.));
  l=polar(R,w.y,a,12.,0.,id);r=U(r,vec2(length(l-vec3(0,5.28,.69))-.038,15.));
  r=U(r,vec2(heart(w-vec3(0,6.2+.3*(uBeat-1.),0),.31*uBeat,.62),3.));
 }
 return r;}
`;
const GLSL_SPRITE = `
vec2 map(vec3 w){vec3 p=uSpin*w;if(uKind<4)return vec2(heart(p-vec3(0,.08,0),1.08,.62),uKind==0?3.:uKind==1?0.:uKind==2?4.:8.);
 if(uKind>5){p.y+=.05*sin(p.x*3.);return vec2(heart(p-vec3(0,.08,0),1.08,.72),11.+float(uKind));}
 float y=p.y/1.1;p.z-=.42*p.x*p.x+.25*y*y+.09*sin(3.*p.x+2.*y)-.2;float w0=.5+.5*smoothstep(-1.1,.5,y);p.x/=w0;p.x+=.06*sin(4.*y);
 vec2 q=vec2(length(vec2(p.x/.92,y))-1.,p.z);float d=length(vec2(max(q.x+.04,0.),max(abs(q.y)-.015,0.)))-.04;return vec2(d*.5,uKind==4?2.:0.);}
`;
const GLSL_TAIL = `
vec3 N(vec3 p){vec2 e=vec2(.0012,-.0012);return normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);}
// ห้องถ่ายภาพจำลอง: แผ่นไฟนุ่มซ้ายบนและขวา บนฉากชมพู
vec3 env(vec3 d){vec3 c=mix(vec3(.5,.2,.28),vec3(1.,.82,.82),smoothstep(-.7,.7,d.y));c+=vec3(1.5,1.4,1.3)*smoothstep(.72,.9,dot(d,normalize(vec3(-.6,.65,.55))));c+=vec3(.75,.55,.62)*smoothstep(.8,.94,dot(d,normalize(vec3(.8,.25,.5))));c+=.5*vec3(1.,.8,.85)*smoothstep(.75,.95,dot(d,normalize(vec3(.1,.6,-.8))));return c;}
float shade(vec3 p,vec3 l){float r=1.,t=.03;for(int i=0;i<90;i++){float h=map(p+l*t).x;r=min(r,9.*h/t);t+=clamp(h*.6,.012,.2);if(r<.004||t>7.)break;}r=clamp(r,0.,1.);return r*r*(3.-2.*r);}
float occ(vec3 p,vec3 n){float o=0.,s=1.;for(int i=0;i<5;i++){float h=.015+.09*float(i);o+=(h-map(p+n*h).x)*s;s*=.78;}return clamp(1.-1.5*o,0.,1.);}
const vec3 CO[20]=vec3[20](vec3(.955,.60,.70),vec3(.98,.80,.85),vec3(.84,.24,.40),vec3(.88,.07,.19),vec3(1.,.93,.87),vec3(1.,.97,.95),vec3(.64,.36,.50),vec3(.80,.27,.42),vec3(.96,.70,.42),vec3(.985,.74,.42),vec3(.88,.27,.34),vec3(.12,.05,.06),vec3(.95,.45,.55),vec3(1.),vec3(1.,.55,.72),vec3(1.,.93,.86),vec3(.97,.74,.42),vec3(.92,.50,.62),vec3(.78,.55,.76),vec3(.95,.66,.60));
vec3 base(float m){return lin(m>29.5?vec3(.96,.60,.52):CO[int(m+.5)]);}
// หัวใจแก้ว: ใสสีชมพู แสงขังที่ปลายล่าง กากเพชรข้างใน ขอบสว่าง
vec3 jewel(vec3 p,vec3 d,vec3 n,float m,vec3 L){vec3 al=base(m),o=transpose(uSpin)*vec3(0);vec3 q=uSpin*p;float f=1.-clamp(dot(n,-d),0.,1.),y=smoothstep(.9,-.9,q.y);
 vec3 c=al*mix(.55,1.15,y)+vec3(1.,.72,.6)*pow(y,4.)*.9+env(refract(d,n,.75))*al*.22;c=mix(c,vec3(1.,.82,.86),pow(f,2.2)*.75);
 float fl=sin(q.x*7.+q.y*5.+2.*sin(q.y*4.))*.5+.5;c+=al*.22*pow(fl,6.);
 vec3 g=floor(q*26.);float k=hash(g+7.);c+=vec3(1.,.9,.82)*step(.9,k)*(.3+1.3*hash(g+3.))*(1.-smoothstep(.1,.42,length(fract(q*26.)-.5)))*1.3;
 vec3 rf=reflect(d,n);c+=1.2*smoothstep(.86,.97,dot(rf,normalize(vec3(-.45,.75,.5))))+.5*smoothstep(.9,.97,dot(rf,normalize(vec3(.7,.3,.6))));return c;}
vec3 color(vec3 p,vec3 d,float m,bool full){
 vec3 n=N(p);map(p);float blush=gFur.x;vec3 al=base(m);if(m>8.5&&m<9.5)al=mix(al,lin(vec3(.95,.36,.36)),blush*.62);
 if(m>16.5&&m<19.5)return jewel(p,d,n,m,vec3(0));vec3 L=normalize(vec3(-.5,.78,.62));float nl=dot(n,L),sh=full?shade(p+n*.012,L):1.,ao=full?occ(p,n):.8;if(uKind==4||uKind==5){nl=.3+.6*abs(nl);sh=.6+.4*sh;ao=.5+.5*ao;}   // กลีบบาง แสงทะลุได้

 vec3 key=vec3(1.12,1.05,1.0)*(clamp(nl,0.,1.)*sh);key+=vec3(.5,.12,.14)*.35*clamp((nl+.45)/1.45,0.,1.)*(1.-clamp(nl,0.,1.)*sh)*ao;
 vec3 amb=mix(vec3(.50,.27,.33),vec3(.86,.74,.76),.5+.5*n.y)*ao*.74+vec3(.22,.15,.17)*clamp(dot(n,normalize(vec3(.75,.2,.65))),0.,1.)*ao;
 float rim=pow(1.-clamp(dot(n,-d),0.,1.),3.);vec3 rf=reflect(d,n);float fr=.04+.96*pow(1.-clamp(dot(n,-d),0.,1.),5.);
 // แสงอุ่นจากไฟรอบหลังคาและฐาน
 float r1=length(vec2(length(p.xz)-2.6,p.y-3.7)),r2=length(vec2(length(p.xz)-2.35,p.y-.54));vec3 warm=uGlow*vec3(1.,.62,.28)*(.22/(1.+16.*r1*r1)+.2/(1.+18.*r2*r2)+.10*smoothstep(3.9,3.,p.y)*smoothstep(2.6,1.,length(p.xz)))*ao;warm+=uPink*vec3(1.,.14,.38)*(1.05*smoothstep(1.9,.55,p.y)*(.35+.65*clamp(.5-.5*n.y,0.,1.))+.2*smoothstep(1.2,.7,p.y))*ao;
 vec3 c;
 if(m>14.5&&m<15.5){float b=uGlow;return mix(al*(key+amb)*.7,vec3(1.22,1.06,.94)*(.82+.25*clamp(dot(n,-d),0.,1.)),.25+.75*smoothstep(0.,.6,b));}
 if(m>29.5){float b=uBulb[int(m-29.5)];c=mix(al*(key+amb)*.55,vec3(1.4,1.13,.62)*(.6+.75*b),smoothstep(0.,.5,b));c+=.35*smoothstep(.93,.99,dot(rf,L));return c;}
 if(m>13.5&&m<14.5){vec3 f=normalize(floor(n*3.2+.5)+.001);vec3 q=reflect(d,normalize(n+f*.55));return al*(.35+.5*amb+.45*key)+env(q)*.42+env(refract(d,n,.7))*al*.35;}
 if(m>12.5&&m<13.5)return vec3(1.15);
 if(m>7.5&&m<8.5){vec3 q=env(rf);if(full){float t=.05,h;for(int i=0;i<24;i++){h=map(p+n*.02+rf*t).x;if(h<.01||t>3.)break;t+=max(h,.02);}if(t<3.)q=mix(vec3(.42,.2,.2),q,clamp(t/3.,0.,1.)*.6+.1);}
  return al*(q*.62+(key+amb)*.5+warm*1.5)+.45*vec3(1.,.9,.7)*pow(clamp(dot(rf,L),0.,1.),40.)*sh;}
 c=al*(key+amb+warm);c+=env(rf)*fr*.38*ao;float gl=m>10.5&&m<11.5?1.4:m>2.5&&m<3.5?.75:m>8.5&&m<9.5?.1:.2;c+=gl*pow(clamp(dot(rf,L),0.,1.),m>2.5&&m<3.5?50.:26.)*sh*vec3(1.,.96,.93);c+=al*rim*vec3(1.,.7,.78)*.28*ao;if(m>8.5&&m<9.5)c+=al*vec3(1.,.55,.35)*.12*(.4+.6*rim);return c;}
void main(){vec4 s=vec4(0);for(int j=0;j<uAA;j++)for(int i=0;i<uAA;i++){vec2 f=gl_FragCoord.xy+(vec2(i,j)+.5)/float(uAA)-.5;vec2 st=vec2(f.x,uRes.y-f.y)/uRes*vec2(540,960);
 vec3 o=uCam,g=vec3((st.x-uPos.x)/uPos.z,(uPos.y-st.y)/uPos.z,0.),d=normalize(g-o);float t=LO,h=1.;vec2 m;bool hit=false;for(int k=0;k<240;k++){m=map(o+d*t);if(m.x<.0007*(1.+t*.05)){hit=true;break;}t+=m.x*.82;if(t>HI)break;}
 if(hit){vec3 c=color(o+d*t,d,m.y,true);c=mix(c,.62+.42*(1.-exp(-(c-.62)/.42)),step(.62,c));s+=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}}
 s/=float(uAA*uAA);O=s;}
`;
// พื้นหลัง: ไล่สีชมพูอมม่วง ผ้าไหมโปร่งพลิ้วจากซ้ายล่างขึ้นขวา ; ทุกการเคลื่อนไหวครบรอบใน 4 วินาที
const GLSL_BACK = `
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(vec3(i,1.)),hash(vec3(i+vec2(1,0),1.)),f.x),mix(hash(vec3(i+vec2(0,1),1.)),hash(vec3(i+1.,1.)),f.x),f.y);}
void main(){vec2 u=vec2(gl_FragCoord.x-(uRes.x-1080.)*.5,uRes.y-gl_FragCoord.y)/1080.;float t=uT*TAU/4.;  // u.x 0-1 (เลยออกไปได้สองข้าง), u.y 0-1.78 ลงล่าง
 vec3 c=mix(vec3(.80,.66,.70),vec3(.66,.56,.63),smoothstep(0.,.9,u.y));c=mix(c,vec3(.74,.60,.66),smoothstep(.9,1.8,u.y));
 c=mix(c,vec3(1.,.86,.79),.95*exp(-2.2*length(u-vec2(-.05,-.02))));c=mix(c,vec3(.97,.80,.84),.6*exp(-5.*pow(length((u-vec2(.5,.95))*vec2(1.,.62)),2.)));
 for(int i=0;i<5;i++){float f=float(i);float x=u.x,xp=max(x,0.);
  float e=1.40+.075*f-.10*x-(.62-.07*f)*pow(xp,2.6+.35*f)+.035*sin(x*5.+f*1.7+t)+.018*sin(x*9.-f*2.3-t);   // ขอบบนของผืน
  float w=.36+.12*sin(x*3.+f)+.22*x;float v=(u.y-e)/w;if(v<0.)continue;
  float fold=sin(v*(7.+f)+3.*x+1.3*f+.9*sin(x*4.+f+t)+.5*sin(v*5.-t));float hi=pow(.5+.5*fold,5.),lo=.5-.5*fold;
  vec3 k=mix(vec3(.93,.67,.75),vec3(.78,.45,.57),lo*.75+.12*f*.5);k+=vec3(.34,.27,.28)*hi;k+=.5*vec3(1.,.9,.9)*exp(-v*70.)+.03*ns(u*vec2(160.,500.));
  float al=(.34+.28*lo+.2*hi)*smoothstep(0.,.012,v)*(1.-.55*smoothstep(.7,2.2,v));c=mix(c,k,clamp(al+.35*exp(-v*60.),0.,.93));}
 c*=1.-.16*pow(length((u-vec2(.5,.89))*vec2(.9,.6)),2.5);O=vec4(clamp(c+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.,0.,1.),1.);}
`;
function Carousel(K){
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920;
  const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, powerPreference: 'high-performance' });
  const make = (body, lo, hi, tail = GLSL_TAIL) => {
    const pr = gl.createProgram(), add = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(pr, o); };
    add(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);}'); add(gl.FRAGMENT_SHADER, GLSL_HEAD + body + tail.replace('LO', lo).replace('HI', hi)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); return { pr, u: n => gl.getUniformLocation(pr, n) };
  };
  const px = new Uint8Array(4);
  // วาดทีละแถบ ไม่ให้การ์ดจอทำงานก้อนใหญ่เกินจนระบบตัด
  function paint(P, w, h, band){ gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); for (let y = 0; y < h; y += band){ gl.scissor(0, y, w, band); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } }
  const C = CAROUSEL;
  // ผืนวาดมีผืนเดียว: คัดลอกผลออกมาเก็บแยกกัน ไม่ให้ภาพถัดไปทับ
  const sheet = w => { const c = document.createElement('canvas'); c.width = w; c.height = 1920; const g = c.getContext('2d'); return () => { g.clearRect(0, 0, w, 1920); g.drawImage(cv, 0, 0); return c; }; }, keepCar = sheet(1080), keepBack = sheet(C.wide);
  const main = make(GLSL_SCENE, '11.1', '19.'), sprite = make(GLSL_SPRITE, '9.', '15.'), silk = make('', '', '', GLSL_BACK), TOP = C.sector*C.per;
  const lamps = t => [...Array(C.base)].map((_, i) => K.bulb(i, C.base, t, 7)).concat([...Array(TOP)].map((_, i) => K.bulb(i, TOP, t, C.per)));
  // ม้าตัวติดกันสวนทางกัน: ตัวหนึ่งขึ้น อีกตัวลง ช่วงละ 12 หน่วยเวที
  const rise = t => [0, 1, 2, 3].map(i => (i % 2 ? -.03 : .03) + .14*K.sway(t)*Math.sin(K.TAU*(t - K.LOOP[0])/2 + i*Math.PI + (i > 1 ? .5 : 0)));
  function frame(t, aa = 2){
    if (cv.width !== 1080){ cv.width = 1080; cv.height = 1920; } const { pr, u } = main, b = lamps(t), set = (n, v) => gl.uniform1f(u(n), v); gl.useProgram(pr); gl.uniform2f(u('uRes'), 1080, 1920); gl.uniform1i(u('uAA'), aa); set('uTurn', (K.turn(t) % 360)*Math.PI/180);
    gl.uniform1fv(u('uBulb'), b); set('uGlow', b.reduce((a, v) => a + v, 0)/b.length*1.25); set('uBlink', K.blink(t)); set('uHug', K.hug(t)); set('uNod', K.nod(t)); set('uTilt', K.tilt(t)); set('uGive', K.give(t)); set('uBeat', K.beat(t)); set('uPink', K.pink(t));
    gl.uniform4fv(u('uRise'), rise(t)); gl.uniform3fv(u('uCam'), C.cam); gl.uniform3f(u('uPos'), ...K.view(t)); paint(main, 1080, 1920, 120); return keepCar();
  }
  function backdrop(t){ cv.width = C.wide; cv.height = 1920; const { pr, u } = silk; gl.useProgram(pr); gl.uniform2f(u('uRes'), C.wide, 1920); gl.uniform1f(u('uT'), t); paint(silk, C.wide, 1920, 480); return keepBack(); }
  // จุดในฉาก -> จุดบนเวที
  const at = (t, x, y, z) => { const [X, Y, S] = K.view(t), q = C.cam[2]/(C.cam[2] - z); return [X + x*q*S, Y - (C.cam[1] + (y - C.cam[1])*q)*S, S*q]; };
  // ตำแหน่งหลอดไฟ (เฉพาะดวงที่หันมาข้างหน้า) ไว้วาดแสงฟุ้ง
  function glows(t){
    const b = lamps(t), T = K.turn(t)*Math.PI/180, out = [], add = (a, dx, r, y, v) => { const c = Math.cos(a), s = Math.sin(a), f = c; if (f < -.05) return; const [x, yy] = at(t, r*s + dx*c, y, r*c - dx*s); out.push([x, yy, v*Math.min(1, (f + .05)*3)]); };
    for (let i = 0; i < C.base; i++) add((i + .5)/C.base*K.TAU - T, 0, 2.26, .54, b[i]);
    for (let s = 0; s < C.sector; s++){ const v = j => b[C.base + s*C.per + j]; for (let j = 0; j < 7; j++){ const x = (j - 3)*.19; add(s/C.sector*K.TAU - T, x, 2.5, 3.555, v(j)); add(s/C.sector*K.TAU - T, x, 2.5, 3.96 + .24*(1 - Math.abs(x)/.66), v(j)); } for (let j = 0; j < 3; j++) add((s + .5)/C.sector*K.TAU - T, (j - 1)*.16, 2.42, 3.57, v(7 + j)); }
    return out;
  }
  // ภาพย่อย: หัวใจ 4 สี (0-3) กลีบกุหลาบ 2 สี (4-5) หัวใจแก้ว ชมพู ม่วง พีช (6-8) ; spin = [รอบแกน x, y, z]
  function piece(kind, size, spin){
    const [a, b, c] = spin, X = Math.cos, Y = Math.sin, mul = (p, q) => p.map((_, i) => [0, 1, 2].reduce((s, k) => s + p[Math.floor(i/3)*3 + k]*q[k*3 + i % 3], 0));
    const m = mul(mul([1, 0, 0, 0, X(a), -Y(a), 0, Y(a), X(a)], [X(b), 0, Y(b), 0, 1, 0, -Y(b), 0, X(b)]), [X(c), -Y(c), 0, Y(c), X(c), 0, 0, 0, 1]);
    cv.width = size; cv.height = size; const { pr, u } = sprite; gl.useProgram(pr); gl.uniform2f(u('uRes'), size, size); gl.uniform1i(u('uAA'), 3); gl.uniform1i(u('uKind'), kind); gl.uniformMatrix3fv(u('uSpin'), false, m); gl.uniform3f(u('uCam'), 0, 0, 12); gl.uniform3f(u('uPos'), 270, 480, 207);
    // เวที 540x960 ถูกบีบเป็นสี่เหลี่ยมจัตุรัส: ยืดกลับด้วยการวาดลงผืนที่สูงตามสัดส่วน
    const h = Math.round(size*960/540); cv.height = h; gl.uniform2f(u('uRes'), size, h); paint(sprite, size, h, 200); const o = document.createElement('canvas'); o.width = o.height = size; o.getContext('2d').drawImage(cv, 0, -(h - size)/2); return o;
  }
  return { frame, backdrop, at, glows, piece };
}
