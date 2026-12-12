// Malla paramétrica original. Eje vertical Y, cámara sobre +Z.
const {sin, cos, PI, hypot} = Math;
const cross = ([a,b,c],[d,e,f]) => [b*f-c*e,c*d-a*f,a*e-b*d];
const sub = (a,b) => a.map((v,i) => v-b[i]);
const unit = a => a.map(n => n/(hypot(...a)||1));
function knot() {
  const point = t => [sin(t)+2*sin(2*t), cos(t)-2*cos(2*t), -sin(3*t)];
  const vertices = [], faces = [], rings = 120, sides = 16;
  for (let i=0; i<rings; i++) {
    const t = i*2*PI/rings, center = point(t);
    const tangent = unit(sub(point(t+.001),point(t-.001)));
    const a = unit(cross(tangent,[0,0,1])), b = cross(tangent,a);
    for (let j=0; j<sides; j++) {
      const angle = j*2*PI/sides;
      vertices.push(center.map((v,k) => (v+.59*(a[k]*cos(angle)+b[k]*sin(angle)))/3.75));
      const next = (i+1)%rings*sides, cur = i*sides, k = (j+1)%sides;
      faces.push([cur+j,cur+k,next+k,next+j]);
    }
  }
  return {vertices,faces};
}

function project(mesh,yaw,pitch,zoom) {
  const X=cos(pitch), Y=sin(pitch), A=cos(yaw), B=sin(yaw);
  const points = mesh.vertices.map(([x,y,z]) => {
    const depth = z*A-x*B;
    return [x*A+z*B, y*X-depth*Y, depth*X+y*Y];
  });
  return mesh.faces.map(face => {
    const pts=face.map(i=>points[i]);
    const [a,b,c]=pts;
    const [x,y,z]=unit(cross(sub(b,a),sub(c,a)));
    const light = Math.max(0,Math.sign(z)*(-.45*x+.65*y+.61*z));
    const depth = pts.reduce((n,p)=>n+p[2],0)/pts.length;
    const color = 'hsl(211,82%,'+Math.round(22+light*46+depth*8)+'%)';
    return {color,depth,xy:pts.map(([x,y])=>[400+x*zoom*385,400-y*zoom*385])};
  }).sort((a,b)=>a.depth-b.depth);
}

export async function mount(canvas,controls,signal,path) {
  const ctx=canvas.getContext('2d');
  if (!ctx) throw Error();
  const mesh = path ? await (await fetch(path,{signal})).json() : knot();
  if (!mesh.faces?.length || mesh.faces.length>12000 || mesh.vertices.length>24000) throw Error();
  let yaw=.2, pitch=-.32, zoom=1, frame=0;
  function draw(){
    frame=0;
    ctx.clearRect(0,0,800,800);
    for(const {color,xy} of project(mesh,yaw,pitch,zoom)) {
      ctx.beginPath();
      for(const p of xy) ctx.lineTo(...p);
      ctx.closePath();
      ctx.fillStyle=ctx.strokeStyle=color;
      ctx.fill();
      ctx.stroke();
    }
  }
  draw();
  const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal});
  const clamp=(z,min,max)=>Math.max(min,Math.min(max,z));
  function change(dx=0,dy=0,scale=1) {
    yaw+=dx;
    pitch+=dy;
    zoom=clamp(zoom*scale,.55,2.7);
    if (!frame) frame=requestAnimationFrame(draw);
  }
  const actions={
    ArrowLeft:()=>change(-.25), ArrowRight:()=>change(.25),
    '+':()=>change(0,0,1.15), '-':()=>change(0,0,1/1.15),
    Home:()=>{yaw=.2; pitch=-.32; zoom=1; change()},
    ArrowUp:()=>change(0,.25), ArrowDown:()=>change(0,-.25)
  };
  [...controls.children].forEach((b,i)=>listen(b,'click',Object.values(actions)[i]));
  listen(canvas,'keydown',e=>{
    const fn=actions[e.key==='='?'+':e.key];
    if(fn && !e.ctrlKey && !e.metaKey){e.preventDefault();fn()}
  });
  listen(canvas,'wheel',e=>{
    if(!e.ctrlKey){e.preventDefault();change(0,0,Math.exp(-.001*e.deltaY))}
  });
  const fingers=new Map();
  function distance(){
    const [a,b]=fingers.values();
    return Math.max(1,hypot(a.clientX-b.clientX,a.clientY-b.clientY));
  }
  listen(canvas,'pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,e);
  });
  listen(canvas,'lostpointercapture',e=>fingers.delete(e.pointerId));
  listen(canvas,'pointermove',e=>{
    const prev=fingers.get(e.pointerId);
    if(!prev)return;
    const d=fingers.size===2?distance():0;
    fingers.set(e.pointerId,e);
    if(d)change(0,0,distance()/d);
    else change((e.clientX-prev.clientX)*.013,(e.clientY-prev.clientY)*.013);
  });
  signal.addEventListener('abort',()=>cancelAnimationFrame(frame));
}
