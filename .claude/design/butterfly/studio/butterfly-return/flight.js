// Frame the outer columns on square and tablet screens during the final approach.
// The activity projects the illustrations with the same camera as the book.
function activityCamera(t, width, height, playbackTime) {
  const pose = motion.pose(t, width, height, playbackTime)
  if (width < height) return pose
  const settle = motion.ramp(t, motion.sourceDuration - 2.15, motion.sourceDuration - .22)
  pose.lens += (Math.min(pose.lens, 1.21 * width / height) - pose.lens) * settle
  pose.eye[0] += (motion.spread.x - pose.eye[0]) * settle
  return pose
}

function createFlight(view, wings, garden, atlas, bindings, ambient, bookplate, bookMask=null) {
  const probe = document.createElement('canvas').getContext('webgl2')
  const info = probe?.getExtension('WEBGL_debug_renderer_info')
  const software = info && /swiftshader|llvmpipe|software/i.test(probe.getParameter(info.UNMASKED_RENDERER_WEBGL)) && !
    location.search.includes('detail')
  probe?.getExtension('WEBGL_lose_context')?.loseContext()
  const gl = view.getContext('webgl2', {
    antialias: !software,
    alpha: false
  })
  if (!gl) throw Error('WebGL 2 unavailable')
  const vertexSource = `
 layout(location=0) in vec3 position;
 layout(location=1) in vec3 paint;
 layout(location=2) in vec3 tex;
 uniform vec3 eye,right,up,forward;
 uniform vec3 bug,aim,across,normal;
 uniform vec4 flutter;
 uniform bool casting;
 uniform vec3 spread;
 uniform float spanScale,imprint;
 uniform vec2 lens;uniform bool baking;
 out vec3 p,color,uv;
 void main(){
 p=position;color=paint;uv=tex;
 if(baking){if(tex.z==4.||tex.z==19.){gl_Position=vec4(2.,2.,2.,1.);return;}gl_Position=vec4((p.z+.36*p.x-3.5)/8.,(p.y+.61*p.x-1.)/6.,p.x*.2,1.);return;}
 #ifdef CUTOUT
 if(tex.z==5.){
   // The hinge runs along the thorax. Only the membrane follows the wingbeat.
   float side=position.x, u=position.y, v=position.z;
   float hinge=paint.y;
   float phase=flutter.x-u*.72-v*.46;
   float flap=flutter.y*(.54+(.46+.244*flutter.z)*sin(phase)+.052*sin(2.*phase));
   float angle=flap+side*flutter.w+.074*u*flutter.z;
   float span=paint.x*max(0.,u-hinge);
   float arch=.0065*sqrt(max(0.,1.-pow(u/hinge,2.)))*smoothstep(.19,.35,v)*(1.-smoothstep(.65,.9,v));
   float feeler=.011*(1.-smoothstep(.0,.27,v))*(1.-paint.x);
   float lift=.141*span*(sin(angle)+.11*(1.-u)*flutter.y)+(arch+feeler)*flutter.y;
   p=bug+spanScale*(.045/.141)*(across*(side*.141*(u+span*(cos(angle)-1.)))+normal*lift+aim*((.5-v)*.171));
   if(imprint>0.){
     float f=clamp((p.x-spread.x)/spread.y,0.,1.);
     float paper=spread.z-.0155*exp(-f*36.)+.0045*exp(-f*12.);
     p.y=mix(p.y,paper+.00023,imprint);
   }
   if(casting){
     vec2 offset=p.xz-bug.xz+vec2(.65,-.27)*(p.y-bug.y);
     gl_Position=vec4(offset/.101,0.,1.);return;
   }
 }
 #endif
 vec3 v=p-eye;
 float z=dot(v,forward);
 gl_Position=vec4(dot(v,right)*lens.x,dot(v,up)*lens.y,z*1.0001-.008,z);
 }`
  const fragmentSource = `
 in vec3 p,color,uv;
 out vec4 pixel;
 uniform sampler2D wing,city,materials,pages,occlusion,bookplate,bookMask;
 uniform int bookAnimationMask;
 uniform highp sampler2DShadow shade;
 uniform float age,reveal;uniform bool baking;
 uniform vec3 eye,bug,forward,normal;
 uniform float focus;
 uniform bool casting,shadowed;
 uniform sampler2D wingCast;
 uniform float spanScale,imprint;
 uniform float tall;
 float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float noise(vec2 p){
 vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
 }
 float pageShadow(){
   if(!shadowed)return 1.;
   float h=bug.y-p.y;
   if(h<0.||h>.28)return 1.;
   vec2 delta=p.xz-bug.xz-vec2(.65,-.27)*h;
   vec2 q=.5+delta/.202;
   float mask=textureLod(wingCast,q,min(5.,.85+h*48.)).r;
   float density=(.28*mask+.132*exp(-dot(delta,delta)/(.0015+h*.035)))*exp(-h*12.);
   return 1.-density*smoothstep(-.49,.6,age)*(1.-imprint);
 }
 void main(){
 if(baking){pixel=vec4(1.);return;}
 if(casting){
   float mask=texture(wing,uv.xy).a;
   pixel=vec4(mask*(.58+.42*exp(-abs(p.y-bug.y)*15.)),0.,0.,1.);
   return;
 }
 vec3 n=normalize(cross(dFdx(p),dFdy(p)));
 vec3 v=normalize(eye-p);
 if(dot(v,n)<0.)n=-n;
 vec3 sun=normalize(vec3(-1.,.61,.36));
 int m=int(uv.z+.5);
 if(m==16||m==19){
   n=vec3(cos(uv.x*6.2831853)*cos(uv.y),sin(uv.y),sin(uv.x*6.2831853)*cos(uv.y));
   #ifdef CUTOUT
   if(m==19&&dot(v,n)<0.)discard;
   #endif
   if(dot(v,n)<0.)n=-n;
 }
 float diffuse=max(0.,dot(n,sun));
 vec3 c=color;
 float opacity=1.;
 if(m==7){
   vec3 fibre=texture(materials,.003+uv.xy*.492).rgb;
   vec3 micro=texture(materials,.004+abs(fract(uv.xy*1.65)*2.-1.)*.492).rgb;
   c=.61*fibre+.25*micro+.14*vec3(1.,.99,.96);
   c*=.989+.012*noise(uv.xy*6.)-.106*exp(-uv.x*52.)-.036*uv.x;
   c*=pageShadow();
 }else if(m==4){
 vec3 ray=normalize(p-vec3(-3.6,2.,5.));
 float angle=atan(-ray.z,-ray.x);
 float u=.5+.309*angle-.116*max(0.,angle-.61);
 vec2 gardenUv=vec2(u,mix(.51-.623*asin(ray.y),.5-.477*asin(ray.y),tall));
 c=texture(city,clamp(gardenUv,.001,.999)).rgb*vec3(1.09,1.065,1.01);
 #ifdef CUTOUT
 }else if(m==5){
 vec4 b=texture(wing,uv.xy);
 if(b.a<.035)discard;
 opacity=smoothstep(.04,.77,b.a);
 float rim=pow(1.-abs(dot(v,n)),2.);
 c=b.rgb*(.76+.39*abs(dot(n,sun)))+vec3(1.,.48,.16)*(.15*rim+.26*pow(max(0.,dot(reflect(-sun,n),v)),9.));
 c=mix(b.rgb,c,color.x);
 if(imprint>0.){
   vec2 paperPoint=(uv.xy-.5)*vec2(.755,.3537)+.5;
   vec3 cotton=texture(materials,.005+.49*paperPoint).rgb;
   float grain=noise(vec2(uv.x*208.+uv.y*600.,uv.y*113.));
   float pigment=noise(uv.xy*280.)*.14+.77+.17*grain;
   vec3 watercolour=mix(cotton*.77,vec3(1.,.94,.97)*b.rgb*pigment,.79)*cotton;
   watercolour+=vec3(.025,.018,.01)*grain;
   float pool=length(uv.xy-.5)+.028*noise(uv.xy*118.);
   float wash=smoothstep(pool,pool+.17,imprint*.98);
   c=mix(c,watercolour,wash);
   c+=vec3(.57,.332,.113)*exp(-abs(imprint*.98-pool)*27.)*sin(imprint*3.14159);
 }
 if(reveal<380.){
   vec2 point=vec2(abs(uv.x-.5)*600.,(uv.y-.5)*364.+24.);
   float angle=atan(point.y,point.x);
   float d=length(point*vec2(1.,.53));
   float vein=sin(angle*35.+point.x*.017)*min(7.,d*.045);
   float front=reveal-d+vein+4.*(noise(point*.09)-.5);
   opacity*=smoothstep(-10.,10.,front);
   c=mix(vec3(1.,.68,.17),c,smoothstep(0.,38.,front));
   c+=vec3(.39,.31,.16)*exp(-pow(abs(front-9.)*.118,2.));
 }
 #endif
 }else if(m==17){
   float bark=noise(vec2(uv.x*82.,uv.y*8.));
   float surface=noise(p.xz*230.+p.y*5.);
   c*=vec3(1.,.98,.93)*(.60+.22*bark+.15*surface+.38*diffuse+.12*n.y);
 }else if(m==31){
   float mid=abs(uv.x-.5);
   float venation=abs(fract(uv.y*8.-mid*1.6)-.5);
   float vein=exp(-mid*75.)+.46*exp(-venation*22.);
   float transmission=abs(dot(n,sun));
   float gradient=.72+.26*uv.y+.22*n.y+.37*transmission;
   c*=vec3(1.,1.,.89)*gradient;
   c+=vec3(.135,.119,.052)*vein;
   c+=vec3(.136,.102,.067)*pow(transmission,8.);
 }else if(m==32){
   float mid=abs(uv.x-.5);
   float veins=abs(fract(uv.y*6.-mid*1.3)-.5);
   float vein=exp(-mid*65.)+.32*exp(-veins*19.);
   float transmission=abs(dot(n,sun));
   c*=vec3(.95,1.,.89)*(.70+.23*uv.y+.16*n.y+.27*transmission);
   c+=vec3(.16,.18,.09)*vein;
   c+=vec3(.10,.09,.05)*pow(transmission,7.);
 }else if(m==18){
   float transmission=abs(dot(n,sun));
   float top=smoothstep(1.0,2.69,p.y);
   float outer=smoothstep(.15,.83,length(p.xz-vec2(2.19,7.68)));
   float base=p.x<0.?(.69+.19*n.y+.23*smoothstep(1.04,1.52,p.y)):(.48+.31*outer+.22*top+.13*n.y+.12*(2.3-p.x));
   c*=vec3(1.03,1.,.86)*(base+.45*transmission);
   c+=vec3(.17,.18,.11)*pow(transmission,6.);
 #ifdef CUTOUT
 }else if(m==19){
   vec3 reflection=reflect(-v,n);
   float rim=pow(1.-abs(dot(v,n)),2.);
   float white=smoothstep(.57,.74,-reflection.x)*smoothstep(.0,.09,abs(sin(6.*reflection.z)));
   white*=1.-smoothstep(.64,.87,abs(reflection.y-.27));
   float edge=exp(-abs(p.y-.983)*600.)+exp(-abs(p.y-.891)*290.)+exp(-abs(p.y-1.107)*570.);
   float water=1.-smoothstep(.98,.984,p.y);
   c=mix(vec3(.64,.72,.69),vec3(.58,.68,.59),water);
   c=mix(c,vec3(.20,.29,.26),rim);
   c+=vec3(.64,.65,.66)*(white+edge)+.24*max(0.,n.y);
   opacity=clamp(.115+.16*water+.51*rim+.58*white+.63*edge,.09,.96);
 }else if(m==33){
   vec2 f=uv.xy*2.-1.;
   float r=length(f*vec2(1.65,1.05));
   if(r>1.)discard;
   c*=.64+.32*sqrt(max(0.,1.-r*r))+.18*abs(dot(n,sun));
   c+=vec3(.12,.08,.14)*smoothstep(.15,.83,-f.x);
 }else if(m==20){
   vec2 f=uv.xy*2.-1.;
   float r=length(f);
   float a=atan(f.y,f.x);
   float lobe=cos(4.*a);
   vec2 petal=vec2(max(abs(f.x),abs(f.y)),min(abs(f.x),abs(f.y)));
   float oval=length(vec2((petal.x-.43)/.54,petal.y/.33));
   float petals=.86+.14*lobe;
   if(oval>1. && r>.22)discard;
   float fold=pow(max(0.,lobe),3.)*smoothstep(.10,.82,r);
   float edge=smoothstep(.68,.99,r/max(petals,.01));
   float vein=exp(-abs(sin(2.*a))*14.)*smoothstep(.18,.68,r);
   c*=vec3(1.025,.975,1.04)*(.56+.31*r+.20*abs(dot(n,sun))+.10*n.y+.14*fold+.13*edge);
   c+=vec3(.11,.07,.11)*vein;
   c=mix(vec3(.77,.53,.73)*(.78+.18*diffuse),c,smoothstep(.06,.32,r));
   c=mix(vec3(.94,.83,.56),c,smoothstep(.035,.105,r));
 #endif
 }else if(m==6){c=vec3(1.,.984,.86);}
 else{
 vec2 q=uv.xy;
 if(m==21){
   float row=floor(p.z/1.48+.5)+step(0.,p.x)*6.;
   float board=floor((p.z+.029)*5.8);
   float stain=hash(vec2(row,board));
   vec2 grain=vec2(p.x*.44+stain,p.z*.95+row*.36+stain*.84);
   vec2 tap=abs(fract(grain*.5)*2.-1.);
   vec3 timber=texture(materials,vec2(.504,.004)+.492*tap).rgb;
   c=mix(c,timber,.49)*(.955+.08*stain);
   float y=p.z>6.7?.8725:.795;
   float bevel=y-p.y;
   float plies=sin(bevel*1780.)*(1.-smoothstep(.001,.0035,fwidth(p.y)));
   float edge=.86+.048*plies+.095*exp(-abs(bevel-.009)*480.);
   c*=mix(edge,1.,smoothstep(.12,.9,n.y));
   c+=.055*exp(-abs(bevel-.002)*480.);
 }
 if(m==2){
   // Herringbone parquet. Use derivatives in continuous room space at seams.
   vec2 g=mat2(.707107,.707107,-.707107,.707107)*p.xz/.124;
   vec2 cells=floor(g);
   bool crosswise=mod(cells.x-cells.y,12.)>=6.;
   vec2 block=crosswise?g.yx:g;
   float row=floor(block.y);
   float along=block.x-row-(crosswise?1.:0.);
   vec2 local=vec2(mod(along,12.),fract(block.y));
   vec2 id=vec2(row,floor(along/12.)+(crosswise?31.:0.));
   float stain=hash(id);
   vec2 woodUV=vec2(.505,.007)+vec2(.16*stain,.36*hash(id+17.));
   vec2 tileScale=vec2(.052,.105);
   vec2 du=dFdx(g),dv=dFdy(g);
   vec3 timber=textureGrad(materials,woodUV+local*tileScale,
     tileScale*(crosswise?du.yx:du),tileScale*(crosswise?dv.yx:dv)).rgb;
   c=mix(vec3(.86,.66,.47),timber,.57)*(.916+.136*stain);
   vec2 nearEdge=min(local,vec2(6.,1.)-local);
   float dist=min(nearEdge.x,nearEdge.y);
   float blur=.008+.48*(length(du)+length(dv));
   c*=1.-.24*(1.-smoothstep(.0,blur,dist))*.026/max(.026,blur);
 }else if(m==1||m==23){
   if(m==23||abs(n.z)>.85&&p.y>.63&&p.y<1.01&&abs(n.x)<.45)q=q.yx;
   vec2 wood=abs(fract(q*vec2(.51,1.35)*.5)*2.-1.);
   vec3 timber=texture(materials,vec2(.504,.004)+wood*.492).rgb;
   c=mix(c,timber,.57);
 }
 if(m==8||m==9)c=texture(materials,uv.xy).rgb;
 if(m==27||m==30){
   vec3 cotton=texture(materials,vec2(.005)+uv.xy*.49).rgb;
   vec2 grid=q*vec2(21.,27.);
   vec2 period=max(vec2(.001),fwidth(grid));
   vec2 distanceToLine=abs(fract(grid)-.5);
   vec2 width=max(vec2(.067),period*.5);
   vec2 lines=(1.-smoothstep(width-.5*period,width+.5*period,distanceToLine))*.067/width;
   lines=mix(lines,vec2(.134),smoothstep(.47,1.,period));
   float ink=m==27?1.-(1.-lines.x)*(1.-lines.y):lines.y;
   c=mix(cotton,vec3(.39,.55,.69),.29*ink);
   c*=1.-.21*exp(-min(q.x,1.-q.x)*21.);
   c-=vec3(.02,.08,.08)*exp(-abs(q.x-.125)*240.);
 }
 if(m==28){
   float curve=1.-pow(abs(uv.x*2.-1.),3.);
   c*=.77+.22*curve;
   float fine=min(abs(q.y-.133),abs(q.y-.86));
   c=mix(c,vec3(.86,.694,.38),.36*(1.-smoothstep(.0,.012,fine)));
 }
 if(m==29){
   vec2 d=vec2(1.69-p.z,p.y-2.54)/.31;
   float r=length(d),theta=atan(d.x,d.y);
   float ticks=abs(sin(theta*6.));
   float marks=smoothstep(.71,.74,r)*(1.-smoothstep(.08,.14,ticks))*(1.-smoothstep(.9,.95,r));
   vec2 a=vec2(-.82,.572),b=vec2(.809,.588);
   float hour=length(d-a*clamp(dot(d,a),-.08,.49));
   float minute=length(d-b*clamp(dot(d,b),-.09,.7));
   float hands=min(hour,minute);
   float ink=max(marks,1.-smoothstep(.02,.04,hands));
   c=mix(c,vec3(.164,.189,.178),ink);
   c=mix(c,vec3(.68,.46,.24),1.-smoothstep(.05,.074,r));
   c*=1.-.2*pow(r,12.);
 }
 if(m==25){
   float row=p.y*2.9;
   float seam=abs(fract(row)-.5);
   float joint=abs(fract(p.z*.73+.47*floor(row+.5))-.5);
   float gap=min(seam,joint*4.);
   c*=.98+.032*noise(p.zy*19.)+.027*(noise(p.zy*265.)-.5)-.085*exp(-gap*68.);
   c*=1.-.132*exp(-abs(p.y-.7)*7.)-.13*exp(-abs(p.y-3.68)*11.);
 }
 if(m==26){
   // Preserve the textured ivory paper from the new illustration, with a physically shaded gutter.
   float leafU=clamp(abs(uv.x-.5)*2.,0.,1.);
   vec3 printColor=texture(bookplate,uv.xy).rgb;
   if(bookAnimationMask!=0){
     vec4 silhouette=texture(bookMask,uv.xy);
     int idx=int(round(silhouette.r*255./20.))-1;
     if(idx>=0 && idx<11 && (bookAnimationMask & (1<<idx))!=0) {
       vec3 blank=texture(bookplate,vec2(.80+.16*uv.x,.72+.24*uv.y)).rgb;
       printColor=mix(printColor,blank,silhouette.a);
     }
   }
   vec3 cotton=texture(materials,vec2(.005)+vec2(leafU,uv.y)*.49).rgb;
   // Reuse the original classroom cotton-fibre surface at its full texture contrast.
   vec3 paperGrain=clamp(cotton/vec3(.947,.898,.835),vec3(.81),vec3(1.16));
   c=printColor*mix(vec3(1.),paperGrain,.92)*(.997-.13*exp(-leafU*33.)-.035*pow(leafU,9.));
 }
 if(m==10){
 float cloth=noise(uv.xy*440.)-.5;
 c+=cloth*.091;
 }
 if(m==12){
   float leaves=noise(vec2(p.y*2270.,(p.x+p.z)*2.5))-.5;
   float sections=noise(vec2(p.y*380.,(p.x+p.z)*12.))-.5;
   c*=.98+.26*leaves+.065*sections;
 }
 if(m==13||m==24){
   vec3 printColor=texture(pages,q).rgb;
   c=m==13?mix(c,printColor,smoothstep(.35,.85,n.y)):printColor;
   if(m==13){
     float hinge=fract(q.x*3.)-.066;
     c*=1.-.21*exp(-abs(hinge)*126.)+.09*exp(-abs(hinge-.011)*138.);
   }else{
     float fold=abs(fract(q.x*3.)-.5);
     c*=1.-.13*smoothstep(.403,.52,fold);
   }
 }
 vec2 win=p.zy+(p.x+3.6)*sun.zy/(-sun.x);
 float gap=abs(mod(win.x+1.25,2.5)-1.25);
 float light=(1.-smoothstep(.88,1.03,gap))*smoothstep(.83,1.,win.y)*(1.-smoothstep(3.55,3.8,win.y));
 float canopy=noise(win*3.1)*.52+noise(win*8.)*.30+noise(win*18.)*.18;
 light*=.13+.87*smoothstep(.34,.59,canopy);
 vec2 anchor=vec2((p.z+.36*p.x-3.5)/16.,(p.y+.61*p.x-1.)/12.)+.5;
 float depth=p.x*.1+.4979;
 float shadow=0.;
 for(int i=0;i<4;i++){
   vec2 delta=vec2((i&1)==0?-.00048:.00048,i<2?-.00048:.00048);
   shadow+=.25*texture(shade,vec3(anchor+delta,depth));
 }
 light*=shadow;
 float window=1.-smoothstep(-3.68,3.98,p.x);
 if(p.x<-3.8){
   float outside=smoothstep(.26,.64,canopy);
   light=shadow*(.04+.34*outside);
   if(m==25){
     float joint=abs(mod(p.z+1.25,2.5)-1.25);
     float sill=exp(-abs(p.y-.7)*12.);
     float ridge=exp(-abs(joint-1.144)*26.)*smoothstep(.85,1.1,p.y);
     c*=.93-.21*sill-.14*ridge-.23*exp(-abs(p.y-3.654)*11.);
     c*=mix(.893,1.,smoothstep(.21,.76,canopy));
   }
 }
 vec2 mapUV=(p.xz+vec2(3.75,1.3))/vec2(7.5,10.);
 float ao=1.-.21*exp(-max(0.,p.y)*9.);
 if(m==2)ao=1.-.86*texture(occlusion,mapUV).r;
 if(m==21&&n.y>.9)ao=1.-.86*texture(occlusion,mapUV).g;
 if(p.z>8.34){
   ao*=1.-.51*texture(occlusion,vec2(mapUV.x,p.y*.1)).b;
   vec2 bb=abs(p.xy-vec2(0.,2.1))-vec2(1.953,.956);
   if(p.z>8.64)ao*=1.-.22*exp(-length(max(bb,0.))*15.);
   ao*=1.-.15*exp(-abs(p.y-1.024)*17.);
 }
 if(m!=2)ao*=1.-.13*exp(-max(0.,min(8.7-p.z,abs(p.x-3.6)))*5.);
 if(p.y<.747&&p.y>.52&&abs(p.x)<2.64&&abs(p.x)>.48&&p.z<6.3){
   float shaded=1.-smoothstep(.26,.39,abs(mod(p.z+.74,1.48)-.74));
   ao*=1.-shaded*.29*smoothstep(.46,.748,p.y);
 }
 if(p.x>2.986&&p.y<1.193){
   float recess=max(0.,p.x-3.056);
   float level=fract((p.y+.019)/.39);
   ao*=1.-.28*smoothstep(.0,.255,recess)-.22*smoothstep(.75,1.,level);
 }
 if(p.x>3.589){
   vec2 frame=abs(p.zy-vec2(5.52,2.43))-vec2(1.507,.96);
   float dial=length(p.zy-vec2(1.69,2.54))-.287;
   ao*=1.-.26*exp(-length(max(frame,0.))*8.)-.29*exp(-max(0.,dial)*11.);
   ao*=1.-.19*exp(-abs(p.y-1.164)*7.);
 }
 vec3 sky=vec3(.727,.712,.708)+.14*n.y-.10*n.x+vec3(.094,.108,.132)*window;
 vec3 bounce=vec3(.105,.066,.029)*max(0.,.67-n.y)*(1.-smoothstep(.0,1.33,p.y));
 c*=(sky+bounce)*ao*(.95+.05*shadow)+vec3(1.,.89,.74)*diffuse*light;
 float specular=max(0.,dot(reflect(-sun,n),v));
 if(m==1||m==2||m==21||m==23){
   float satin=.08*pow(specular,9.)*light+.032*window*pow(1.-abs(dot(v,n)),2.);
   c+=vec3(1.,.94,.83)*satin;
 }
 if(m==22)c+=vec3(1.,.975,.92)*(.22*pow(specular,30.)+.087*pow(1.-abs(dot(v,n)),3.));
 if(m==3){
   vec3 reflection=reflect(-v,n);
   vec2 reflected=p.zy+reflection.zy*(p.x+3.6)/max(.4,-reflection.x);
   float pane=smoothstep(.07,.22,abs(sin((reflected.x-.12)*2.8)))*smoothstep(.1,.33,abs(sin(reflected.y*3.4)));
   float tree=smoothstep(.31,.67,noise(reflected*2.7)*.7+noise(reflected*5.2)*.3);
   float shine=smoothstep(.14,.55,-reflection.x);
   c=mix(c,vec3(1.,.983,.941),.31+(.045+.26*tree)*pane*shine);
   c*=1.-.075*exp(-min(1.94-abs(p.x),.94-abs(p.y-2.1))*60.);
 }
 if(m==16){
   float fibre=noise(vec2(uv.x*113.,p.y*530.));
   float pore=noise(p.xz*580.+p.y*730.);
   float strata=noise(vec2(uv.x*10.,p.y*76.));
   c=color*(.70+.14*n.y-.215*n.x+.20*diffuse+.10*light);
   c*=.93+.055*fibre+.065*pore+.04*strata;
   c-=vec3(.15,.11,.08)*smoothstep(.88,.97,pore);
   c*=.70+.30*smoothstep(0.,.21,p.y);
   c*=1.-.12*exp(-abs(p.y-.507)*94.);
   c+=vec3(.13,.095,.063)*pow(max(0.,dot(reflect(-sun,n),v)),9.);
 }
 if(m==26||m==24)c=mix(c,color*.98,.032);
 if(m==14)c+=vec3(.4,.31,.14)*pow(1.-abs(dot(v,n)),1.2);

 if(m==26||m==24||m==21)c*=pageShadow();
 }
 float depth=length(p-eye);
 if(m!=4&&m!=7&&m!=5){
 c=mix(c,vec3(1.,.93,.84),min(.14,depth*.011));
 c=(c-.48)*1.075+.48;
 c+=vec3(.039,.032,.018)*(1.-smoothstep(-3.,3.,p.x));
 c-=vec3(.047,.036,.009)*smoothstep(1.,3.55,p.x);
 vec2 corner=min(abs(vec2(3.6-abs(p.x),8.7-p.z)),vec2(1.));
 if(p.y>1.1)c*=1.-.16*exp(-max(corner.x,corner.y)*3.);
 }
 vec2 screen=gl_FragCoord.xy;
 c+=(hash(screen)-.5)*.009;
 c+=vec3(1.,.83,.57)*.14*pow(max(0.,dot(-v,sun)),6.);
 if(m!=4&&m!=7&&m!=5){float peak=max(c.r,max(c.g,c.b));if(peak>.88)c*=(.88+.12*(1.-exp(-8.*(peak-.88))))/peak;}
 if(m!=5&&m!=19)opacity=clamp(abs(1.-focus/max(.001,dot(p-eye,forward))),0.,1.35)/1.35;
 pixel=vec4(c,opacity);
 }`
  // Keeping discard out of the solid pass lets the depth buffer reject hidden pixels early.
  function compile(defines) {
    const program = gl.createProgram()
    for (const [type, src] of [
        [gl.VERTEX_SHADER, vertexSource],
        [gl.FRAGMENT_SHADER, fragmentSource]
      ]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, '#version 300 es\n' + defines + '\nprecision highp float;\n' + src)
      gl.compileShader(shader)
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
    const uniforms = new Map()

    function loc(name) {
      if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(program, name))
      return uniforms.get(name)
    }
    gl.useProgram(program)
    for (const [i, name] of ['wing', 'city', 'shade', 'materials', 'pages', 'occlusion', 'wingCast', 'unused7', 'bookplate', 'bookMask'].entries()) {
      gl.uniform1i(loc(name), i)
    }
    return {
      program,
      loc
    }
  }
  const cutout = compile('#define CUTOUT')
  const solid = compile('')
  let loc = solid.loc
  const textures = [wings, garden, null, atlas, bindings, ambient, null, null, bookplate, bookMask]
  for (const [i, image] of textures.entries()) {
    if (!image) continue
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, i===9 ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    if(i===9)gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
    else gl.generateMipmap(gl.TEXTURE_2D)
  }
  if(!bookMask){
    gl.activeTexture(gl.TEXTURE9);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
  }
  const {
    vertices,
    groups
  } = buildClassroom()
  let verts = vertices

  function buffer() {
    const vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, verts instanceof Float32Array ? verts : new Float32Array(verts), gl.STATIC_DRAW)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12)
    }
    const count = verts.length / 9
    verts = []
    return {
      vao,
      count
    }
  }
  const roomBuffer = buffer()
  // This seam stays in the transparent gap between the antenna and forewing.
  // The original texture also skins the rounded abdomen, with no second body on top.
  const rows = 32
  for (const sign of [-1, 1]) {
    for (const wing of [0, 1]) {
      const columns = wing ? 24 : 7

      function vertex(i, j) {
        const v = j / rows
        const hinge = .065 - .018 * motion.ramp(v, .42, .67)
        const seam = hinge + max(0, .325 - v) * 1.02
        const u = wing ? mix(seam, 1, i / columns) : seam * i / columns
        verts.push(sign, u, v, wing, hinge, 0, .5 + sign * .5 * u, v, 5)
      }
      for (let i = 0; i < columns; i++)
        for (let j = 0; j < rows; j++) {
          vertex(i, j);
          vertex(i + 1, j);
          vertex(i + 1, j + 1)
          vertex(i, j);
          vertex(i + 1, j + 1);
          vertex(i, j + 1)
        }
    }
  }
  const insectBuffer = buffer()

  function draw({
    vao,
    count
  }) {
    gl.bindVertexArray(vao)
    gl.drawArrays(gl.TRIANGLES, 0, count)
  }

  function drawRoom(eye, forward, right, up, lensX, lensY) {
    const planes = [forward]
    for (const sign of [-1, 1]) {
      planes.push(forward.map((v, i) => v + sign * right[i] * lensX))
      planes.push(forward.map((v, i) => v + sign * up[i] * lensY))
    }
    gl.bindVertexArray(roomBuffer.vao)
    let transparent, flowers
    const opaque = []
    for (const group of groups) {
      const {
        lo,
        hi,
        kind
      } = group
      const visible = planes.every(plane => {
        let d = 0
        for (let i = 0; i < 3; i++) d += ((plane[i] > 0 ? hi : lo)[i] - eye[i]) * plane[i]
        return d >= -.015
      })
      if (!visible) continue
      if (kind === 'glass') {
        transparent = group;
        continue
      }
      if (kind === 'flowers') {
        flowers = group;
        continue
      }
      let distance = 0
      for (let i = 0; i < 3; i++) distance += (.5 * (lo[i] + hi[i]) - eye[i]) ** 2
      group.distance = kind === 'paper' ? -1 : distance
      opaque.push(group)
    }
    opaque.sort((a, b) => a.distance - b.distance)
    for (const {
        start,
        end
      }
      of opaque) gl.drawArrays(gl.TRIANGLES, start, end - start)
    return {
      flowers,
      transparent
    }
  }

  function drawPlants({
    flowers,
    transparent
  }) {
    if (flowers) gl.drawArrays(gl.TRIANGLES, flowers.start, flowers.end - flowers.start)
    if (transparent) {
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      gl.drawArrays(gl.TRIANGLES, transparent.start, transparent.end - transparent.start)
      gl.disable(gl.BLEND)
    }
  }
  const shadow = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadow)
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, 2048, 2048, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
  const depthMap = gl.getParameter(gl.TEXTURE_BINDING_2D)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthMap, 0)
  gl.bindTexture(gl.TEXTURE_2D, null)
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE)
  gl.viewport(0, 0, 2048, 2048)
  gl.enable(gl.DEPTH_TEST)
  gl.clear(gl.DEPTH_BUFFER_BIT)
  gl.uniform1i(loc('baking'), 1)
  draw(roomBuffer)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.bindTexture(gl.TEXTURE_2D, depthMap)
  gl.uniform1i(loc('baking'), 0)

  const contactSize = 256
  const contactBuffer = gl.createFramebuffer()
  const silhouette = gl.createTexture()
  gl.activeTexture(gl.TEXTURE6)
  gl.bindTexture(gl.TEXTURE_2D, silhouette)
  gl.texStorage2D(gl.TEXTURE_2D, 9, gl.R8, contactSize, contactSize)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.bindFramebuffer(gl.FRAMEBUFFER, contactBuffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, silhouette, 0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)

  function castWings() {
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, contactBuffer)
    gl.viewport(0, 0, contactSize, contactSize)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.disable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
    gl.blendEquation(gl.MAX)
    gl.uniform1i(loc('casting'), 1)
    draw(insectBuffer)
    gl.uniform1i(loc('casting'), 0)
    gl.blendEquation(gl.FUNC_ADD)
    gl.disable(gl.BLEND)
    gl.enable(gl.DEPTH_TEST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindTexture(gl.TEXTURE_2D, silhouette)
    gl.generateMipmap(gl.TEXTURE_2D)
  }
  const optics = software ? null : createLens(gl)
  const maxPixels = software ? 640 * 360 : 1280 * 720

  return function render(t, width, height, framing, reveal, playbackTime = t, animationMask = 0) {
    const limit = bookMask && playbackTime >= motion.duration ? 1440 * 900 : maxPixels
    const ratio = Math.min(1, Math.sqrt(limit / (width * height)))
    const w = Math.round(width * ratio),
      h = Math.round(height * ratio)
    if (view.width !== w || view.height !== h) {
      view.width = w;
      view.height = h
    }
    gl.viewport(0, 0, w, h)
    optics?.prepare(w, h)
    const {
      eye,
      right,
      up,
      forward,
      lens,
      bug,
      aim,
      across,
      normal,
      beat,
      amplitude,
      air,
      bank,
      scale = 1,
      print = 0
    } = (bookMask ? activityCamera : motion.pose)(t, width, height, playbackTime)
    if (framing) {
      const {
        scale,
        offsetX,
        offsetY
      } = framing
      const metersPerPixel = motion.halfSpan / (300 * scale)
      eye[0] = motion.startX - offsetX * metersPerPixel
      eye[1] = motion.pageY + height * lens * .5 * metersPerPixel
      eye[2] = offsetY * metersPerPixel
    }
    const focus = forward.reduce((d, v, k) => d + v * (bug[k] - eye[k]), 0)
    const aperture = optics ? motion.ramp(t, 4.52, 6.12) * (1 - motion.ramp(t, motion.sourceDuration - 3.1, motion.sourceDuration -
      1.6)) : 0

    function use(pass) {
      gl.useProgram(pass.program)
      loc = pass.loc
      for (const [key, value] of Object.entries({
          eye,
          right,
          up,
          forward,
          bug,
          aim,
          across,
          normal
        })) {
        gl.uniform3fv(loc(key), value)
      }
      gl.uniform1f(loc('focus'), focus)
      gl.uniform1f(loc('tall'), width < height ? 1 : 0)
      gl.uniform1f(loc('age'), t - motion.flight)
      gl.uniform1f(loc('reveal'), reveal)
      gl.uniform1f(loc('spanScale'), scale)
      gl.uniform1f(loc('imprint'), print)
      gl.uniform1i(loc('bookAnimationMask'), animationMask)
      if (motion.spread) gl.uniform3f(loc('spread'), motion.spread.x, motion.spread.leaf, motion.spread.top)
      gl.uniform4f(loc('flutter'), beat, amplitude, air, bank)
      gl.uniform2f(loc('lens'), lens * height / width, lens)
    }
    const shadowed = bug[1] < 1.105 && t > motion.flight - .47 && print < 1
    if (shadowed) {
      use(cutout)
      castWings()
      gl.viewport(0, 0, w, h)
    }
    if (aperture > 0) optics.begin(w, h)
    gl.clearColor(.92, .93, .94, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    use(solid)
    gl.uniform1i(loc('shadowed'), shadowed ? 1 : 0)
    const plants = drawRoom(eye, forward, right, up, lens * height / width, lens)
    use(cutout)
    drawPlants(plants)
    if (reveal > 0 && !(animationMask & (1<<11))) {
      gl.enable(gl.BLEND)
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA)
      draw(insectBuffer)
      gl.disable(gl.BLEND)
    }
    if (aperture > 0) optics.finish(aperture)
  }
}
