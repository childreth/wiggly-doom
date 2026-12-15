// The upper and lower contours run in matching order, corner to corner.
// Pair them in 3D so the lids and lips meet even with a tilted head.
export const contours = [
  { top:[246,161,160,159,158,157,173], bottom:[7,163,144,145,153,154,155], corners:[33,133] },
  { top:[466,388,387,386,385,384,398], bottom:[249,390,373,374,380,381,382], corners:[263,362] },
  { top:[191,80,81,82,13,312,311,310,415], bottom:[95,88,178,87,14,317,402,318,324], corners:[78,308] },
];

function smoothstep(low, high, x) {
  const t = Math.min(1, Math.max(0, (x-low)/(high-low)));
  return t*t*(3-2*t);
}

function distance(a, b, aspect) {
  return Math.hypot((a.x-b.x)*aspect,a.y-b.y,a.z-b.z);
}

function follow(p, target, amount) {
  p.x += (target.x-p.x)*amount;
  p.y += (target.y-p.y)*amount;
  p.z += (target.z-p.z)*amount;
}

// Left and right follow the player's own sides in the mirrored camera view.
// Keep the shared inner-brow signal separate from each outer arch.
function expressionSide() {
  return {
    inner:0, outer:0, down:0, squint:0, wide:0, cheek:0, curl:0, sneer:0,
    dimple:0, stretch:0, upperUp:0, lowerDown:0, press:0,
  };
}

// Keep the jaw and lips independent. A lip pull can coexist with a jaw
// shift in the opposite direction, and neither should count as a bite.
const mouthSignals = [
  'cheekPuff','jawForward','mouthClose','mouthFunnel','mouthPucker',
  'mouthRollLower','mouthRollUpper','mouthShrugLower','mouthShrugUpper',
];

export function followExpression(pose, bs, brow, smile, amount) {
  const strength = value => smoothstep(.035,.72,value ?? 0);
  const fallbackSmile = bs.mouthSmileLeft == null && bs.mouthSmileRight == null ? smile : 0;
  for (const side of ['Left','Right']) {
    const p = pose[side];
    const lift = strength(bs['mouthSmile'+side] ?? fallbackSmile);
    const frown = strength(bs['mouthFrown'+side]);
    p.inner += (strength(brow)-p.inner)*amount;
    p.outer += (strength(bs['browOuterUp'+side])-p.outer)*amount;
    p.down += (strength(bs['browDown'+side])-p.down)*amount;
    p.squint += (strength(bs['eyeSquint'+side])-p.squint)*amount;
    p.wide += (strength(bs['eyeWide'+side])-p.wide)*amount;
    p.cheek += (Math.max(lift, strength(bs['cheekSquint'+side]))-p.cheek)*amount;
    p.curl += (lift-frown-p.curl)*amount;
    p.sneer += (strength(bs['noseSneer'+side])-p.sneer)*amount;
    p.dimple += (strength(bs['mouthDimple'+side])-p.dimple)*amount;
    p.stretch += (strength(bs['mouthStretch'+side])-p.stretch)*amount;
    p.upperUp += (strength(bs['mouthUpperUp'+side])-p.upperUp)*amount;
    p.lowerDown += (strength(bs['mouthLowerDown'+side])-p.lowerDown)*amount;
    p.press += (strength(bs['mouthPress'+side])-p.press)*amount;
  }
  for (const key of mouthSignals) pose[key] += (strength(bs[key])-pose[key])*amount;
  pose.jawX += (strength(bs.jawRight)-strength(bs.jawLeft)-pose.jawX)*amount;
  pose.mouthX += (strength(bs.mouthRight)-strength(bs.mouthLeft)-pose.mouthX)*amount;
  // Combine both eyes so the two pupils stay coordinated through a wink.
  const x = (bs.eyeLookOutRight ?? 0) + (bs.eyeLookInLeft ?? 0)
          - (bs.eyeLookInRight ?? 0) - (bs.eyeLookOutLeft ?? 0);
  const y = (bs.eyeLookUpLeft ?? 0) + (bs.eyeLookUpRight ?? 0)
          - (bs.eyeLookDownLeft ?? 0) - (bs.eyeLookDownRight ?? 0);
  pose.gazeX += (Math.tanh(x)-pose.gazeX)*amount;
  pose.gazeY += (Math.tanh(y)-pose.gazeY)*amount;
}

