import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFaceMotion} from '../face-motion.js';
import {createFaceMesh} from '../face-mesh.js';
import {restXYZ} from '../models/reference-face.js';

function sample() {
  return Array.from({length:468}, (_,i)=>({
    x:.5+restXYZ[3*i]/40, y:.5-restXYZ[3*i+1]/40, z:-restXYZ[3*i+2]/40,
  }));
}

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
