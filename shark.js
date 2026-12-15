// Head coordinates match the dragon rig. Y points up, Z runs down the snout.
const V=(...args)=>new THREE.Vector3(...args);
const steel=0x43799b, slate=0x244561, ice=0xe5f4ed, shadow=0x091527;
const gum=0xa44254, throat=0x240c20, enamel=0xfff6db;
const TAU=2*Math.PI;

// Batch the skin, fins, gills and teeth into one draw per moving jaw.
function sculpture(material) {
  const xyz=[],rgb=[],indices=[];
  const tint=new THREE.Color();
  function surface(rows,columns,sample) {
    const start=xyz.length/3;
    for (let j=0;j<rows;j++) {
      for (let i=0;i<columns;i++) {
        const [x,y,z,color,shade=1]=sample(j,TAU*i/columns);
        xyz.push(x,y,z);
        tint.set(color).convertLinearToSRGB().multiplyScalar(shade);
        rgb.push(tint.r,tint.g,tint.b);
        if (!j) continue;
        const a=start+(j-1)*columns+i,b=start+(j-1)*columns+(i+1)%columns;
        indices.push(a,b,b+columns,a,b+columns,a+columns);
      }
    }
  }
  // Elliptical cross sections along each axis give the fins a thin trailing edge.
  function fin(sections,side=0) {
    surface(sections.length,24,(i,a)=>{
      const [along,width,z,depth,color]=sections[i];
      const cross=width*Math.cos(a)*(1+.42*Math.sin(a));
      return [side ? side*along : cross,side ? cross-2.9-.35*(along-6) : along,z+depth*Math.sin(a),color];
    });
  }
  function oval(center,width,height,depth,yaw,roll,color) {
    surface(11,20,(j,a)=>{
      const b=Math.PI*(j/10-.5);
      const x=width*Math.cos(a)*Math.cos(b),y=height*Math.sin(b),z=depth*Math.sin(a)*Math.cos(b);
      const u=x*Math.cos(roll)-y*Math.sin(roll);
      return [center[0]+u*Math.cos(yaw)+z*Math.sin(yaw),
        center[1]+x*Math.sin(roll)+y*Math.cos(roll),
        center[2]-u*Math.sin(yaw)+z*Math.cos(yaw),color];
    });
  }
  function finish() {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo,material);
  }
  return {surface,fin,oval,finish};
}

// A horseshoe of interlocking, slightly swept triangular teeth. Both racks
// share the curvature of the mouth seam and travel with their own jaw.
function teeth(surface,lower) {
  const rows=[[.05,1,.14],[.27,.84,.18],[.72,.37,.095],[1,.012,.01]];
  for (let i=-10;i<=(lower?10:9);i++) {
    const t=(i+(lower ? 0 : .5))*.134;
    const s=Math.sin(t),c=Math.cos(t);
    const length=(lower ? 1.03 : 1.22)*(.55+.45*c)*(1+.11*Math.cos(i*3.1));
    const y=-1.46-1.69*c**1.6-(lower ? 1.48*c+.11 : -.1);
    surface(rows.length,8,(j,a)=>{
      const [k,w,d]=rows[j];
      const along=w*(.48+.09*s*s)*Math.cos(a)-.17*s*k;
      const radius=d*Math.sin(a)-.19*k-(lower ? .29 : 0);
      return [(6.68+radius)*s+along*c,y+(lower ? 1 : -1)*length*k,
        (8.28+radius)*c-along*s,enamel,.76+.24*k];
    });
  }
}