export function createExpression() {
  const expression = {Left:expressionSide(), Right:expressionSide(), gazeX:0, gazeY:0, jawX:0, mouthX:0};
  for (const key of mouthSignals) expression[key] = 0;
  return expression;
}

export function createFaceMotion() {
  const points = [], targets = [];
  let lastSample, lastTime;
  const expression = createExpression();
  const state = {points, jaw:0, brow:0, smile:0, expression};
  const response = [0,0,0];
  const region = new Uint8Array(478);
  contours.forEach(({top,bottom},index)=>{
    for (const i of [...top,...bottom]) region[i] = index+1;
  });
  // Keep the lip outline moving together with its inner edge.
  for (const i of [0,11,12,15,16,17,37,39,40,61,84,91,146,181,185,267,269,270,291,314,321,375,405,409]) {
    region[i] = 3;
  }

  function prepare(sample, aspect, blink, jaw) {
    if (sample.length !== points.length) {
      points.length = targets.length = 0;
      for (const {x,y,z} of sample) {
        points.push({x,y,z});
        targets.push({x,y,z});
      }
    }
    for (let i=0;i<sample.length;i++) Object.assign(targets[i],sample[i]);
    contours.forEach(({top,bottom,corners},index)=>{
      const mid = top.length >> 1;
      const width = distance(sample[corners[0]],sample[corners[1]],aspect);
      const gap = distance(sample[top[mid]],sample[bottom[mid]],aspect) / Math.max(width,.001);
      // A blink score alone can't determine which eye to close. Gate each lid
      // by its measured opening so a wink leaves the other eye alone.
      const seal = index===2
        ? (1-smoothstep(.018,.065,gap))*(1-smoothstep(.02,.13,jaw))
        : Math.max(1-smoothstep(.045,.11,gap),
            smoothstep(.30,.68,blink)*(1-smoothstep(.10,.19,gap)));
      const upperShare = index===2 ? .5 : .72;
      for (let j=0;j<top.length;j++) {
        follow(targets[top[j]],sample[bottom[j]],seal*upperShare);
        follow(targets[bottom[j]],sample[top[j]],seal*(1-upperShare));
      }
      response[index] = seal;
    });
  }

  function update(sample, now, aspect, blink, jaw, brow, smile, blendshapes = {}) {
    if (!sample) {
      lastSample = null;
      return null;
    }
    const reset = !lastSample || now-lastTime > 200 || points.length !== sample.length;
    const dt = reset ? 0 : Math.max(0,now-lastTime);
    if (reset || lastSample !== sample) prepare(sample,aspect,blink,jaw);
    lastSample = sample;
    lastTime = now;

    // Millisecond time constants keep movement consistent at different refresh
    // rates. Suppress small tremors but shorten the lag on deliberate motion.
    const blend = ms => reset ? 1 : 1-Math.exp(-dt/ms);
    const span = Math.max(.01,distance(sample[234],sample[454],aspect));
    const movement = distance(points[1],targets[1],aspect)/span;
    const body = blend(60-40*smoothstep(.003,.055,movement));
    const jawChange = smoothstep(.01,.22,Math.abs(state.jaw-jaw));
    const lips = Math.max(body,blend(43-22*jawChange));
    const eyeA = Math.max(body,blend(26-16*response[0]));
    const eyeB = Math.max(body,blend(26-16*response[1]));
    for (let i=0;i<points.length;i++) {
      const part = region[i];
      follow(points[i],targets[i],part===1 ? eyeA : part===2 ? eyeB : part===3 ? lips : body);
    }
    state.jaw += (jaw-state.jaw)*lips;
    state.brow += (brow-state.brow)*blend(55);
    state.smile += (smile-state.smile)*blend(55);
    followExpression(expression,blendshapes,brow,smile,blend(53));
    return state;
  }
  return update;
}
