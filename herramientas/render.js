import {toCreasedNormals} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {Scene,OrthographicCamera,WebGLRenderer,BufferGeometry,Float32BufferAttribute,MeshStandardMaterial,Mesh,HemisphereLight,DirectionalLight,DoubleSide,BufferAttribute} from 'three';

// Reuse a single context across products. No animation loop while idle.
export function create(canvas){
 const scene=new Scene(), camera=new OrthographicCamera(-1,1,1,-1,1,2000);
 camera.position.z=1000;
 let gpu;
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:true});
 if(gl){
  gpu=new WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
  scene.add(new HemisphereLight(0xf5f8ff,0xc2cce4,1.16));
  for(const [x,y,z,power] of [[-5,6,3,2.05],[3,2,-3,4.4],[4,0,3,.53]]){
   const light=new DirectionalLight(0xffffff,power);
   light.position.set(x,y,z);scene.add(light);
  }
 }
 const ui=s=>document.querySelector('#viewer '+s);
 return {show(buffer,key,signal,hex){
  const dims=new Float32Array(buffer,0,3),header=new Uint32Array(buffer,12,1)[0];
  const entries=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,16,header)));
  let off=16+header,frame,zoom=1,base=0,explode=0,target=0,start=0,initial=0,isolated=-1;
  const groups=[],parts=[],size=Math.max(...dims);
  const flat=/hueso|patita|llavero|escudo|tarjeta/.test(key);
  const tilt=flat?.12:key==='stand'?.11:.26;
  const turn=flat?-.22:/maceta|carita/.test(key)?-.21:key==='arbol'?-.37:key==='stand'?-.26:-.41;
  let pitch=tilt,yaw=turn;
  const count=entries.reduce((n,v)=>n+v[0],0);
  const vertices=new Float32Array(count*3),ao=new Float32Array(count),indices=new Uint32Array(entries.reduce((n,v)=>n+v[1],0));
  let vi=0,ii=0;
  for(const [n,len,label,tint,id] of entries){
    const raw=new Int16Array(buffer,off,4*n);off+=8*n;
    const faces=new Uint32Array(buffer,off,len);off+=4*len;
    const group=groups[id]??={name:label,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],shift:[0,0,0]};
    const color=new Float32Array(n*3);
    for(let i=0;i<n;i++){
      const shade=raw[i*4+3]/255;
      ao[vi+i]=shade;
      for(let j=0;j<3;j++){
        const val=raw[i*4+j]*dims[j]/65534;
        group.min[j]=Math.min(group.min[j],val);
        group.max[j]=Math.max(group.max[j],val);
        vertices[3*(vi+i)+j]=val;
        color[i*3+j]=shade;
      }
    }
    for(let i=0;i<len;i++)indices[ii+i]=faces[i]+vi;
    const part={id,tint,first:ii,end:ii+len,from:vi,to:vi+n};
    if(gpu){
      const g=new BufferGeometry();
      g.setAttribute('position',new Float32BufferAttribute(vertices.subarray(3*vi,3*(vi+n)),3));
      g.setAttribute('color',new Float32BufferAttribute(color,3));
      g.setIndex(new BufferAttribute(faces,1));g.computeVertexNormals();
      const mat=new MeshStandardMaterial({roughness:tint==='metal'?.26:.52,metalness:tint==='metal'?.65:.06,side:DoubleSide,vertexColors:true,flatShading:key.startsWith('maceta')});
      const surface=/mate|carita|hueso|patita|llavero|stand|escudo|tarjeta|arbol/.test(key)&&len<240000?toCreasedNormals(g,.54):g;
      if(surface!==g)g.dispose();
      part.mesh=new Mesh(surface,mat);scene.add(part.mesh);
    }
    parts.push(part);vi+=n;ii+=len;
  }
  if(off!==buffer.byteLength)throw Error('Archivo incompleto');
  for(const group of groups){
    group.center=group.max.map((v,j)=>(v+group.min[j])/2);
    group.extent=group.max.map((v,j)=>v-group.min[j]);
  }
  function paint(){
    for(const part of parts){
      const t=part.tint;
      const dark=['#272931','#8446d6','#2478ed','#de303d'].includes(hex);
      const c=t==='main'?hex:t==='ink'?(dark?'#f2f6ff':'#1b202c'):t==='metal'?'#aab6c4':t==='cup'?'#191b20':t;
      part.col=parseInt(c.slice(1),16);
      part.mesh?.material.color.set(c);
    }
  }
  paint();
  const cpu=gpu?null:software(canvas,vertices,indices,parts,groups,ao);
  const toggle=ui('.assembly'),select=ui('#part');
  toggle.hidden=groups.length<2;
  select.replaceChildren(new Option('Todas las piezas ('+groups.length+')','-1'));
  groups.forEach((g,i)=>select.add(new Option(g.name,i)));
  const [closed,opened]=toggle.querySelectorAll('button');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  function mode(open){
    select.value='-1';isolated=-1;zoom=1;
    closed.setAttribute('aria-pressed',String(!open));opened.setAttribute('aria-pressed',String(open));
    select.hidden=!open;
    if(!open&&target)yaw=turn;initial=explode;target=Number(open);start=performance.now();
    if(reduced.matches||!gpu)explode=target;
    schedule();
  }
  on(closed,'click',()=>mode(false));on(opened,'click',()=>mode(true));
  on(select,'change',()=>{isolated=Number(select.value);zoom=1;explode=target;pitch=tilt;
    const reverse=(key==='mate'&&isolated===3)||(key==='tarjeta'&&isolated===2);
    yaw=turn+(reverse?Math.PI:0);schedule()});
  mode(false);
  function draw(){
   frame=0;
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)return;
   if(explode!==target){
    const t=Math.min(1,(performance.now()-start)/520);
    explode=t===1?target:initial+(target-initial)*t*t*(3-2*t);
    if(t<1)schedule();
   }
   const cols=groups.length>6?4:groups.length>4?3:2;
   const rows=Math.ceil(groups.length/cols);
   const span=groups.map(g=>Math.max(...g.extent));
   const scale=key.startsWith('maceta')?.53+size*.0022:key.startsWith('soporte')?.36+size*.0023:
     /arbol|mate|stand/.test(key)?.70:/coraza|rex|monolito/.test(key)?.90:.78;
   const assembled=Math.min(w,h)*scale/size;
   const separated=Math.min(w/cols,h/rows)*.76/Math.max(...span);
   const px=zoom*(isolated>=0?Math.min(w,h)*.76/span[isolated]:assembled*(1-explode)+separated*explode);
   const halfW=w/(2*px),halfH=h/(2*px);
   const length=[1,2,5,10,20,25,50,100,200].filter(t=>t*px<w*.26).pop()||1;
   ui('.ruler').style.width=(px*length)+'px';ui('.ruler span').textContent=length+' mm';
   const A=Math.cos(yaw),B=Math.sin(yaw),X=Math.cos(pitch),Y=Math.sin(pitch);
   for(let i=0;i<groups.length;i++){
     const group=groups[i], [x,y,z]=group.center;
     const row=Math.floor(i/cols),width=Math.min(cols,groups.length-row*cols);
     const step=1.17*Math.max(...span);
     const tx=isolated>=0?0:(i%cols-(width-1)/2)*step;
     const ty=isolated>=0?0:((rows-1)/2-row+.085)*step;
     const d=z*A-x*B;
     group.shift=[(tx-x*A-z*B)*explode,(ty-y*X+d*Y)*explode,(-d*X-y*Y)*explode];
     group.visible=isolated===-1||isolated===i;
   }
   if(gpu){
    for(const part of parts){
      const obj=part.mesh,group=groups[part.id];obj.visible=group.visible;
      obj.rotation.set(pitch,yaw,0,'XYZ');obj.position.set(...group.shift);
    }
    const dpr=Math.min(2,window.devicePixelRatio||1);
    if(canvas.width!==Math.floor(w*dpr)||canvas.height!==Math.floor(h*dpr))gpu.setSize(Math.floor(w*dpr),Math.floor(h*dpr),false);
    Object.assign(camera,{left:-halfW,right:halfW,top:halfH,bottom:-halfH});
    camera.updateProjectionMatrix();
    gpu.render(scene,camera);
   }else cpu(w,h,px,yaw,pitch,hex);
  }

  function schedule(){if(!frame&&!signal.aborted)frame=requestAnimationFrame(draw)}
  function move(x=0,y=0,f=1){yaw+=x;pitch+=y;zoom=Math.min(3.6,Math.max(.5,zoom*f));schedule()}
  function reset(y,x){yaw=base+y;pitch=x;zoom=1;schedule()}
  function on(el,type,fn){el.addEventListener(type,fn,{signal})}
  const plus=()=>move(0,0,1.18),minus=()=>move(0,0,1/1.18),home=()=>reset(turn,tilt);
  const actions=[()=>reset(0,0),()=>reset(Math.PI/2,0),()=>reset(Math.PI,0),()=>reset(0,Math.PI/2),home];
  [...ui('.views').children].forEach((b,i)=>on(b,'click',actions[i]));
  on(ui('.zoom button'),'click',plus);on(ui('.zoom button:last-child'),'click',minus);
  const keys={ArrowLeft:()=>move(-.2),ArrowRight:()=>move(.2),ArrowUp:()=>move(0,-.2),ArrowDown:()=>move(0,.2),Home:home,'+':plus,'=':plus,'-':minus};
  on(canvas,'keydown',e=>{if(!e.ctrlKey&&!e.metaKey&&Object.hasOwn(keys,e.key)){e.preventDefault();keys[e.key]()}});
  on(canvas,'wheel',e=>{if(!e.ctrlKey){e.preventDefault();move(0,0,Math.exp(-.001*e.deltaY))}});
  const fingers=new Map();
  function gap(){const [a,b]=fingers.values();return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))}
  on(canvas,'pointerdown',e=>{canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,e)});
  for(const type of ['lostpointercapture','pointercancel','pointerup'])on(canvas,type,e=>fingers.delete(e.pointerId));
  on(canvas,'pointermove',e=>{
   const prev=fingers.get(e.pointerId);if(!prev)return;
   const d=fingers.size===2?gap():0;
   fingers.set(e.pointerId,e);
   if(d)move(0,0,gap()/d);else move((e.clientX-prev.clientX)*.012,(e.clientY-prev.clientY)*.012);
  });
  const observer=new ResizeObserver(schedule);observer.observe(canvas);
  signal.addEventListener('abort',()=>{cancelAnimationFrame(frame);observer.disconnect();for(const {mesh} of parts)if(mesh){scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose()}});
  return {color(value){hex=value;paint();schedule()}};
 }};
}

