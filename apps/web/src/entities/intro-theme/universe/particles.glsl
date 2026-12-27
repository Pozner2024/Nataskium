layout(location=0) in vec4 center;
layout(location=1) in vec4 offset;
uniform float atom,nucleus;
out vec2 uv;
out vec3 info;
void main(){
 vec2 corners[6]=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1));
 uv=corners[gl_VertexID];
 vec3 p=center.xyz,q=offset.xyz;
 float kind=center.w;
 bool core=kind<2.;
 p.xz=rot(time*.23)*p.xz;
 q.xy=rot(time*.32)*q.xy;
 if(core)q.xz=rot(time*.56)*q.xz;
 vec3 v=(p+q)*(core?nucleus:atom);
 float depth=1.+v.z*.67;
 float r=offset.w*(core?nucleus:atom);
 float alpha=smoothstep(.0,.42,time)*(1.-smoothstep(3.17,3.6,time));
 if(kind==1.)alpha*=smoothstep(.002,.016,nucleus);
 if(kind>=2.)alpha*=1.-smoothstep(.22,.55,atom);
 if(kind==4.)alpha*=smoothstep(.01,.083,atom);
 if(kind==0.)r=min(.25,nucleus*1.65);
 if(kind==4.)r=min(r,.0022);
 info=vec3(kind,alpha,depth);
 vec2 pos=(v.xy+uv*r)/max(.04,depth);
 pos.y-=smoothstep(3.23,3.85,time)*.37;
 if(depth<.05||alpha<.001)pos=vec2(20.);
 gl_Position=vec4(pos*2.*min(res.x,res.y)/res,0.,1.);
}
