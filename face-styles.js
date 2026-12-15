import { restXYZ } from './models/reference-face.js';
import { createFaceMesh } from './face-mesh.js';
import { createDragon } from './dragon.js';
import { createShark } from './shark.js';
import { createTigerPreview, poseTiger, snarl } from './tiger-motion.js';
import { createExpression } from './face-motion.js';

// Each vertex has a moving position and a fixed coordinate on the neutral face.
// Use the latter for procedural paint so stripes, scales and seams stay on the skin.
const vertexShader = /* glsl */`
  attribute vec3 rest;
  attribute float lidEdge;
  varying float vLidEdge;
  varying vec3 vRest, vNormal, vView;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    vView = -mv.xyz;
    vNormal = normalMatrix * normal;
    vRest = rest;
    vLidEdge = lidEdge;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragmentShader = /* glsl */`
  varying float vLidEdge;
  varying vec3 vRest, vNormal, vView;
  uniform int style;
  uniform float clock, energy, smile, jaw, mirrorSign;
  uniform sampler2D stripes;
  uniform sampler2D environmentVideo;
  uniform float videoAspect;
  uniform vec2 eyeOpen, gaze;

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(.1031,.103,.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  float line(float d, float w) {
    return 1.-smoothstep(w*.4, w, abs(d));
  }
  float oval(vec2 p, vec2 size) {
    return 1.-smoothstep(.8, 1., length(p / size));
  }

  // Bands of luminous panels reflected in a dark studio.
  vec3 studio(vec3 r) {
    float y = r.y + .12*r.x;
    vec3 sky = mix(vec3(.018,.027,.072), vec3(.51,.71,.96), smoothstep(.05, .9, y));
    sky += vec3(.76,.93,1.) * smoothstep(.49,.56,y) * (1.-smoothstep(.59,.81,y));
    sky += vec3(.31,.42,.65) * smoothstep(-.24,-.09,y) * (1.-smoothstep(-.09,.01,y));
    sky += vec3(1.,.48,.78) * line(y+.55,.10) * (.6+.45*r.x);
    sky += vec3(.74,.98,1.) * line(r.x+.77-.2*y,.12);
    sky += vec3(.38,.65,1.) * line(r.x-.86+.17*y,.06);
    return sky;
  }

  // Map reflected directions onto a convex mirror. A webcam captures only
  // one view, so fade to the studio lighting at the boundary of that view.
  vec3 chrome(vec3 r) {
    vec3 lights = studio(r);
    if (videoAspect <= 0.) return lights;
    vec2 sphere = r.xy / sqrt(max(.001, 2. + 2.*r.z));
    vec2 uv = .5 + sphere * vec2(-1./videoAspect,1.) * .78;
    vec2 edge = abs(uv-.5);
    float coverage = 1. - smoothstep(.39,.5,max(edge.x,edge.y));
    vec3 feed = texture2D(environmentVideo,uv).rgb;
    feed = max(vec3(0.), (feed-.4)*1.18+.41);
    vec3 silver = mix(feed, vec3(dot(feed,vec3(.21,.72,.07))), .24);
    return mix(lights, silver*vec3(.94,.99,1.04) + .32*lights, coverage);
  }

  // Difference between the two nearest cells traces branching seams.
  float fissure(vec2 p) {
    vec2 cell = floor(p), f = fract(p);
    float first = 8., second = 8.;
    for (int y=-1; y<=1; ++y) for(int x=-1; x<=1; ++x) {
      vec2 o = vec2(float(x),float(y));
      vec2 v = o + .12 + .76 * vec2(hash(cell+o),hash(cell+o+19.7)) - f;
      float d = dot(v,v);
      second = min(second,max(first,d));
      first = min(first,d);
    }
    return sqrt(second)-sqrt(first);
  }

  vec3 lava(vec2 p, float diffuse, float rim) {
    float grain = noise(p*16.);
    vec2 q = p*.61 + .27*noise(p*1.7) + .085*noise(p*5.3) + .023*grain;
    float heat = .57 + .35*sin(clock*2.2 + p.y*.64 + noise(p)*3.) + .78*energy + .45*jaw;
    float d = fissure(q);
    float crack = exp(-d*16.) + .29*exp(-d*4.) + .39*exp(-fissure(q*2.7)*38.);
    vec3 rock = vec3(.075,.061,.078)*(.2+diffuse*1.2)*(grain+.5);
    rock += vec3(.23,.14,.12)*rim*grain;
    float fire = crack * (.49+heat);
    return rock + vec3(1.52,.21,.009)*fire + vec3(1.,.55,.08)*smoothstep(.84,1.94,fire);
  }

  vec3 cyber(vec2 p, float diffuse, float rim, vec3 reflection) {
    p.x = abs(p.x);
    float trace = abs(p.y - (5.95 - max(0.,p.x-2.6)*.94));
    trace = min(trace, abs(p.x - (2.45 + .73*max(0.,-p.y-2.5))) + max(0.,p.y+1.85));
    trace = min(trace, abs(p.y + .13 + .62*abs(p.x-3.7)) + max(0.,2.2-p.x));
    float pane = min(abs(p.x - 1.02 - .43*abs(p.y-4.8)), abs(p.y+5.92-.37*p.x));
    float grooves = min(pane,trace);
    float plate = .09 + .17*diffuse + .2*rim;
    vec3 base = vec3(.48,.63,.85)*plate + reflection*.29;
    base *= .28 + .72*smoothstep(.026,.09,grooves);
    base += vec3(.42,.53,.69)*line(grooves-.11,.041)*diffuse;
    float leds = line(trace,.042) + .38*exp(-trace*8.);
    float ports = oval(vec2(p.x,p.y-6.99),vec2(.49,.49));
    float bars = line(fract(p.y*2.1)-.5,.26)*oval(vec2(p.x-5.4,p.y+2.),vec2(.65,1.5));
    float sweep = exp(-abs(p.y-8.*sin(clock*.84))*1.7);
    base += vec3(.04,.91,1.)*(leds+ports)*(.8+sweep+energy+smile);
    base += vec3(1.,.07,.45)*(bars + line(abs(p.x)+abs(p.y-6.99)-.88,.095));
    return base;
  }

  void main() {
    vec3 n = normalize(vNormal)*mirrorSign;
    vec3 v = normalize(vView);
    vec2 p = vRest.xy;
    vec2 wrap = vec2(p.x*(1.+.039*(4.-vRest.z)),p.y);
    float diffuse = .35+.65*max(0.,dot(n,normalize(vec3(-.52,.72,.77))));
    float rim = pow(1.-clamp(dot(n,v),0.,1.),2.);
    vec2 eye = vec2(abs(p.x)-3.16,p.y-2.62);
    vec3 col;
    #ifdef MOUTH
      // Recessed lips, with a softer reflected highlight along the lower edge.
      vec2 lip = vec2(p.x/2.12,(p.y+4.25)/.29);
      float reflected = oval(lip-vec2(0.,-.87),vec2(.86,.71));
      col = vec3(.046,.012,.033) + vec3(.26,.048,.092)*reflected*smoothstep(.05,.50,jaw);
    #elif defined(EYES)
      vec3 iris = style==2 ? vec3(1.,.32,.01) : style==4 ? vec3(1.,.74,.12) : vec3(.1,.9,1.);
      col = iris * (.58+.86*oval(eye,vec2(.96,.42))+energy);
      if (style==4) {
        vec2 pupil = vec2(eye.x*sign(p.x)*mirrorSign,eye.y)-gaze;
        float radius=length(pupil);
        float fibers=sin(atan(pupil.y,pupil.x)*53.+radius*6.);
        col=mix(vec3(1.,.84,.22),vec3(.73,.28,.025),smoothstep(.16,.76,radius));
        col*=.93+.08*fibers;
        col*=1.-.83*smoothstep(.65,.85,radius);
        col*=1.-.985*oval(pupil,vec2(.19,.47));
        col+=vec3(1.,.94,.82)*oval(pupil-vec2(-.14,.13),vec2(.085))+iris*energy;
      }
      col *= p.x<0. ? eyeOpen.x : eyeOpen.y;
    #else
      vec3 reflection = studio(reflect(-v,n));
      if (style==1) {
        vec3 fluid = normalize(n+.034*sin(vRest.yzx*2.7+clock*1.36)+.022*sin(vRest.zxy*3.6-clock));
        col = chrome(reflect(-v,fluid)) + rim*vec3(.64,.88,1.);
      } else if (style==2) {
        col = lava(wrap,diffuse,rim);
      } else if (style==3) {
        col = cyber(p,diffuse,rim,reflection);
      } else {
        vec2 fur = vec2(abs(p.x),p.y);
        float tufts = noise(fur*vec2(13.,32.));
        vec2 uv = vec2(fur.x/8.,(fur.y+10.)/19.);
        uv.y += .008*(tufts-.5);
        col = texture2D(stripes,uv).rgb*(.48+.64*diffuse)*(.92+.14*tufts);
        col += vec3(1.,.48,.14)*rim*.5;
      }
      float openEye = p.x<0. ? eyeOpen.x : eyeOpen.y;
      float socket = oval(eye,vec2(1.82,.76))*openEye;
      // Continue the material over a shut eye with a fine crease at the seam.
      float lid = (1.-openEye)*oval(eye,vec2(1.65,.89));
      if (style==4) {
        vec3 fur = mix(vec3(1.,.86,.60),vec3(.94,.44,.075),smoothstep(-.36,.38,eye.y));
        col = mix(col,fur*(.59+.49*diffuse),lid);
      }
      col *= 1.-.81*socket;
      col *= 1.-.92*smoothstep(.55,.97,vLidEdge)*(1.-openEye);
      col += (style==2 || style==4 ? vec3(1.,.36,.05) : vec3(.03,.8,1.)) * socket*.23;
      col += vec3(1.,.04,.016)*energy*oval(eye,vec2(3.3,2.5));
    #endif
    gl_FragColor = vec4(col,1.);
  }
`;

// Paint one half of the face in neutral landmark coordinates, then mirror it.
function tigerPaint() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(64,0,0,-1024/19,0,9*1024/19);
  const amber = ctx.createLinearGradient(0,7,0,-8);
  amber.addColorStop(0,'#f38414');
  amber.addColorStop(.55,'#ff9b25');
  amber.addColorStop(1,'#bf410e');
  ctx.fillStyle = amber;
  ctx.fillRect(0,-10,8,19);
  const paint = (color,path) => {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  };
  const ivory = '#ffefcb', ink = '#20151c';
  paint(ivory,'M0 -2 Q1 -1 2.7 -2 Q5 .5 8 1 L8 -10 H0 Z');
  paint(ivory,'M1 3 Q2 5.9 6.2 4.6 Q4.7 4.4 4.5 3 Q4 1.2 2 1.2 Z');
  paint(ink,'M0 9 H1.5 Q.33 7 .91 5.3 L.36 5.94 L0 4.1 Z');
  paint(ink,'M2 9 L3.8 9 Q3.34 7 1.53 5.7 L2.25 7.28 Z');
  paint(ink,'M4 8.5 H6.2 Q5 6.2 3.05 5.55 L4.69 7.12 Z');
  paint(ink,'M8 7 L8 5.8 L4.87 5.04 Q6 6.1 8 7 M8 5 L8 3.3 L5.15 3.85 Z');
  paint(ink,'M1.52 2.51 Q3 4 5.53 3.26 L4.5 2.56 Q3.45 1.55 1.89 2.43 L1.27 1.11 Z');
  paint(ink,'M8 2.87 Q6 .52 3.33 .94 Q5 1.57 6 2.84 Z');
  paint(ink,'M8 1.08 Q5.62 -.39 3.55 -.85 L5.29 -.91 Q4.48 -1.62 3 -1.82 Q6 -1.76 8 -.44 Z');
  paint(ink,'M8 -1.72 Q6.24 -3.79 3.21 -3.29 L5.59 -4.55 L8 -3.52 Z');
  paint(ink,'M8 -4.3 L4.29 -5.83 L3.26 -5.72 L5.2 -7.87 H8 Z');
  paint(ink,'M0 -2.06 Q.72 -1.91 1.28 -1.13 L.98 -.58 Q.51 -.8 0 -.68 Z');
  paint('#bc5754','M0 -1.72 L.82 -.89 L0 -1.01 Z');
  paint(ink,'M0 -1.85 L.11 -1.74 L.15 -3.42 Q1.5 -3.89 2.84 -3.74 Q2 -5.1 0 -5.11 Z');
  for (let i=0;i<10;i++) {
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(.65+(i%4)*.52,-2.39-Math.floor(i/4)*.4+.12*Math.sin(i*2),.087,0,Math.PI*2);
    ctx.fill();
  }
  return new THREE.CanvasTexture(canvas);
}

function tigerEar() {
  const ear = new THREE.Group();
  for (const [radius, z, color] of [[1.82,0,0x211420],[1.61,.34,0xf58112],[1.23,.6,0xffe6b1],[.92,.76,0xa24339]]) {
    const part = new THREE.Mesh(new THREE.SphereGeometry(radius,28,16),
      new THREE.MeshStandardMaterial({color,roughness:.73}));
    part.scale.set(1,1.13,.42);
    part.position.set(0,1.04,z);
    ear.add(part);
  }
  return ear;
}

function whiskers() {
  const points = [];
  for (let i=0;i<4;i++) {
    const strand = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0,-i*.19,0), new THREE.Vector3(3,1-i*.75,1.1),
      new THREE.Vector3(6.7-i*.3,1.28-i*1.2,.23)
    ).getPoints(12);
    for (let j=1;j<strand.length;j++) points.push(strand[j-1],strand[j]);
  }
  const geo=new THREE.BufferGeometry().setFromPoints(points);
  const pos=geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const rest=pos.array.slice();
  const lines=new THREE.LineSegments(geo,
    new THREE.LineBasicMaterial({color:0xffecd7,transparent:true,opacity:.9}));
  // Bend the tips in a small wave. Keep each root pinned to the muzzle.
  lines.userData.flex=(e,puff,seconds,sign)=>{
    const bare=snarl(e);
    const flick=Math.sin(2.65*seconds+sign*1.8);
    const twitch=Math.max(0,flick)**8;
    for (let i=0;i<pos.count;i++) {
      const row=Math.floor(i/24);
      const t=Math.floor((i%24+1)/2)/12;
      const wave=Math.sin(21*seconds-2*t+row*.45);
      const fan=(1.5-row)*(.31*puff+.29*bare+.12*e.stretch);
      const bend=.68*e.curl+.95*bare+.38*e.cheek-.3*e.press;
      pos.setXYZ(i,rest[3*i]+t*(.34*puff-.41*bare),
        rest[3*i+1]+t*(bend+fan)+t*t*wave*(.32*twitch+.14*bare),
        rest[3*i+2]+t*t*(1.14*puff+.62*bare+.24*twitch));
    }
    pos.needsUpdate=true;
  };
  return lines;
}

export function createFaceStyles() {
  const scene = new THREE.Scene();
  const head = new THREE.Group();
  scene.add(head);
  scene.add(new THREE.HemisphereLight(0xfff3ea,0x493560,1.1));
  const key = new THREE.DirectionalLight(0xfff2ca,1.8);
  key.position.set(-3,4,5);
  scene.add(key);

  const uniforms = {
    eyeOpen:{value:new THREE.Vector2(1,1)}, gaze:{value:new THREE.Vector2()},
    style:{value:1}, clock:{value:0}, energy:{value:0}, smile:{value:0},
    jaw:{value:0}, mirrorSign:{value:1}, stripes:{value:tigerPaint()},
    environmentVideo:{value:null}, videoAspect:{value:0},
  };
  const geo = new THREE.BufferGeometry();
  const {groups,rest,refine} = createFaceMesh();
  const coarse = new Float32Array(restXYZ.length);
  const position = new THREE.Float32BufferAttribute(rest,3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position',position);
  geo.setAttribute('rest',new THREE.BufferAttribute(rest,3));
  const lidEdge = new Float32Array(position.count);
  for (const i of groups[1]) lidEdge[i] = 1;
  geo.setAttribute('lidEdge',new THREE.BufferAttribute(lidEdge,1));
  // Compute skin normals independently of the interior surfaces. A widening
  // mouth shouldn't change the reflection on the outside of the lip.
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position',position);
  skin.setIndex(groups[0]);
  skin.computeVertexNormals();
  geo.setAttribute('normal',skin.attributes.normal);
  const indices = [];
  for (const [material, triangles] of groups.entries()) {
    geo.addGroup(indices.length,triangles.length,material);
    indices.push(...triangles);
  }
  geo.setIndex(indices);
  const surface = new THREE.Mesh(geo,[
    new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:THREE.DoubleSide}),
    new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,defines:{EYES:1},side:THREE.DoubleSide}),
    new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,defines:{MOUTH:1},side:THREE.DoubleSide}),
  ]);
  surface.frustumCulled = false;
  head.add(surface);

  // Place each feature at its own moving landmark in a common head-local frame.
  const anchors = [];
  function attach(part, index, side, kind, offset) {
    head.add(part);
    anchors.push({part,index,side,kind,offset:new THREE.Vector3(...offset)});
  }
  for (const side of [-1,1]) {
    const left = side < 0;
    attach(tigerEar(),left?54:284,side,'ear',[.12,-.15,-.78]);
    attach(whiskers(),left?165:391,side,'whisker',[0,.19,.19]);
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(.285,1.42,18).rotateZ(Math.PI),
      new THREE.MeshStandardMaterial({color:0xfff0d2,roughness:.36}));
    attach(tooth,left?80:310,side,'tooth',[0,0,.34]);
  }

  const axisX = new THREE.Vector3(), axisY = new THREE.Vector3(), axisZ = new THREE.Vector3();
  const basis = new THREE.Matrix4(), temp = new THREE.Vector3();
  const orientation = new THREE.Quaternion();
  const styles = ['particles','chrome','lava','cyber','tiger','dragon','shark'];
  const tigerPreview=createTigerPreview(), neutral=createExpression();
  let wasPreview = true, wasTiger=false;
  const point = new THREE.Vector3();
  function fitHead(source,mirror) {
    axisX.fromArray(source,454*3).sub(temp.fromArray(source,234*3)).multiplyScalar(mirror);
    axisY.fromArray(source,10*3).sub(temp.fromArray(source,152*3));
    axisZ.crossVectors(axisX,axisY).normalize();
    const size=axisX.length()/15.32;
    axisX.normalize();
    axisY.crossVectors(axisZ,axisX).normalize();
    orientation.setFromRotationMatrix(basis.makeBasis(axisX,axisY,axisZ));
    return size;
  }
  function span(a,b) {
    return point.fromBufferAttribute(position,a).distanceTo(temp.fromBufferAttribute(position,b));
  }
  function openness(upper,lower,inner,outer) {
    const ratio = span(upper,lower) / Math.max(.0001,span(inner,outer));
    return THREE.MathUtils.smoothstep(ratio,.015,.125);
  }
  let cameraTexture, dragon, shark, activeHead;
  const eyeCenter = new THREE.Vector3();
  function update({style,landmarks,aspect,camera,seconds,jaw,brow,smile,expression,flash,previewOffset,reflectionVideo}) {
    const mode = styles.indexOf(style);
    const preview = !landmarks;
    if (style==='dragon' && !dragon) {
      dragon = createDragon();
      head.add(dragon.root);
    }
    if (style==='shark' && !shark) {
      shark=createShark();
      head.add(shark.root);
    }
    activeHead=style==='dragon' ? dragon : style==='shark' ? shark : null;
    surface.visible = !activeHead;
    if (dragon) dragon.root.visible = activeHead===dragon;
    if (shark) shark.root.visible = activeHead===shark;
    const mirror = preview ? 1 : -1;
    const tiger = mode===4;
    const feline = tiger ? (expression ?? (preview ? tigerPreview(seconds) : neutral)) : null;
    uniforms.gaze.value.set(.72*(feline?.gazeX ?? 0),.22*(feline?.gazeY ?? 0));
    uniforms.style.value = mode;
    uniforms.clock.value = seconds;
    uniforms.energy.value = flash;
    uniforms.mirrorSign.value = mirror;
    uniforms.jaw.value = jaw;
    uniforms.smile.value = smile;
    const live = !preview && mode===1 && reflectionVideo?.readyState >= 2;
    if (live) cameraTexture ??= new THREE.VideoTexture(reflectionVideo);
    uniforms.environmentVideo.value = live ? cameraTexture : null;
    uniforms.videoAspect.value = live ? aspect : 0;
    let size=1;
    if (!preview || !wasPreview || tiger || wasTiger) {
      if (preview) coarse.set(restXYZ);
      else {
        for (let i=0;i<coarse.length/3;i++) {
          const p = landmarks[i];
          coarse[3*i] = (.5-p.x)*4*aspect;
          coarse[3*i+1] = (.5-p.y)*4;
          coarse[3*i+2] = -p.z*4;
        }
      }
      if (tiger) {
        size=fitHead(coarse,mirror);
        poseTiger(coarse,feline,mirror,size,axisX,axisY,axisZ);
      }
      if (preview && !tiger) position.array.set(rest);
      else refine(coarse,position.array);
      position.needsUpdate = true;
      skin.computeVertexNormals();
      uniforms.eyeOpen.value.set(openness(159,145,133,33),openness(386,374,362,263));
    }
    wasPreview = preview;
    wasTiger = tiger;

    if (preview) {
      const scale = activeHead ? .063 * Math.min(1,camera.aspect*.94) : .076 * Math.min(1,camera.aspect*1.04);
      head.scale.setScalar(scale);
      if (activeHead) head.rotation.set(0,0,0);
      else head.rotation.set(.055*Math.sin(seconds*.75),.29*Math.sin(seconds*.56),0);
      // Center the preview in the space beside the sidebar or above phone controls.
      const halfHeight = camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov * .5));
      const x = (previewOffset?.x ?? 0) * halfHeight;
      const y = (previewOffset?.y ?? 0) * halfHeight;
      head.position.set(x, y - (activeHead ? 1.6*scale : 0), -4*scale);
    } else {
      head.scale.setScalar(1);
      head.rotation.set(0,0,0);
      head.position.set(0,0,0);
    }

    if (activeHead) {
      size=fitHead(position.array,mirror);
      eyeCenter.fromBufferAttribute(position,33).add(temp.fromBufferAttribute(position,133))
        .add(temp.fromBufferAttribute(position,263)).add(temp.fromBufferAttribute(position,362)).multiplyScalar(.25);
      activeHead.update({center:eyeCenter,orientation,size,preview,seconds,jaw,expression,
        openness:uniforms.eyeOpen.value,smile,energy:flash});
    }
    for (const {part,index,side,kind,offset} of anchors) {
      part.visible=tiger;
      if (!tiger) continue;
      const sign = side*mirror;
      const e = sign<0 ? feline.Left : feline.Right;
      part.position.fromBufferAttribute(position,index);
      part.position.add(temp.copy(offset).multiplyScalar(size).applyQuaternion(orientation));
      part.quaternion.copy(orientation);
      part.scale.set(size*sign,size,size);
      if (kind==='ear') {
        const perk = Math.max(e.inner,e.outer,brow)-.72*e.down-.23*e.squint;
        part.position.addScaledVector(axisY,.67*perk*size);
        part.rotateZ(-sign*(.52-.45*perk));
        part.rotateX(-.44*snarl(e)+.15*e.wide);
      }
      if (kind==='whisker') part.userData.flex(e,feline.cheekPuff,seconds,sign);
      if (kind==='tooth') {
        const gap=span(index,side<0 ? 88 : 318)/Math.max(.001,size);
        const bite=THREE.MathUtils.smoothstep(jaw,.06,.44);
        const length=Math.min(1,Math.max(bite,.94*snarl(e)),gap/1.16);
        part.visible=length>.04;
        part.scale.y*=length;
        part.scale.x*=Math.sqrt(length);
        part.position.addScaledVector(axisY,-.56*length*size);
      }
    }
  }
  return {scene,update, get pose() { return activeHead?.pose ?? null; }};
}
