#version 430
in vec2 v;
in vec4 tint;
out vec4 outc;
uniform float kind,strength,front;uniform vec3 moonPos;
void main(){
 float d=length(v);
 if(kind>4.5){
  float edge=kind>5.5?d:max(abs(v.x),abs(v.y));
  float aa=max(.015,fwidth(edge));
  outc=vec4(tint.rgb,tint.a*(1.-smoothstep(1.-aa,1.,edge)));
  return;
 }
 float b=0.;
 if(kind<.5){
  b=exp(-d*d*24.)+.19*exp(-d*3.7);
  b+=.24*exp(-min(abs(v.x),abs(v.y))*34.)*max(0.,1.-d);
 }else if(kind<1.5){
  b=(1.-smoothstep(.18,.72,abs(v.x)))*(1.-smoothstep(.70,.97,abs(v.y)));
 }else if(kind<2.5){
  b=exp(-d*d*5.)*.72+.28*exp(-d*2.);
 }else if(kind<3.5){
  b=(exp(-v.x*v.x*6.)+.19*exp(-v.x*v.x*1.4))*(1.-smoothstep(.68,1.,abs(v.y)));
 }else{
  b=exp(-d*d*13.)+.15*exp(-d*d*3.5);
 }
 vec2 frag=gl_FragCoord.xy;
 float a=smoothstep(moonPos.z+1.,moonPos.z+12.,length(frag-moonPos.xy));
 a*=1.-.94*(1.-smoothstep(455.,726.,abs(frag.x-960.)))*smoothstep(685.,757.,frag.y)*(1.-smoothstep(872.,951.,frag.y));
 outc=vec4(tint.rgb,tint.a*b*mix(a,1.,front)*strength);
}
