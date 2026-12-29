#version 430
in vec2 uv;
out vec4 outc;
uniform sampler2D moon,noiseTex;
uniform float t,pulse,house,beam,force,nebula,aurora,gold,solo,finale,breath,twilight;
uniform vec3 sphere,orbTint;
uniform vec4 lunarGlow;
uniform float badgeScale;
uniform sampler2D badgeTexture;
uniform vec2 badgeSize;
uniform vec2 tracks[32],sweepClock;
uniform vec4 orb,origin[4],props[4],panBeat,groupCount;
uniform sampler2D plate,rearFire;
uniform float rearEnabled;
uniform vec2 backdrop;
vec3 spotColor(vec3 native,float style){
 if(style<.5)return native;
 if(style<1.5)return vec3(.12,.46,1.);
 if(style<2.5)return vec3(.88,.94,1.);
 if(style<3.5)return vec3(1.,.66,.24);
 return vec3(.67,.42,1.);
}
uniform float build,ride,hit,wide,ridge,duck,setFan;
uniform vec4 flash,bankGain,desk,design;
vec3 tintLamp(vec3 v){
 if(design.z<.5)return v;
 if(design.z<1.5)return vec3(.16,.51,1.);
 if(design.z<2.5)return vec3(.83,.93,1.);
 return vec3(1.,.67,.31);
}
const float PI=3.14159265;
float sat(float v){return clamp(v,0.,1.);}
float sq(float v){return v*v;}
float ns(vec2 v){
 vec2 f=fract(v);f=f*f*(3.-2.*f);
 return textureLod(noiseTex,(floor(v)+f+.5)/512.,0.).r;
}
float fb(vec2 p){
 float a=0.,amp=.526;
 for(int i=0;i<7;i++){a+=amp*ns(p); p=mat2(1.68,1.26,-1.26,1.68)*p+4.76; amp*=.495;}
 return a;
}
float seg(vec2 p, vec2 a, vec2 b){
 vec2 v=p-a,d=b-a;return length(v-d*sat(dot(v,d)/dot(d,d)));
}
// Geometric 5, matching five.svg and the Canvas fallback without using a font.
// The stem is followed by a semicircle and the short arc of the lower terminal.
float five(vec2 p){
 vec2 mid=vec2(-.548,-.18),corner=vec2(-.452,-.82);
 float d=seg(p,vec2(.442,-.82),corner);
 d=min(d,seg(p,corner,mid));
 d=min(d,seg(p,mid,vec2(.048,-.18)));
 if(p.x>=.048)d=min(d,abs(length(p-vec2(.048,.32))-.5));
 d=min(d,seg(p,vec2(.048,.82),vec2(-.08,.82)));
 vec2 v=p-vec2(-.08,.3);
 if(v.x<=0. && v.y>=-.57735027*v.x)d=min(d,abs(length(v)-.52));
 return min(d,length(p-vec2(-.53033,.56)));
}
// Coordinates, illumination and albedo of the disc don't use the clock or audio.
vec3 disc(vec2 q){
 float d=length(q);
 vec3 n=vec3(q.x,-q.y,sqrt(max(0.,1.-dot(q,q))));
 vec2 st=vec2(.5+atan(n.x,n.z)/(2.*PI)+.012,.5-asin(n.y)/PI);
 float map=textureLod(moon,st,.05).g;
 float lunar=.49;
 float albedo=mix(1.,clamp((map-.51)*2.1+.76,.26,1.39),lunar);
 vec3 lamp=normalize(vec3(-.68,.70,.57));
 float l=sat(.48+.57*dot(n,lamp));
 vec3 ball=mix(vec3(.008,.038,.24),vec3(.006,.4,1.),l*l);
 ball=mix(ball,mix(vec3(.04,.13,.38),vec3(.59,.82,1.09),l*l),lunar);
 ball*=albedo;
 ball+=mix(vec3(.032,.23,.74),lunarGlow.rgb,lunarGlow.a)*pow(1.-n.z,1.44);
 ball+=mix(vec3(.34,.91,1.35),1.42*lunarGlow.rgb,lunarGlow.a)*pow(1.-n.z,6.);
 ball*=1.-.28*exp(-d*d*4.);
 if(orb.z>.5){
 float tone=dot(ball,vec3(.18,.56,.26));
 ball=orbTint*(.34+1.45*tone)+vec3(.28,.32,.38)*pow(1.-n.z,3.);
 }
 ball+=lunarGlow.rgb*lunarGlow.a*pow(1.-n.z,2.2)*.87;
 vec2 mark=q/(.385*badgeScale);
 float line=(orb.y>.5 && badgeSize.x==0.)?five(mark):2.;
 float aa=clamp(.54/(1080.*sphere.z*.385*badgeScale),.006,.056);
 ball+=vec3(.22,.59,1.)*.25*exp(-max(0.,line-.125)*14.);
 ball=mix(ball,vec3(1.35,1.46,1.65),(1.-smoothstep(.125-aa,.125+aa,line)));
 ball=1.17*ball/(1.+.44*ball);
 if(orb.y>.5 && badgeSize.x>0.){
  vec2 stMark=mark/(2.*badgeSize)+.5;
  // Match the longer edge to the size control and leave the remainder transparent.
  vec2 texelRatio=vec2(textureSize(badgeTexture,0))/(2.*badgeSize*.385*badgeScale*sphere.z*1080.);
  vec4 stamp=textureLod(badgeTexture,stMark,max(0.,log2(max(texelRatio.x,texelRatio.y))));
  if(all(lessThanEqual(abs(stMark-.5),vec2(.5))))ball=stamp.rgb+(1.-stamp.a)*ball;
 }
 return ball;
}
vec3 background(vec2 p,vec2 s,float d){
 float T=t*.034;
 float a=abs(p.x);
 vec2 sky=p+vec2(.027*T,.12*sin(.22*T));
 vec3 blue=vec3(.066,.33,1.);
 vec3 ice=vec3(.24,.76,1.);
 vec3 amber=vec3(1.,.63,.24);
 vec3 pale=vec3(1.,.85,.57);
 vec3 violet=vec3(.363,.095,.86);
 float fog=fb(sky*3.9+T*.29);
 float m=fb(p*vec2(4.2,6.)-vec2(.43*T,.23*T)+fog*1.85);
 float haze=fb(vec2(p.x*4.2+T,p.y*13.6+fog*2.9));
 vec3 col=vec3(.002,.007,.034)+vec3(.012,.068,.204)*sq(fog)*(.55+force);
 col+=mix(vec3(.012,.076,.35),vec3(.079,.028,.262),.48+.44*sin(.28*T+p.x*4.))*m*(.37+.67*force+.26*solo);
 // A drifting galactic band, with uneven knots and an obscuring lane of dust.
 float arc=(p.y+.125)+.035+.51*a*a-.24*sin(2.74*p.x+.36*T)+.09*cos(T*.62);
 float kn=fb(vec2(6.5*p.x-.23*T,arc*12.+T*.12)+2.1*m);
 float y=arc+.17*(kn-.5)+.19*(fog-.52);
 float fil=fb(vec2(16.*p.x-.67*T,25.*y)+1.8*kn);
 float nodes=max(0.,.65*fil+.7*kn+.45*m-.46);
 float findust=smoothstep(.28,.88,fil-.12*kn+.13*m);
 float sheet=exp(-abs(y)*7.)*(.46+1.7*nodes*nodes);
 sheet*=1.-.68*exp(-sq((y+.055*(m-.55))*31.))*(1.-findust*.42);
 vec3 hy=mix(vec3(.021,.29,.94),vec3(.34,.14,.82),smoothstep(.26,.75,kn));
 hy=mix(hy,vec3(1.,.46,.172),gold*.65*smoothstep(.35,.75,fil));
 col+=nebula*sheet*(.13+.93*nodes)*hy;
 col+=nebula*pow(sat(nodes*1.26),4.)*exp(-abs(y)*16.)*vec3(.51,.78,.96)*.73;
 // sweeping curtains, soft enough to read behind the star field
 float curtainShift=fb(vec2(p.x*4.4+T*.28,p.y*2.+T*.12));
 float lane=.29*p.x*p.x+.108*sin(5.1*p.x-T*1.04+1.73*curtainShift)+.14+.08*sin(.7*T)+.044*m;
 float r=p.y+.125+lane;
 float v=fb(vec2((p.x-.32*r)*68.+T*1.18+curtainShift*10.,p.y*2.3-T*.41));
 float drape=exp(-abs(r)*mix(4.,19.,smoothstep(-.02,.03,r)))*(.29+1.24*v*v);
 col+=aurora*(vec3(.0,.36,.41)*drape+vec3(.105,.023,.277)*(.21+v)*exp(-abs(r+.085)*6.));
 // Scenic haze in front of the back truss
 float curve=.37-.107*sq(a);
 float diff=curve-p.y;
 float backlight=exp(-sq((diff-.032)*7.8));
 col+=backlight*mix(vec3(.01,.178,.64),vec3(.27,.13,.35),.46*gold)*(.12+.69*force+.45*beam)*(.13+.8*haze+.41*m);
 float clockT=t*design.y;
 float beat=(clockT-sweepClock.x)*sweepClock.y;
 float burst=wide*ridge;
 float bank=build*(.53+.47*ridge);
 float shape=.5+.5*cos(beat*PI*.25);
 vec3 beforeLights=col;
 for(int side=0;side<2;side++){
  float signX=side==0?-1.:1.;
  int ti=side+2;
  vec4 f=origin[side],r=origin[ti];
  vec4 fa=props[side],ra=props[ti];
  float sideGain=bankGain[side]*f.z;
  float topGain=bankGain[ti]*r.z;
  float foot=flash[side],roof=flash[ti];
  float lowX=(p.x-f.x)*signX,highX=(p.x-r.x)*signX;
 vec3 lens=vec3(.86,.955,1.);
 vec3 colFloor=vec3(0.);
 // Ground rail.
 for(int i=0;i<8;i++){
  if(float(i)>=groupCount[side])break;
  float fi=float(i),u=groupCount[side]<1.5?.5:fi/(groupCount[side]-1.);
  fi=u*4.;
  vec2 tr=tracks[side*8+i];float x=tr.x;
  float h=tr.y-p.y+f.y;
  float dir=(u-.52)*(.33+.31*beam)+.20*sin(.40*clockT+u*1.71)+.048*sin(clockT*.8+u*1.5);
  dir=mix(dir,.235*sin(.58*clockT+u*1.5)-.32*(u-.55)+.045*sin(u*6.+clockT*.30),solo*.72);
  float panA=(u-.47)*(.16+.39*shape)+.158*sin(beat*PI*.25+u*.74);
  float panB=-.23*(u-.5)+.255*sin(beat*PI*.125+.2+u*1.1);
  float crossBeam=mix(panA,panB,.5+.5*sin(beat*PI*.125));
  float fullFan=(u-.75)*.323+.015*sin(beat*PI*.50);
  dir=mix(dir,crossBeam,build*.86);
  if(fa.z>.5)dir=fa.z<1.5?.39*panBeat[side]:0.;
  dir=mix(dir,fullFan,setFan)*design.x*fa.y+fa.x*signX;
  if(fa.z>1.5)dir=fa.x*signX;
  float slope=.024+.015*force-.014*build-.004*wide+.004*hit+.002*foot;
  float b=abs(lowX-x-dir*h)/((.0024+max(0.,h)*slope)*desk.y*f.w);
  float powL=.36+.64*sq(cos(clockT*.86+fi*.94));
  float accent=.5+.5*cos(beat*PI*.5-fi*1.03);
  powL=mix(powL,.49+.51*accent,build);
  powL=mix(powL,.75+.25*accent,wide);
  float level=beam*(.80+.20*pulse)*powL*(1.-duck*design.w)*desk.x;
  level=mix(level,1.99+.18*ride,foot);
  level=mix(level,2.22,hit);
  float envelope=level*(.64+.62*m+.36*haze)*exp(-max(h,0.)*(2.14-.45*bank-.18*foot))*smoothstep(-.005,.022,h);
  float g=(exp(-b*b*1.31)+.115*exp(-b*b*.067))*envelope;
  float src=exp(-sq((lowX-x)*166.)-sq(h*247.))+.20*exp(-sq((lowX-x)*47.)-sq(h*52.));
  vec3 c=mix(ice,vec3(.79,.93,1.),u*.32+.15*powL);
  c=mix(c,pale,gold*(.22+.72*sq(cos(fi*1.35))));
  c=mix(c,lens,.73*foot+.12*hit);
  float flare=exp(-sq((lowX-x)*27.)-sq(h*43.));
  float glint=exp(-sq((lowX-x)*14.)-abs(h)*526.);
  colFloor+=spotColor(tintLamp(c),fa.w)*(g+src*1.76*level+bank*level*flare*.33)+lens*(.62*flare+.86*glint)*foot;
 }
 col+=colFloor*sideGain;
 if(p.x*signX>=0.)col+=hit*sideGain*step(.5,groupCount[side])*exp(-sq((p.y-.25)*7.))*vec3(.13,.3,.48)*smoothstep(.31,.61,a);
 // Upper rail.
 for(int i=0;i<8;i++){
  if(float(i)>=groupCount[ti])break;
  float j=float(i),u=groupCount[ti]<1.5?.5:j/(groupCount[ti]-1.);
  j=u*2.;
  vec2 tr=tracks[ti*8+i];float x0=tr.x;
  float dx=highX-x0,dy=p.y-tr.y-r.y;
  float powL=(.56+.44*sq(cos(.53*clockT+j*1.03)))*smoothstep(.0,.62,house+.17-.46*u);
  powL=mix(powL,.69+.31*sq(cos(beat*PI*.33-j*.95)),wide);
  float level=powL*house*mix(.86+.14*pulse,1.,hit)*(1.-duck*design.w)*desk.x;
  level=mix(level,1.98,roof);
  level=mix(level,2.05,hit);
  float fixture=exp(-sq(dx*183.)-sq(dy*287.));
  float glow=exp(-sq(dx*40.)-sq(dy*60.));
  float glint=exp(-sq(dx*12.)-abs(dy)*482.);
  float slope=.25*sin(clockT*.36+j*.72)-.114+.12*(.5-u);
  float follow=.24*sin(beat*PI*.25+j*.83)-.066+(u-.5)*.15;
  slope=mix(slope,follow,build);
  if(ra.z>.5)slope=ra.z<1.5?.39*panBeat[ti]:0.;
  slope=mix(slope,(.35-u)*.55,setFan)*design.x*ra.y+ra.x*signX;
  if(ra.z>1.5)slope=ra.x*signX;
  float k=abs(dx-slope*dy)/((.003+max(0.,dy)*(.049+.018*min(beam,1.)-.028*build-.016*wide+.006*roof))*desk.y*r.w);
  float cone=exp(-k*k)*exp(-max(0.,dy)*2.61)*smoothstep(-.003,.012,dy);
  float haze2=exp(-sq(k*.32))*exp(-max(0.,dy)*4.6)*smoothstep(-.003,.014,dy);
  vec3 head=mix(vec3(.19,.57,1.),vec3(.6,.88,1.),.55*force);
  head=mix(head,lens,.85*roof);
  col+=topGain*spotColor(tintLamp(head),ra.w)*(fixture*3.16+glow*(.63+.45*bank)+cone*(.21+.34*beam+.21*build+.25*roof)+haze2*.118)*level;
  col+=topGain*lens*(.84*glint+.30*exp(-sq(dx*23.)-sq(dy*35.)))*roof;
 }
 }
 vec3 beams=col-beforeLights;
 // Layer 3 sits behind both the disc and layer 2 shafts.
 vec3 shells=rearEnabled>.5?texture(rearFire,uv).rgb:vec3(0.);
 shells*=exp(-max(max(beams.r,beams.g),beams.b)*.85);
 if(backdrop.x<.5)col=beforeLights*backdrop.y+shells+beams;
 vec3 beforeOrb=col;
 // Light rays radiating outward from behind the locked moon.
 float dist=max(0.,d-1.);
 float phi=atan(s.y,s.x);
 vec2 dir=vec2(cos(phi),sin(phi));
 float ray=.4*ns(dir*97.+.44*T)+.30*ns(dir*23.-T*.27)+.30*ns(dir*212.-T*.38);
 float fan=pow(sat(ray*1.5),4.)*exp(-dist*(2.45-1.22*force));
 vec3 halo=mix(vec3(.034,.39,1.),vec3(.58,.83,1.),.5*gold);
 halo=mix(halo,lunarGlow.rgb,lunarGlow.a);
 col+=halo*(.34*exp(-dist*2.94)+.24*exp(-dist*10.)+.41*exp(-dist*65.))*(.48+.82*force+.37*solo);
 float edgeFalloff=mix(1.,.18,smoothstep(.30,.67,a)*finale);
 col+=mix(halo,pale,gold*.53*(1.-lunarGlow.a))*fan*(.056+.32*force+.31*solo+.115*finale+.34*hit+.095*burst)*edgeFalloff;
 col=beforeOrb+(col-beforeOrb)*orb.x*orb.w;
 vec3 orbLight=col-beforeOrb;
 // Soft chromatic mist traveling from the horizon into each wing.
 float arcHeight=.205-.63*(a-.26)-.21*sq(a-.26)+.073*sin(t*.24+a*3.8);
 float arcMist=exp(-sq((p.y+.125-arcHeight-.13*(fog-.5))*8.9));
 col+=mix(vec3(.017,.29,.5),vec3(.78,.37,.10),gold)*arcMist*(.36+.67*haze)*(.46*aurora+.39*solo+.25*finale)*smoothstep(.22,.60,a);
 float wings=exp(-sq((p.y+.125+.064*sin(6.*a+T)+.25*a*a)*8.5));
 col+=breath*mix(vec3(.02,.2,.75),amber,gold*.73)*wings*(.17+.73*fil)*smoothstep(.15,.62,a);
 float angle=-2.4+.27*sin(t*.041);
 vec2 z=(s-sphere.z*vec2(cos(angle),sin(angle)));
 col+=orb.x*orb.w*(.40*exp(-length(z)*22.)+.087*exp(-abs(z.y)*350.-abs(z.x)*5.)+.82*exp(-length(z)*174.))*mix(vec3(.55,.85,1.3),lunarGlow.rgb,lunarGlow.a)*(.54+.6*force);

 if(backdrop.x>.5){
  vec3 base=texture(plate,uv).rgb*backdrop.y;
  base+=max(vec3(0.),1.-base)*shells;
  vec3 fg=max(vec3(0.),beams+orbLight);
  return base+(1.-base)*fg/(1.+.84*fg);
 }
 col*=1.-.24*dot(p,p);
 col*=1.-.48*finale*smoothstep(.278,.54,a)*(1.-smoothstep(.02,.32,p.y));
 col*=1.-.34*twilight*smoothstep(.31,.72,a);
 // Keep the lyric band clear, with no baked-in matte.
 col*=1.-.75*exp(-sq((p.y-.255)*10.5)-pow(a*1.91,4.));
 col*=1.-.74*smoothstep(.362,.495,p.y);
 return 1.14*col/(1.+.465*col);
}
void main(){
 vec2 p=(uv-.5)*vec2(1.7777778,1.);
 vec2 s=p-sphere.xy;
 float d=orb.x>.5?length(s)/sphere.z:10.;
 vec3 col;
 if(d<.996) col=disc(s/sphere.z);
 else{
  col=background(p,s,d);
  if(d<1.004)col=mix(disc(s/sphere.z),col,smoothstep(.996,1.004,d));
 }
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 outc=vec4(col+(grain-.5)*.009,1.);
}
