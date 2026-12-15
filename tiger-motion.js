import { restXYZ } from './models/reference-face.js';
import { contours, createExpression, followExpression } from './face-motion.js';

// Compute falloffs on the neutral face once. They follow the same landmarks
// through smiles, head turns and changes in camera distance.
const regions = Array.from({length:restXYZ.length/3},(_,i)=>{
  let x=restXYZ[3*i], y=restXYZ[3*i+1];
  const upper=y>-4.25;
  let seam=false;
  // Both sides of a seam share the same falloffs. Otherwise exaggerated
  // cheek and brow motion can split an already closed eye or mouth.
  for (const {top,bottom} of contours) {
    const pair=Math.max(top.indexOf(i),bottom.indexOf(i));
    if (pair<0) continue;
    x=(restXYZ[3*top[pair]]+restXYZ[3*bottom[pair]])*.5;
    y=(restXYZ[3*top[pair]+1]+restXYZ[3*bottom[pair]+1])*.5;
    seam=true;
    break;
  }
  const a=Math.abs(x);
  const patch=(cx,cy,w,h)=>Math.exp(-(((a-cx)/w)**2+((y-cy)/h)**2));
  return {
    x, a, upper, seam, brow:patch(3.5,4.7,2.55,1.08), outer:Math.min(1,Math.max(0,(a-1.6)/3)),
    cheek:patch(4.88,-2.12,2.83,2.48), pad:patch(1.83,-2.78,1.68,1.21),
    nose:patch(1.03,-1.25,1.17,.94), corner:patch(2.38,-4.29,1.27,1.15),
    muzzle:patch(0,-3.96,3.22,1.94), lip:patch(.77,-4.25,1.58,.95),
    chin:patch(0,-6.17,4.79,2.19),
  };
});

// Change the measured gap around its midpoint. An eye or lip seam that
// already closed in the camera sample stays closed under the adjustment.
function scaleGap(points,{top,bottom},factor) {
  for (let i=0;i<top.length;i++) {
    for (let k=0;k<3;k++) {
      const a=3*top[i]+k, b=3*bottom[i]+k;
      const delta=.5*(points[a]-points[b])*(factor-1);
      points[a]+=delta;
      points[b]-=delta;
    }
  }
}

export function snarl(side) {
  return Math.min(1,side.upperUp+.68*side.sneer);
}

export function poseTiger(points,pose,mirror,size,X,Y,Z) {
  const {Left,Right,cheekPuff:puff,mouthFunnel:funnel,mouthPucker:pucker}=pose;
  const round=Math.max(pucker,.74*funnel);
  const seal=Math.max(pose.mouthClose,.58*(Left.press+Right.press));
  scaleGap(points,contours[2],1-.72*Math.min(1,seal));
  for (let side=0;side<2;side++) {
    const e=(side===0 ? -mirror : mirror)<0 ? Left : Right;
    scaleGap(points,contours[side],1+.38*e.wide-.47*e.squint-.17*e.down-.12*e.cheek);
  }

  // The camera supplies the underlying jaw opening and head pose. Add
  // smaller feline movements in head coordinates before subdivision.
  for (let i=0;i<regions.length;i++) {
    const {x,a,upper,seam,brow,outer,cheek,pad,nose,corner,muzzle,lip,chin}=regions[i];
    const sign=Math.sign(x)*mirror;
    const e=sign<0 ? Left : Right;
    const bare=a ? snarl(e) : .5*(snarl(Left)+snarl(Right));
    const lowerDown=a ? e.lowerDown : .5*(Left.lowerDown+Right.lowerDown);
    const blend=seam ? .5 : upper ? 0 : 1;
    const roll=(1-blend)*pose.mouthRollUpper+blend*pose.mouthRollLower;
    const shrug=(1-blend)*pose.mouthShrugUpper+blend*pose.mouthShrugLower;
    const lift=(1-outer)*e.inner+outer*e.outer;
    const jaw=chin*blend;
    const pull=Math.min(1,a/1.35);
    const dx=.53*pose.jawX*jaw+.58*pose.mouthX*muzzle+sign*(
      cheek*(.39+1.38*puff+.28*e.cheek)+pad*(.24+.37*puff)+.21*nose*e.sneer
      +corner*(.52*e.stretch-.2*e.dimple+.16*e.curl)
      -brow*.36*e.down-pull*muzzle*(.79*round+.18*e.press));
    const dy=brow*(.78*lift-.59*e.down)+.53*e.cheek*cheek+.41*e.sneer*nose
      +corner*(.68*e.curl+.24*e.dimple)+pad*.39*bare
      +lip*(.21*(pose.mouthShrugUpper+pose.mouthShrugLower)
        +(upper ? .77*bare : -.49*lowerDown)+(upper ? 1 : -1)*(.32*funnel+(seam ? 0 : .11*roll)));
    const dz=cheek*(.16+1.12*puff+.26*e.cheek)+pad*(.85+.41*puff+.22*bare)
      +chin*.62*pose.jawForward+corner*(.12-.48*e.dimple)
      +muzzle*(.23+.84*round+.19*funnel)+lip*(.27*shrug-.39*roll+.23*e.press)
      +brow*(.22*e.down+.13*lift);
    points[3*i]   += size*(X.x*dx+Y.x*dy+Z.x*dz);
    points[3*i+1] += size*(X.y*dx+Y.y*dy+Z.y*dz);
    points[3*i+2] += size*(X.z*dx+Y.z*dy+Z.z*dz);
  }
}

// A short look around, a raised ear and a snarl for the camera-free preview.
export function createTigerPreview() {
  const pose=createExpression();
  return seconds=>{
    const beat=Math.sin(seconds*1.16);
    const perk=Math.max(0,beat)**3, growl=Math.max(0,-beat)**5;
    followExpression(pose,{
      browOuterUpLeft:.81*perk, browDownLeft:.52*growl, browDownRight:.56*growl,
      noseSneerLeft:.55*growl, noseSneerRight:.63*growl,
      mouthUpperUpLeft:.67*growl, mouthUpperUpRight:.76*growl,
    },.21*perk,0,1);
    pose.gazeX=.56*Math.sin(seconds*1.58);
    return pose;
  };
}
