// Dice appearance from the approved Probability Theory HyperFrames prototype.
// У каждого слоя своя маленькая программа (PASS): 0 — стол, 1 — тени, 2 — кубики, 3 — отражения.
// Одну общую некоторые телефоны не собирают

export const DICE_VERTEX = `#version 300 es
    precision highp float;
    uniform vec2 resolution;
    uniform float zoom;
    uniform float lift;
    uniform vec3 die;
    const int pass = PASS;
    const bool dark = DARK_THEME == 1;
    void main() {
      vec2 uv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
      vec2 xy = pass == 0 ? uv * resolution :
        die.xy + (uv * vec2(2.4, 2.3) - vec2(1.2, 0.56)) * die.z;
      // Give the light-theme penumbra room to taper out before the draw bounds.
      if (pass == 1 && !dark) xy = die.xy + (uv * vec2(4.3,3.55) - vec2(2.15,1.10)) * die.z;
      if (pass == 3) xy = die.xy + (uv * vec2(2.48,2.4) - vec2(1.24,.12)) * die.z;
      if (pass == 1 && lift > 0.) {
        xy += (uv-.5)*die.z*min(2.2*lift,1.8);
      }
      gl_Position = vec4((2. * xy / resolution - 1.) * vec2(1., -1.) * zoom, 0., 1.);
    }
`

