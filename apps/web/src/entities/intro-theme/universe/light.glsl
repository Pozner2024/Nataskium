in vec2 uv;
in vec3 info;
out vec4 color;
void main(){
 float r=length(uv);if(r>=1.)discard;
 float kind=info.x;
 vec3 light=vec3(.44,.74,1.);
 if(kind==0.)light=vec3(1.,1.32,1.66)*(2.4*exp(-r*22.)+.58*exp(-r*4.));
 else if(kind==4.)light*=.64*(1.-r);
 else{
  vec3 n=vec3(uv,sqrt(1.-r*r));
  float k=dot(n,normalize(vec3(-.5,.72,-.26)));
  float rim=pow(1.-n.z,1.28);
  float dust=noise(uv*16.)*.31+noise(uv*60.)*.27+.54;
  light*=dust*(.056+.42*max(0.,k)+rim*.97)+.53*exp(-r*8.);
  if(kind==1.)light*=vec3(1.34,1.,1.)*.88;
  if(kind==3.)light*=vec3(1.24,1.07,1.);
  light*=1.-smoothstep(.955,1.,r);
 }
 color=vec4(light*info.y/(1.+abs(info.z-1.)*2.),1.);
}
