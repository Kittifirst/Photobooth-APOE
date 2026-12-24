// ปั้นรูปทรงอะไรก็ได้ให้ดูนูนเหมือนดินปั้น: ระยะจากขอบ -> ขอบมน -> แสงนุ่มจากซ้ายบน
// ใช้ทั้งตอนอัดวิดีโอ และตอนหน้าเล่นปั้นตัวหนังสือที่พิมพ์เอง (ปั้นครั้งเดียวต่อข้อความ แล้วใช้เป็นรูป)
function Clay(W, H, Z) {
const lay = document.createElement('canvas'); lay.width = W*Z; lay.height = H*Z; const lk = lay.getContext('2d', { willReadFrequently: true });
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, t) => a + (b - a)*t;
function edt(f,w,h){const n=Math.max(w,h),v=new Int32Array(n),z=new Float32Array(n+1),q=new Float32Array(n);const run=(o,st,m)=>{for(let i=0;i<m;i++)q[i]=f[o+i*st];let k=0;v[0]=0;z[0]=-1e20;z[1]=1e20;for(let i=1;i<m;i++){let s;do{const r=v[k];s=(q[i]+i*i-q[r]-r*r)/(2*i-2*r)}while(s<=z[k]&&--k>-1);k++;v[k]=i;z[k]=s;z[k+1]=1e20}k=0;for(let i=0;i<m;i++){while(z[k+1]<i)k++;const d=i-v[k];f[o+i*st]=d*d+q[v[k]]}};for(let x=0;x<w;x++)run(x,w,h);for(let y=0;y<h;y++)run(y*w,1,w)}
function clay(g,fn,col,r=14,o={}){lk.setTransform(1,0,0,1,0,0);lk.clearRect(0,0,W*Z,H*Z);const m=g.getTransform();lk.setTransform(m.a,m.b,m.c,m.d,m.e,m.f);lk.fillStyle=lk.strokeStyle='#000';lk.lineJoin=lk.lineCap='round';fn(lk);const D=lk.getImageData(0,0,W*Z,H*Z).data;
 let x0=1e9,y0=1e9,x1=-1,y1=-1;for(let y=0;y<H*Z;y++)for(let x=0;x<W*Z;x++)if(D[(y*W*Z+x)*4+3]>3){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}if(x1<0)return;const pad=3+2*Math.max(1,Math.round(r*Math.hypot(m.a,m.b)*.16));x0-=pad;y0-=pad;x1+=pad;y1+=pad;const w=x1-x0,h=y1-y0,f=new Float32Array(w*h),A=new Uint8Array(w*h);
 const R=r*Z*Math.hypot(m.a,m.b)/Z;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const X=x+x0,Y=y+y0,a=X<0||Y<0||X>=W*Z||Y>=H*Z?(X<0||Y<0||X>=W*Z||Y>=H*Z?255*(D[(Math.min(H*Z-1,Math.max(0,Y))*W*Z+Math.min(W*Z-1,Math.max(0,X)))*4+3]>127):0):D[(Y*W*Z+X)*4+3];A[y*w+x]=a;f[y*w+x]=a>127?1e6:0}edt(f,w,h);
 let z=new Float32Array(w*h);for(let i=0;i<z.length;i++){const t=Math.min(1,Math.sqrt(f[i])/R),u=1-t;z[i]=Math.sqrt(1-u*u)*R*(o.flat||.62)}
 const bl=Math.max(1,Math.round(R*.16));for(let p=0;p<2;p++){const t=new Float32Array(w*h);for(let y=0;y<h;y++){let s=0;for(let x=-bl;x<w;x++){if(x+bl<w)s+=z[y*w+x+bl];if(x-bl-1>=0)s-=z[y*w+x-bl-1];if(x>=0)t[y*w+x]=s/(2*bl+1)}}for(let x=0;x<w;x++){let s=0;for(let y=-bl;y<h;y++){if(y+bl<h)s+=t[(y+bl)*w+x];if(y-bl-1>=0)s-=t[(y-bl-1)*w+x];if(y>=0)z[y*w+x]=s/(2*bl+1)}}}
 const c=mk(w,h),k=c.getContext('2d'),im=k.createImageData(w,h),q=im.data,B=hex(col),DK=B.map((v,i)=>v*[.52,.5,.68][i]);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(!A[i])continue;let nx=-(z[i+(x<w-1?1:0)]-z[i-(x?1:0)])*.5,ny=-(z[i+(y<h-1?w:0)]-z[i-(y?w:0)])*.5;const l=Math.hypot(nx,ny,1);nx/=l;ny/=l;const nz=1/l,d=Math.max(0,-.42*nx-.6*ny+.68*nz),s=Math.pow(Math.max(0,-.24*nx-.36*ny+.9*nz),o.gloss||26)*(o.sp??.1),e=Math.max(0,ny)*.14,g2=.05*(.5-y/h);
  const t=Math.min(1,.2+d*1.18+e+g2);for(let j=0;j<3;j++)q[i*4+j]=Math.min(255,mix(DK[j],B[j],t)+Math.max(0,d-.7)*70+s*255*(d>.6?1:0)*Math.min(1,(1-nz)*8));q[i*4+3]=A[i]}
 k.putImageData(im,0,0);g.save();g.setTransform(1,0,0,1,0,0);if(o.sh!==0){g.shadowColor=o.shc||'rgba(14,22,66,.34)';g.shadowBlur=(o.sh||12)*Z;g.shadowOffsetY=(o.sh||12)*.5*Z}g.drawImage(c,x0,y0);g.restore()}
return clay;
}
