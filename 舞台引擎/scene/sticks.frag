#version 430
in vec2 loc;
in vec2 size;
in vec4 tone;
in float facing;
out vec4 outc;
float sq(float x){return x*x;}
float pill(vec2 a,float y0,float y1){
 return length(vec2(a.x,a.y-clamp(a.y,y0,y1)));
}
void main(){
 // y=0 at the grip, +Y towards the illuminated tip. lit length is foreshortened in the vertex data.
 float L=size.y,W=size.x;
 vec2 p=loc;
 float radius=W*(.89+.13*clamp(p.y/L,0.,1.));
 float dist=pill(p,0.,L);
 float core=1.-smoothstep(max(0.,radius-.67),radius+.67,dist);
 float diam=length(vec2(p.x,(p.y-L)*1.07));
 float cap=1.-smoothstep(max(0.,W-.8),W+.65,diam);
 float hot=exp(-sq(dist/max(.33,.46*W)));
 float bloom=exp(-sq(dist/(W*2.9+.86)))+.40*exp(-sq(dist/(5.2*W+2.)));
 float halo=exp(-sq(diam/(3.45*W+.8)));
 float baseD=pill(p,-7.07*W,-.45*W);
 float handle=1.-smoothstep(W*.83,W*1.24,baseD);
 float collar=(1.-smoothstep(.32*W,.74*W,abs(p.y+1.38*W)))*(1.-smoothstep(W*.9,W*1.3,abs(p.x)));
 float soften=smoothstep(1.0,2.11,W);
 float alpha=clamp(core*(.29+.64*soften)+handle*.93*soften+halo*(.046+.05*soften),0.,1.);
 vec3 color=tone.rgb;
 vec3 rod=color*(.84+.22*hot)+vec3(.17,.23,.27)*hot*soften;
 rod+=smoothstep(1.6,3.3,W)*vec3(.09,.165,.18)*exp(-sq((p.x+.38*W)/(.18*W+.16)));
 rod+=vec3(.19,.19,.17)*cap*(.6+.8*facing);
 vec3 radiance=rod*core*(1.+.65*(1.-soften))+color*((.081+.09*soften)*bloom+.032*halo+.47*collar*soften);
 radiance+=vec3(.40,.68,1.)*halo*.085*soften;
 float clear=1.-.99*(1.-smoothstep(455.,695.,abs(gl_FragCoord.x-960.)))*(1.-smoothstep(874.,950.,gl_FragCoord.y));
 outc=vec4(radiance*tone.a*clear,alpha*clear);
}
