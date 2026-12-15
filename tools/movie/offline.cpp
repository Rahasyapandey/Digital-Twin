#include <stdio.h>
#include <stdlib.h>
#include <vector>
#include <fstream>
#include <sstream>
#include <string>
using namespace std;
using U=unsigned;
using P=void*;
extern "C" {
P eglGetDisplay(P);U eglInitialize(P,int*,int*);U eglChooseConfig(P,const int*,P*,int,int*); P eglCreatePbufferSurface(P,P,const int*);P eglCreateContext(P,P,P,const int*);U eglMakeCurrent(P,P,P,P);
U glCreateProgram();U glCreateShader(U);void glShaderSource(U,int,const char**,int*);void glCompileShader(U);void glGetShaderInfoLog(U,int,int*,char*);void glAttachShader(U,U);void glLinkProgram(U);void glGetProgramInfoLog(U,int,int*,char*);void glUseProgram(U);
int glGetUniformLocation(U,const char*);int glGetAttribLocation(U,const char*);void glUniform1f(int,float);void glUniform3fv(int,int,const float*);void glEnableVertexAttribArray(U);void glVertexAttribPointer(U,int,U,unsigned char,int,const void*);
void glGenTextures(int,U*);void glBindTexture(U,U);void glTexImage2D(U,int,int,int,int,int,U,U,const void*);void glTexParameteri(U,U,int);void glGenerateMipmap(U);void glGenBuffers(int,U*);void glBindBuffer(U,U);void glBufferData(U,long,const void*,U);
void glEnable(U);void glBlendFunc(U,U);void glClearColor(float,float,float,float);void glClear(U);void glDrawArrays(U,int,int);void glDepthMask(unsigned char);void glReadPixels(int,int,int,int,U,U,void*);void glViewport(int,int,int,int);U glGetError();
}
string file(string s){ifstream f(s);stringstream b;b<<f.rdbuf();return b.str();}
int main(int argc,char**argv){
 int w=atoi(argv[1]),h=atoi(argv[2]);P display=eglGetDisplay(0),cfg;int n;
 if(!eglInitialize(display,0,0))return 1;
 int spec[]={0x3024,8,0x3023,8,0x3022,8,0x3025,24,0x3033,1,0x3040,4,0x3038};eglChooseConfig(display,spec,&cfg,1,&n);
 int surf[]={0x3057,w,0x3056,h,0x3038},att[]={0x3098,2,0x3038};
 P surface=eglCreatePbufferSurface(display,cfg,surf),ctx=eglCreateContext(display,cfg,0,att);
 if(!eglMakeCurrent(display,surface,surface,ctx))return 2;
 U prog=glCreateProgram();char log[4000]={};
 for(int j=0;j<2;j++){
  string str=file(j?"fs.glsl":"vs.glsl");const char*s=str.c_str();
  U sh=glCreateShader(j?0x8B30:0x8B31);glShaderSource(sh,1,&s,0);glCompileShader(sh);glGetShaderInfoLog(sh,4000,0,log);if(log[0])fprintf(stderr,"%s",log);
  glAttachShader(prog,sh);
 }
 glLinkProgram(prog);glGetProgramInfoLog(prog,4000,0,log);if(log[0])fprintf(stderr,"%s",log);glUseProgram(prog);glViewport(0,0,w,h);
 U tex;glGenTextures(1,&tex);glBindTexture(3553,tex);
 auto img=file("noise.bin");glTexImage2D(3553,0,6409,512,512,0,6409,5121,img.data());glTexParameteri(3553,10241,9987);glGenerateMipmap(3553);
 glEnable(2929);glEnable(3042);glBlendFunc(770,771);glClearColor(.04,.075,.09,1);
 U buffers[2];glGenBuffers(2,buffers);
 auto bind=[&](int b){glBindBuffer(34962,buffers[b]);int i=0;for(auto key:{"pos","color","kind"}){int id=glGetAttribLocation(prog,key);glEnableVertexAttribArray(id);glVertexAttribPointer(id,i==2?1:3,5126,0,28,(void*)(long)(i*12));i++;}};
 auto bg=file("ground.bin");bind(0);glBufferData(34962,bg.size(),bg.data(),35044);
 auto loc=[&](const char*k){return glGetUniformLocation(prog,k);};
 vector<unsigned char> data(w*h*4);
 float camera[42];int id=0;
 while(fread(camera,4,42,stdin)==42){
   int count,opaque;fread(&count,4,1,stdin);fread(&opaque,4,1,stdin);
   vector<float> a(count);fread(a.data(),4,count,stdin);
   int i=0;for(auto key:{"eye","side","forward","up","vehicle"}){glUniform3fv(loc(key),1,camera+i);i+=3;}
   for(auto key:{"focal","dust","cabin"})glUniform1f(loc(key),camera[i++]);glUniform3fv(loc("lightPos[0]"),8,camera+i);
   glClear(16640);bind(0);glDrawArrays(4,0,bg.size()/28);bind(1);glBufferData(34962,count*4,a.data(),35040);
   glDrawArrays(4,0,opaque);glDepthMask(0);glDrawArrays(4,opaque,count/7-opaque);glDepthMask(1);
   glReadPixels(0,0,w,h,6408,5121,data.data());
   char name[64];sprintf(name,"raw/%05d.dat",id++);FILE* f=fopen(name,"wb");
   for(int y=h-1;y>=0;y--)fwrite(data.data()+y*w*4,4,w,f);fclose(f);
   if(glGetError())return 4;
 }
}
