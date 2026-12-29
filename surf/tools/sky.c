// Offline renderer for the backdrop. gcc -Ofast -march=native -fopenmp sky.c -lm
// sky clouds <seed> <sunAz> <sunEl> <cover> <dens> out.raw  -> W*H*3 (direct light, ambient, opacity), upper half sphere
// sky island <seed> <sunAz> <sunEl> <sunR G B> <ambR G B> <hazeR G B> <hazeKm> out.raw -> W*H*4 float
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
typedef float f; static int SEED;
static inline f hs(int x,int y,int z){unsigned h=(unsigned)(x*374761393+y*668265263+z*1274126177+SEED*974711);h=(h^(h>>13))*1274126177u;return ((h^(h>>16))&0xffffff)/(f)0xffffff;}
static inline f mx(f a,f b,f t){return a+(b-a)*t;} static inline f cl(f x){return x<0?0:x>1?1:x;} static inline f ss(f a,f b,f x){x=cl((x-a)/(b-a));return x*x*(3-2*x);}
static f n3(f x,f y,f z){f fx=floorf(x),fy=floorf(y),fz=floorf(z);int i=fx,j=fy,k=fz;x-=fx;y-=fy;z-=fz;x=x*x*x*(x*(x*6-15)+10);y=y*y*y*(y*(y*6-15)+10);z=z*z*z*(z*(z*6-15)+10);
 return mx(mx(mx(hs(i,j,k),hs(i+1,j,k),x),mx(hs(i,j+1,k),hs(i+1,j+1,k),x),y),mx(mx(hs(i,j,k+1),hs(i+1,j,k+1),x),mx(hs(i,j+1,k+1),hs(i+1,j+1,k+1),x),y),z);}
static f fbm(f x,f y,f z,int o){f a=.5,s=0,t=0;for(;o--;){s+=a*n3(x,y,z);t+=a;a*=.5;f q=x*2.02f+1.7f;y=y*2.03f+9.2f;z=z*2.01f+3.3f;x=q;}return s/t;}
static f COVER,DENS;
static f cloud(f x,f y,f z,int o){ // km
 f h=(y-1.f)/1.5f; if(h<0||h>1) return 0;
 f big=fbm(x*.16f,.5f,z*.16f,3), c=fbm(x*.42f,y*.35f,z*.42f,3);
 f base=(c*.65f+big*.5f)-(1.05f-COVER*.62f); f prof=ss(0,.08,h)*(1-ss(.2,1,h)*.42f/(.3f+cl(base*3+.3f)));
 f d=base+ (prof-1)*.35f; if(d<-.16f) return 0;
 f det=fbm(x*1.9f+3,y*2.1f,z*1.9f,o); d+= (det-.5f)*.42f*(.6f+h*.6f);
 return cl(d*7)*DENS*ss(0,.07,h);}
static f hgt(f x,f z,f *tree){ // island height, km. shore ~1.5km out along +z
 f wx=fbm(x*.55f,3,z*.55f,4)-.5f, wz=fbm(x*.55f+7,8,z*.55f,4)-.5f;
 f sh=1.55f+.5f*(fbm(x*.5f,1,0,4)-.5f)+.018f*x*x; f in=z-sh; f m=ss(0,2.6,in+wz*.9f)*(1-ss(4.5,7.5,fabsf(x-.4f)+wx));
 f X=x+wx*1.1f,Z=z+wz*1.1f,a=.55f,s=0,fr=.62f,pr=1; for(int i=0;i<10;i++){f n=1-fabsf(2*n3(X*fr,i*3.1f,Z*fr)-1);n*=n;s+=a*n*pr;pr=mx(.35f,1,cl(n*1.4f));fr*=2.07f;a*=.47f;}
 f h=m*(s*.98f)*(.75f+.5f*fbm(x*.3f,20,z*.3f,2)); f plain=ss(0,.04,in)*.004f; 
 f veg=ss(.035,.07,in); f t=veg*(.007f+.013f*powf(fbm(x*42,2,z*42,3),1.3f)*(.6f+.8f*fbm(x*6,5,z*6,2))); *tree=t; if(in<0){*tree=0;return -.02f;} return h+plain+t;}
