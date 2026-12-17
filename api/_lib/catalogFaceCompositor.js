// Local surface compositing. The generated image supplies cabinet locations,
// lighting, and hardware only; the selected catalog photograph supplies relief.
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const luma=(r,g,b)=>.2126*r+.7152*g+.0722*b;
function median(a){if(!a.length)return null;a.sort((x,y)=>x-y);return a[Math.floor(a.length/2)];}
function hueOf(r,g,b){
  const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;
  if(d<1)return [0,0,mx];
  let h=mx===r?(g-b)/d:mx===g?2+(b-r)/d:4+(r-g)/d;
  if(h<0)h+=6;return [h*60,d/mx,mx];
}
const hueDistance=(a,b)=>Math.min(Math.abs(a-b),360-Math.abs(a-b));
export function keyStrength(r,g,b,h){
  if(h===300)return Math.max(0,Math.min(r,b)-g);
  if(h===180)return Math.max(0,Math.min(g,b)-r);
  if(h===60)return Math.max(0,Math.min(r,g)-b);
  if(h===120)return Math.max(0,g-Math.max(r,b));
  if(h===240)return Math.max(0,b-Math.max(r,g));
  return Math.max(0,r-Math.max(g,b));
}
// Signed channel contrast permits recovering a cyan/blue edge mixed with a
// warm wood color (where a simple hue threshold underestimates coverage).
function opponent([r,g,b],h){
  if(h===300)return (r+b)/2-g;
  if(h===180)return (g+b)/2-r;
  if(h===60)return (r+g)/2-b;
  if(h===120)return g-(r+b)/2;
  if(h===240)return b-(r+g)/2;
  return r-(g+b)/2;
}
function blendAlpha(rgb,key,bg,h){
  const d=opponent(key,h)-opponent(bg,h);
  if(d<32)return null;
  const a=(opponent(rgb,h)-opponent(bg,h))/d;
  if(a<.035||a>.97)return null;
  // Confirm the observed color really lies near the key/background mixture.
  const err=Math.max(...rgb.map((c,i)=>Math.abs(c-(bg[i]*(1-a)+key[i]*a))));
  return err<=23?a:null;
}
function bilinear(tex,u,v,gray){
  const x=clamp(u,0,1)*(tex.w-1),y=clamp(v,0,1)*(tex.h-1);
  const x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(x0+1,tex.w-1),y1=Math.min(y0+1,tex.h-1);
  const dx=x-x0,dy=y-y0;
  return (gray[y0*tex.w+x0]*(1-dx)+gray[y0*tex.w+x1]*dx)*(1-dy)+(gray[y1*tex.w+x0]*(1-dx)+gray[y1*tex.w+x1]*dx)*dy;
}
// Fit a bounded plane to a collection of (normalized x,y,intensity) samples.
// It keeps real light falloff but discards pixel-scale key noise.
export function fitLightingPlane(samples,fallback=128,maxSlope=100){
  if(samples.length<8)return {center:fallback,dx:0,dy:0};
  let s=0,sx=0,sy=0,sxx=0,syy=0,sxy=0,sv=0,sxv=0,syv=0;
  for(const [x,y,v] of samples){s++;sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y;sv+=v;sxv+=x*v;syv+=y*v;}
  const a=[[s,sx,sy,sv],[sx,sxx,sxy,sxv],[sy,sxy,syy,syv]];
  for(let i=0;i<3;i++){
    let best=i;for(let r=i+1;r<3;r++)if(Math.abs(a[r][i])>Math.abs(a[best][i]))best=r;
    if(Math.abs(a[best][i])<1e-7)return {center:fallback,dx:0,dy:0};
    [a[i],a[best]]=[a[best],a[i]];const d=a[i][i];for(let j=i;j<4;j++)a[i][j]/=d;
    for(let r=0;r<3;r++)if(r!==i){const f=a[r][i];for(let j=i;j<4;j++)a[r][j]-=f*a[i][j];}
  }
  return {center:clamp(a[0][3],fallback*.70,fallback*1.30),dx:clamp(a[1][3],-maxSlope,maxSlope),dy:clamp(a[2][3],-maxSlope,maxSlope)};
}
const evalPlane=(p,u,v)=>p.center+p.dx*(u-.5)+p.dy*(v-.5);
function chromaticDistance(a,b){
  const sa=a[0]+a[1]+a[2],sb=b[0]+b[1]+b[2];if(sa<25||sb<25)return 10;
  return Math.abs(a[0]/sa-b[0]/sb)+Math.abs(a[1]/sa-b[1]/sb)+Math.abs(a[2]/sa-b[2]/sb);
}
function inferFrameColor(data,w,h,face,base,keys){
  const colors=[[],[],[]],lum=luma(...base),{left,right,top,bottom,mapped,halfW,halfH,pad}=face;
  if(lum<10)return base;
  const stride=Math.max(1,Math.round(pad/3));
  for(let y=top;y<=bottom;y+=stride)for(let x=left;x<=right;x+=stride){
    const [u,v]=mapped(x,y);if(!Number.isFinite(u)||!Number.isFinite(v))continue;
    const outside=Math.max(-u*halfW,(u-1)*halfW,-v*halfH,(v-1)*halfH);
    if(outside<2||outside>pad)continue;
    const p=(y*w+x)*3,rgb=[data[p],data[p+1],data[p+2]],l=luma(...rgb),[hue,sat]=hueOf(...rgb);
    if(l<lum*.48||l>lum*1.45||chromaticDistance(rgb,base)>.18)continue;
    if(sat>.44&&keys.some(k=>hueDistance(hue,k.hue)<30&&keyStrength(...rgb,k.hue)>25))continue;
    for(let k=0;k<3;k++)colors[k].push(rgb[k]);
  }
  if(colors[0].length<12)return base;
  const frame=colors.map(median),ratio=clamp(luma(...frame)/lum,.69,1.24);
  // Preserve the chosen color. Local cabinet-box pixels only anchor exposure
  // and a small white-balance adjustment, rather than replacing the swatch.
  const exposure=.45+.55*ratio;
  return base.map((v,i)=>clamp(v*exposure*.80+frame[i]*.20,0,255));
}
function projectedPixel(face,x,y){
  const [u,v]=face.mapped(x,y);
  const tex=face.texture;
  const gray=tex.smoothGray||tex.gray,raw=bilinear(tex,u,v,gray);
  const signed=raw-(tex.plane?evalPlane(tex.plane,u,v):tex.central);
  // The mid-frequency bevel remains; noisy original grain and oversized
  // contrast from a tiny product photo are subdued.
  const d=clamp(signed/255,-.43,.36);
  const shade=Math.exp(d*1.48);
  const light=clamp(evalPlane(face.lighting,u,v)/face.roleMedian,.64,1.42);
  return face.color.map(c=>Math.round(clamp((c*shade+Math.max(0,d)*10)*light,0,255)));
}
function rgbAt(buf,i){const p=i*3;return [buf[p],buf[p+1],buf[p+2]];}
function estimateKey(face,u,v){
  const ratio=clamp(evalPlane(face.lighting,u,v)/face.keyMax,.40,1.7);
  return face.keyRGB.map(c=>clamp(c*ratio,0,255));
}
function keyAlpha(rgb,key,h){
  const expected=keyStrength(...key,h);
  if(expected<20)return 0;
  return clamp(keyStrength(...rgb,h)/expected,0,1);
}
// Recover a neutral/metal foreground from a partly keyed pixel, replacing the
// temporary color instead of blending the contaminated pixel back into the face.
function replaceKey(rgb,reference,key,roleHue,alpha,despill=true){
  if(alpha>=.96)return reference;
  if(alpha<.015&&!despill)return rgb;
  const denominator=Math.max(.04,1-alpha);
  let fg=rgb.map((c,i)=>clamp((c-alpha*key[i])/denominator,0,255));
  if(despill){
    const [h,s]=hueOf(...fg);
    if(s>.13&&hueDistance(h,roleHue)<40&&keyStrength(...fg,roleHue)>6){
      // Non-physical colored reflections from the locator must not survive on
      // dark reveals or hardware. Retain the foreground's luminance.
      const gray=luma(...fg),mix=clamp(keyStrength(...fg,roleHue)/55,.3,1);
      fg=fg.map(c=>c*(1-mix)+gray*mix);
    }
  }
  return fg.map((c,i)=>Math.round(clamp(c*(1-alpha)+reference[i]*alpha,0,255)));
}
function outsideBackground(data,w,h,ownership,quad,u,v,x,y,pad){
  const distances=[v,1-u,1-v,u],side=distances.indexOf(Math.min(...distances));
  const p=quad[side],q=quad[(side+1)%4],len=Math.hypot(q.x-p.x,q.y-p.y);
  if(len<1)return null;
  const nx=(q.y-p.y)/len,ny=-(q.x-p.x)/len;
  const values=[[],[],[]];
  for(let d=pad+1;d<=pad+4;d++){
    const sx=Math.round(x+nx*d),sy=Math.round(y+ny*d);
    if(sx<0||sx>=w||sy<0||sy>=h||ownership[sy*w+sx]!==-1)continue;
    const rgb=rgbAt(data,sy*w+sx);
    for(let k=0;k<3;k++)values[k].push(rgb[k]);
  }
  if(values[0].length<2)return null;
  return values.map(median);
}
function geometryOf(quad,mapped,w,h){
  const lengths=quad.map((p,i)=>Math.hypot(p.x-quad[(i+1)%4].x,p.y-quad[(i+1)%4].y));
  const halfW=(lengths[0]+lengths[2])/2,halfH=(lengths[1]+lengths[3])/2;
  const pad=clamp(Math.round(Math.min(halfW,halfH)*.042),4,14);
  return {mapped,halfW,halfH,pad,left:Math.max(0,Math.floor(Math.min(...quad.map(p=>p.x))-pad-1)),right:Math.min(w-1,Math.ceil(Math.max(...quad.map(p=>p.x))+pad+1)),top:Math.max(0,Math.floor(Math.min(...quad.map(p=>p.y))-pad-1)),bottom:Math.min(h-1,Math.ceil(Math.max(...quad.map(p=>p.y))+pad+1))};
}
// One face is repaired as a coherent surface, not just the individual pixels
// that happened to match a saturated locator hue. The small unkeyed groups
// inside it are inspected as hardware/occluders.
export function compositeCatalogFace({data,output,w,h,quad,mapped,role,keys,texture,base,roleMedian,component,ownership,faceId}){
  const face=geometryOf(quad,mapped,w,h),{left,right,top,bottom,halfW,halfH,pad}=face;
  const key=keys[role],hue=key.hue;
  const channels=[[],[],[]],lightSamples=[];
  for(let j=0;j<component.length;j+=Math.max(1,Math.floor(component.length/1600))){
    const i=component[j],x=i%w,y=(i/w)|0,rgb=rgbAt(data,i),[u,v]=mapped(x,y);
    if(!Number.isFinite(u)||!Number.isFinite(v))continue;
    for(let a=0;a<3;a++)channels[a].push(rgb[a]);
    lightSamples.push([u-.5,v-.5,Math.max(...rgb)]);
  }
  const keyRGB=channels.map(v=>median(v)??128),keyMax=Math.max(60,...keyRGB);
  const lighting=fitLightingPlane(lightSamples,keyMax,Math.min(90,keyMax*.6));
  const color=inferFrameColor(data,w,h,face,base,keys);
  Object.assign(face,{keyRGB,keyMax,lighting,roleMedian:Math.max(60,roleMedian||keyMax),texture,color});
  const bw=right-left+1,bh=bottom-top+1,size=bw*bh,
    candidates=new Uint8Array(size),hardware=new Uint8Array(size),seen=new Uint8Array(size),queue=new Int32Array(size);
  const edgeDistance=(u,v)=>Math.min(u*halfW,(1-u)*halfW,v*halfH,(1-v)*halfH);
  const faceArea=halfW*halfH;
  for(let iy=0;iy<bh;iy++)for(let ix=0;ix<bw;ix++){
    const x=left+ix,y=top+iy,i=y*w+x,j=iy*bw+ix,[u,v]=mapped(x,y);
    if(edgeDistance(u,v)<1.25||ownership[i]!==-1&&ownership[i]!==faceId)continue;
    const rgb=rgbAt(data,i),expected=estimateKey(face,u,v);
    const a=keyAlpha(rgb,expected,hue),[ph,sat]=hueOf(...rgb);
    // Neutral, dark or metallic groups are potential hardware. A single
    // colored pinhole is not a knob, and should be painted over.
    if(a<.25&&(sat<.48||hueDistance(ph,hue)>45))candidates[j]=1;
  }
  let hardwareGroups=0;
  for(let j=0;j<size;j++){
    if(!candidates[j]||seen[j])continue;
    let read=0,n=1;queue[0]=j;seen[j]=1;
    let x0=bw,x1=0,y0=bh,y1=0,inner=0;
    const push=q=>{if(q>=0&&q<size&&candidates[q]&&!seen[q]){seen[q]=1;queue[n++]=q;}};
    while(read<n){
      const q=queue[read++],x=q%bw,y=(q/bw)|0,[u,v]=mapped(x+left,y+top);
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      if(edgeDistance(u,v)>Math.max(2,pad*.5))inner++;
      if(x)push(q-1);if(x+1<bw)push(q+1);if(y)push(q-bw);if(y+1<bh)push(q+bw);
    }
    const longEdge=(x1-x0+1>halfW*.74||y1-y0+1>halfH*.74)&&inner/n<.45;
    if(n<Math.max(6,Math.floor(faceArea*.00012))||n>faceArea*.23||longEdge||!inner)continue;
    hardwareGroups++;
    for(let k=0;k<n;k++)hardware[queue[k]]=1;
  }
  // Support around real hardware allows subpixel recovery of antialiased
  // pulls and knobs, while overwriting unrelated pinholes elsewhere.
  const support=new Uint8Array(size),radius=clamp(Math.round(pad*.45),2,5);
  for(let j=0;j<size;j++)if(hardware[j]){
    const x=j%bw,y=(j/bw)|0;
    for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
      if(dx*dx+dy*dy>radius*radius||x+dx<0||x+dx>=bw||y+dy<0||y+dy>=bh)continue;
      support[(y+dy)*bw+x+dx]=1;
    }
  }
  let surfacePixels=0,edgePixels=0;
  for(let iy=0;iy<bh;iy++)for(let ix=0;ix<bw;ix++){
    const x=left+ix,y=top+iy,i=y*w+x,j=iy*bw+ix,p=i*3;
    if(ownership[i]!==-1&&ownership[i]!==faceId)continue;
    const [u,v]=mapped(x,y);if(!Number.isFinite(u)||!Number.isFinite(v))continue;
    const dist=edgeDistance(u,v);if(dist<-pad)continue;
    const rgb=rgbAt(data,i),[ph,sat]=hueOf(...rgb),expected=estimateKey(face,u,v);
    const a=keyAlpha(rgb,expected,hue);
    let result;
    if(dist>=1.0){
      const ref=projectedPixel(face,x,y);
      if(support[j]){
        // Recover hardware edges using key removal, not the original neon
        // fringes. Untinted hardware core is preserved exactly.
        result=hardware[j]&&a<.04?rgb:replaceKey(rgb,ref,expected,hue,a,true);
      }else{
        result=ref;surfacePixels++;
      }
    }else if(dist>=-pad){
      // Treat the face/reveal boundary as a matte. Remove tinted spill even
      // when it is weak or shifted, not only strongly saturated key pixels.
      const strength=keyStrength(...rgb,hue);
      const natural=keyStrength(...color,hue);
      const excess=strength-Math.max(4,natural*.82);
      const isSpill=excess>5&&sat>.08&&hueDistance(ph,hue)<48;
      // A nearby unmarked exterior sample helps recover antialiasing on
      // colored cabinet boxes, where the key hue itself may be unrecognizable.
      const bg=outsideBackground(data,w,h,ownership,quad,u,v,x,y,pad);
      const recovered=bg?blendAlpha(rgb,expected,bg,hue):null;
      if(!isSpill&&recovered===null&&ownership[i]!==faceId)continue;
      const ref=projectedPixel(face,x,y);
      const alpha=dist>=0&&a>.84?1:clamp(recovered===null?a:Math.max(a,recovered),0,1);
      result=replaceKey(rgb,ref,expected,hue,alpha,true);edgePixels++;
    }
    if(result){output[p]=result[0];output[p+1]=result[1];output[p+2]=result[2];}
  }
  return {surfacePixels,edgePixels,hardwareGroups};
}
