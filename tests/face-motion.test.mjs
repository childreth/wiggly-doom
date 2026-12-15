import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFaceMotion, contours} from '../face-motion.js';
import {poseTiger, createTigerPreview} from '../tiger-motion.js';
import {createFaceMesh} from '../face-mesh.js';
import {restXYZ} from '../models/reference-face.js';

function sample() {
  return Array.from({length:468}, (_,i)=>({
    x:.5+restXYZ[3*i]/40, y:.5-restXYZ[3*i+1]/40, z:-restXYZ[3*i+2]/40,
  }));
}

function tiger(scores, mirror=1, closed=false) {
  const {expression}=createFaceMotion()(sample(),0,1,0,0,0,0,scores);
  const points=Float32Array.from(restXYZ,(n,i)=>i%3===0 ? n*mirror : n);
  if (closed) {
    for (const {top,bottom} of contours) top.forEach((u,i)=>{
      points.copyWithin(bottom[i]*3,u*3,u*3+3);
    });
  }
  poseTiger(points,expression,mirror,1,{x:1,y:0,z:0},{x:0,y:1,z:0},{x:0,y:0,z:1});
  assert.ok(points.every(Number.isFinite));
  return points;
}

test('tiger keeps a wink and closed lips sealed during a cheek puff and jaw shift',()=>{
  const face=tiger({cheekPuff:1,eyeWideLeft:1,browDownRight:.9,mouthRollUpper:.9,
    mouthSmileLeft:.83,jawLeft:.79,mouthRight:.4,mouthPressRight:.72},-1,true);
  for (const {top,bottom} of contours) top.forEach((u,i)=>{
    assert.deepEqual(face.slice(u*3,u*3+3),face.slice(bottom[i]*3,bottom[i]*3+3));
  });
  assert.ok(face[187*3]>tiger({ },-1)[187*3]+1);
});

test('a left snarl exposes just the corresponding fang in preview and mirrored tracking',()=>{
  for (const mirror of [-1,1]) {
    const face=tiger({mouthUpperUpLeft:.83,noseSneerLeft:.6},mirror,true);
    const gap=(a,b)=>face[a*3+1]-face[b*3+1];
    const gaps=[gap(80,88),gap(310,318)];
    if (mirror<0) gaps.reverse();
    assert.ok(gaps[0]>.44);
    assert.equal(gaps[1],0);
  }
});

test('tiger preview alternates between ear lift and snarl and returns to rest',()=>{
  const preview=createTigerPreview();
  assert.ok(preview(Math.PI/2/1.16).Left.outer>.9);
  assert.ok(preview(Math.PI*1.5/1.16).Right.upperUp>.9);
  const pose=preview(0);
  assert.deepEqual([pose.Left.outer,pose.Right.upperUp,pose.gazeX],[0,0,0]);
});

test('refinement keeps corners and does not stretch the upper lip with the jaw',()=>{
  const {rest,refine,groups} = createFaceMesh();
  assert.equal(rest.length,1833*3);
  assert.ok(rest.every(Number.isFinite));
  assert.equal(groups.flat().length,3592*3);
  const inside = restXYZ.slice();
  inside[14*3+1] -= 2;
  const out = new Float32Array(rest.length);
  refine(inside,out);
  assert.equal(out[13*3+1],rest[13*3+1]);
  assert.ok(out[14*3+1] < rest[14*3+1]-1);
  for (const i of [33,133,263,362,78,308]) {
    assert.equal(out[i*3],Math.fround(restXYZ[i*3]));
  }
});

test('the filter damps jitter between samples and resets after tracking loss',()=>{
  const update = createFaceMotion();
  const still = sample(), moved = sample();
  update(still,0,1,0,0,0,0);
  moved[1].x += .0007;
  const first = update(moved,16,1,0,0,0,0).points[1].x;
  assert.ok(first > still[1].x && first < still[1].x+.00035);
  assert.ok(update(moved,32,1,0,0,0,0).points[1].x > first);
  assert.equal(update(null,48,1,0,0,0,0),null);
  assert.equal(update(still,64,1,0,0,0,0).points[1].x,still[1].x);
});

test('each brow, cheek and eye moves independently of the jaw',()=>{
  const update = createFaceMotion();
  const {expression, jaw} = update(sample(),0,1,0,0,.4,.4,{
    browOuterUpLeft:.8, browDownRight:.9, eyeWideLeft:.8, eyeSquintRight:.8,
    mouthSmileLeft:.8, mouthFrownRight:.8, noseSneerRight:.8,
    eyeLookOutLeft:.5, eyeLookInRight:.5, eyeLookUpLeft:.3, eyeLookUpRight:.3,
  });
  const {Left,Right,gazeX,gazeY} = expression;
  assert.ok(Left.inner > 0 && Left.inner === Right.inner);
  assert.deepEqual([Left.outer,Left.down,Right.outer,Right.down],[1,0,0,1]);
  assert.deepEqual([Left.wide,Left.squint,Right.wide,Right.squint],[1,0,0,1]);
  assert.deepEqual([Left.cheek,Left.curl,Left.sneer],[1,1,0]);
  assert.deepEqual([Right.cheek,Right.curl,Right.sneer],[0,-1,1]);
  assert.ok(gazeX < 0 && gazeY > 0);
  assert.equal(jaw,0);
});

