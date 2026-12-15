import { restXYZ, faceTriangles, eyeTriangles, mouthTriangles } from './models/reference-face.js';

// One Loop subdivision pass. Cache the weights once and reuse them for the
// neutral texture coordinates and every frame of moving landmark positions.
export function createFaceMesh() {
  const count = restXYZ.length / 3;
  const neighbors = Array.from({length:count},()=>new Set());
  const borders = Array.from({length:count},()=>[]);
  const edges = new Map();
  function midpoint(a,b,opposite,skin) {
    const key = Math.min(a,b)*count + Math.max(a,b);
    let edge = edges.get(key);
    if (!edge) {
      edge = {a,b,index:count+edges.size,adjacent:[]};
      edges.set(key,edge);
    }
    if (skin) {
      neighbors[a].add(b);
      neighbors[b].add(a);
      edge.adjacent.push(opposite);
    }
    return edge.index;
  }

  const groups = [faceTriangles,eyeTriangles,mouthTriangles].map((triangles,region)=>{
    const indices = [];
    for (let i=0;i<triangles.length;i+=3) {
      const a=triangles[i], b=triangles[i+1], c=triangles[i+2];
      const ab=midpoint(a,b,c,region===0), bc=midpoint(b,c,a,region===0), ca=midpoint(c,a,b,region===0);
      indices.push(a,ab,ca, ab,b,bc, ca,bc,c, ab,bc,ca);
    }
    return indices;
  });

  // Treat openings as boundaries. No smoothing weight can pull one lip
  // towards the opposite lip, or stretch the skin across an open eye.
  const rows = new Array(count+edges.size);
  for (const {a,b,index,adjacent} of edges.values()) {
    if (adjacent.length===1) {
      borders[a].push(b);
      borders[b].push(a);
    }
    rows[index] = adjacent.length===2
      ? [a,.375,b,.375,adjacent[0],.125,adjacent[1],.125] : [a,.5,b,.5];
  }
  const corners = new Set([33,133,263,362,78,308]);
  for (let i=0;i<count;i++) {
    const border = borders[i];
    if (corners.has(i)) rows[i] = [i,1];
    else if (border.length) rows[i] = [i,.75,border[0],.125,border[1],.125];
    else {
      const n = neighbors[i].size;
      const weight = n===3 ? 3/16 : 3/(8*n);
      rows[i] = [i,1-n*weight];
      for (const j of neighbors[i]) rows[i].push(j,weight);
    }
  }

  function refine(source,out) {
    for (let i=0;i<rows.length;i++) {
      const row = rows[i];
      let x=0,y=0,z=0;
      for (let j=0;j<row.length;j+=2) {
        const k = row[j]*3, weight = row[j+1];
        x += source[k]*weight;
        y += source[k+1]*weight;
        z += source[k+2]*weight;
      }
      out[3*i]=x; out[3*i+1]=y; out[3*i+2]=z;
    }
  }
  const rest = new Float32Array(rows.length*3);
  refine(restXYZ,rest);
  return {groups,rest,refine};
}
