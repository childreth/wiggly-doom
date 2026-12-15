// A sculpted head in the same units as the reference face. The origin is
// between the eyes, +Z points down the length of the muzzle, +Y is up.
const V = (x,y,z) => new THREE.Vector3(x,y,z);
const TAU = Math.PI*2;
const red = 0xa83d32, bright = 0xb74939, rust = 0x92382d, dark = 0x68241f;
const ink = 0x220f17, horn = 0x30383b, ivory = 0xffe8bd;

const vertex = /* glsl */`
  varying vec3 tint, N, view;
  varying vec2 ember;
  uniform vec3 leftFace, rightFace;
  uniform vec2 upperUp, lowerDown, stretch, dimple, press;
  uniform vec2 roll, shrug;
  uniform float puff, mouthX, pucker, funnel, seal, protrusion;
  attribute vec3 anatomy; // lower jaw, tooth, position along a ridged horn
  void main() {
    vec3 local = position;
    // Blend across the midline to keep the nose and chin continuous.
    float side = smoothstep(-1.4,1.4,position.x);
    vec2 weights = vec2(1.-side,side);
    vec3 face = mix(leftFace,rightFace,side);
    float lower = anatomy.x;
    float tooth = anatomy.y;
    float outward = 1.-2.*lower;
    float lateral = smoothstep(.9,3.4,abs(local.x));
    float cheek = lateral * smoothstep(-3.,.5,local.z) * (1.-smoothstep(2.,6.,local.z))
                * smoothstep(-5.,-2.5,local.y) * (1.-smoothstep(-1.,.05,local.y));
    float lip = mix(lateral, smoothstep(.65,3.,abs(local.x)), smoothstep(6.,9.8,local.z));
    float corner = lip * smoothstep(-2.,2.,local.z)
                 * smoothstep(-8.7,-6.6,local.y) * (1.-smoothstep(-4.2,-1.9,local.y));
    float nostril = smoothstep(6.,9.8,local.z) * smoothstep(.25,1.7,abs(local.x))
                  * smoothstep(-5.,-3.4,local.y);
    local.y += .68*face.x*cheek + 1.23*face.y*corner + .65*face.z*nostril;
    local.x += sign(local.x)*(.34*face.x*cheek + .41*face.y*corner + .3*face.z*nostril);

    // Inflate the soft tissue behind the cheek shields and under the jaw.
    float rear = smoothstep(-5.,-.5,position.z)*(1.-smoothstep(2.,7.,position.z));
    float pouch = puff*rear*(1.-smoothstep(-3.3,-.6,position.y));
    float throat = pouch*lower*(1.-smoothstep(-6.8,-4.8,position.y));
    local.x += pouch*position.x*.21 + throat*position.x*.28;
    local.y -= throat*2.65;
    local.z += pouch*.56;

    float front = smoothstep(2.,9.5,position.z);
    float muzzle = front*(1.-smoothstep(-4.4,-1.9,position.y)*(1.-tooth));
    float rim = muzzle*mix(1.-smoothstep(-5.4,-3.5,position.y),
                           smoothstep(-7.5,-5.9,position.y),lower);
    float draw = dot(dimple,weights);
    float pull = dot(stretch,weights);
    float pinch = dot(press,weights);
    float tuck = mix(roll.x,roll.y,lower);
    float raise = mix(shrug.x,shrug.y,lower);
    float bare = dot(mix(upperUp,lowerDown,lower),weights);
    float roundness = max(pucker,.73*funnel);
    float center = 1.-smoothstep(.48,2.9,abs(position.x));

    // The corners stretch outward or tuck back into the cheek. The fangs
    // follow the muzzle, while the lips slide up and down over their roots.
    local.x += mouthX*muzzle + sign(position.x)*corner*(.88*pull-.24*draw);
    local.y += .48*draw*corner;
    local.z -= corner*(.68*draw+.31*pull);
    local.x -= position.x*muzzle*(.31*roundness+.09*pinch);
    local.z += muzzle*protrusion;
    float part = .97*bare + .55*funnel*center - .28*pucker - .34*pinch - .39*seal;
    local.y += rim*(1.-.78*tooth)*clamp(outward*(part+.33*tuck)+.67*raise,-.89,1.18);
    local.z += rim*(1.-tooth)*(.4*raise-.78*tuck+.25*pinch);
    local.z -= tooth*front*.55*max(pucker,seal);
    vec4 p = modelViewMatrix * vec4(local,1.);
    tint = color*(1.-.36*draw*corner*(1.-tooth));
    ember = vec2(anatomy.z,dot(position,vec3(3.7,1.9,2.4)));
    N = normalMatrix * normal;
    view = -p.xyz;
    gl_Position = projectionMatrix * p;
  }
`;
const fragment = /* glsl */`
  varying vec3 tint, N, view;
  varying vec2 ember;
  uniform float flash, time;
  void main() {
    vec3 n = normalize(N), v = normalize(view);
    vec3 light = normalize(vec3(-.54,.8,.62));
    float d = dot(n,light);
    float facing = abs(dot(n,v));
    float gloss = max(0.,dot(n,normalize(light+v)));
    float shade = .45 + .22*smoothstep(-.22,-.16,d)
                       + .32*smoothstep(.18,.24,d) + .12*smoothstep(.76,.82,d);
    vec3 c = tint*shade;
    c += vec3(.16,.14,.13)*smoothstep(.971,.985,gloss);
    c += vec3(.12,.18,.21)*smoothstep(.60,.89,dot(n,normalize(vec3(.7,.55,-.5))));
    c += mix(vec3(.18,.15,.11),vec3(.08,.12,.16),step(tint.r,tint.b)) * smoothstep(.99,.999,gloss);
    c += flash * vec3(.65,.06,.018) * max(0.,n.z);
    c = mix(vec3(.059,.027,.045),c,smoothstep(.015,.16,facing));
    // Broken lines of hot coal follow the sculpted grooves. Vary only their
    // brightness over time so the cracks stay put while the head turns.
    if (ember.x>3.) {
      float grain = sin(ember.y) + .45*sin(ember.y*2.7);
      float ridge = abs(fract(ember.x+.045*grain+.5)-.5);
      float heat = smoothstep(3.,7.5,ember.x);
      float pulse = .82 + .13*sin(time*3.1+ember.y*.38) + .05*sin(time*7.4+ember.y);
      float coal = heat*(pulse+.45*flash)*(.65+.35*grain);
      float glow = coal*(.23+1.2*exp(-ridge*9.))+.88*smoothstep(8.1,9.,ember.x);
      c += vec3(1.15,.19,.016)*glow + vec3(.6,.47,.08)*smoothstep(.66,1.32,glow);
    }
    gl_FragColor = vec4(c,1.);
  }
`;

