const vertex = `
precision highp float;
attribute vec3 pos;
attribute vec3 color;
attribute float kind;
uniform vec3 eye,side,up,forward;
uniform float focal,cabin;
uniform vec3 vehicle;
varying vec3 world,tint;
varying float mat;
void main(){
 vec3 v=pos;
 if(cabin<.5 && eye.z<450. && (kind==2. || kind==6. || kind==7.)){
   float back=-dot(normalize(forward.xy),pos.xy-vehicle.xy);
   float cut=smoothstep(12.,73.,back);
   v.z=mix(v.z,v.z*.092,cut);
 }
 vec3 p=v-eye;
 float d=dot(p,forward);
 gl_Position=vec4(dot(p,side)*focal/600.,dot(p,up)*focal/380.,d*1.0006-2.0,d);
 tint=color;world=v;mat=kind;
}`;
const fragment = `
precision highp float;
varying vec3 world,tint;
varying float mat;
uniform vec3 eye,vehicle;
uniform vec3 lightPos[8];
uniform float cabin,dust;
uniform sampler2D noiseMap;
float noise(vec2 v){return texture2D(noiseMap,v).r;}
void main(){
 vec3 delta=world-eye;
 float d=length(delta);
 float centerDist=distance(vehicle.xy,eye.xy);
 float dist=distance(world.xy,vehicle.xy);
 if(mat>2.5 && mat<3.5 && cabin<.5) discard;

 vec2 rel=world.xy-vehicle.xy;
 vec2 dir=vec2(cos(vehicle.z),sin(vehicle.z));
 float dx=dot(dir,rel),dy=dot(vec2(-dir.y,dir.x),rel);
 vec3 col=tint;
 float alpha=1.;
 bool ground=mat>.5&&mat<1.5;
 if(mat<3.5||(mat>5.5&&mat<6.5)){
  if(ground){
   vec2 xy=world.xy;
   float n=.50*noise(xy*.0011)+.29*noise(xy*.0051)+.21*noise(xy*.019);
   col*=.63+.77*n;
   float shadow=1.-.67*(1.-smoothstep(.75,1.13,length(vec2(dx*.025,dy*.046))));
   shadow*=.45+.55*smoothstep(19.,39.,distance(xy,vec2(898.,661.)));
   col*=shadow;
  }else if(mat>1.5&&mat<3.5){
   vec2 u=vec2(world.x+world.y*.84,world.z*2.0+world.y*.4);
   float grain=.39*noise(u*.0007)+.28*noise(u*.004)+.33*noise(u*.017);
   float layer=sin(world.z*1.12+sin(world.y*.05)+sin(world.x*.06)+noise(u*.0006)*6.);
   col*=.40+grain*1.11+layer*.135;
   col*=.66+.34*smoothstep(.0,13.,world.z);
   if(mat<2.5&&world.z>65.)col*=vec3(.68,.81,.87);
  }
  float global=mat<.5?1.08:.65;
  vec3 lum=vec3(.90,.98,1.09)*global;
  for(int i=0;i<8;i++){
   vec3 dd=world-lightPos[i];
   lum+=vec3(1.,.59,.23)*.95*exp(-dot(dd,dd)/1480.);
  }
  lum+=vec3(1.,.75,.39)*.59*exp(-dot(world-vec3(942.,601.,40.),world-vec3(942.,601.,40.))/3800.);
  if(dx>27.){
   float cone=1.-smoothstep(.16,.36,abs(dy)/(dx-15.+38.));
   lum+=vec3(1.25,1.10,.75)*cone*(1.-smoothstep(40.,177.,dx))*(1.-smoothstep(19.,43.,world.z));
  }
  if(mat<.5)lum=min(lum,vec3(1.27,1.15,1.13));
  if(eye.z>500. && ground)lum+=vec3(.29,.235,.185);
  col*=lum;
  col=col/(.86+col*.28);
 }else if(mat>4.5&&mat<5.5){
  alpha=.43;
  if(cabin>.5&&dx<42.)discard;
 }
 float fog=smoothstep(120.,700.,d)*(1.-smoothstep(290.,800.,eye.z));
 col=mix(col,vec3(.081,.120,.147),fog*.93);
 if(dust>.5)col=mix(col,vec3(.65,.54,.41),smoothstep(59.,330.,d)*.60);
 gl_FragColor=vec4(col,alpha);
}`;

export { vertex, fragment };