function skull(material) {
  const {surface,fin,oval,finish}=sculpture(material);
  // Half width, nose, tail, height at nose, height at back, color.
  const rings=[
    [.02,.02,.02,-1.32,-1.32,throat],[4.2,4.7,7,-1.93,-5.1,throat],
    [6.1,7.47,10,-3.13,-4.45,throat],[6.48,8,11,-3.21,-4.18,gum],
    [6.77,8.41,11.23,-3.16,-4.01,0x5b263a],[6.95,8.62,11.5,-3.04,-3.84,shadow],
    [7.13,9.23,11.86,-2.75,-3.25,ice],[7.38,10.12,12.2,-2.13,-2.16,ice],
    [7.51,10.55,12.28,-1.55,-1.5,0xb6d9e1],[7.56,10.64,12.31,-1.38,-1.27,steel],
    [7.62,10.57,12.42,-.88,-.54,steel],[7.55,10.03,12.28,-.28,.97,steel],
    [7.23,8.59,11.96,.61,2.06,steel],[6.63,6.54,11.52,1.65,3.29,steel],
    [5.67,4.31,10.82,2.74,4.37,steel],[4.28,1.92,9.94,3.96,5.14,slate],
    [2.55,-.49,8.25,4.93,5.56,slate],[.03,-4.39,4.45,5.64,5.65,slate],
  ];
  const sideHeights=[-1.28,-.94,-.52,-.28,.23,1.32,2.42,3.39,4.2,4.86,5.37,5.64];
  surface(rings.length,96,(i,a)=>{
    const [w,front,back,y,b,col]=rings[i],c=Math.cos(a);
    const side=i<6 ? -1.46 : sideHeights[i-6];
    const h=i<6&&c>0 ? side+(y-side)*c**1.6 : side+((c>0?y:b)-side)*c*c;
    const edge=i===8||i===9 ? .105*Math.sin(13*a)*Math.sin(7*a) : 0;
    const offset=Math.min(1,Math.max(0,(i-12)/4));
    const z=(front+back)*.5*c+(front-back)*.5*(offset+(1-offset)*c*c);
    const belly=i<6 && c<0;
    const depth=belly ? 1.95*Math.sin(-c*Math.PI)*(1-i/6) : 0;
    return [w*Math.sin(a),h+edge-depth,z,belly ? ice : col];
  });
  teeth(surface,false);
  fin([[3.8,1.33,-5.5,6.1,steel],[5.7,1.1,-5.98,4.7,steel],
    [7.15,.78,-6.21,3.07,steel],[9.7,.44,-7.16,1.56,steel],
    [11.13,.19,-8.14,.67,slate],[11.59,.018,-8.85,.025,slate]]);
  for (const s of [-1,1]) {
    fin([[4.52,.88,-4.31,4.6,slate],[7,.87,-5.27,4.03,steel],
      [8.9,.54,-6.1,2.68,steel],[11.27,.27,-8.53,1.47,steel],
      [13.1,.024,-11.86,.045,slate]],s);
    // Paired nares, sensory pits and swept eye ridges.
    oval([s*2.74,-1.32,9.93],.65,.185,.22,s*.51,s*.32,shadow);
    for(let i=0;i<6;i++){
      const x=1.04+i*.41;
      oval([s*x,-1.8-.15*Math.sin(i*.78),10.42-.083*x*x],.066,.06,.1,0,0,slate);
    }
    oval([s*5.15,.58,7.08],1.72,1.61,1.12,s*.64,0,slate);
    oval([s*5.16,1.83,6.96],2.25,.49,.95,s*.73,s*.34,steel);
    for(let i=0;i<5;i++) {
      const z=-.84-i*.92;
      const x=7.61-.024*z*z;
      oval([s*x,.05,z],.13,1.64-i*.071,.17,s*1.57,s*-.22,shadow);
    }
  }
  return finish();
}