// Orthographic depth buffer for browsers without WebGL 2.
function software(canvas,v,idx,parts,groups,ao){
 const ctx=canvas.getContext('2d'),p=new Float32Array(v.length);
 if(!ctx)throw Error('Canvas');
 return (w,h,k,a,b,hex)=>{
  const scale=Math.min(1,480/Math.max(w,h));w=Math.round(w*scale);h=Math.round(h*scale);k*=scale;
  canvas.width=w;canvas.height=h;
  const img=ctx.createImageData(w,h),buf=img.data,Z=new Float32Array(w*h).fill(-Infinity);
  const A=Math.cos(a),B=Math.sin(a),X=Math.cos(b),Y=Math.sin(b);
  for(const part of parts){
   const group=groups[part.id];if(!group.visible)continue;
   const [dx,dy,dz]=group.shift,col=part.col;
   for(let i=part.from*3;i<part.to*3;i+=3){
   const x=v[i],y=v[i+1],z=v[i+2],d=z*A-x*B;
   p[i]=w/2+k*(x*A+z*B+dx);p[i+1]=h/2-k*(y*X-d*Y+dy);p[i+2]=k*(d*X+y*Y+dz)
  }
  for(let i=part.first;i<part.end;i+=3){
   const j=idx[i]*3,l=idx[i+1]*3,m=idx[i+2]*3;
   const x=p[j],y=p[j+1],z=p[j+2],s=p[l]-x,t=p[l+1]-y,u=p[l+2]-z,r=p[m]-x,f=p[m+1]-y,g=p[m+2]-z;
   const D=s*f-t*r;if(Math.abs(D)<.001)continue;
   const nx=t*g-u*f,ny=u*r-s*g;
   const light=(.43+.7*Math.max(0,Math.sign(D)*(-.5*nx-.65*ny+.62*D)/Math.hypot(nx,ny,D)))*Math.sqrt((ao[j/3]+ao[l/3]+ao[m/3])/3);
   const x0=Math.max(0,Math.ceil(x+Math.min(0,s,r))),x1=Math.min(w-1,x+Math.max(0,s,r)),y1=Math.min(h-1,y+Math.max(0,t,f));
   for(let py=Math.max(0,Math.ceil(y+Math.min(0,t,f)));py<=y1;py++)for(let px=x0;px<=x1;px++){
    const L=((px-x)*f-(py-y)*r)/D,M=((py-y)*s-(px-x)*t)/D;
    if(L<0||M<0||L+M>1)continue;
    const depth=z+L*u+M*g,jj=py*w+px;
    if(depth<=Z[jj])continue;
    Z[jj]=depth;
    buf[jj*4]=(col>>16)*light;buf[jj*4+1]=(col>>8&255)*light;buf[jj*4+2]=(col&255)*light;buf[jj*4+3]=255;
   }
  }
  }
  ctx.putImageData(img,0,0);
 }
}
