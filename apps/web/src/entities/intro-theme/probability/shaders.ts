// Dice appearance from the approved Probability Theory HyperFrames prototype.

export const DICE_VERTEX = `#version 300 es
    precision highp float;
    uniform vec2 resolution;
    uniform float zoom;
    uniform float lift;
    uniform vec3 die;
    uniform highp int pass;
    uniform bool dark;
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
    uniform bool dark;
    uniform bool flipping;
    uniform float lean;
    uniform vec2 anchor;
    uniform float lift;
    uniform highp int pass;
    uniform mat3 rotation;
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

    float grain(vec2 xy) {
      vec3 p = fract(vec3(xy.xyx) * .1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z) - .5;
    }

    float gaussian(float a) { return exp(-a*a); }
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
      if (flipping) p = rotation * p;
      float air = clamp(p.y+.5,0.,1.);
      vec3 reflected = reflect(ray,N);
      float left = clamp(dot(N, -right)*1.414,0.,1.);
      float y = dot(p,right);
      vec3 bevelNormal = abs(flipping ? n : N);
      float edge = 1.-max(max(bevelNormal.x,bevelNormal.y),bevelNormal.z);
      float window = smoothstep(.59,1.,die.y/resolution.y);
      float sideWindow = smoothstep(.2,.52,abs(die.x/resolution.x-.5));
      float overhead = gaussian((p.x+p.z+.15)/.41);
      float variation = grain(anchor);
      float surfaceNoise = grain(floor(gl_FragCoord.xy / pixelsPerUnit*.45)) + grain(floor(gl_FragCoord.xy / pixelsPerUnit*.18));
      float fresnel = pow(1.-clamp(-dot(N,ray),0.,1.),3.);
      float facing = smoothstep(.01,.11,N.x+N.z);
      float sideWeight = smoothstep(-.15,.12,N.x-N.z);
      float span = 1.-smoothstep(.42,.63,abs(y));
      float ribbon = length(N.xz) - .045*y + .05*variation + .07*abs(y);
      float strip = (1.-smoothstep(.065,.144,abs(ribbon-.265))) * facing
        * mix(.17+.5*window+.62*sideWindow,1.-.52*sideWindow,sideWeight) * span * step(.1,N.y);
      float rim = gaussian((ribbon-.55)/.055) * facing * sideWeight * span * step(.1,N.y);
      float softbox = gaussian((ribbon-.26)/.29)*facing*span*step(.1,N.y);
      float front = gaussian(dot(N,right)*6.) * smoothstep(.04,.44,air) * (1.-smoothstep(.05,.4,N.y));
      float sideLight = gaussian((reflected.z-.935)/.12) * (1.-smoothstep(.0,.6,N.y));
      float ambient = smoothstep(-.5,-.05,p.y);
      vec3 base;
      if (ivory) {
        float v = mix(192.-5.*left+8.*air+14.*y,248.,smoothstep(.38,1.,N.y));
        v -= 5.*(1.-ambient) + 7.*front;
        base = vec3(v,v-.5,v-4.) + 9.*fresnel + 4.*strip + 3.*softbox;
      } else {
        float tabletop = 33.+4.*y+window*(6.+43.*overhead)+sideWindow*4.;
        float v = mix(33.+9.*left+9.*air+sideWindow*8.,tabletop,max(N.y,0.));
        v += 3.*cos(p.z*6.) - 5.*gaussian((air-.83)/.10);
        v -= 21.*front + 9.*(1.-ambient);
        v *= 1.-mix(.34,.81,smoothstep(.14,.83,air))*smoothstep(.0,.125,edge);
        float gloss = flipping && lift>.01 ? .22+.78*smoothstep(.0,.009,edge) : 1.;
        v += (103.*strip + 77.*rim)*gloss + 18.*fresnel + 14.*sideLight + 11.*softbox;
        v += 10.*gaussian((N.y+.18)/.078) * facing + 7.*smoothstep(.4,.68,abs(y));
        v += 6.*variation + surfaceNoise*2.9 + 9.*gaussian((N.y-.98)/.09)*(1.-facing);
        v += 28.*gaussian((abs(dot(N,right))-.18)/.056)*(1.-smoothstep(.08,.85,N.y))*air;
        v -= 8.*smoothstep(.6,.9,N.y)*(1.-facing)*smoothstep(.36,.6,ribbon);
        base = vec3(v,v-.4,v-2.2*max(0.,N.y));
      }
      if (r < 1.10) {
        // Concave spherical cap cut into the planar face.
        vec2 disk = uv / dotRadius;
        vec3 tangent = top ? vec3(disk.x,0.,disk.y) :
                       side ? vec3(0.,disk.y,disk.x) : vec3(disk,0.);
        if (central) tangent = vec3(-tangent.y,tangent.x,tangent.z);
        const float radius = 2.45;
        float cap = sqrt(radius*radius-1.);
        vec3 start = tangent - n*cap;
        float projection = dot(start,ray);
        float path = sqrt(max(0.,projection*projection+1.-r*r))-projection;
        vec3 inner = normalize(-start-ray*path);
        vec3 bounce = reflect(ray, rotation*inner);
        float sky = smoothstep(-.55,.38,bounce.y);
        float lip = gaussian((r-.955)/.046);
        float occlusion = smoothstep(.74,1.,r);
        if (flipping) tangent = rotation*tangent;
        float vertical = dot(tangent,down);
        float across = dot(tangent,right);
        float glint = gaussian((bounce.y-.86)/.09) * (1.-smoothstep(.24,.34,abs(dot(bounce,right))));
        glint += gaussian((bounce.y-.49)/.125) * gaussian(dot(bounce,right)/.18);
        float sideGlint = gaussian((vertical-.3)/.19)*gaussian((across+.12)/.12);
        float diffuse = smoothstep(-.4,.51,vertical-.11*disk.x);
        float indent = gaussian((r-.7)/.2);
        float panel = gaussian((vertical-.08)/.19) * gaussian(across/.24);
        float val = ivory ? 8.+sky*20.+glint*49.+sideGlint*66.*(1.-abs(flipping ? N.y : n.y))+panel*42.-occlusion*8.+lip*6. :
          mix(155.+diffuse*58.-left*10.+indent*9.,219.+diffuse*25.+12.*indent,max(N.y,0.))
          + lip*44. - occlusion*9. + (glint+sideGlint)*10.;
        val += noise * (ivory ? 14.:4.) + (ivory ? surfaceNoise*18.*(glint+panel+sideGlint) : 0.);
        vec3 pigment = vec3(val,val-.5,val-2.5);
        base *= .50 + .50*smoothstep(1.,1.10,r);
        float inset = smoothstep(.97,1.025,r);
        base = mix(pigment,base,inset);
      }
      return (base + noise*5.)/255.;
    }

    vec4 sampleScene(vec2 xy) {
      float noise = grain(xy) + .5*grain(floor(xy/3.));
      if (pass==0) {
        float light = 3.*cos(xy.y*.003)-2.*cos(xy.x*.007);
        if (dark) {
          float pool = gaussian(length((xy/resolution-.5)*vec2(1.7,1.))/.32);
          vec2 sheen = (xy/resolution-vec2(.52,.61))/vec2(.38,.112);
          float specular = 6.0*exp(-dot(sheen,sheen));
          return vec4((vec3(13.,14.,17.) + 46.*pool + specular*vec3(.86,.95,1.12)
            + .45*light + 3.*noise)/255.,1.);
        }
        return vec4((vec3(239.,238.,238.) + light + 4.*noise)/255.,1.);
      }
      vec2 offset = (xy-die.xy)/die.z;
      vec2 slope = (xy-resolution*.5)/lens;
      vec3 point = right*offset.x + down*offset.y + vec3(0.,.5,0.);
      vec3 dir = normalize(right*slope.x + down*slope.y - eye);
      if (pass==1) {
        vec3 floorPoint = point + dir*((-.5-point.y)/dir.y);
        return vec4(0.,0.,0.,dark ? shadow(floorPoint.xz) : lightShadow(floorPoint.xz));
      }
      bool reflectedPass = pass == 3;
      float floorY = -.5-lift;
      if (reflectedPass) {
        if (abs(offset.x)>1.05 || offset.y<-.1 || offset.y>2.23 || lift>.48) return vec4(0.);
        // Mirror the ray across the tabletop, keeping the existing cube geometry.
        point.y = 2.*floorY-point.y;
        dir.y = -dir.y;
      } else if (abs(offset.x)>.95 || offset.y<-.53 || offset.y>1.39) return vec4(0.);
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
      if (near>far) return vec4(0.);
      p += near*ray;
      vec3 v;
      float distanceToShell;
      for(int i=0;i<34;i++) {
        v = p - clamp(p, -core, core);
        distanceToShell = length(v) - bevel;
        if(distanceToShell < .00001) break;
        if(distanceToShell>.16) return vec4(0.);
        p += ray * distanceToShell;
      }
      if(distanceToShell>.00028) return vec4(0.);
      if (reflectedPass) {
        float depth = (rotation*p).y-floorY;
        if (depth < .0) return vec4(0.);
        // Gloss is strongest near contact and quickly dissolves into the floor.
        float fresnel = 1.-abs(dir.y);
        float opacity = (.25 + .16*fresnel)*(1.-smoothstep(.10,.77,depth))
          * (1.-smoothstep(.10,.48,lift))
          * (1.-smoothstep(.91,1.05,abs(offset.x)));
        vec3 reflectedTone = surface(p,normalize(v),ray,noise)*vec3(.64,.68,.75);
        return vec4(reflectedTone*opacity,opacity);
      }
      return vec4(surface(p,normalize(v),ray,noise),1.);
    }

    void main() {
      vec2 pixel = gl_FragCoord.xy / pixelsPerUnit;
      vec2 xy = vec2(pixel.x,resolution.y-pixel.y);
      if (zoom!=1.) xy = (xy-resolution*.5)/zoom + resolution*.5;
      if (pass == 3) {
        vec4 reflection = sampleScene(xy+vec2(-2.8,-1.3)) + sampleScene(xy+vec2(1.3,-2.8))
          + sampleScene(xy+vec2(2.8,1.3)) + sampleScene(xy+vec2(-1.3,2.8));
        if (reflection.a == 0.) discard;
        color = vec4(reflection.rgb/reflection.a,reflection.a*.25);
        return;
      }
      if (pass != 2) {
        color = sampleScene(xy);
        return;
      }
      vec4 sum = sampleScene(xy+vec2(-.375,-.125)/pixelsPerUnit) + sampleScene(xy+vec2(.125,-.375)/pixelsPerUnit)
               + sampleScene(xy+vec2(.375,.125)/pixelsPerUnit) + sampleScene(xy+vec2(-.125,.375)/pixelsPerUnit);
      if (sum.a==0.) discard;
      color = vec4(sum.rgb/sum.a,sum.a*.25);
    }
`
