// The approved HyperFrames geometry-city composition.
export const CITY_VERTEX = `#version 300 es
    precision highp float;
    precision highp int;
    layout(location=0) in vec3 point;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec2 uv;
    layout(location=3) in vec4 info;
    layout(location=4) in vec4 body;
    uniform vec4 camera;
    uniform vec2 projectionScale;
    uniform vec4 turn;
    uniform vec2 pivot;
    uniform float shift, time;
    uniform int pass;
    out vec3 world, n;
    out vec2 st;
    out float depth;
    flat out vec4 meta, paint;
    flat out float lift, trace;

    float outlineStart(float order) {
      const float riseStart = 1.40;
      const float nearCount = 7.;
      return riseStart * order / (order + nearCount);
    }

    void main() {
      meta = info;
      paint = body;
      st = uv;
      n = normal;
      float delay = info.w;
      float start = outlineStart(info.y);
      const float minStroke = .08;
      float end = max(start + minStroke, outlineStart(info.y + 1.));
      trace = smoothstep(start, end, time);
      lift = smoothstep(1.40 + delay*.82, 2.45 + delay*.83, time);
      world = point;
      if (pass == 1) world.y *= lift;
      if (pass == -1) { gl_Position=vec4(uv,0.,1.); return; }
      if (pass == 3) {
        vec2 light = vec2(point.z+.32*point.x, point.y+1.04*point.x);
        gl_Position = vec4((light-vec2(-4.,-12.))/vec2(112.,36.)*2.-1., point.x/32., 1.);
        return;
      }
      vec3 p = world - vec3(0.,camera.x,camera.y);
      if (turn.w > 0. && pass >= 2 && body.x == pivot.x && body.y == pivot.y) {
        vec2 center = pivot + vec2(0.,turn.z);
        mat2 spin = mat2(turn.x,turn.y,-turn.y,turn.x);
        p.xz += spin*(world.xz-center)-(world.xz-center);
        n.xz = spin*n.xz;
      }
      depth = p.z*camera.z - p.y*camera.w;
      float up = p.y*camera.z + p.z*camera.w;
      const float focal = 1280.;
      gl_Position = vec4(projectionScale.x*focal*p.x/960., projectionScale.y*focal*up/540. - shift*depth,
        1.001*depth-.4, depth);
    }
`