export const DICE_FRAGMENT = `#version 300 es
    precision highp float;
    uniform vec2 resolution;
    uniform vec2 pixelsPerUnit;
    uniform float zoom;
    uniform vec3 die;
    uniform bool central;
    const bool dark = DARK_THEME == 1;
    uniform bool flipping;
    uniform float lean;
    uniform vec2 anchor;
    uniform float lift;
    const int pass = PASS;
    uniform mat3 rotation;
#ifdef STONE_ATLAS
    uniform sampler2D stoneAtlas;
    uniform bool stoneReady;
#endif
    out vec4 color;

    const float lens = 8050.;
    const float tilt = .575;
    const float horizontal = .8181534;
    const float diagonal = .70710678;
    const vec3 right = vec3(diagonal, 0., -diagonal);
    const vec3 down = vec3(tilt*diagonal, -horizontal, tilt*diagonal);
    const vec3 eye = vec3(horizontal*diagonal, tilt, horizontal*diagonal);
    const float bevel = .14;
    const float core = .5 - bevel;
    const float spacing = .229;
    const float dotRadius = .102;

#if PASS != 1
    float grain(vec2 xy) {
      vec3 p = fract(vec3(xy.xyx) * .1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z) - .5;
    }

#endif
#if PASS == 0
    // Smoothed value noise gives the stone shallow mineral variation, not pixel speckle.
    float stoneNoise(vec2 p) {
      vec2 cell = floor(p);
      vec2 f = fract(p);
      f = f*f*(3.-2.*f);
      return mix(mix(grain(cell),grain(cell+vec2(1.,0.)),f.x),
                 mix(grain(cell+vec2(0.,1.)),grain(cell+vec2(1.)),f.x),f.y);
    }

#endif
    float gaussian(float a) { return exp(-a*a); }
#if PASS == 1
    float squareDistance(vec2 p, float r) {
      vec2 q = abs(p) - (.5 - r);
      return length(max(q,0.)) + min(max(q.x,q.y),0.) - r;
    }
    float shadow(vec2 p) {
      float d = squareDistance(p, .13);
      float soft = squareDistance(p - vec2(.015, .048), .18);
      float contact = max(0., d + .085);
      float grounded = ((central != dark) ? .51 : .64) * gaussian(contact/.035) + .15 * exp(-contact*12.)
        + .084 * gaussian(max(soft,.0)/.31);
      if (lift <= 0.) return grounded;
      float gap = lift;
      if (lean != 0.) {
        float fromEdge = core + (lean > 0. ? p.x : p.y);
        gap = max(0.,fromEdge)*abs(tan(lean));
      }
      float blur = .31+.22*gap;
      float broad = .21*gaussian(max(0.,soft+.08)/blur)/(1.+gap*1.85);
      return mix(grounded,broad,1.-exp(-gap*22.)) * (1.-smoothstep(1.3,2.15,gap));
    }
    // Floor projection under one upper-left soft light in every light-theme shot.
    const vec2 lightTravel = vec2(.29,.12);
    float footprintDistance(vec2 p, vec2 skew) {
      vec2 a = rotation[0].xz + skew*rotation[0].y;
      vec2 b = rotation[1].xz + skew*rotation[1].y;
      vec2 c = rotation[2].xz + skew*rotation[2].y;
      vec2 axes[3] = vec2[3](a,b,c);
      float distance = -2.;
      for (int i=0; i<3; ++i) {
        float len = length(axes[i]);
        if (len < .001) continue;
        vec2 n = vec2(-axes[i].y,axes[i].x)/len;
        float projection = dot(n,skew);
        float extent = core*(abs(dot(a,n))+abs(dot(b,n))+abs(dot(c,n)))
          + bevel*sqrt(1.+projection*projection);
        distance = max(distance,abs(dot(p,n))-extent);
      }
      return distance;
    }
    float lightShadow(vec2 p) {
      vec3 up = vec3(rotation[0].y,rotation[1].y,rotation[2].y);
      float extent = core*dot(abs(up),vec3(1.))+bevel;
      float elevation = max(0.,.5+lift);
      float gap = max(0.,elevation-extent);
      // A face on the table has a contact patch; a leaning die touches along an edge.
      vec3 lowPoint = rotation * (-core * (2.*smoothstep(-.16,.16,up)-1.));
      float flatness = max(max(abs(up.x),abs(up.y)),abs(up.z));
      float faceContact = gaussian(max(0.,footprintDistance(p,vec2(0.))+.13)/.105);
      float edgeContact = gaussian(length(p-lowPoint.xz)/.32);
      float contact = mix(edgeContact,faceContact,smoothstep(.86,.99,flatness));
      float nearShade = (central ? .52 : .57)*contact*exp(-gap*9.);
      vec2 castPoint = p-lightTravel*elevation;
      float blur = .22 + .38*gap;
      float spread = .255*gaussian(max(0.,footprintDistance(castPoint,lightTravel)+.10)/blur)/(1.+1.7*gap);
      float taper = 1.-smoothstep(1.07,1.58,length(castPoint));
      return (nearShade+spread)*taper*(1.-smoothstep(1.45,2.15,gap));
    }
#endif
#if PASS >= 2
    // Local coordinates of the nearest marking on each of the six faces.
    vec2 nearestPip(vec2 p, int count) {
      vec2 corner = p - spacing * sign(p);
      if (count == 1) return p;
      if (count == 4) return corner;
      if (count == 6) return vec2(corner.x, abs(p.y)<abs(corner.y) ? p.y:corner.y);
      vec2 axis = count == 3 ? vec2(1.,-1.) : vec2(1.);
      vec2 pair = p - spacing * axis * (dot(p,axis)<0. ? -1. : 1.);
      if (count == 2) return pair;
      vec2 candidate = count == 3 ? pair : corner;
      return dot(p,p) < dot(candidate,candidate) ? p : candidate;
    }
    // The centre die has a different face orientation in both palettes.
    vec3 surface(vec3 p, vec3 n, vec3 ray, float noise) {
      bool ivory = central != dark;
      vec3 N = rotation * n;
      vec3 marked = p;
      if (flipping) {
        float offset = central ? .021 : .018;
        marked -= transpose(rotation)*vec3(0.,offset*(1.-abs(N.y)),0.);
      }
      vec3 local = central ? vec3(marked.y,-marked.x,marked.z) : marked;
      vec3 normal = central ? vec3(n.y,-n.x,n.z) : n;
      vec3 a = abs(normal);
      bool top = a.y >= max(a.x,a.z);
      bool side = a.x > a.z;
      int count = top ? (normal.y>0. ? 4:3) : side ? (normal.x>0. ? 5:2) : (normal.z>0. ? 1:6);
      vec2 face = top ? local.xz : side ? local.zy : local.xy;
      if (!flipping && abs(n.y)<.5) {
        if (top) face.x -= .021;
        else face.y -= .018;
      }
      vec2 uv = nearestPip(face, count);
      float r = length(uv) / dotRadius;
      float rimEnd = 1.10;
      vec2 rimEdge = vec2(.97,1.025);
#ifdef SHADE_ONCE
      // Цвет берётся одним лучом, поэтому край точки сглаживается на ширину пикселя, а в отражении — на ширину размытия
      float pixel = pass == 3 ? (dark ? 6. : 3.) : .6/(zoom*min(pixelsPerUnit.x,pixelsPerUnit.y));
      float soft = clamp(pixel/(dotRadius*die.z),.0275,.45);
      rimEdge = vec2(1.-soft,1.+soft);
      rimEnd = max(rimEnd,rimEdge.y);
#endif
      // Texture lives in the die's object coordinates so it does not crawl during the flip.
      vec2 materialUV = vec2(p.x+.68*p.z,p.y+.42*p.z);
      float texDetail = smoothstep(45.,115.,die.z*zoom*min(pixelsPerUnit.x,pixelsPerUnit.y));
      float surfaceNoise = grain(floor(materialUV*75.)) * texDetail + grain(floor(materialUV*30.));
      float flow = sin(materialUV.y*24.+materialUV.x*9.+2.1*sin(materialUV.x*8.2));
      float ivoryGrain = flow*.5 + sin(materialUV.y*51.+materialUV.x*17.+3.1*flow)*texDetail*.5;
      if (flipping) p = rotation * p;
      float air = clamp(p.y+.5,0.,1.);
      vec3 reflected = reflect(rotation*ray,N);
      float left = clamp(dot(N, -right)*1.414,0.,1.);
      float y = dot(p,right);
      vec3 bevelNormal = abs(flipping ? n : N);
      float edge = 1.-max(max(bevelNormal.x,bevelNormal.y),bevelNormal.z);
      float window = smoothstep(.59,1.,die.y/resolution.y);
      float sideWindow = smoothstep(.2,.52,abs(die.x/resolution.x-.5));
      float overhead = gaussian((p.x+p.z+.15)/.41);
      float variation = grain(anchor);
      float fresnel = pow(1.-clamp(-dot(N,ray),0.,1.),3.);
      float facing = smoothstep(.01,.11,N.x+N.z);
      float sideWeight = smoothstep(-.15,.12,N.x-N.z);
      float span = 1.-smoothstep(.42,.63,abs(y));
      float ribbon = length(N.xz) - .045*y + .05*variation + .07*abs(y);
      float strip = (1.-smoothstep(.08,.26,abs(ribbon-.29))) * facing
        * mix(.22+.35*window+.46*sideWindow,1.-.45*sideWindow,sideWeight) * span * step(.1,N.y);
      float rim = gaussian((ribbon-.55)/.105) * facing * sideWeight * span * step(.1,N.y);
      // Broad studio reflection across the plane and a soft, continuous highlight on the bevel.
      float softbox = gaussian((reflected.y-.62)/.25) * gaussian(dot(reflected,right)/.82);
      softbox *= .43 + .57*gaussian((y+.12)/.40);
      float front = gaussian(dot(N,right)*6.) * smoothstep(.04,.44,air) * (1.-smoothstep(.05,.4,N.y));
      float sideLight = gaussian((reflected.z-.935)/.12) * (1.-smoothstep(.0,.6,N.y));
      float ambient = smoothstep(-.5,-.05,p.y);
      vec3 base;
      if (ivory) {
        float v = mix(181.-6.*left+10.*air+14.*y,232.,smoothstep(.38,1.,N.y));
        v -= 5.*(1.-ambient) + 5.*front;
        v += 6.3*ivoryGrain + 5.0*surfaceNoise;
        base = vec3(v+4.,v+.5,v-11.5) + 10.*fresnel + 8.*strip + 5.*softbox;
        if (dark) {
          // Satin porcelain in a dark studio: clean directional modelling, not cloudy inclusions.
          float key = max(0.,dot(N,vec3(-.14,.86,.49)));
          float satin = 168. + 79.*key + 9.*air - 6.*(1.-ambient);
          satin += 1.1*surfaceNoise + .65*ivoryGrain;
#ifdef STONE_ATLAS
          // The marble map is tied to the local die so the veins turn with it.
          if (stoneReady && pass == 2) {
            vec2 tile = materialUV*.82+vec2(.5+variation*.35,.5-variation*.2);
            float marble = textureLod(stoneAtlas,tile,max(0.,log2(256./max(1.,die.z*zoom*min(pixelsPerUnit.x,pixelsPerUnit.y))))).g-.5;
            satin += 42.*marble;
          }
#endif
          float porcelainFresnel = pow(1.-clamp(-dot(N,rotation*ray),0.,1.),3.);
          base = vec3(satin+1.6,satin,satin-5.) + 9.*porcelainFresnel + 10.*strip + 11.*softbox;
        }
      } else {
        float tabletop = 18.+4.*y+window*(5.+26.*overhead)+sideWindow*4.;
        float v = mix(17.+9.*left+10.*air+sideWindow*6.,tabletop,max(N.y,0.));
        v -= 10.*front + 6.*(1.-ambient);
        float gloss = flipping && lift>.01 ? .42+.58*smoothstep(.0,.015,edge) : 1.;
        // Polished volcanic glass: a single soft reflection over the flat face and bevel.
        float polish = smoothstep(.45,.90,softbox);
        v += (92.*strip + 18.*rim)*gloss + 26.*fresnel + 23.*sideLight + 48.*softbox + 45.*polish;
        v += 8.*gaussian((N.y+.18)/.12) * facing + 4.*smoothstep(.4,.68,abs(y));
        v += 2.*variation + 2.4*surfaceNoise + 1.9*flow;
        base = vec3(v-.5,v,v+2.7*max(0.,N.y));
      }
      if (r < rimEnd) {
        // Concave spherical cap cut into the planar face.
        vec2 disk = uv / dotRadius;
        vec3 tangent = top ? vec3(disk.x,0.,disk.y) :
                       side ? vec3(0.,disk.y,disk.x) : vec3(disk,0.);
        if (central) tangent = vec3(-tangent.y,tangent.x,tangent.z);
        const float radius = 1.98;
        float cap = sqrt(radius*radius-1.);
        vec3 start = tangent - n*cap;
        float projection = dot(start,ray);
        float path = sqrt(max(0.,projection*projection+1.-r*r))-projection;
        vec3 inner = normalize(-start-ray*path);
        vec3 bounce = reflect(ray, rotation*inner);
        float sky = smoothstep(-.55,.38,bounce.y);
        float lip = gaussian((r-.955)/.046);
        float occlusion = smoothstep(.70,1.,r);
        if (flipping) tangent = rotation*tangent;
        float vertical = dot(tangent,down);
        float across = dot(tangent,right);
        float glint = gaussian((bounce.y-.86)/.09) * (1.-smoothstep(.24,.34,abs(dot(bounce,right))));
        glint += gaussian((bounce.y-.49)/.125) * gaussian(dot(bounce,right)/.18);
        float sideGlint = gaussian((vertical-.3)/.19)*gaussian((across+.12)/.12);
        float diffuse = smoothstep(-.4,.51,vertical-.11*disk.x);
        float indent = gaussian((r-.7)/.2);
        float panel = gaussian((vertical-.08)/.19) * gaussian(across/.24);
        float val = ivory ? 7.+sky*19.+glint*40.+sideGlint*53.*(1.-abs(flipping ? N.y : n.y))+panel*29.-occlusion*10.+lip*6. :
          mix(146.+diffuse*62.-left*9.+indent*12.,200.+diffuse*40.+12.*indent,max(N.y,0.))
          + lip*24. - occlusion*30. + (glint+sideGlint)*10.;
        val += surfaceNoise * (ivory ? 5.:3.) + noise;
        vec3 pigment = vec3(val+1.,val,val-3.5);
        base *= .50 + .50*smoothstep(1.,1.10,r);
        float inset = smoothstep(rimEdge.x,rimEdge.y,r);
        base = mix(pigment,base,inset);
      }
      return (base + noise*1.1)/255.;
    }

    float paper(vec2 xy) { return grain(xy) + .5*grain(floor(xy/3.)); }
#endif

#if PASS < 2
    vec4 sampleScene(vec2 xy) {
#if PASS == 0
        float light = 3.*cos(xy.y*.003)-2.*cos(xy.x*.007);
        float mineral = stoneNoise(xy*vec2(.075,.17));
        float fine = stoneNoise(xy*.34);
        float speck = grain(floor(xy*.68));
        if (dark) {
          vec2 at = xy/resolution;
          float pool = gaussian(length((at-vec2(.50,.45))*vec2(1.6,1.))/.49);
          vec2 sheen = (at-vec2(.52,.68))/vec2(.43,.16);
          float specular = 6.5*exp(-dot(sheen,sheen));
#ifdef STONE_ATLAS
          if (stoneReady) {
            // One mipmapped sample per floor pixel; no procedural mineral cloud.
            float slate = texture(stoneAtlas,xy*vec2(.0013,.00175)).r-.5;
            return vec4((vec3(11.,12.,13.) + 26.*pool + specular*vec3(.95,1.,1.04)
              + 27.*slate + .25*light)/255.,1.);
          }
#endif
          // Polished anthracite: clean, neutral illumination over a barely visible fine mineral grain.
          float strata = stoneNoise(xy*vec2(.045,.26));
          float flecks = smoothstep(.26,.49,speck) - smoothstep(.26,.49,-speck);
          return vec4((vec3(9.,10.,11.) + 25.*pool + specular*vec3(.95,1.,1.04)
            + .32*light + 1.6*mineral + 3.2*strata + 3.6*fine + 1.8*flecks)/255.,1.);
        }
        // Limestone has fine pinholes in compact grain, rather than a cloudy pattern.
        float pores = -10.*smoothstep(.24,.48,-fine) - 6.*smoothstep(.36,.49,-speck);
        return vec4((vec3(235.,231.,224.) + light + 4.*mineral + 10.*fine + pores + 4.*speck)/255.,1.);
#else
      vec2 offset = (xy-die.xy)/die.z;
      vec2 slope = (xy-resolution*.5)/lens;
      vec3 point = right*offset.x + down*offset.y + vec3(0.,.5,0.);
      vec3 dir = normalize(right*slope.x + down*slope.y - eye);
      vec3 floorPoint = point + dir*((-.5-point.y)/dir.y);
      return vec4(0.,0.,0.,dark ? shadow(floorPoint.xz) : lightShadow(floorPoint.xz));
#endif
    }
#else
    // Точка кубика, в которую попал луч: p — место, v — направление наружу
    struct Hit { vec3 p; vec3 v; vec3 ray; float slant; float across; };
    const float floorGap = .48;

    bool trace(vec2 xy, out Hit hit) {
      hit = Hit(vec3(0.),vec3(0.),vec3(0.),0.,0.);
      vec2 offset = (xy-die.xy)/die.z;
      vec2 slope = (xy-resolution*.5)/lens;
      vec3 point = right*offset.x + down*offset.y + vec3(0.,.5,0.);
      vec3 dir = normalize(right*slope.x + down*slope.y - eye);
      float floorY = -.5-lift;
      if (pass == 3) {
        if (abs(offset.x)>1.05 || offset.y<-.1 || offset.y>2.23 || lift>floorGap) return false;
        // Mirror the ray across the tabletop, keeping the existing cube geometry.
        point.y = 2.*floorY-point.y;
        dir.y = -dir.y;
      } else if (abs(offset.x)>.95 || offset.y<-.53 || offset.y>1.39) return false;
      vec3 ray = transpose(rotation)*dir;
      vec3 p = transpose(rotation)*point;
      // Bound the ray by the unrounded cube before tracing the fillets.
      vec3 safeRay = mix(ray,vec3(.000001),lessThan(abs(ray),vec3(.000001)));
      vec3 t0 = (-.5-p)/safeRay;
      vec3 t1 = (.5-p)/safeRay;
      vec3 enter = min(t0,t1);
      vec3 leave = max(t0,t1);
      float near = max(max(enter.x,enter.y),enter.z);
      float far = min(min(leave.x,leave.y),leave.z);
      if (near>far) return false;
      p += near*ray;
      vec3 v = vec3(0.);
      float distanceToShell = 1.;
      for(int i=0;i<34;i++) {
        v = p - clamp(p, -core, core);
        distanceToShell = length(v) - bevel;
        if(distanceToShell < .00001) break;
        if(distanceToShell>.16) return false;
        p += ray * distanceToShell;
      }
      if(distanceToShell>.00028) return false;
      if (pass == 3 && (rotation*p).y < floorY) return false;
      hit = Hit(p,v,ray,dir.y,offset.x);
      return true;
    }

    vec4 shade(Hit hit, float noise) {
      vec3 tone = surface(hit.p,normalize(hit.v),hit.ray,noise);
      if (pass == 2) return vec4(tone,1.);
      float depth = (rotation*hit.p).y+.5+lift;
      // Gloss is strongest near contact and quickly dissolves into the floor.
      float fresnel = 1.-abs(hit.slant);
      float opacity = (.21 + .15*fresnel)*(1.-smoothstep(.10,.77,depth))
        * (1.-smoothstep(.10,floorGap,lift))
        * (1.-smoothstep(.91,1.05,abs(hit.across)));
      vec3 reflectedTone = tone*vec3(.64,.68,.75);
      if (dark) {
        // This additional softness only applies to the dark theme's reflection pass.
        float grey = dot(reflectedTone,vec3(.2126,.7152,.0722));
        float colour = central != dark ? .51+.18*grey : .54*grey;
        reflectedTone = mix(reflectedTone,vec3(colour),.58);
        opacity *= 1.22;
      }
      return vec4(reflectedTone*opacity,opacity);
    }
#endif

    void main() {
      vec2 pixel = gl_FragCoord.xy / pixelsPerUnit;
      vec2 xy = vec2(pixel.x,resolution.y-pixel.y);
      if (zoom!=1.) xy = (xy-resolution*.5)/zoom + resolution*.5;
#if PASS < 2
      color = sampleScene(xy);
#else
      // Четыре луча на точку: каждый следующий — поворот предыдущего на четверть круга
      vec2 offset = pass == 2 ? vec2(-.375,-.125) : dark ? vec2(-5.4,-3.0) : vec2(-2.8,-1.3);
      vec2 unit = pass == 2 ? 1./pixelsPerUnit : vec2(1.);
      vec4 sum = vec4(0.);
      Hit hit;
#ifdef SHADE_ONCE
      // Телефону: края из четырёх лучей, а цвет считается один раз, в середине попаданий
      Hit middle = Hit(vec3(0.),vec3(0.),vec3(0.),0.,0.);
      float hits = 0.;
      for (int i=0; i<4; i++) {
        if (trace(xy+offset*unit,hit)) {
          middle.p += hit.p; middle.v += hit.v; middle.ray += hit.ray;
          middle.slant += hit.slant; middle.across += hit.across;
          hits += 1.;
        }
        offset = vec2(-offset.y,offset.x);
      }
      if (hits == 0.) discard;
      middle = Hit(middle.p/hits,middle.v,normalize(middle.ray),middle.slant/hits,middle.across/hits);
      // Среднее четырёх зёрен вдвое ровнее одного
      sum = shade(middle,.5*paper(xy))*hits;
#else
      for (int i=0; i<4; i++) {
        vec2 at = xy+offset*unit;
        if (trace(at,hit)) sum += shade(hit,paper(at));
        offset = vec2(-offset.y,offset.x);
      }
#endif
      if (sum.a==0.) discard;
      color = vec4(sum.rgb/sum.a,sum.a*.25);
#endif
    }
`
