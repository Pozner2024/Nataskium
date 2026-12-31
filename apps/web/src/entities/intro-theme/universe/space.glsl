out vec4 color;
uniform float height,orbit,gal,dim;
uniform int compact;
const vec3 ice=vec3(.57,.78,1.),warm=vec3(1.,.79,.56);
float water(vec2 p,int count){
 float s=0.,amp=.17;
 vec2 drift=vec2(.65,-.42)*(time-3.5);
 for(int i=0;i<6;i++){
  if(i>=count) break;
  float n=noise(p+drift);
  s+=amp*(n-.5);
  p=mat2(1.86,1.31,-1.31,1.86)*p+.54*n;
  drift=drift.yx*vec2(-1.39,1.23);amp*=.45;
 }
 return s;
}
vec3 skyLight(vec3 d,vec3 sun){
 float l=length(d-sun);
 return mix(vec3(.48,.68,.86),vec3(.032,.098,.21),1.-exp(-max(0.,d.y)*5.))
 +vec3(1.,.91,.8)*(.33*exp(-l*5.)+.96*exp(-l*36.)+2.*exp(-l*l*4800.));
}
vec3 waves(vec3 d,vec3 sun,float h,float dist){
 float hit=dist;
 vec3 p;
 for(int i=0;i<5;i++){
  if(compact==1&&i>=3)break;
  p=d*hit;
  float ch=water(p.xz,compact==1?2:3);
  hit=mix(hit,(h-ch)/max(.001,-d.y),.69);
 }
 p=d*hit;
 float e=clamp(hit*.001,.003,.15);
 int octaves=compact==1?3:6;
 float a=water(p.xz,octaves);
 vec2 grad=(vec2(water(p.xz+vec2(e,0),octaves),water(p.xz+vec2(0,e),octaves))-a)/e;
 vec3 n=normalize(vec3(-grad.x,1.,-grad.y));
 vec3 refl=reflect(d,n);
 float fr=pow(1.-sat(dot(-d,n)),4.);
 float f=length(refl-sun);
 vec3 light=skyLight(refl,sun);
 vec3 blue=vec3(.005,.084,.144)+vec3(.03,.24,.31)*max(0.,a+.025);
 vec3 result=mix(blue,light,.055+.66*fr)+warm*(2.5*exp(-f*f*310.)+.23*exp(-f*6.));
 return mix(result,skyLight(vec3(d.x,.0,d.z),sun),1.-exp(-hit*.004/(1.+h*.12)));
}
vec3 planet(vec2 uv,vec3 bg){
 float h=height;
 float radius=6371000.;
 float zoom=h/radius;
 float air=1.-smoothstep(.00003,.034,zoom);
 float spin=smoothstep(4.5,5.75,time);
 vec2 pos=rot(.24*spin)*uv;
 pos.x-=orbit*smoothstep(5.58,6.35,time);
 float dip=acos(1./(1.+zoom));
 float pitch=mix(.16+dip,1.57079633,smoothstep(.04,1.8,zoom));
 vec3 d=normalize(vec3(pos,-1.14));d.yz=rot(-pitch)*d.yz;
 vec3 sun=normalize(vec3(-.15,.058,-1.));
 float B=-(1.+zoom)*d.y,C=zoom*(2.+zoom);
 float disc=B*B-C;
 float limb=abs(disc)/max(.0001,C+1.);
 vec3 sky=mix(bg+ice*.65*exp(-limb*(50.+zoom*70.))*smoothstep(.008,.1,zoom),skyLight(d,sun),air);
 if(disc<=0.||B<=0.)return sky;
 float distance=C/(B+sqrt(disc));
 vec3 normal=normalize(vec3(0.,1.+zoom,0.)+d*distance);
 vec3 ocean=vec3(.016,.14,.26);
 if(h<160000.){
  float scale=1.+h*.018;
  ocean=waves(d,sun,h/scale,distance*radius/scale);
 }
 // These samples cannot contribute until the ocean-to-Earth blend begins.
 if(h<=2980.)return ocean;
 vec3 point=normal;
 point.yz=rot(1.23)*point.yz;
 point.xz=rot(-2.39+.22*spin)*point.xz;
 vec2 st=vec2(.5+atan(point.x,point.z)/6.2831853,.5-asin(point.y)/3.14159265);
 vec3 surface=texture(world,st).rgb;
 float detail=noise(st*3200.)*.47+noise(st*7700.)*.31;
 detail+=compact==1?.11:noise(st*15600.)*.22;
 surface*=.72+.56*detail;
 float clouds=.62*(detail-.5)+noise(st*92.)*.49+noise(st*224.)*.26;
 if(compact==1)clouds+=.125;
 else clouds+=noise(st*570.)*.17+noise(st*1390.)*.08;
 surface=mix(surface,vec3(.94),smoothstep(.54,.87,clouds)*.73);
 vec3 light=normalize(mix(sun,vec3(-.64,.42,-.76),spin));
 float key=dot(normal,light);
 float horizon=pow(1.-sat(dot(normal,-d)),3.);
 vec3 earth=vec3(.005,.015,.037)+(surface*vec3(.85,.96,1.)+vec3(.005,.04,.113))*pow(max(.0,key),.59)
 +ice*horizon*sat(.28+key);
 return mix(ocean,earth,smoothstep(8.,11.95,log(h)));
}
vec3 galaxy(vec2 p,float scale,float angle,float tilt){
 vec2 q=rot(angle)*p/scale;
 float depth=1.+q.y*.19;
 q.y/=tilt;
 vec2 st=.5+.5*q/max(.1,depth);
 float edge=1.-smoothstep(.72,.99,length(st*2.-1.));
 return edge*(texture(spiral,st).rgb+warm*exp(-length(q)*12.));
}
vec3 space(vec2 uv){
 vec3 col=vec3(.004,.012,.03)+texture(cloud,.5+uv*.21*rot(time*.023)).rgb*.46;
 for(int i=0;i<3;i++){
  vec2 p=uv*(75.+float(i)*42.)*(.8+time*.06)+float(i)*14.;
  float star=hash(floor(p));
  float r=length(fract(p)-.5);
  col+=ice*pow(star,105.)*(exp(-r*22.)+.13*exp(-r*5.));
 }
 if(time>6.48){
  float k=smoothstep(6.48,7.44,time);
  vec2 extent=res/min(res.x,res.y);
  float wide=smoothstep(.78,1.32,res.x/res.y);
  vec2 center=mix(vec2(.08,.31),vec2(.31,.22),wide)*extent;
  float radius=gal*max(extent.x,extent.y);
  vec2 p=uv-center*k;
  vec3 spiralLight=galaxy(p,radius,mix(-1.16,-.46,wide),.56);
  // Avoid a full-screen white flare while retaining the original final WebP composition.
  float glare=(1.-smoothstep(8.0,8.65,time))*smoothstep(6.48,6.95,time);
  float peak=max(spiralLight.r,max(spiralLight.g,spiralLight.b));
  spiralLight=mix(spiralLight,spiralLight/(1.+max(.0,peak-.38)*.7),glare);
  col+=k*spiralLight;
 }
 return col;
}
vec3 solar(vec2 uv,vec3 col){
 vec2 p=rot(.24)*uv+vec2(orbit*(1.-smoothstep(5.58,6.35,time)),0.);
 float radii[8]=float[8](.38,.69,1.,1.44,2.29,3.19,4.12,5.1);
 float sizes[8]=float[8](.021,.034,0.,.026,.097,.079,.053,.05);
 float angles[8]=float[8](1.6,3.54,0.,2.5,5.5,.41,4.5,2.86);
 for(int i=0;i<8;i++){
  float r=radii[i]*orbit;
  float dist=abs(length(p*vec2(1.,2.55))-r);
  col+=ice*.22*exp(-dist*900.);
  if(i==2)continue;
  float a=angles[i]+.13*(time-6.)/radii[i];
  vec2 center=vec2(cos(a),sin(a)*.392)*r;
  vec2 v=(p-center)/(orbit*sizes[i]);
  if(i==5)col+=warm*.72*exp(-abs(length(rot(.38)*v*vec2(1.,3.4))-1.82)*30.);
  if(length(v)<1.){
   vec3 norm=vec3(v,sqrt(1.-dot(v,v)));
   vec3 material=i>5?ice:warm;
   if(i==4)material*=.9+.1*sin(v.y*34.+noise(v*6.));
   col=material*(.09+.86*max(0.,dot(norm,normalize(vec3(-center,.13)))));
  }
 }
 float l=length(p)/orbit;
 return col+warm*(.36*exp(-l*4.)+.85*exp(-l*13.)+1.5*(1.-smoothstep(.095,.12,l)));
}
void main(){
 vec2 uv=(gl_FragCoord.xy-.5*res)/min(res.x,res.y);
 vec3 col=space(uv);
 if(time>5.53)col=mix(col,solar(uv,col),smoothstep(5.53,6.17,time)*(1.-smoothstep(7.,7.75,time)));
 if(time>3.32&&time<7.)col=planet(uv,col);
 if(time<3.86){
  float waterLight=smoothstep(2.42,3.28,time);
  float caustic=noise(vec2(uv.x*9.+time*.42,uv.y*.8+time*.2));
  vec3 deep=vec3(.008,.09,.16)+vec3(.14,.46,.58)*exp(min(.5,uv.y*2.-.72))*(.62+.54*caustic);
  float crest=1.65-3.3*smoothstep(3.32,3.86,time)+.062*noise(uv*8.+time);
  float mask=1.-smoothstep(crest-.22,crest+.16,uv.y);
  col=mix(col,deep,waterLight*mask)+ice*.24*exp(-abs(uv.y-crest)*12.);
 }
 col*=1.-.24*smoothstep(.22,1.18,length(uv));
 float centerShade=1.-smoothstep(.10,.39,length(uv*min(res.x,res.y)/res));
 color=vec4(mix(col,vec3(.008,.024,.059),dim*(.12+.68*centerShade)),1.);
}
