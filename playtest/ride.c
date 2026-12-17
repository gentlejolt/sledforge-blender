// SPDX-License-Identifier: GPL-3.0-or-later
// Windowless PlayStation runner for playtest.py. Loads a libretro core and takes commands on stdin:
//   l<file>            load a saved state
//   <keys> <frames>    hold buttons (libretro bit mask) and run
//   t                  print x y z and a heading point for each of the four sleds
//   p<x>,<y>,<z>      put the player's sled there
//   i<file>            write the current picture as PPM
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <stdbool.h>
#include <string.h>
#include <dlfcn.h>

struct game {const char *path;const void *data;size_t size;const char *meta;};
struct variable {const char *key,*value;};
enum {MAX_PIXELS=1024*1024};
static int format,keys;
static unsigned width,height;
static uint8_t image[MAX_PIXELS*3];

static void quiet(int level,const char *text,...){}
static bool environment(unsigned command,void *data){
  switch(command){
    case 9: case 31: *(const char**)data=".";return true;   // system and save folders
    case 10: format=*(int*)data;return true;                // pixel format
    case 15: {                                             // core options
      struct variable *v=data;v->value=NULL;
      if(!strcmp(v->key,"pcsx_rearmed_drc"))v->value="disabled";
      if(!strcmp(v->key,"pcsx_rearmed_bios"))v->value="auto";
      return v->value!=NULL;
    }
    case 27: *(void**)data=quiet;return true;
    case 3: case 17: *(bool*)data=false;return true;
    case 51: return true;
    default: return false;
  }
}
static void video(const void *data,unsigned w,unsigned h,size_t pitch){
  if(!data||w*h>MAX_PIXELS)return;
  width=w;height=h;
  for(unsigned y=0;y<h;y++){
    const char *row=(const char*)data+pitch*y;
    for(unsigned x=0;x<w;x++){
      uint8_t *p=image+3*(y*w+x);
      if(format==1){uint32_t c=((const uint32_t*)row)[x];p[0]=c>>16;p[1]=c>>8;p[2]=c;}
      else{
        uint16_t c=((const uint16_t*)row)[x];
        p[0]=c>>(format==2?11:10)<<3;p[1]=(c>>5)<<(format==2?2:3);p[2]=c<<3;
      }
    }
  }
}
static void poll(void){}
static int16_t input(unsigned port,unsigned device,unsigned index,unsigned id){return port?0:id==256?keys:!!(keys&(1<<id));}
static void sample(int16_t l,int16_t r){}
static size_t batch(const int16_t *data,size_t n){return n;}

static void *core;
static void *find(const char *name){
  void *f=dlsym(core,name);
  if(!f){fprintf(stderr,"%s\n",dlerror());exit(1);}
  return f;
}
static void set(const char *name,void *callback){((void(*)(void*))find(name))(callback);}

int main(int argc,char **argv){
  if(argc!=2)return 2;
  core=dlopen("./pcsx_rearmed_libretro.dylib",RTLD_NOW);
  if(!core){fprintf(stderr,"%s\n",dlerror());return 1;}
  set("retro_set_environment",environment);set("retro_set_video_refresh",video);
  set("retro_set_audio_sample",sample);set("retro_set_audio_sample_batch",batch);
  set("retro_set_input_poll",poll);set("retro_set_input_state",input);
  ((void(*)(void))find("retro_init"))();
  struct game game={.path=argv[1]};
  if(!((bool(*)(void*))find("retro_load_game"))(&game)){fprintf(stderr,"cannot load %s\n",argv[1]);return 2;}
  void (*run)(void)=find("retro_run");
  uint8_t *ram=((void*(*)(int))find("retro_get_memory_data"))(2);
  char op[1024];
  while(scanf("%1023s",op)==1){
    if(*op=='l'){
      size_t size=((size_t(*)(void))find("retro_serialize_size"))();
      void *state=calloc(1,size);FILE *f=fopen(op+1,"rb");
      if(!f){fprintf(stderr,"cannot open %s\n",op+1);return 3;}
      fread(state,1,size,f);fclose(f);
      if(!((bool(*)(void*,size_t))find("retro_unserialize"))(state,size)){fprintf(stderr,"bad state\n");return 3;}
      free(state);
    }else if(*op=='t'){
      // Player records in SLUS_009.55. Position is 32-bit, the heading point 16-bit.
      for(int j=0;j<4;j++){
        const int32_t *p=(const int32_t*)(ram+0xd8758+0x530*j);
        const int16_t *q=(const int16_t*)(ram+0xd8874+0x530*j);
        printf("%d %d %d %d %d ",p[0],p[1],p[2],q[0],q[2]);
      }
      puts("");fflush(stdout);
    }else if(*op=='p'){
      // The working position is 64 times finer. The game derives the record read by 't' from it.
      int32_t *p=(int32_t*)(ram+0xd883c);int x,y,z;
      if(sscanf(op+1,"%d,%d,%d",&x,&y,&z)!=3)return 5;
      p[0]=x*64;p[1]=y*64;p[2]=z*64;
    }else if(*op=='i'){
      FILE *f=fopen(op+1,"wb");if(!f)return 4;
      fprintf(f,"P6\n%u %u\n255\n",width,height);fwrite(image,3,width*height,f);fclose(f);
      puts("ok");fflush(stdout);
    }else{
      int n;keys=atoi(op);
      if(scanf("%d",&n)!=1)break;
      while(n-->0)run();
    }
  }
}