export const CITY_FRAGMENT = `#version 300 es
    precision highp float;
    precision highp int;
    precision highp sampler2DShadow;
    in vec3 world, n;
    in vec2 st;
    in float depth;
    flat in vec4 meta, paint;
    flat in float lift, trace;
    uniform float time;
    uniform vec2 resolution;
    uniform vec4 camera;
    uniform vec4 turn;
    uniform vec2 pivot;
    uniform int pass;
    uniform bool weakGraphics;
    uniform sampler2DShadow shadowMap;
    uniform sampler2D contactMap;
    uniform highp sampler2D fibres;
    out vec4 color;

    const vec3 paper = vec3(.995,.956,.904);
    const vec3 mist = vec3(1.,.959,.913);

    float noise(vec2 p) {
      vec3 q = fract(vec3(p.xyx)*.1031);
      q += dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z)-.5;
    }
    float grain() {
      return .017*noise(gl_FragCoord.xy)+.011*noise(floor(gl_FragCoord.xy*.5));
    }
    float wave(vec3 p) {
      return time - 3.02 - 1.68*(1.-exp(-max(0.,p.z-6.)*.052)) - min(p.y,18.)*.018;
    }
    float shadow(vec3 p, sampler2DShadow map) {
      const vec2 span = vec2(112.,36.);
      vec2 uv = (vec2(p.z+.32*p.x,p.y+1.04*p.x)-vec2(-4.,-12.))/span;
      if (uv.x < 0. || uv.x > 1.) return .75;
      float sum = 0.;
      float r = .055+.009*max(0.,p.x+5.);
      if (pass == 0) r += .24*(1.-smoothstep(1.,6.,abs(p.x)));
      int samples = pass == 0 ? 24 : 12;
      if (weakGraphics) samples /= 2;
      for(int i=0;i<samples;i++){
        float a = float(i)*2.39996;
        vec2 offset = vec2(cos(a),sin(a))*r*sqrt((float(i)+.5)/float(samples));
        sum += texture(map,vec3(uv+offset/span, .5+(p.x-.085)/64.));
      }
      return sum/float(samples);
    }
    const float washStart = 5.5;
    const float washEnd = 8.;
    const float spreadTime = .86;

    // Logarithmic depth gives distant buildings a visible part of the wave.
    float arrival(float z) {
      float distance = clamp(log(max(z,8.25)/8.25)/log(68./8.25),0.,1.);
      return washStart + (washEnd-washStart-spreadTime)*(1.-distance);
    }

    vec4 fibre(vec2 p) {
      return texture(fibres,p/256.)-.5;
    }

    vec4 stains(vec2 p) {
      const mat2 turn = mat2(.8,.6,-.6,.8);
      vec4 field = vec4(0.);
      float weight = 1.;
      for (int i=0; i<6; i++) {
        field += weight*fibre(p);
        p = turn*p*2.18;
        weight *= .61;
      }
      return field;
    }

    vec3 pigment(int id, float cool) {
      if(id == 0) return mix(vec3(.973,.558,.575),vec3(.768,.551,.752),cool);
      if(id == 1) return mix(vec3(.65,.854,.70),vec3(.38,.697,.737),cool);
      if(id == 2) return mix(vec3(.873,.703,.835),vec3(.568,.564,.823),cool);
      if(id == 3) return mix(vec3(1.,.823,.637),vec3(.99,.616,.568),cool);
      if(id == 4) return mix(vec3(.872,.794,.882),vec3(.42,.709,.894),cool);
      if(id == 5) return mix(vec3(1.,.825,.797),vec3(.894,.646,.831),cool);
      if(id == 6) return mix(vec3(.39,.8,.78),vec3(.24,.63,.69),cool);
      if(id == 7) return mix(vec3(.62,.85,.77),vec3(.39,.72,.69),cool);
      if(id == 8) return mix(vec3(.52,.79,.87),vec3(.32,.68,.82),cool);
      if(id == 9) return mix(vec3(.99,.64,.48),vec3(.82,.43,.39),cool);
      if(id == 10) return mix(vec3(1.,.81,.58),vec3(.93,.59,.4),cool);
      if(id == 11) return mix(vec3(.93,.57,.53),vec3(.73,.41,.42),cool);
      if(id == 12) return mix(vec3(.78,.68,.88),vec3(.58,.47,.77),cool);
      if(id == 13) return mix(vec3(.65,.74,.92),vec3(.48,.57,.82),cool);
      if(id == 14) return mix(vec3(.69,.69,.83),vec3(.47,.52,.73),cool);
      if(id == 15) return mix(vec3(.98,.87,.54),vec3(.88,.7,.39),cool);
      if(id == 16) return mix(vec3(.86,.87,.63),vec3(.66,.73,.45),cool);
      return mix(vec3(.97,.89,.68),vec3(.88,.77,.52),cool);
    }

    vec3 watercolour(vec3 plaster, float side, float edge) {
      float progress = clamp((time-arrival(paint.y))/spreadTime,0.,1.);
      if (progress <= 0.) return plaster;
      // Project across the whole solid so a wash crosses corners and cylinder seams.
      vec3 local = vec3(world.x-paint.x,world.y,world.z-paint.y)/paint.z;
      float aspect = meta.z/paint.z;
      vec2 uv = vec2(local.x-.64*sign(paint.x)*local.z,local.y+.09*local.z);
      if (abs(n.y)>.999 && camera.x>1.45 && time>26.9) {
        uv = mix(uv,vec2(local.x,local.z+.37),smoothstep(1.45,3.,camera.x));
      }
      vec2 origin = vec2(meta.y*13.71,paint.x*4.53);
      vec2 paperUV = uv*2.35+origin;
      vec4 wet = stains(paperUV);
      vec4 detail = stains(paperUV*3.7+wet.xy*.64);
      vec4 tooth = fibre(paperUV*94.);
      vec2 q = vec2(uv.x,uv.y/aspect) + .17*wet.xy + .062*detail.xy;
      vec2 seed = fibre(origin).xy;
      vec2 first = vec2(seed.x*.65,.46+seed.y*.62);
      vec2 second = vec2(-sign(paint.x)*.55,1.-first.y);
      float reach = min(length(q-first),.22+.83*length(q-second));
      float boundary = clamp(reach*.89+.042*detail.w+.013*tooth.x,.025,.885);
      float front = progress-boundary;
      float coverage = smoothstep(-.016,.093,front);
      float pool = exp(-abs(front-.075)*34.);
      float cool = smoothstep(-.52,.57,.48-q.y+wet.b*.64+detail.a*.14+1.55*(.82-side));
      vec3 tint = pigment(int(paint.w),cool);
      // Overlapping washes leave a fine deposit of pigment at the drying edge.
      float stain = wet.w+detail.y*.32+tooth.g*.051;
      float border = max(.013,fwidth(stain));
      float layer = smoothstep(-border,border,stain-.06);
      float tide = exp(-abs(stain-.06)/border);
      float density = .48+.235*wet.w+.09*detail.y+.105*tooth.r;
      density += .11*layer+.14*tide+.19*pool;
      float white = smoothstep(.31,.6,wet.r+.19*detail.z);
      density = clamp(density,.18,.84)*(1.-.86*white);
      // Keep the plaster lighting, but lay transparent pigment over neutral paper.
      vec3 colour = mix(vec3(.999,.978,.945),tint,density);
      colour += (side-.91)*vec3(.76,.736,.631);
      colour -= .075*exp(-edge*.58);
      return mix(plaster,colour,coverage);
    }

    vec3 tintedShadows(vec3 lit, vec3 p, float sun) {
      float t = time-arrival(p.z);
      if (t <= 0.) return lit;
      vec4 wash = stains(p.xz*.87);
      float blend = smoothstep(.0,.82,t);
      vec3 shade = mix(vec3(.556,.631,.803),vec3(.76,.654,.81),.5+wash.x);
      vec3 tint = mix(shade,vec3(1.,.976,.957),sun);
      return mix(lit,tint,blend*(.67+.22*wash.y));
    }

    float grid(vec2 p) {
      vec2 d = abs(fract(p-.5)-.5)/max(fwidth(p),vec2(.0001));
      return 1.-smoothstep(.0,1.,min(d.x,d.y));
    }
    float strokeMark(float d) { return 1.-smoothstep(.2,1.35,d); }
    vec3 surface(vec3 p, float w) {
      vec2 page = gl_FragCoord.xy/resolution;
      float vignette = dot(page-.5,page-.5);
      float blueprint = smoothstep(0.,.24,time)*(1.-smoothstep(1.45,3.35,time));
      float shade = grid(p.xz)*.059 + grid(p.xz*.2)*.085;
      vec2 mark = vec2(abs(p.x)-3.4,mod(p.z+1.,2.)-1.);
      float ruler = strokeMark(abs(mark.x)/fwidth(p.x))*step(.35,fract(p.z*2.));
      float tick = strokeMark(abs(mark.y)/fwidth(p.z))*step(abs(mark.x),.19);
      shade += (.21*ruler+.42*tick)*smoothstep(0.,.9,time-.032*(p.z-9.));
      float fade = 1.-smoothstep(15.,56.,depth);
      float axis = 1.-smoothstep(0.,1.1,abs(p.x)/fwidth(p.x));
      vec3 base = paper - vignette*.094 - blueprint*fade*(shade+axis*.12);
      if (w < -.05) return base;
      float sun = mix(.75,shadow(p,shadowMap),.72*(1.-smoothstep(63.,99.,p.z)));
      vec2 foot = p.xz;
      if (turn.w > 0.) {
        vec2 center = pivot + vec2(0.,turn.z);
        vec2 delta = foot-center;
        float weight = 1.-smoothstep(1.42,1.9,length(delta)/turn.z);
        mat2 inverseSpin = mat2(turn.x,-turn.y,turn.y,turn.x);
        foot = mix(foot,center+inverseSpin*delta,weight);
      }
      float ao = texture(contactMap,vec2(foot.x/40.+.5,foot.y/128.)).r;
      ao *= 1.-smoothstep(110.,128.,p.z);
      vec3 lit = mix(vec3(.721,.668,.637),vec3(1.,.944,.887),sun);
      lit = tintedShadows(lit,p,sun);
      lit -= ao*vec3(.35,.34,.32);
      lit = mix(lit, mist, smoothstep(13.,83.,depth)*.91);
      return mix(base,lit,smoothstep(-.05,.23,w));
    }
    float stroke(float x, float width) {
      return 1.-smoothstep(width-.54,width+.54,x);
    }
    void main() {
      if (pass == 3) return;
      if (pass == 4) return;
      vec3 p = world;
      float w = wave(p);
      if (pass <= 0) {
        vec2 uv = gl_FragCoord.xy/resolution;
        float rays = .5+.5*cos((uv.x+uv.y*.97)*32.);
        float warm = exp(-2.2*length((uv-vec2(.5,.31))*vec2(1.,.71)));
        vec3 sky = mix(vec3(.845,.793,.755),mist,warm*1.44);
        sky += (.16-.09*pow(rays,3.))*smoothstep(.45,1.3,uv.y-uv.x);
        vec3 daylight = mix(vec3(.846,.919,.966),mist,clamp(warm*1.35,0.,1.));
        sky = mix(sky,daylight,smoothstep(washStart,washEnd,time)*.84);
        if(pass == -1) { color = vec4(sky+grain(),1.); return; }
        vec3 ground = surface(p,w);
        color = vec4(mix(ground,sky,smoothstep(100.,180.,depth))+grain(),1.);
        return;
      }
      if (pass == 2 && w < 0.) discard;
      bool cylinder = meta.x == 1.;
      bool pyramid = meta.x == 2.;
      bool cap = abs(n.y) > .999;
      vec2 f = max(fwidth(st),vec2(.00001));
      vec2 d = min(st,1.-st)/f;
      if(pyramid && !cap) {
        vec2 sides = vec2(st.x-.5*st.y,1.-st.x-.5*st.y);
        d.x = min(sides.x/max(fwidth(sides.x),1e-5),sides.y/max(fwidth(sides.y),1e-5));
        d.y = st.y/f.y;
      }
      float radius = length(st-.5);
      if(cylinder && cap) d = vec2((.5-radius)/max(fwidth(radius),1e-5));
      if(cylinder && !cap) d.x = 1e4;
      float edge = min(d.x,d.y);
      vec3 normal = normalize(n);
      float haze = 1.-exp(-max(depth-10.,0.)*.008);
      if (time>26.9) haze = mix(haze,smoothstep(29.,134.,depth),smoothstep(1.45,34.,camera.x));
      if (pass == 1) {
        if(trace <= 0.) discard;
        bool base = cap && n.y < 0.;
        if(!base && lift < .002) discard;
        if(!base && cap && pyramid) discard;
        bool rear = !gl_FrontFacing && !base;
        float width = mix(1.72,.75,smoothstep(11.,52.,depth));
        float line = stroke(edge,width);
        float dotSize = length(d);
        if(cylinder && cap) {
          float angle = atan(st.y-.5,st.x-.5);
          dotSize = length(vec2(d.x,sin(2.*angle)/max(fwidth(angle),.0001)*.5));
        }
        if(base) {
          float route = (atan(st.y-.5,st.x-.5)+3.141593)/6.283186;
          if(route > trace) discard;
          line = max(line,stroke(dotSize,3.2*width));
          if(!cylinder) line = max(line,stroke(abs(st.x-st.y)/fwidth(st.x-st.y),.55)*.32);
        }
        if(cylinder && !cap) {
          float contour = abs(dot(normal,normalize(vec3(p.x,0.,p.z-camera.y))));
          line = max(line,stroke(contour/max(fwidth(contour),.0001),width));
        }
        if(rear) line *= step(.38,fract((st.x+st.y)*12.));
        float opacity = mix(.94,.28,haze)*(rear?.45:1.);
        float body = base ? .035 : (rear ? .035 : .49)*lift;
        vec3 ink = vec3(.245,.211,.19);
        color = vec4(mix(paper,ink,line),max(line*opacity,body));
        return;
      }
      float key = dot(normal,normalize(vec3(-1.,1.04,.32)));
      float sunlight = key > .01 ? shadow(p,shadowMap) : 0.;
      float side = .772 - normal.x*.088 + normal.y*.102;
      side += .072*smoothstep(0.,meta.z,p.y) - .073*exp(-p.y*2.7);
      side += .048*max(key,0.)*sunlight;
      side += .038*normal.z*-1.*sin(p.x*.62 + p.z*.32) + .038*abs(normal.z);
      side += .02*abs(normal.z) - .029*normal.x;
      if (!cylinder) side -= .039*smoothstep(0.,1.,normal.z*-1.)*smoothstep(.4,1.,st.x);
      if (cylinder) side -= .071*smoothstep(.15,.83,st.y)*(1.-max(key,0.));
      float bevel = exp(-max(edge,0.)*1.15)*smoothstep(.0,.08,p.y);
      side += .035*bevel;
      side = min(side,.93);
      vec3 plaster = vec3(side+.038,side-.027,side-.086);
      plaster = watercolour(plaster,side,edge);
      plaster = mix(plaster,mist, haze*.87);
      color = vec4(plaster+grain(),smoothstep(0.,.20,w));
    }
`