// Batch the static plates, horns and teeth of each moving part together.
function sculpture(material, lower=false) {
  const vertices = [], colors = [], indices = [], anatomy = [];
  const tint = new THREE.Color();
  function point(p, color, value=1, hornRing=0) {
    vertices.push(p.x,p.y,p.z);
    anatomy.push(lower ? 1 : 0, color===ivory ? 1 : 0, hornRing);
    tint.set(color).convertLinearToSRGB();
    colors.push(tint.r*value,tint.g*value,tint.b*value);
  }
  function rings(rows, count, draw) {
    const offset = vertices.length/3;
    for (let j=0;j<rows;j++) {
      for (let i=0;i<count;i++) {
        draw(j,i,TAU*i/count);
        if (!j) continue;
        const a=offset+(j-1)*count+i, b=offset+(j-1)*count+(i+1)%count;
        indices.push(a,b,b+count,a,b+count,a+count);
      }
    }
  }

  // Cross sections are [depth, half width, top, underside]. A rounded square
  // section gives the nose a broad bridge and a flat biting surface.
  function loft(sections,color,exponent=.72,cleft=0) {
    function power(x) { return Math.sign(x)*Math.pow(Math.abs(x),exponent); }
    rings(sections.length,40,(j,i,a)=>{
      const [z,w,top,base] = sections[j];
      const x = power(Math.cos(a)), y = power(Math.sin(a));
      const notch = cleft*Math.exp(-x*x*26)*Math.max(0,(z-7)/4);
      point(V(w*x,(top+base+(top-base)*y)*.5+notch,z-notch),
        color, .76+.24*(y+1)*.5);
    });
  }

  // Swept taper. Construct rings normal to a curved centreline.
  function spike(start, bend, end, radius, color, ridges=0, flatten=1) {
    const curve = new THREE.QuadraticBezierCurve3(V(...start),V(...bend),V(...end));
    const tangent = curve.getTangent(0);
    const ref = Math.abs(tangent.x)>.85 ? V(0,1,0) : V(1,0,0);
    const rows = ridges ? 46 : 12;
    let center, u, v, r, groove;
    // Extend each fang into the gum so a curled lip exposes its root.
    const rootRows = color===ivory ? 1 : 0;
    rings(rows+rootRows,16,(j,i,a)=>{
      if (!i) {
        const t = Math.max(0,j-rootRows)/(rows-1);
        center=curve.getPoint(t);
        if (j<rootRows) {
          center.x *= .78;
          center.z -= .68;
          center.y += lower ? -.18 : .91;
        }
        const axis=curve.getTangent(t);
        u=ref.clone().cross(axis).normalize();
        v=axis.clone().cross(u);
        groove = ridges && j>0 && j%5===0 ? .62 : 1;
        r=radius*Math.pow(1-t,.81)*(1-.095*(1-groove));
        if (j<rootRows) r*=.5;
      }
      const p=center.clone().addScaledVector(u,r*Math.cos(a)*flatten).addScaledVector(v,r*Math.sin(a));
      point(p,color,groove,ridges ? j/5 : 0);
    });
    return curve;
  }

  // A convex shield with a narrow dark bevel, a raised spine and a swept tip.
  function plate(base,tip,width,depth,normal,color=red) {
    const start=V(...base), axis=V(...tip).sub(start);
    const across=axis.clone().cross(V(...normal)).normalize();
    const out=across.clone().cross(axis).normalize();
    const shape=[[0,0],[.69,.066],[.98,.21],[.93,.48],[.52,.76],[0,1],[-.52,.76],[-.93,.48],[-.98,.21],[-.69,.066]];
    const layers=[[0,-.54,ink],[1,-.42,ink],[1,0,ink],[.93,.14,color],[.73,.61,color],[0,1,color]];
    rings(layers.length,shape.length,(j,i)=>{
      const [k,h,c]=layers[j], [x,y]=shape[i];
      point(start.clone().addScaledVector(axis,.39+(y-.39)*k)
        .addScaledVector(across,x*k*width).addScaledVector(out,h*depth),c, j===3?.8:1);
    });
  }
  function finish(){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.setAttribute('anatomy',new THREE.Float32BufferAttribute(anatomy,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo,material);
  }
  return {loft,spike,plate,finish};
}

function skull(material, hotHorns) {
  const {loft,spike,plate,finish} = sculpture(material);
  // Skull, nasal bridge and the broad double-lobed end of the muzzle.
  loft([[-8,.02,.5,.46],[-7,4,4.7,-4.6],[-5,6,6,-5.6],[-2.6,6.45,6.15,-5],
    [-1.1,5.9,5.1,-4.2],[-.34,4.9,3.8,-3.9],[.15,2.4,2.9,-3.75],
    [.56,.05,-.72,-.85]],dark,.87);
  loft([[-3,4.8,1.7,-3.6],[-.5,5.25,.32,-3.45],[1.5,4.24,-.65,-3.92],
    [3,3.48,-.89,-4.45],[5.7,3.05,-1.49,-5.02],[7.35,3.24,-1.95,-5.27],
    [8.55,3.48,-1.89,-5.56],[9.78,3.05,-2.03,-5.78],[10.42,2.25,-2.49,-5.92],
    [10.76,1.1,-2.91,-5.99],[10.85,.015,-3.56,-5.81]],red,.68,.38);
  // A dark palate continues right to the lip seam under the upper teeth.
  loft([[-1,4.25,-2.7,-3.38],[1.5,4.04,-3.04,-3.98],[4.7,3.17,-4.1,-4.98],
    [7.75,3.19,-4.51,-5.55],[9.66,2.95,-4.92,-5.92],[10.37,2.03,-5.47,-6.08],
    [10.65,.01,-5.86,-6.03]],0x371421,.51,.28);
  // Overlapping forehead and nose shields.
  for (const [y,z,ty,tz,w,d] of [
    [5.02,-.94,6.93,-4.6,1.54,.62],[3.67,.18,6.25,-2,1.88,.61],
    [2.4,.73,4.98,-.74,1.75,.58],[1.19,1.24,3.47,.44,1.41,.53],
    [.23,1.64,2.05,1.06,1,.45],[-.56,2.92,1.15,1.24,.84,.42],
    [-1.08,4.67,.11,2.27,1.14,.45],[-1.51,6.16,-.57,4.05,1.26,.39],
    [-1.84,7.62,-1.19,5.32,1.12,.31],[-2.15,9.65,-1.72,7.23,1.24,.28],
  ]) plate([0,y,z],[0,ty,tz],w,d,[0,1,1],bright);

  for(const s of [-1,1]){
    const p=(x,y,z)=>[s*x,y,z];
    const armor=(a,b,w,h,n,c)=>plate(p(...a),p(...b),w,h,p(...n),c);
    const tine=(a,b,c,r,col,ribs=0,flat=1)=>spike(p(...a),p(...b),p(...c),r,col,ribs,flat);

    // Black swept crown and the smaller cheek horns behind it.
    hotHorns.push(
      tine([3.97,4.54,-2.85],[6.7,10.45,-5.45],[9.55,11.15,-13.6],1.91,horn,8),
      tine([5.24,1.67,-3.48],[9.55,2.12,-5.9],[12.25,5.8,-10.98],1.63,horn,6,.89),
    );
    tine([5.31,.29,-3.84],[8.05,-.19,-6.92],[10.86,-2.2,-9.86],1.3,horn,0,.84);
    tine([4.81,-2.09,-3.96],[7.92,-3.7,-5.76],[9.24,-5.9,-7.2],1.17,horn);
    tine([1.42,4.95,-2.8],[1.71,7.7,-4.4],[2.62,8.38,-6.1],.87,red);
    tine([2.45,4.92,-1.46],[3.4,6.5,-2.57],[4.12,7.42,-4.3],.83,rust);

    // Stepped armor at the bases of the secondary horns.
    armor([5.64,.79,-1.6],[7.81,2.46,-5.44],1.28,.68,[1,.25,.37],rust);
    armor([5.8,-.91,-1.56],[7.81,-.61,-5.62],1.09,.59,[1,.02,.35],dark);
    armor([5.71,-2.19,-1.74],[7.2,-3.75,-5.2],.97,.43,[1,0,.2],rust);
    // Fixed forehead scales behind the mobile brow.
    armor([1.17,3.31,-.14],[3.36,6.8,-3.9],1.35,.61,[.3,1,1],rust);
    armor([1.29,2.1,.58],[4.6,5.91,-1.97],1.34,.66,[.3,1,1],red);
    armor([2.65,2.31,.39],[6.2,5.7,-2.24],1.12,.61,[.6,1,1],bright);
    armor([3.77,1.95,.06],[7.5,4.84,-3.45],1.29,.62,[.85,1,1],rust);
    armor([4.63,.52,-.72],[8.51,3.32,-3.1],1.08,.68,[.85,.35,1],red);
    armor([4.71,.28,-.15],[6.99,1.17,-3.38],.77,.63,[1,.24,.76],rust);
    armor([4.55,-.58,-.26],[7.2,.15,-3.34],.76,.57,[1,0,.86],red);
    armor([4.7,-1.54,-.51],[7.5,-1.83,-3.67],.68,.64,[1,.1,.7],rust);
    // Swept cheek plates overlap the sides of the snout.
    armor([1.89,-1.24,1.73],[4.93,-.94,.16],.56,.48,[.4,1,1],red);
    armor([2.36,-1.7,2.17],[6.18,-.71,-.53],.8,.59,[.7,.8,1],bright);
    armor([3.17,-2.43,2.26],[7.46,-1.03,-.78],.97,.57,[.9,.4,1],red);
    armor([4.03,-2.61,1.51],[8.7,-.92,-2.48],1,.58,[.9,.5,1],red);
    armor([4.61,-2.64,.47],[8.65,-3.92,-1.94],.93,.48,[1,0,1],rust);
    armor([3.68,-3.45,1.64],[7,-5.37,-1.72],.82,.48,[1,0,1],red);
    armor([3.39,-3.35,2.2],[6.38,-4.08,-.3],.75,.48,[1,0,.7],rust);

    for (let i=0;i<4;i++) {
      const z=3.16+i*1.45, y=-.63-i*.38;
      armor([.68,y-.19,z],[2.46,y+.31,z-2.15],.68,.37,[.38,1,.46],i%2?red:bright);
      armor([1.61,y-.71,z+.7],[3.52+(3-i)*.39,y-.36,z-2.42],.77,.41,[.75,1,.44],red);
    }

    // Side scales curve down the cheek to the corner of the jaw.
    armor([3.37,-3.56,4.81],[4.46,-2.26,1.83],.85,.41,[1,.27,.46],rust);
    armor([3.06,-4.23,6.58],[3.45,-2.51,3.65],.8,.32,[1,.29,.22],red);
    armor([3.03,-4.61,8.45],[3.32,-3.11,5.87],.65,.35,[1,.18,.35],red);
    // Nostril rims, vents, and a small raised spike at each corner of the nose.
    armor([1.09,-3.83,10.41],[2.88,-1.31,8.11],.95,.61,[.46,.54,1],bright);
    armor([1.28,-3.23,10.53],[2.56,-2.03,9.59],.397,.17,[.4,.5,1],ink);
    armor([.02,-5.5,10.75],[1.22,-3.31,10.57],.65,.14,[.2,0,1],red);
    armor([.89,-5.79,10.75],[2.85,-3.57,10.03],.81,.19,[.4,0,1],red);
    tine([2.79,-3.1,8.44],[3.43,-2.57,8.31],[3.39,-1.26,8.03],.44,red);
    // Ivory points along the outside of the upper lip.
    tine([1.96,-5.55,10.1],[2.31,-6.17,10.34],[2.21,-6.86,10.1],.31,ivory);
    for (const [x,y,z,h] of [[2.69,-4.98,9.6,1.73],[3.02,-4.81,8.12,1.08],
                                [2.94,-4.68,6.51,1.09],[2.96,-4.31,4.96,.98]]) {
      tine([x,y,z],[x+.39,y-.45*h,z+.18],[x+.1,y-h,z+.34],.32,ivory);
    }
  }
  return finish();
}

function mandible(material){
  const {loft,spike,plate,finish} = sculpture(material,true);
  // Overlapping scales on the throat expand with the cheeks.
  loft([[-3.9,.05,-4.2,-4.4],[-2,3.94,-4.15,-6.1],[.4,4.24,-4.1,-6.64],
    [2.6,3.54,-4.54,-6.52],[5.9,.2,-5.15,-5.95]],dark);
  for (let i=0;i<3;i++) {
    const z=3.65-i*1.5;
    plate([0,-6.04,z],[0,-6.58,z-2.78],2.8-i*.28,.45,[0,-1,.36],rust);
  }
  loft([[-4.3,.1,-3.68,-3.76],[-3.65,4.92,-3.06,-5.3],[-1.2,5.12,-3.32,-6.28],
    [1.56,4.27,-3.88,-6.31],[4.88,3.22,-4.94,-6.81],[7.67,3.03,-5.43,-7.28],
    [9.49,2.86,-5.82,-7.31],[10.18,2.04,-5.9,-7.17],[10.38,.01,-6.06,-6.57]],rust,.73);
  loft([[0,.01,-3.44,-3.61],[2.4,3.7,-3.86,-4.83],[6,2.86,-4.86,-5.81],
    [9.4,2.68,-5.56,-6.13],[10.26,1.6,-5.77,-6.23],[10.48,.01,-6,-6.13]],ink,.64);
  loft([[1,.01,-3.54,-3.64],[3.7,1.93,-3.98,-4.85],[7,1.86,-4.87,-5.52],
    [9.4,1.24,-5.51,-5.9],[9.72,.01,-5.74,-5.83]],0xa92944);
  for (const s of [-1,1]) {
    spike([s*1.32,-6.67,9.41],[s*1.5,-7.54,9.93],[s*1.21,-8.2,10.21],.65,red);
    spike([s*1.19,-6.33,10.18],[s*1.21,-5.93,10.68],[s*1.27,-5.31,10.81],.26,ivory);
    spike([s*3.67,-4.95,1.73],[s*5.9,-6.04,.25],[s*6.92,-7.12,-1.85],.91,red);
    for(let i=0;i<4;i++) {
      const z=8.86-i*1.62, x=2.76+Math.max(0,i-1)*.25, y=-6.66+i*.31;
      plate([s*x,y,z],[s*(x+.53),y+.77,z-2.17],.75,.46,[s,.1,.42],red);
      spike([s*(x-.26),y+.33,z-.47],[s*(x+.29),y+1.42,z-.46],
        [s*(x+.46),y+2.18,z-.65],.39,ivory);
    }
  }
  spike([0,-6.72,9.09],[0,-8,9.83],[0,-8.88,10.42],.91,rust);
  return finish();
}

// Each set of overlapping brow plates rotates around its own eye socket.
function dragonBrow(side, material) {
  const {plate,finish} = sculpture(material);
  const p = (x,y,z)=>[side*x,y,z];
  const armor = (a,b,w,h,n,c)=>plate(p(...a),p(...b),w,h,p(...n),c);
  armor([1.31,.17,.94],[5.72,1.58,-.24],.44,.41,[.4,.2,1],ink);
  armor([.67,.39,1.1],[2.23,3.44,.28],.81,.6,[.1,.25,1],red);
  armor([1.28,.13,.87],[4.56,3.51,.06],.91,.75,[.5,.4,1],bright);
  armor([2.55,.71,.74],[6.56,3.66,-1.21],.84,.71,[.6,.6,1],red);
  armor([4.26,1.08,-.15],[7.74,3.25,-2.37],.73,.48,[.7,.3,1],bright);
  const pivot = new THREE.Group();
  const brow = finish();
  brow.position.set(-side*3.25,-1,0);
  pivot.add(brow);
  return pivot;
}

function dragonEye(side,flash) {
  const material = new THREE.ShaderMaterial({
    uniforms:{
      open:{value:1},flash,side:{value:side},smile:{value:0},
      gaze:{value:new THREE.Vector2()}, tilt:{value:0}, lowerLid:{value:0},
    },
    side:THREE.DoubleSide,
    vertexShader:/* glsl */`
      varying vec2 pos;
      void main() {
        pos=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:/* glsl */`
      varying vec2 pos;
      uniform float side,open,flash,smile,tilt,lowerLid;
      uniform vec2 gaze;
      void main() {
        vec2 q=vec2(pos.x*side,pos.y);
        float width=1.-q.x*q.x;
        float arch=q.y-(.33+tilt)*q.x;
        if (abs(arch)>.86*width) discard;
        vec3 col=vec3(.047,.045,.058);
        float lid=abs(arch+.13*(1.-open)-lowerLid*width);
        float gap=.58*open*width;
        vec2 p=vec2(q.x+.06,q.y*.91)-gaze;
        float d=length(p);
        if (lid<gap) {
          float fibers=sin(atan(p.y,p.x)*42.+sin(d*21.));
          vec3 iris=mix(vec3(.82,.98,.36),vec3(.40,.63,.13),smoothstep(.16,.47,d));
          iris+=.052*fibers + vec3(.16,.20,.03)*smile;
          col=mix(iris,vec3(.14,.24,.085),smoothstep(.43,.5,d));
          col*=.65+.45*smoothstep(-.31,.12,-arch);
          col*=.1+.9*smoothstep(.09,.105,abs(p.x)+.63*p.y*p.y);
          col+=vec3(.86,1.,.76)*(1.-smoothstep(.065,.087,length(p-vec2(-side*.16,.16))));
          col+=vec3(1.,.20,.09)*flash;
        } else if(lid>gap+.07 && arch>0.) col=mix(vec3(.14,.055,.043),vec3(.51,.16,.12),1.-open);
        gl_FragColor=vec4(col,1.);
      }
    `,
  });
  const geo = new THREE.PlaneGeometry(4.15,2.86,18,8);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++) pos.setZ(i,.26-.061*pos.getX(i)**2-.07*pos.getY(i)**2);
  const eye = new THREE.Mesh(geo,material);
  eye.position.set(side*3.26,.085,.58);
  eye.rotation.y=side*.41;
  return eye;
}

// One additive pass for the soft tip halos and the drifting motes. Anchor
// them on the same curves as the horns, then let heat rise in view space.
function hornEmbers(curves,time,flash) {
  const positions=[], seeds=[];
  for (const curve of curves) {
    for (let i=0;i<7;i++) {
      const tip=curve.getPoint(i===0 ? .9 : .63+.058*i);
      positions.push(tip.x,tip.y,tip.z);
      seeds.push(i===0 ? 0 : seeds.length);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('seed',new THREE.Float32BufferAttribute(seeds,1));
  const viewport={value:new THREE.Vector2()};
  const material=new THREE.ShaderMaterial({
    uniforms:{time,flash,viewport},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:/* glsl */`
      attribute float seed;
      uniform vec2 viewport;
      uniform float time,flash;
      varying float light,halo;
      void main() {
        vec4 p=modelViewMatrix*vec4(position,1.);
        float scale=length(modelViewMatrix[1].xyz);
        float speed=fract(seed*.38197);
        float age=fract(seed*.75488+time*(.61+.52*speed));
        float drift=sin(seed*5.2+age*4.)*.57+sin(seed*2.1)*age;
        halo=1.-step(.5,seed);
        p.xy+=scale*(1.-halo)*vec2(drift*age,age*(2.6+speed*2.4));
        p.z+=scale*.42;
        gl_Position=projectionMatrix*p;
        float pixels=scale*viewport.y*projectionMatrix[1][1]*.5/max(.01,gl_Position.w);
        gl_PointSize=max(4.,pixels*mix(.68+.4*speed,4.2,halo));
        float fade=smoothstep(.03,.22,age)*(1.-smoothstep(.45,1.,age));
        light=mix(fade*(.8+.23*sin(seed+age*16.)),.32+.066*sin(time*3.+position.x),halo)
              *(1.+.55*flash);
      }
    `,
    fragmentShader:/* glsl */`
      varying float light,halo;
      void main() {
        vec2 q=gl_PointCoord*2.-1.;
        float d=dot(q,q);
        float core=(1.-halo)*exp(-dot(q*vec2(1.5,.8),q)*22.);
        vec3 glow=vec3(1.,.19,.016)*exp(-d*5.)+vec3(1.,.79,.27)*core;
        gl_FragColor=vec4(glow,light);
      }
    `,
  });
  const points=new THREE.Points(geo,material);
  points.onBeforeRender=renderer=>renderer.getDrawingBufferSize(viewport.value);
  return points;
}

export function createDragon() {
  const flash={value:0}, time={value:0};
  const leftFace={value:V()}, rightFace={value:V()};
  const paired = ['upperUp','lowerDown','stretch','dimple','press'];
  const uniforms = {
    flash,time,leftFace,rightFace,
    roll:{value:new THREE.Vector2()},shrug:{value:new THREE.Vector2()},
    puff:{value:0},mouthX:{value:0},pucker:{value:0},funnel:{value:0},seal:{value:0},
    protrusion:{value:0},
  };
  for (const key of paired) uniforms[key] = {value:new THREE.Vector2()};
  const material=new THREE.ShaderMaterial({
    vertexShader:vertex,fragmentShader:fragment,uniforms,
    vertexColors:true,side:THREE.DoubleSide,
  });
  const root=new THREE.Group(), cranium=new THREE.Group(), hinge=new THREE.Group();
  const eyes=[dragonEye(-1,flash),dragonEye(1,flash)];
  const brows=[dragonBrow(-1,material),dragonBrow(1,material)];
  const hotHorns=[];
  root.add(cranium);
  cranium.add(skull(material,hotHorns),hinge,...eyes,...brows);
  cranium.add(hornEmbers(hotHorns,time,flash));
  // Rotate around a pivot just below and behind the eyes.
  const lower=mandible(material);
  hinge.position.set(0,-3.55,-1.8);
  lower.position.copy(hinge.position).negate();
  hinge.add(lower);

  const pose={mouth:V(),leftEye:V(),rightEye:V(),halfGap:0,halfWidth:0};
  const chin=V();
  function update({center,orientation,size,preview,seconds,jaw,openness,smile,expression,energy}) {
    root.position.copy(center);
    // A shallower camera-space depth emulates a portrait lens on the very
    // close selfie camera. Preserve the muzzle length as the head turns.
    root.scale.set(size,size,size*.39);
    if (preview) {
      cranium.rotation.set(.12,-.98*Math.cos(seconds*.52),0,'YXZ');
      // Show the hinge in motion before the camera starts.
      jaw = Math.max(jaw,.54*Math.pow(Math.max(0,Math.sin(seconds*1.04)),6));
    } else cranium.quaternion.copy(orientation);
    flash.value=energy;
    time.value=seconds;
    // Show a raised brow and a scowl during the camera-free turntable.
    const arch = preview ? Math.max(0,Math.sin(seconds*1.04))**3 : 0;
    const scowl = preview ? Math.max(0,-Math.sin(seconds*1.04))**3 : 0;
    hinge.rotation.set(.49*THREE.MathUtils.smoothstep(jaw,.035,.88),
      .128*(expression?.jawX ?? 0),0,'YXZ');
    hinge.position.z=-1.8+1.33*(expression?.jawForward ?? 0);
    uniforms.puff.value=expression?.cheekPuff ?? 0;
    uniforms.mouthX.value=1.16*(expression?.mouthX ?? 0);
    uniforms.pucker.value=expression?.mouthPucker ?? 0;
    uniforms.funnel.value=expression?.mouthFunnel ?? 0;
    uniforms.seal.value=expression?.mouthClose ?? 0;
    const roundness=Math.max(uniforms.pucker.value,.73*uniforms.funnel.value);
    uniforms.protrusion.value=1.52*roundness+.38*uniforms.funnel.value;
    uniforms.roll.value.set(expression?.mouthRollUpper ?? 0,expression?.mouthRollLower ?? 0);
    uniforms.shrug.value.set(expression?.mouthShrugUpper ?? 0,expression?.mouthShrugLower ?? 0);
    for (const key of paired) {
      const demo = key==='upperUp' ? scowl : 0;
      uniforms[key].value.set(expression?.Left?.[key] ?? demo,expression?.Right?.[key] ?? demo);
    }
    eyes.forEach((eye,i)=>{
      const side = i===0 ? -1 : 1;
      const e = i===0 ? expression?.Left : expression?.Right;
      const inner = e?.inner ?? arch*.55;
      const outer = e?.outer ?? (i===0 ? arch : 0);
      const down = e?.down ?? scowl;
      const squint = e?.squint ?? 0;
      const wide = e?.wide ?? 0;
      const cheek = e?.cheek ?? smile;
      const curl = e?.curl ?? smile;
      const sneer = e?.sneer ?? 0;
      (i===0 ? leftFace : rightFace).value.set(cheek,curl,sneer);

      const lift = .73*inner + 1.34*outer + .29*wide - .56*down - .19*squint;
      const brow = brows[i];
      brow.position.set(side*(3.25-.34*down+.1*outer),1+lift,.23*down+.28*outer+.16*inner);
      brow.rotation.z=side*(.11*outer-.28*inner+.18*down);
      brow.rotation.x=-.09*outer+.12*down;

      const u = eye.material.uniforms;
      const aperture = preview ? 1 : (i===0 ? openness.y : openness.x);
      // A fully closed lid stays closed, even during a surprised expression.
      u.open.value=aperture * THREE.MathUtils.clamp(1+.36*wide+.15*inner+.12*outer
        -.33*down-.58*squint-.19*cheek,.18,1.39);
      u.tilt.value=.12*down-.19*inner-.11*wide;
      u.lowerLid.value=.19*cheek+.1*squint;
      u.smile.value=cheek;
      u.gaze.value.set(side*.39*(expression?.gazeX ?? 0),.24*(expression?.gazeY ?? 0));
    });
    if (!preview) {
      // The beam origins and bite point follow the same bones as the model.
      root.updateWorldMatrix(true,true);
      pose.leftEye.set(0,0,.26).applyMatrix4(eyes[1].matrixWorld);
      pose.rightEye.set(0,0,.26).applyMatrix4(eyes[0].matrixWorld);
      // Follow the muzzle and the shifted chin without counting lateral
      // jaw travel as a wider opening.
      const x=uniforms.mouthX.value, z=9.5+uniforms.protrusion.value;
      chin.set(x,-5.84,z).applyMatrix4(lower.matrix).applyMatrix4(hinge.matrix);
      pose.mouth.set(x,-5.58,z);
      pose.halfGap=.5*size*(pose.mouth.y-chin.y);
      pose.halfWidth=2.76*size;
      pose.mouth.lerp(chin,.5).applyMatrix4(cranium.matrixWorld);
    }
  }
  return {root,update,pose};
}
