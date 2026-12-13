/* EIS circuits and independent Lin-KK screen. See README for conventions. SCLC: doi:10.1021/acsenergylett.0c02599, eqs 1-2. */
(function(root){
'use strict';
const JV=typeof module==='object'&&module.exports?require('./measurement-model.js'):root.MeasurementModel;
const EPS0=8.8541878128e-14,QE=1.602176634e-19; // F/cm and C; lengths below use cm.
const fail=code=>{throw Error(code);},finite=Number.isFinite;
function impedanceUnit(label){
 // Read the entire prefix and distinguish it from a label such as "Im Ω".
 const text=label.normalize('NFKC');
 const pattern=/ohms?|Ω/gi,unit=pattern.exec(text);
 if(!unit)return null;
 if(pattern.test(text))fail('unit');
 const before=text.slice(0,unit.index).replace(/[\s_-]+$/,'');
 const token=before.match(/[a-zμ]+$/i)?.[0]||'';
 const prefix=token.replace(/^(?:z?(?:real|imaginary|imag|im|re)z?|impedance|z)/i,'');
 if(!prefix)return 'ohm';
 if(/^(?:k|kilo)$/i.test(prefix))return 'kohm';
 fail('unit');
}
function eisUnitPair(line){
 return /^["' ]*(?:freq|频率|frequenz|f(?:\W|_))/i.test(line)&&/hz/i.test(line)&&/Ω|ohm/i.test(line);
}
function eisHeader([frequency='',real='',imag='']){
 return /freq|频率|frequenz|^f(?:_|\W|$)/i.test(frequency)&&/real|re(?:\W|_|$)|z['′]|实部/i.test(real)&&
  /imag|im(?:\W|_|$)|z['′]{2}|z["″]|虚部/i.test(imag);
}
function parseEIS(text){
 if(typeof text!=='string'||text.length>2000000)fail('size');
 const rows=[],numeric=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;let header=null;
 for(const raw of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
  const cells=JV.measurementCells(raw,rows.length,eisHeader,eisUnitPair);
  if(!cells)continue;
  if(cells.length!==3)fail('eis_columns');
  if(cells.every(s=>numeric.test(s)&&finite(Number(s))))rows.push(cells.map(Number));
  else if(!header&&!rows.length&&eisHeader(cells)){
   const f=cells[0].normalize('NFKC').replace(/\s/g,'');
   const hz=f.split(/[^a-zμ]+/i).filter(word=>/hz/i.test(word));
   if(/rad/i.test(f)||hz.length>1||hz.length&&!/^(?:frequency|freq|frequenz|f)?k?hz$/i.test(hz[0]))fail('unit');
   const u1=impedanceUnit(cells[1]),u2=impedanceUnit(cells[2]);
   if(/cm|mm|m[²2]/i.test(cells[1]+cells[2])||u1&&u2&&u1!==u2)fail('unit');
   const unknownUnit=label=>/\([^)]+\)|\[[^\]]+\]/.test(label.replace(/\(\s*Z\s*\)/ig,''));
   if(!hz.length&&unknownUnit(f)||!u1&&unknownUnit(cells[1])||!u2&&unknownUnit(cells[2]))fail('unit');
   const s=cells[2].replace(/[\s_]/g,'');header={frequencyUnit:/khz/i.test(f)?'kHz':/hz/i.test(f)?'Hz':null,unit:u1||u2,imag:/^[-−]|^minus|^negative/i.test(s)?'negative':'signed'};
  }else fail('format');
  if(rows.length>5000)fail('eis_count');
 }
 if(rows.length<8)fail('eis_count');return {points:rows,header};
}
function normalizeEIS(data,p){
 if(!data||!Array.isArray(data.points)||data.points.length<8||data.points.length>5000||data.points.some(r=>!Array.isArray(r)||r.length!==3||!r.every(finite)))fail('format');
 const frequencyUnit=p.frequencyUnit??'Hz';
 if(!['Hz','kHz'].includes(frequencyUnit)||!['ohm','kohm'].includes(p.unit)||!['signed','negative'].includes(p.imag))fail('unit');
 if(data.header&&(data.header.frequencyUnit&&data.header.frequencyUnit!==frequencyUnit||data.header.unit&&data.header.unit!==p.unit||data.header.imag!==p.imag))fail('mismatch');
 const scale=p.unit==='kohm'?1000:1,seen=new Set();
 return data.points.map(([f,re,im])=>{
  if(frequencyUnit==='kHz')f*=1000;
  if(f<=0||seen.has(f))fail('frequency');seen.add(f);
  const row=[f,re*scale,im*scale*(p.imag==='negative'?-1:1)];
  if(!row.every(finite)||Math.hypot(row[1],row[2])===0)fail('range');return row;
 }).sort((a,b)=>a[0]-b[0]);
}
function impedance(f,rs,r,q,n=1){
 const magnitude=q*Math.pow(2*Math.PI*f,n),a=1/r+magnitude*Math.cos(n*Math.PI/2),b=magnitude*Math.sin(n*Math.PI/2),d=a*a+b*b;
 return [rs+a/d,-b/d];
}
function solve(matrix,values){
 const a=matrix.map((r,i)=>[...r,values[i]]),n=values.length;
 for(let k=0;k<n;k++){
  let pivot=k;for(let i=k+1;i<n;i++)if(Math.abs(a[i][k])>Math.abs(a[pivot][k]))pivot=i;
  if(!finite(a[pivot][k])||Math.abs(a[pivot][k])<1e-25)return null;
  [a[k],a[pivot]]=[a[pivot],a[k]];
  const div=a[k][k];for(let j=k;j<=n;j++)a[k][j]/=div;
  for(let i=0;i<n;i++)if(i!==k){const m=a[i][k];for(let j=k;j<=n;j++)a[i][j]-=m*a[k][j];}
 }
 return a.map(r=>r[n]);
}
// Parameter order per branch is R, C or Q, then n for CPE. W is in series with R.
const circuits = Object.freeze({
 rc: 'Rs + (R ∥ C)', cpe: 'Rs + (R ∥ CPE)',
 wrc: 'Rs + ((R + W) ∥ C)', wcpe: 'Rs + ((R + W) ∥ CPE)',
 rc2: 'Rs + (R₁ ∥ C₁) + (R₂ ∥ C₂)', cpe2: 'Rs + (R₁ ∥ CPE₁) + (R₂ ∥ CPE₂)'
});
function geometry(model){
 if(!Object.hasOwn(circuits,model))fail('unit');
 const cpe=model.includes('cpe'),two=model.endsWith('2'),w=model.startsWith('w');
 const keys=['Rs'];
 for(let i=1;i<=(two?2:1);i++){
  const suffix=two?i:'';
  keys.push('R'+suffix,(cpe?'Q':'C')+suffix);
  if(cpe)keys.push('n'+suffix);
 }
 if(w)keys.push('sigma');
 return {cpe,two,w,keys,width:cpe?3:2};
}
function selectEIS(data,p){
 const all=normalizeEIS(data,p),lo=p.fmin??all[0][0],hi=p.fmax??all.at(-1)[0];
 if(!finite(lo)||!finite(hi)||lo<=0||hi<=lo)fail('window');
 const points=all.filter(row=>row[0]>=lo&&row[0]<=hi);
 if(points.length<8)fail('eis_count');
 const magnitudes=points.map(([,x,y])=>Math.hypot(x,y)).sort((a,b)=>a-b);
 const scale=magnitudes[Math.floor(points.length/2)],floor=Math.max(1e-12,scale*1e-6);
 if(!finite(scale)||scale<1e-12||magnitudes.at(-1)>1e18||points[0][0]<1e-15||points.at(-1)[0]>1e20)fail('range');
 return {all,points,lo,hi,scale,floor};
}
function frequencies(points,denom){
 return points.map(([f,x,y])=>{
  const omega=2*Math.PI*f;
  return {x,y,logW:Math.log(omega),invRoot:1/Math.sqrt(omega),weight:1/denom(x,y)};
 });
}
// Analytic complex derivatives with respect to logarithmic parameters (n is linear).
function spectrum(rows,g,t,derivatives){
 const p=t.map((v,i)=>g.keys[i][0]==='n'?v:Math.exp(v));
 const e=new Float64Array(2*rows.length);
 const jac=derivatives?t.map(()=>new Float64Array(e.length)):null;
 let sse=0,k=0;
 for(const {x,y,logW,invRoot,weight} of rows){
  let re=p[0],im=0;
  if(jac)jac[0][k]=p[0]*weight;
  for(let i=1;i<p.length-(g.w?1:0);i+=g.width){
   const n=g.cpe?p[i+2]:1,mag=p[i+1]*Math.exp(n*logW);
   const u=mag*Math.cos(n*Math.PI/2),v=mag*Math.sin(n*Math.PI/2);
   const w=g.w?p.at(-1)*invRoot:0,r=p[i]+w,d=r*r+w*w;
   const a=r/d+u,b=w/d+v,h=a*a+b*b,z=a/h,j=-b/h;
   re+=z;im+=j;
   if(!jac)continue;
   const ar=(z*r-j*w)/d,ai=(j*r+z*w)/d;
   const dr=(ar*ar-ai*ai)*weight,di=2*ar*ai*weight;
   jac[i][k]=p[i]*dr;jac[i][k+1]=p[i]*di;
   if(g.w){
    jac.at(-1)[k]=w*(dr+di);jac.at(-1)[k+1]=w*(di-dr);
   }
   const zr=(j*j-z*z)*weight,zi=-2*z*j*weight;
   const qr=zr*u-zi*v,qi=zr*v+zi*u;
   jac[i+1][k]=qr;jac[i+1][k+1]=qi;
   if(g.cpe){
    jac[i+2][k]=qr*logW-qi*Math.PI/2;jac[i+2][k+1]=qi*logW+qr*Math.PI/2;
   }
  }
  e[k]=(re-x)*weight;e[k+1]=(im-y)*weight;
  sse+=e[k]**2+e[k+1]**2;k+=2;
 }
 return {p,e,jac,sse};
}
function dot(a,b){
 let v=0;for(let i=0;i<a.length;i++)v+=a[i]*b[i];return v;
}
function normalEquations(jac,e){
 const norms=jac.map(col=>Math.max(1e-25,Math.sqrt(dot(col,col))));
 const matrix=jac.map((a,i)=>jac.map((b,j)=>dot(a,b)/(norms[i]*norms[j])));
 const rhs=jac.map((a,i)=>-dot(a,e)/norms[i]);
 return {matrix,rhs,norms};
}
function optimize(rows,g,limits,seed){
 const clamp=t=>t.map((v,i)=>Math.min(limits[i][1],Math.max(limits[i][0],v)));
 let theta=clamp(seed),lambda=.001,iterations=0,converged=false;
 let cur=spectrum(rows,g,theta,true);
 for(;iterations<120;iterations++){
  if(cur.sse/rows.length<1e-23){converged=true;break;}
  const {matrix,rhs,norms}=normalEquations(cur.jac,cur.e);
  if(Math.max(...rhs.map(Math.abs))<1e-10*Math.sqrt(cur.sse)){converged=true;break;}
  let improved=false;
  while(lambda<=1e12){
   const step=solve(matrix.map((row,i)=>row.map((v,j)=>i===j?v+lambda:v)),rhs);
   if(step){
    const trial=clamp(theta.map((v,i)=>v+step[i]/norms[i]));
    const test=spectrum(rows,g,trial,false);
    if(finite(test.sse)&&test.sse<cur.sse){
     const move=Math.max(...trial.map((v,i)=>Math.abs(v-theta[i])));
     converged=move<1e-6&&cur.sse-test.sse<cur.sse*1e-9;
     theta=trial;cur=spectrum(rows,g,theta,true);lambda=Math.max(1e-12,lambda/3);
     improved=true;break;
    }
   }
   lambda*=8;
  }
  if(converged||!improved)break;
 }
 return {...cur,theta,iterations,converged};
}
function initialFits(points,g,scale){
 const real=points.map(a=>a[1]),min=Math.min(...real),max=Math.max(...real);
 const span=max-min;
 if(span<=Math.max(scale,Math.abs(max))*1e-7)fail('eis_arc');
 const rs=Math.max(min,scale*1e-6);
 const peaks=points.filter((p,i)=>i>0&&i<points.length-1&&p[2]<=points[i-1][2]&&p[2]<points[i+1][2]).sort((a,b)=>a[2]-b[2]);
 const peak=peaks[0]||points.reduce((a,b)=>b[2]<a[2]?b:a);
 const seed=(r,f,n)=>[Math.log(r),-Math.log(r)-n*Math.log(2*Math.PI*f),...(g.cpe?[n]:[])];
 const n=g.cpe ? .84 : 1,starts=[];
 if(g.two){
  const slow=peaks.find(p=>Math.max(p[0]/peak[0],peak[0]/p[0])>4);
  const lf=points[0][0],hf=points.at(-1)[0],at=q=>lf*(hf/lf)**q;
  function pair(f1,f2,fraction){
   starts.push([Math.log(rs),...seed(span*fraction,f1,n),...seed(span*(1-fraction),f2,n)]);
  }
  if(slow)pair(Math.max(peak[0],slow[0]),Math.min(peak[0],slow[0]),.5);
  pair(at(.72),at(.28),.5);pair(peak[0]*50,peak[0],.22);pair(peak[0],peak[0]/50,.78);
  pair(peak[0]*3,peak[0]/3,.5);
 }else if(g.w){
  const w=Math.sqrt(2*Math.PI*points[0][0]);
  const sigma=Math.max(-points[0][2]*w,span*w*.0001);
  const arc=Math.max(peak[1]-min,span*.005)*2;
  for(const [r,f,s] of [[arc,peak[0],sigma],[span,peak[0],sigma*.1],[span*.2,Math.sqrt(points[0][0]*points.at(-1)[0]),sigma]]){
   starts.push([Math.log(rs),...seed(r,f,n),Math.log(s)]);
  }
 }else{
  starts.push([Math.log(rs),...seed(span,peak[0],n)]);
  starts.push([Math.log(rs*.5),...seed(span*1.5,peak[0],g.cpe ? .6 : 1)]);
 }
 return starts;
}
// Diagonal of the inverse information matrix, mapped back to physical units.
function intervals(best,g,limits,unresolved){
 const {matrix,norms}=normalEquations(best.jac,best.e),df=best.e.length-g.keys.length;
 const bound=g.keys.filter((_,i)=>limits[i].some(limit=>Math.abs(best.theta[i]-limit)<1e-5));
 const inverse=matrix.map((_,i)=>solve(matrix,matrix.map((__,j)=>i===j?1:0)));
 const singular=inverse.some((row,i)=>!row||!finite(row[i])||row[i]<=0||row[i]>1e10);
 const correlated=[];
 if(!singular)for(let i=0;i<matrix.length;i++)for(let j=0;j<i;j++){
  if(Math.abs(inverse[i][j])>.995*Math.sqrt(inverse[i][i]*inverse[j][j]))correlated.push(g.keys[j]+' / '+g.keys[i]);
 }
 const reason=!best.converged?'convergence':bound.length?'bounds':unresolved?'unresolved':singular?'singular':df<=0?'degrees':null;
 const z=1.959964,t=z+(z**3+z)/(4*df)+(5*z**5+16*z**3+3*z)/(96*df*df);
 const values=g.keys.map((name,i)=>{
  const value=best.p[i],linear=name[0]==='n';
  const half=reason?null:t*Math.sqrt(best.sse/df*inverse[i][i])/norms[i]*(linear?1:value);
  return {name,value,unit:linear?'':name[0]==='C'?'F':name[0]==='Q'?'S·sⁿ':name==='sigma'?'Ω·s⁻¹ᐟ²':'Ω',
   low:finite(half)?value-half:null,high:finite(half)?value+half:null};
 });
 return {values,bound,correlated,singular,reason,df};
}
// Independent Lin-KK screen. Real-valued QR on the stacked complex system.
function leastSquares(columns,b){
 const orth=[],tri=columns.map(()=>Array(columns.length).fill(0));
 for(const [j,col] of columns.entries()){
  const v=col.slice();
  for(let pass=0;pass<2;pass++)for(let i=0;i<j;i++){
   const projection=dot(orth[i],v);tri[i][j]+=projection;
   for(let k=0;k<v.length;k++)v[k]-=projection*orth[i][k];
  }
  const norm=Math.sqrt(dot(v,v));if(!(norm>1e-10*Math.sqrt(dot(col,col))))return null;
  tri[j][j]=norm;orth.push(v.map(x=>x/norm));
 }
 const result=orth.map(q=>dot(q,b));
 for(let j=result.length-1;j>=0;j--){
  for(let i=j+1;i<result.length;i++)result[j]-=tri[j][i]*result[i];
  result[j]/=tri[j][j];
 }
 return result.every(finite)?result:null;
}
function linKK({points,floor}){
 const low=points[0][0],high=points.at(-1)[0],span=Math.log10(high/low);
 const unavailable=reason=>({status:'unavailable',reason,residuals:[]});
 if(points.length<10||span<2-1e-10||span>12+1e-10)return unavailable('coverage');
 const [_,x0,y0]=points[0];
 if(points.every(([,x,y])=>Math.hypot(x-x0,y-y0)<Math.hypot(x0,y0)*1e-7))return unavailable('flat');
 const size=Math.min(600,points.length);
 const sample=Array.from({length:size},(_,i)=>points[Math.round(i*(points.length-1)/(size-1))]);
 const weight=(x,y)=>1/Math.max(floor,Math.hypot(x,y));
 const b=Float64Array.from(sample.flatMap(([,x,y])=>[x*weight(x,y),y*weight(x,y)]));
 let best=null;
 const maxOrder=Math.min(30,size-3,Math.ceil(span*6));
 for(let m=4;m<=maxOrder;m+=m===maxOrder-1?1:2){
  const freq=Array.from({length:m},(_,i)=>low*(high/low)**(i/(m-1)));
  function basis(f){
   // R∞, inductive, capacitive and signed Debye terms. Rescaled L and inverse C.
   const row=[[1,0],[0,f/high],[0,-low/f]];
   for(const fc of freq){const a=f/fc,d=1+a*a;row.push([1/d,-a/d]);}
   return row;
  }
  const columns=Array.from({length:m+3},()=>new Float64Array(b.length));
  sample.forEach(([f,x,y],i)=>{
   const w=weight(x,y);
   basis(f).forEach(([u,v],j)=>{columns[j][2*i]=w*u;columns[j][2*i+1]=w*v;});
  });
  const a=leastSquares(columns,b);if(!a)continue;
  const amps=a.slice(3),pos=amps.reduce((s,v)=>s+Math.max(0,v),0),neg=amps.reduce((s,v)=>s+Math.max(0,-v),0);
  const mu=pos>1e-10*Math.max(...a.map(Math.abs))?1-neg/pos:null;
  let sum=0,max=0;
  const residuals=points.map(([f,x,y])=>{
   let re=-x,im=-y;
   basis(f).forEach(([u,v],j)=>{re+=u*a[j];im+=v*a[j];});
   const w=weight(x,y),d=Math.hypot(re,im)*w;
   sum+=d*d;max=Math.max(max,d);return [f,re*w,im*w];
  });
  const rms=Math.sqrt(sum/points.length);if(!finite(rms))continue;
  const ok=rms<=.02&&max<=.05&&mu!==null&&mu>=.5;
  const candidate={status:ok?'consistent':'review',order:m,rms,max,mu,residuals,sampled:size};
  if(ok)return candidate;
  if(!best||rms<best.rms)best=candidate;
 }
 return best||unavailable('rank');
}
function fitEIS(data,p){
 const window=selectEIS(data,p),{all,points,lo,hi,scale,floor}=window;
 const weighting=p.weighting??'modulus';
 if(!['modulus','uniform'].includes(weighting))fail('unit');
 if(p.area!=null&&(!finite(p.area)||p.area<=0))fail('area');
 const parameters={...p,frequencyUnit:p.frequencyUnit??'Hz',weighting,fmin:lo,fmax:hi};
 const kk=p.kk===false&&p.model!=='kk'?null:linKK(window);
 if(p.model==='kk')return {all,points,kk,parameters,weighting,fitted:[],warnings:[],converged:false};
 const g=geometry(p.model);
 const rows=frequencies(points,(x,y)=>weighting==='uniform'?scale:Math.max(floor,Math.hypot(x,y)));
 const limits=g.keys.map(key=>key[0]==='n'?[.05,1]:/^[CQ]/.test(key)?[-45,5]:[-30,40]);
 const starts=initialFits(points,g,scale);
 let best;
 for(const start of starts){
  const trial=optimize(rows,g,limits,start);
  // Round-off can invert the ranking of indistinguishable multistart solutions.
  // Prefer a stationary solution in a numerical tie, retaining the actual convergence flag.
  if(finite(trial.sse)){
   const tied=best&&Math.abs(trial.sse-best.sse)<=1e-10*Math.max(trial.sse,best.sse);
   if(!best||(tied&&trial.converged!==best.converged?trial.converged:trial.sse<best.sse))best=trial;
  }
  if(best?.converged&&best.sse/rows.length<1e-20)break;
 }
 if(!best)fail('range');
 const branch=i=>{
  const r=best.p[i],q=best.p[i+1],n=g.cpe?best.p[i+2]:1;
  const tau=g.w?null:(r*q)**(1/n),fc=g.w?null:1/(2*Math.PI*tau),ceff=g.w?null:tau/r;
  if(!g.w&&![tau,fc,ceff].every(v=>finite(v)&&v>0))fail('range');
  return {r,q,n,tau,fc,ceff};
 };
 const branches=[branch(1)];
 if(g.two){
  branches.push(branch(1+g.width));
  if(branches[0].tau>branches[1].tau){
   branches.reverse();
   // Keep Jacobian columns, estimates, and intervals in the same fast-to-slow order.
   for(const key of ['p','theta','jac']){
    const a=best[key];best[key]=[a[0],...a.slice(1+g.width),...a.slice(1,1+g.width)];
   }
  }
 }
 const unresolved=g.two&&(branches[1].tau/branches[0].tau<3||Math.min(...branches.map(b=>b.r))<.001*(branches[0].r+branches[1].r));
 const ci=intervals(best,g,limits,unresolved);
 let sx=0,sy=0,errX=0,errY=0,norm=0;
 const fitted=points.map(([f,x,y],i)=>{
  const dx=best.e[2*i]/rows[i].weight,dy=best.e[2*i+1]/rows[i].weight;
  const d=Math.max(floor,Math.hypot(x,y));
  sx+=x;sy+=y;errX+=dx*dx;errY+=dy*dy;norm+=(dx*dx+dy*dy)/(d*d);
  return [f,x,y,x+dx,y+dy,100*dx/d,100*dy/d];
 });
 const n=points.length,total=points.reduce((s,[,x,y])=>s+(x-sx/n)**2+(y-sy/n)**2,0);
 const rmse=Math.sqrt((errX+errY)/n),nrmse=Math.sqrt(norm/n),r2=1-(errX+errY)/total;
 if(![rmse,nrmse,r2].every(finite))fail('range');
 const warnings=[];
 if(!best.converged)warnings.push('convergence');
 if(ci.bound.length)warnings.push('bounds');
 if(ci.singular||ci.correlated.length)warnings.push('singular');
 if(ci.values.some(v=>v.low!==null&&v.low<=0))warnings.push('uncertain');
 if(unresolved)warnings.push('unresolved');
 if(!g.w&&branches.some(b=>b.fc<points[0][0]||b.fc>points.at(-1)[0]))warnings.push('peak');
 if(points.some(r=>r[2]>0))warnings.push('inductive');
 if(nrmse>.05)warnings.push('residual');
 if(r2<.5)warnings.push('poor');
 if(kk&&kk.status!=='consistent')warnings.push(kk.status==='review'?'kkReview':'kkUnavailable');
 return {all,points,fitted,rs:best.p[0],...branches[0],branches,sigma:g.w?best.p.at(-1):null,
  ci,kk,r2,rmse,rmseRe:Math.sqrt(errX/n),rmseIm:Math.sqrt(errY/n),nrmse,
  converged:best.converged,iterations:best.iterations,warnings,parameters,weighting,
  initialization:'Bounded multi-start LM from Re Z span, peaks and frequency range',floor};
}
function logFit(points,lo,hi,optional=false){
 if(lo===null&&hi===null&&optional)return null;
 if(!finite(lo)||!finite(hi)||lo<=0||hi<=lo)fail('window');
 const rows=points.filter(r=>r[0]>=lo&&r[0]<=hi);if(rows.length<3)fail('fit_count');
 const xy=rows.map(([v,j])=>[Math.log10(v),Math.log10(j)]),mx=xy.reduce((s,r)=>s+r[0],0)/xy.length,my=xy.reduce((s,r)=>s+r[1],0)/xy.length;
 let xx=0,yy=0,cross=0;for(const [x,y]of xy){xx+=(x-mx)**2;yy+=(y-my)**2;cross+=(x-mx)*(y-my);}
 if(xx<=0)fail('window');const slope=cross/xx,intercept=my-slope*mx,error=xy.reduce((s,[x,y])=>s+(y-intercept-slope*x)**2,0);
 return {slope,intercept,r2:yy?Math.max(0,1-error/yy):0,count:rows.length,lo:rows[0][0],hi:rows.at(-1)[0],requested:[lo,hi],rows};
}
function prepareSCLC(data,p){
 if(!data||!Array.isArray(data.points)||data.points.length<5||data.points.length>20000||data.points.some(r=>!Array.isArray(r)||r.length!==2||!r.every(finite)))fail('format');
 if(!['V','mV'].includes(p.voltageUnit)||!['mAcm2','Acm2','mA','A'].includes(p.currentUnit))fail('unit');
 if(data.voltageUnit&&data.voltageUnit!==p.voltageUnit||data.currentUnit&&data.currentUnit!==p.currentUnit)fail('mismatch');
 if(!finite(p.offset)||![1,-1].includes(p.vsign)||![1,-1].includes(p.isign))fail('unit');
 const isCurrent=['A','mA'].includes(p.currentUnit);if(isCurrent&&(!finite(p.area)||p.area<=0))fail('area');
 const sweeps=JV.splitSweeps(data.points);if(!Number.isInteger(p.scan)||p.scan<0||p.scan>=sweeps.length)fail('sweep');
 const scale=(['mA','mAcm2'].includes(p.currentUnit) ? .001 : 1)/(isCurrent?p.area:1),sweep=sweeps[p.scan];
 const transformed=sweep.points.map(([v,j])=>[p.vsign*v/(p.voltageUnit==='mV'?1000:1)-p.offset,p.isign*j*scale]);
 if(transformed.some(r=>!r.every(finite)))fail('range');
 const points=transformed.filter(([v,j])=>v>0&&j>0).sort((a,b)=>a[0]-b[0]);if(points.length<5)fail('positive');
 return {points,transformed,original:sweep.points,scanCount:sweeps.length,direction:sweep.direction,excluded:transformed.length-points.length};
}
function analyzeSCLC(data,p){
 const prepared=prepareSCLC(data,p),{points}=prepared;
 if(![p.thickness,p.epsilon].every(v=>finite(v)&&v>0))fail('material');
 const ohmic=logFit(points,p.ohmicLo,p.ohmicHi,true),trap=logFit(points,p.trapLo,p.trapHi,true),high=logFit(points,p.highLo,p.highHi);
 if(ohmic&&trap&&ohmic.hi>=trap.lo||trap&&trap.hi>=high.lo||ohmic&&ohmic.hi>=high.lo)fail('overlap');
 const warnings=[],highValid=Math.abs(high.slope-2)<=.3&&high.r2>=.98;
 if(!highValid)warnings.push('quadratic');if(ohmic&&(Math.abs(ohmic.slope-1)>.3||ohmic.r2<.95))warnings.push('ohmic');
 let tfl=null,tflSource='unavailable';
 if(p.tfl!==null){
  if(!finite(p.tfl)||p.tfl<points[0][0]||p.tfl>points.at(-1)[0]||p.tfl<=0||p.tfl>high.lo)fail('tfl');
  tfl=p.tfl;tflSource='manual_effective_voltage';
 }else if(trap&&highValid&&trap.slope>Math.max(2.3,high.slope+.3)&&trap.r2>=.95){
  const v=10**((high.intercept-trap.intercept)/(trap.slope-high.slope));
  if(finite(v)&&v>=trap.hi&&v<=high.lo){tfl=v;tflSource='upper_intersection_V2';}
 }
 if(tfl===null)warnings.push('tfl');
 const thicknessCm=p.thickness*1e-7,epsilon=EPS0*p.epsilon;
 const coefficient=high.rows.reduce((s,[v,j])=>s+v*v*j,0)/high.rows.reduce((s,[v])=>s+v**4,0),mu=highValid?8*coefficient*thicknessCm**3/(9*epsilon):null;
 const nt=tfl===null?null:2*epsilon*tfl/(QE*thicknessCm**2);
 if(!finite(coefficient)||coefficient<=0)fail('range');
 if([mu,nt].some(v=>v!==null&&(!finite(v)||v<=0)))fail('range');
 return {...prepared,ohmic,trap,high,coefficient,mu,nt,tfl,tflSource,warnings,parameters:{...p},model:'classical apparent estimates; dark single-carrier, ohmic injection, negligible ionic redistribution, uniform epsilon and thickness, trap-free quadratic mobility window'};
}
const api={EPS0,QE,parseEIS,normalizeEIS,impedance,circuits,selectEIS,fitEIS,logFit,prepareSCLC,analyzeSCLC};
if(typeof module==='object'&&module.exports)module.exports=api;else root.ElectricalModel=api;
})(typeof globalThis!=='undefined'?globalThis:this);