int main(int c,char**v){SEED=atoi(v[2]);f az=atof(v[3])*M_PI/180,el=atof(v[4])*M_PI/180;f sx=cosf(el)*cosf(az),sy=sinf(el),sz=cosf(el)*sinf(az);
 if(!strcmp(v[1],"clouds")){COVER=atof(v[5]);DENS=atof(v[6]);int W=4096,H=1024;f*o=calloc(W*H*3,4);
 #pragma omp parallel for schedule(dynamic,4)
 for(int j=0;j<H;j++)for(int i=0;i<W;i++){f e=(1-(j+.5f)/H)*M_PI/2,a=(i+.5f)/W*2*M_PI-M_PI,dy=sinf(e),dx=cosf(e)*cosf(a),dz=cosf(e)*sinf(a);
  f R=6371,b=R*dy; f t0=-b+sqrtf(b*b+2*R*1.f+1),t1=-b+sqrtf(b*b+2*R*2.5f+6.25f); if(t0>85)continue; if(t1>t0+14)t1=t0+14; int N=52; f st=(t1-t0)/N,t=t0+st*hs(i,j,9),T=1,D=0,A=0;
  f mu=dx*sx+dy*sy+dz*sz; f ph=.55f+.45f*mu*mu*(mu>0)+1.6f*powf(cl(mu),14);
  for(int k=0;k<N&&T>.02f;k++,t+=st){f x=dx*t,y=dy*t+(x*x+dz*t*dz*t)/(2*R),z=dz*t; int oc=t<12?5:t<30?4:3; f d=cloud(x,y,z,oc);if(d<.01f)continue;
   f od=0,ls=.09f;for(int q=0;q<5;q++){f l=ls*(q+.5f)*(1+q*.35f);od+=cloud(x+sx*l,y+sy*l,z+sz*l,3)*ls*(1+q*.7f);}
   f h=cl((y-1)/1.5f); f lit=expf(-od*2.4f)*.75f+.25f*expf(-od*.5f); lit*=1-.45f*expf(-d*1.2f)*(mu<.6f); f a2=1-expf(-d*st*3.2f); D+=T*a2*lit*ph;A+=T*a2*(.45f+.55f*h);T*=1-a2;}
  f fade=1-ss(35,85,t0); f*p=o+(j*W+i)*3;p[0]=D*fade;p[1]=A*fade;p[2]=(1-T)*fade;}
 fwrite(o,4,W*H*3,fopen(v[7],"wb"));}
 else{f S[3],Am[3],Hz[3];for(int i=0;i<3;i++){S[i]=atof(v[5+i]);Am[i]=atof(v[8+i]);Hz[i]=atof(v[11+i]);}f hk=atof(v[14]);int W=8192,H=1024;f*o=calloc(W*H*4,4);
 #pragma omp parallel for schedule(dynamic,16)
 for(int i=0;i<W;i++){f a=(5+160*(i+.5f)/W)*M_PI/180,dx=cosf(a),dz=sinf(a);int top=(int)((.27f/14.3f>0?1-.27f/14.3f:1)*H);
  for(f t=1.3f;t<9&&top>0;t+=t*.0007f){f x=dx*t,z=dz*t,tr;f h=hgt(x,z,&tr);if(h<=0)continue;f e=atan2f(h-.002f-t*t/12742,t)*180/M_PI;int row=(int)((1-(e+.3f)/14.3f)*H);if(row>=top)continue;if(row<0)row=0;
   f d=t*.0009f,q,hx=(hgt(x+d,z,&q)-hgt(x-d,z,&q))/(2*d),hz=(hgt(x,z+d,&q)-hgt(x,z-d,&q))/(2*d);f L=1/sqrtf(hx*hx*.6f+hz*hz*.6f+1);f nl=cl((-hx*.77f*sx+sy-hz*.77f*sz)*L);
   f sh=1;for(int k=1;k<22&&sh>0;k++){f l=.006f*k*k*.55f;f hh=hgt(x+sx*l,z+sz*l,&q);sh=fminf(sh,cl(.5f+(h+sy*l-hh)/(.02f+l*.05f)));}
   f sl=sqrtf(hx*hx+hz*hz),g=fbm(x*9,4,z*9,4),r=ss(2.6,4.6,sl+g*1.4f)*ss(.2,.5,h)*.4f; f al[3]={mx(.018f,.075f,g*g*1.5f),mx(.040f,.10f,g*g*1.5f),mx(.012f,.022f,g)};f rk[3]={.11,.095,.075};
   f sand=(tr<.003f&&h<.012f);f sd[3]={.55,.47,.34};f ao=.45f+.55f*L*cl(.5f+tr*40+h*2); f hz_=1-expf(-t/hk*(1-.35f*cl(h)));
   for(int j=row;j<top;j++){f*p=o+(j*W+i)*4;for(int k=0;k<3;k++){f A=mx(al[k],rk[k],r);if(sand)A=sd[k];f C=A*(S[k]*nl*sh+Am[k]*ao);p[k]=mx(C,Hz[k],hz_);}p[3]=1;}top=row;}}
 fwrite(o,4,W*H*4,fopen(v[15],"wb"));}
 return 0;}