function mandible(material) {
  const {surface,finish}=sculpture(material);
  const rings=[
    [.01,.01,-5.15,ice],[3.4,5.45,-6.28,ice],[5.32,7.46,-6.16,ice],
    [6.31,8.22,-5.62,ice],[6.73,8.55,-4.97,ice],[6.87,8.57,-4.61,shadow],
    [6.61,8.29,-4.53,gum],[6.13,7.78,-4.56,gum],[5.79,7.31,-4.69,throat],
    [4.4,5.64,-4.3,throat],[2.85,4.49,-4.24,0x8d2944],[.01,.01,-3.43,throat],
  ];
  surface(rings.length,96,(j,a)=>{
    const [w,d,y,col]=rings[j],c=Math.cos(a);
    const side=j<5 ? -1.7-(5-j)*.61 : -1.62;
    const rear=Math.max(0,-c);
    const height=j===0 || j===rings.length-1 ? y : side+(y-side)*Math.max(0,c)**1.4;
    return [w*Math.sin(a),height-.44*rear*Math.min(1,w),
      (c>0?d:.49*d)*c,c<0 ? ice : col];
  });
  teeth(surface,true);
  return finish();
}

function skin(flash) {
  return new THREE.ShaderMaterial({
    side:THREE.DoubleSide,vertexColors:true,
    uniforms:{flash,curl:{value:new THREE.Vector2()},puff:{value:0},pucker:{value:0}},
    vertexShader:/* glsl */`
      uniform vec2 curl;
      uniform float puff,pucker;
      varying vec3 tint,N,view,local;
      void main(){
        local=position;
        vec3 p=position;
        float cheek=smoothstep(2.,6.,abs(p.x))*(1.-smoothstep(.2,4.,abs(p.y+1.85)))
                    *smoothstep(-3.,1.,p.z)*(1.-smoothstep(4.,8.,p.z));
        p.y+=cheek*mix(curl.x,curl.y,smoothstep(-1.,1.,p.x))*1.14;
        p.x+=sign(p.x)*cheek*.87*puff;
        p.x*=1.-.16*pucker*smoothstep(3.,9.,p.z);
        vec4 mv=modelViewMatrix*vec4(p,1.);
        view=-mv.xyz;
        N=normalMatrix*normal;
        tint=color;
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader:/* glsl */`
      varying vec3 tint,N,view,local;
      uniform float flash;
      void main(){
        vec3 n=normalize(N),v=normalize(view);
        if(dot(n,v)<0.)n=-n;
        vec3 l=normalize(vec3(-.5,.88,.72));
        float diffuse=max(0.,dot(n,l));
        float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
        float gloss=max(0.,dot(n,normalize(l+v)));
        vec3 c=tint*(.61+.51*diffuse);
        float blue=smoothstep(.05,.29,tint.b-tint.r);
        c+=blue*(vec3(.2,.45,.61)*rim+vec3(.48,.78,1.)*(.34*pow(gloss,54.)+.12*pow(gloss,12.)));
        vec3 lens=vec3(abs(local.x),local.yz)-vec3(5.46,.62,7.78);
        c+=vec3(.78,.016,.018)*(.13+flash)*exp(-.26*dot(lens,lens));
        gl_FragColor=vec4(c,1.);
      }
    `,
  });
}

// A convex black glass lens inside concentric brushed metal rings.
function laserEye(side,flash) {
  const geo=new THREE.CircleGeometry(1.48,64);
  const p=geo.attributes.position;
  p.setZ(0,.62);
  const material=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,
    uniforms:{side:{value:side},flash,open:{value:1},gaze:{value:new THREE.Vector2()},tilt:{value:0}},
    vertexShader:/* glsl */`
      varying vec2 lens;
      void main(){
        lens=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:/* glsl */`
      varying vec2 lens;
      uniform float side,open,flash,tilt;
      uniform vec2 gaze;
      void main(){
        vec2 q=lens;
        float r=length(q);
        float angle=atan(q.y,q.x);
        float metal=.55+.31*sin(angle*2.-.63)+.1*cos(angle*6.);
        vec3 c=vec3(.012,.027,.048);
        if(r>.79 && r<.965) c=vec3(.39,.56,.69)*metal;
        if(r>.82 && r<.93) c*=.39;
        if(r>.83 && r<.91 && cos(angle*16.)>.46)c*=.22;
        if(r<.76){
          float lid=q.y-side*q.x*tilt;
          c=vec3(.064,.12,.16)*(.8+lid*.38);
          if(abs(lid)<open*.8){
            vec2 a=q-gaze;
            float d=length(a);
            float beam=.62+.38*flash;
            float ring=exp(-abs(d-.4)*37.);
            float glint=1.-smoothstep(.08,.13,length(q-vec2(-.29,.34)));
            c=vec3(.05,.005,.016)+vec3(1.,.025,.012)*(ring+beam*exp(-d*d*11.));
            c+=vec3(1.,.66,.45)*exp(-d*d*78.)+glint*vec3(.83,.91,1.);
            c+=flash*vec3(1.,.23,.15);
          }
        }
        if(r>.72 && r<.77)c+=vec3(1.,.024,.008)*(.55+flash);
        gl_FragColor=vec4(c,1.);
      }
    `,
  });
  const eye=new THREE.Mesh(geo,material);
  eye.position.set(side*5.46,.62,7.78);
  eye.rotation.y=side*.55;
  return eye;
}

export function createShark() {
  const flash={value:0},material=skin(flash);
  const root=new THREE.Group(),head=new THREE.Group(),hinge=new THREE.Group();
  const jawMesh=mandible(material);
  const eyes=[laserEye(-1,flash),laserEye(1,flash)];
  root.add(head);
  head.add(skull(material),hinge,...eyes);
  hinge.position.set(0,-1.64,0);
  jawMesh.position.y=1.64;
  hinge.add(jawMesh);
  const pose={leftEye:V(),rightEye:V(),mouth:V(),halfGap:0,halfWidth:0};
  const chin=V();
  function update({center,orientation,size,preview,seconds,jaw,expression,openness,energy,smile}) {
    root.position.copy(center);
    root.scale.set(size,size,size*.4);
    if(preview) {
      head.rotation.set(.06,.79*Math.sin(seconds*.8),.045*Math.sin(seconds*1.6),'YXZ');
      jaw=.68*Math.max(0,Math.cos(seconds*1.6))**4;
    } else head.quaternion.copy(orientation);
    flash.value=energy;
    hinge.rotation.set(.61*THREE.MathUtils.smoothstep(jaw,.045,.88),.13*(expression?.jawX??0),0,'YXZ');
    hinge.position.z=.87*(expression?.jawForward??0);
    material.uniforms.puff.value=expression?.cheekPuff??0;
    material.uniforms.pucker.value=Math.max(expression?.mouthPucker??0,expression?.mouthFunnel??0);
    root.updateWorldMatrix(true,true);
    eyes.forEach((eye,i)=>{
      const e=i===0 ? expression?.Left : expression?.Right;
      const u=eye.material.uniforms;
      u.open.value=(preview ? 1 : i===0 ? openness.y : openness.x)*
        (1-.56*(e?.squint??0)-.23*(e?.down??0)+.18*(e?.wide??0));
      u.tilt.value=.21+.35*(e?.down??0)-.18*(e?.inner??0)+.15*(e?.outer??0);
      u.gaze.value.set(.21*(expression?.gazeX??0),.14*(expression?.gazeY??0));
      material.uniforms.curl.value.setComponent(i,(e?.curl??smile)+.36*(e?.sneer??0));
      const gaze=u.gaze.value;
      (i===0 ? pose.rightEye : pose.leftEye).set(1.48*gaze.x,1.48*gaze.y,.62*(1-gaze.length()))
        .applyMatrix4(eye.matrixWorld);
    });
    chin.set(0,-4.53,8.35).applyMatrix4(jawMesh.matrix).applyMatrix4(hinge.matrix);
    pose.mouth.set(0,-3.15,8.35);
    pose.halfGap=.5*size*(pose.mouth.y-chin.y);
    pose.halfWidth=4.52*size;
    pose.mouth.lerp(chin,.5).applyMatrix4(head.matrixWorld);
  }
  return {root,update,pose};
}