test('brow movement is smoothed consistently and resets when tracking returns',()=>{
  for (const hz of [30,60,120]) {
    const update = createFaceMotion(), face = sample();
    update(face,0,1,0,0,0,0);
    let lift;
    for (let i=1;i<=hz/10;i++) {
      lift = update(face,1000*i/hz,1,0,0,0,0,{browOuterUpRight:.8}).expression.Right.outer;
    }
    assert.ok(lift>.8 && lift<.9);
    const falling = update(face,116,1,0,0,0,0).expression.Right.outer;
    assert.ok(falling>0 && falling<lift);
    update(null,132,1,0,0,0,0);
    assert.equal(update(face,148,1,0,0,0,0).expression.Right.outer,0);
  }
});

test('new cheek, lip and jaw signals affect the intended side without opening the jaw',()=>{
  const face = sample();
  const read = scores => createFaceMotion()(face,0,1,0,0,0,0,scores);
  const rest = read({}).expression;
  function check(signal, key, value, side) {
    const {expression, jaw} = read({[signal]:1});
    const expected = structuredClone(rest);
    (side ? expected[side] : expected)[key] = value;
    assert.deepEqual(expression,expected,signal);
    assert.equal(jaw,0,signal);
  }
  for (const name of ['cheekPuff','jawForward','mouthClose','mouthPucker','mouthFunnel',
                      'mouthRollLower','mouthRollUpper','mouthShrugLower','mouthShrugUpper']) {
    check(name,name,1);
  }
  for (const side of ['Left','Right']) {
    check('jaw'+side,'jawX',side==='Left' ? -1 : 1);
    check('mouth'+side,'mouthX',side==='Left' ? -1 : 1);
    for (const name of ['Dimple','Stretch','LowerDown','UpperUp','Press']) {
      check('mouth'+name+side,name[0].toLowerCase()+name.slice(1),1,side);
    }
  }
});

test('lip and jaw shifts can oppose each other and relax after a lost signal',()=>{
  const face = sample(), update = createFaceMotion();
  const scores = {jawLeft:.9,mouthRight:.8,cheekPuff:.95,mouthUpperUpRight:.9};
  const pose = update(face,0,1,0,0,0,0,scores).expression;
  assert.deepEqual([pose.jawX,pose.mouthX,pose.cheekPuff,pose.Right.upperUp],[-1,1,1,1]);
  update(face,32,1,0,0,0,0,{});
  assert.ok(pose.jawX<0 && pose.jawX>-1);
  assert.ok(pose.mouthX>0 && pose.mouthX<1);
  update(null,48,1,0,0,0,0);
  const neutral = update(face,64,1,0,0,0,0,{_neutral:1}).expression;
  assert.deepEqual(neutral,createFaceMotion()(face,0,1,0,0,0,0).expression);
});

test('a fast wink closes only the moving lid, then reopens at 30, 60 and 120 Hz',()=>{
  for (const hz of [30,60,120]) {
    const update = createFaceMotion();
    const open = sample(), wink = sample();
    const gap = p => Math.abs(p[159].y-p[145].y);
    const wide = gap(open);
    wink[159].y += wide*.81;
    update(open,0,1,0,0,0,0);
    const steps = hz/30;
    for(let i=1;i<=steps;i++){
      const {points} = update(wink,1000*i/hz,1,.88,0,0,0);
      assert.equal(points[386].y, open[386].y);
      if(i===steps) assert.ok(gap(points)<wide*.05);
    }
    for(let i=1;i<=steps*3;i++){
      const {points} = update(open,1000*(i+steps)/hz,1,0,0,0,0);
      if(i===steps*3) assert.ok(gap(points)>wide*.96);
    }
  }
});

test('the lips meet at rest and an opening jaw moves smoothly without overshoot',()=>{
  const update = createFaceMotion();
  const closed = sample(), opened = sample();
  closed[14] = {...closed[13],y:closed[13].y+.0005};
  opened[14].y += .057;
  const {points} = update(closed,0,1,0,0,0,0);
  assert.ok(Math.abs(points[13].y-points[14].y)<1e-6);
  let previous = 0;
  for (let i=1;i<=8;i++) {
    const state = update(opened,i*16,1,0,.8,0,0);
    assert.ok(state.jaw>previous && state.jaw<=.8);
    previous = state.jaw;
  }
  assert.ok(previous>.75);
});
