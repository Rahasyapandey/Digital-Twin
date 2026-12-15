import {createCanvas} from '@napi-rs/canvas';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createSimulation} from './src/simulation/workflow.js';
import {createRoadMask} from './src/world/road-mask.js';
import {buildMine} from './src/scene3d/models/mine.js';
import {createView,followHeading,camera} from './src/scene3d/camera.js';
import {buildFrame} from './src/scene3d/frame.js';
import {toCsv} from './src/data/telemetry.js';
import assert from 'node:assert/strict';
const original=readFileSync('original/index.html','utf8');
const hash=data=>createHash('sha256').update(data).digest('hex');
assert.equal(hash(original),'2038a3d394506339e5246d7afdadacb7fe7d492f8cdd6d92d8c38e8eb24a2304');
const orig=original.slice(original.indexOf("'use strict';"),original.indexOf('const el=id=>'));
const ref=new Function('document',orig+`
return {
 reset(name){resetCam();start(name)},step(){advance(1/60)},get t(){return truck},get data(){return logRows},get landscape(){return landscape},
 restore(){scene.fault=false;note('Sensor signal restored');sense()},geometry(){return machines()},cam(mode){cameraMode=mode;return camera()}
}`)({createElement:()=>createCanvas(1,1)});
const roadAt=createRoadMask(createCanvas);
const {landscape,lamps}=buildMine(roadAt);
assert.equal(hash(landscape),hash(ref.landscape));
console.log('Mine geometry matches',landscape.length/21,'triangles');
const results=[];
for(const mode of ['clear','block','side','dust','fault']){
 ref.reset(mode);
 const sim=createSimulation(mode,roadAt);
 const view=createView();
 let frames=0, hold=0;
 const states=new Set();
 const truck=sim.truck;
 for(let tick=0;tick<7200;tick++){
  if(mode==='fault' && tick===300){ref.restore();sim.toggleObstacle()}
  if(tick%300===0||!states.has(truck.state)){
   const newMesh=buildFrame(truck,sim.scene);
   assert.equal(hash(newMesh.data),hash(ref.geometry().data),'mesh at '+tick+' '+mode);
   for(const mode of ['track','cab','map']){
    view.cameraMode=mode;assert.deepEqual(camera(truck,view,lamps),ref.cam(mode));
   }
   frames++;
  }
  if(truck.block && truck.v===0)hold++;
  states.add(truck.state);
  if(truck.state==='complete')break;
  ref.step();sim.step();followHeading(view,truck.pose.a);
  for(const k of ['state','target','s','v','front','rear','radar','quality','block','bed','cargo','diverted','acc','yawRate'])assert.equal(truck[k],ref.t[k],mode+' '+tick+' '+k);
 }
 assert.equal(truck.state,'complete');
 assert.equal(sim.rows.length,ref.data.length);
 assert.equal(hash(sim.rows.join('\n')),hash(ref.data.join('\n')));
 if(mode==='block')writeFileSync('examples/rock-in-lane.csv',toCsv(sim.rows));
 results.push({mode,seconds:truck.t.toFixed(2),steps:Math.round(truck.t*60),rows:sim.rows.length,stops:truck.stopCount,diverted:truck.diverted,visuals:frames,states:[...states]});
 console.log(JSON.stringify(results.at(-1)));
}
writeFileSync('../struct-tools/results.json',JSON.stringify(results,null,2));
