import {createCanvas} from '@napi-rs/canvas';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

function run(path){
 const html=readFileSync(path,'utf8');
 const script=html.split('<script>')[1].split('</script>')[0];
 const map=createCanvas(1560,760);
 map.clientWidth=1560;map.addEventListener=()=>{};
 const docElements={map};
 for(const [,id] of html.matchAll(/id="([^"]+)"/g)){
  docElements[id]??={getAttribute:()=> 'true',setAttribute(){}};
 }
 Object.assign(docElements.scenario,{value:'clear'});
 docElements.camera.value='track';docElements.rate.value=2;docElements.auto.checked=true;
 let next;
 const document={getElementById:id=>docElements[id],createElement:()=> {
  const cv=createCanvas(1,1),old=cv.getContext.bind(cv);
  cv.getContext=(key,...params)=>key==='webgl'?null:old(key,...params);
  return cv;
 },querySelectorAll:()=>Array.from({length:6},()=>({}))};
 const window={innerWidth:1366,addEventListener(){}};
 new Function('document','window','requestAnimationFrame','devicePixelRatio',script)(document,window,cb=>next=cb,1);
 const images=[];
 function save(){
  const hash=createHash('sha256').update(map.toBuffer('image/png')).digest('hex');
  images.push([docElements.status.textContent,hash]);
 }
 save();
 next(100);
 for(const cam of ['map','cab','track']){
  docElements.camera.value=cam;docElements.camera.onchange();
  next(100);save();
 }
 for(const mode of ['block','side','dust','fault','clear']){
  docElements.scenario.value=mode;docElements.scenario.onchange();
  next(101);next(301);save();
 }
 return images;
}
const base=run('original/index.html');
const built=run('dist/index.html');
assert.deepEqual(built,base);
console.log('Matched all',built.length,'dashboard canvas snapshots');
