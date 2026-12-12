/* Shared, in-memory preflight and comparison for the four electrical analyses. */
(function(){
'use strict';
const lang=document.documentElement.lang;
const T=(en,de,zh)=>lang==='de'?de:lang.startsWith('zh')?zh:en;
const $=id=>document.getElementById(id);
const kkLabels={consistent:T('Consistent','Konsistent','符合阈值'),review:T('Review','Prüfen','需复核'),unavailable:T('Unavailable','Nicht verfügbar','无法判断')};
const safe=v=>typeof v==='string'&&/^[=+@-]/.test(v.trimStart())?"'"+v:v??'';
const fmt=v=>typeof v==='number'&&Number.isFinite(v)?String(+v.toPrecision(5)):v??'—';
const statuses={
 ready:T('Ready','Bereit','就绪'),error:T('Error','Fehler','错误'),ok:T('Done','Fertig','已完成'),
 review:T('Review','Prüfen','需复核')
};
function element(tag,text,cls){
 const node=document.createElement(tag);if(cls)node.className=cls;
 if(text!=null)node.textContent=text;
 return node;
}
function action(text,handler){
 const button=element('button',text,'rl-action');button.type='button';button.addEventListener('click',handler);return button;
}
function metrics(id,r){
 switch(id){
  case 'jv':return {'PCE (%)':r.pce,'Jsc (mA/cm²)':r.jsc,'Voc (V)':r.signedVoc,'FF (%)':r.ff,'Rs,app (Ω·cm²)':r.rs.resistance,'Rsh,app (Ω·cm²)':r.rsh.resistance};
  case 'djv':return {'Jrev (A/cm²)':r.reverseJ,'Rdiff,0 (Ω·cm²)':r.zero.resistance,'n,app':r.diode.n,'J₀,app (A/cm²)':r.diode.j0,'R²':r.diode.r2};
  case 'sclc':return {'V₂ (V)':r.tfl,'Nt,app (cm⁻³)':r.nt,'μapp (cm²/Vs)':r.mu,'R²':r.high.r2};
  case 'eis':return {
   ...(r.branches?{'Rs (Ω)':r.rs,'R²':r.r2,'NRMSE (%)':100*r.nrmse}:{}),
   ...(r.kk?{'Lin-KK':r.kk.status,'KK RMS (%)':r.kk.rms==null?null:100*r.kk.rms}:{}),
   ...Object.fromEntries((r.ci?.values||[]).slice(1).map(p=>[p.name+(p.unit?' ('+p.unit+')':''),p.value]))
  };
 }
}
function attach(id,{parse,settings,analyze,load,describe,warning,requireArea}){
 const file=$(id+'-file'),shell=file.closest('.sp-shell'),controls=file.closest('.rl-controls');
 file.multiple=true;
 $(id+'-choose').textContent=T('Choose files','Dateien','选择文件');
 $(id+'-example').textContent=T('Example','Beispiel','模拟示例');
 $(id+'-source').textContent=T('Select multiple files to compare','Mehrere Dateien zum Vergleich wählen','可多选文件进行批量对比');
 const panel=element('section',null,'measure-batch');panel.id=id+'-batch';panel.hidden=true;
 panel.setAttribute('data-literal','');shell.before(panel);
 const top=element('div',null,'batch-heading'),heading=element('h3',T('Batch comparison','Stapelvergleich','批量对比'));
 const status=element('p',null,'rl-small');status.setAttribute('role','status');
 const info=element('p',T('Headers set units per file. Other settings apply to the whole batch. Open a row for its curves.','Kopfzeilen legen die Einheiten je Datei fest. Andere Einstellungen gelten für alle Dateien. Eine Zeile öffnet die Kurven.','有表头时按各文件的单位读取，其余参数共用下方设置。点击文件名可查看对应曲线。'),'rl-small');
 const run=action(T('Analyze batch','Stapel auswerten','分析本批'),calculate);
 const save=action(T('Summary CSV ↓','Übersicht CSV ↓','导出汇总 CSV ↓'),download);
 const close=action(T('Close batch','Stapel schließen','关闭批次'),clear);
 run.classList.add('sp-calculate');top.append(heading,run,save,close);
 const wrap=element('div',null,'el-table-wrap');wrap.tabIndex=0;
 const hint=element('p',T('Scroll horizontally for more columns.','Weitere Spalten durch horizontales Scrollen anzeigen.','左右滑动查看更多列，文件名固定在左侧。'),'rl-small batch-scroll-hint');
 hint.id=id+'-scroll-hint';wrap.setAttribute('aria-describedby',hint.id);
 wrap.setAttribute('role','region');wrap.setAttribute('aria-label',heading.textContent);
 const table=element('table');wrap.append(table);panel.append(top,info,status,hint,wrap);
 // Showing a file can change the unit controls. Only user edits may change the
 // fallback units used on the next run for other files without a header.
 const unitFields=id==='eis'?{frequency:'frequencyUnit',unit:'unit',imag:'imag'}:{vunit:'voltageUnit',unit:'currentUnit'};
 const fallbacks={};
 const unitNote=element('p',null,'rl-small');
 panel.insertBefore(unitNote,wrap);
 function captureUnits(changed=null){
  for(const [suffix,key] of Object.entries(unitFields)){
   const control=$(id+'-'+suffix);
   if(!changed||control===changed)fallbacks[key]=control.value;
  }
 }
 let version=0,files=[],results=[],busy=false;
 function clear(){
  requireArea?.(false);
  version++;files=[];results=[];busy=false;panel.hidden=true;table.replaceChildren();status.textContent='';unitNote.textContent='';
 }
 function params(data,base){
  const p={...base};
  if(id==='eis'){
   for(const k of ['frequencyUnit','unit','imag'])if(data.header?.[k])p[k]=data.header[k];
  }else{
   if(data.voltageUnit)p.voltageUnit=data.voltageUnit;
   if(data.currentUnit)p.currentUnit=data.currentUnit;
  }
  if('sampleId' in p){p.sampleId='';p.conditions='';}
  return p;
 }
 function units(p){
  if(id==='eis')return [p.frequencyUnit,p.unit==='kohm'?'kΩ':'Ω',p.imag==='negative'?'−Im':'Im'].join(' · ');
  return p.voltageUnit+' · '+({mAcm2:'mA/cm²',Acm2:'A/cm²'}[p.currentUnit]||p.currentUnit);
 }
 function preflight(){
  const base={...settings(),...fallbacks};
  const implicit=files.some(({data})=>data&&Object.values(unitFields).some(key=>!(data.header||data)[key]));
  unitNote.textContent=implicit?T('Fallback units for missing headers','Einheiten bei fehlenden Angaben','未标明单位时沿用批次设置')+' · '+units(base):'';
  for(const entry of files){
   if(!entry.data)continue;
   entry.p=params(entry.data,base);entry.error='';
   try{
    if(id==='eis')window.ElectricalModel.selectEIS(entry.data,entry.p);
    else{
     window.MeasurementModel.splitSweeps(entry.data.points);
     if(['mA','A'].includes(entry.p.currentUnit)&&!(entry.p.area>0))throw Error('area');
     if(id==='djv'&&base.noiseFloor!=null&&entry.p.currentUnit!==base.currentUnit)throw Error('mismatch');
    }
   }catch(e){entry.error=describe(e);}
  }
  requireArea?.(files.some(entry=>['mA','A'].includes(entry.p?.currentUnit)));
  results=[];render();
 }
 function render(){
  const rows=results.length?results:files.map(entry=>({entry,status:entry.error?'error':'ready'}));
  const keys=Object.keys(rows.find(r=>r.values)?.values||{});
  const header=element('tr');
  const labels=[T('File','Datei','文件'),T('Status','Status','状态'),T('File points','Messpunkte','文件点数'),T('Input','Eingabe','输入单位'),...keys,T('Notes','Hinweise','说明')];
  for(const label of labels){const th=element('th',label);th.scope='col';header.append(th);}
  const head=element('thead'),body=element('tbody');head.append(header);
  for(const row of rows){
   const {entry}=row,tr=element('tr'),name=element('td');
   const title=entry.name+(row.scan?' · '+row.scan+(row.direction>0?' ↑':' ↓'):'');
   if(row.values){
    const link=action(title,()=>{
     load(entry,row.scan);
     for(const other of body.rows)other.removeAttribute('aria-current');
     tr.setAttribute('aria-current','true');
     shell.scrollIntoView({block:'start'});
    });
    link.className='batch-link';name.append(link);
   }else name.textContent=title;
   if(row.values&&keys.length){
    const key=keys[0],value=key==='Lin-KK'?kkLabels[row.values[key]]:fmt(row.values[key]);
    const main=element('span',key+' · '+value,'batch-key');main.setAttribute('aria-hidden','true');name.append(main);
   }
   tr.dataset.state=row.status;
   tr.append(name,element('td',statuses[row.status]),element('td',entry.data?.points.length||'—'),element('td',entry.p?units(entry.p):'—'));
   for(const key of keys){const v=row.values?.[key];tr.append(element('td',key==='Lin-KK'&&v?kkLabels[v]:fmt(v)));}
   tr.append(element('td',entry.error||row.note||'—'));body.append(tr);
  }
  table.replaceChildren(head,body);
  const good=files.filter(f=>!f.error).length;
  const ok=results.filter(r=>r.values).length,failed=rows.filter(r=>r.status==='error').length;
  status.textContent=results.length?
   T('Results','Ergebnisse','结果')+' '+ok+' · '+statuses.review+' '+rows.filter(r=>r.status==='review').length+' · '+statuses.error+' '+failed:
   T('Preflight','Vorprüfung','文件预检')+' · '+statuses.ready+' '+good+'/'+files.length+' · '+statuses.error+' '+failed;
  run.disabled=busy||!good;save.disabled=busy||!results.length;
 }
 async function queue(inputs){
  const list=Array.from(inputs);file.value='';clear();captureUnits();panel.hidden=false;
  if(list.length>100||list.reduce((s,f)=>s+f.size,0)>40e6){
   status.textContent=T('Choose up to 100 files and 40 MB in total.','Bis zu 100 Dateien und insgesamt 40 MB wählen.','每批最多 100 份，总计不超过 40 MB。');
   run.disabled=save.disabled=true;return;
  }
  const token=version;busy=true;run.disabled=save.disabled=true;
  for(const f of list){
   status.textContent=T('Reading','Lesen','读取中')+' '+(files.length+1)+' / '+list.length;
   const entry={name:f.name};
   try{
    if(f.size>2e6)throw Error('size');
    if(!/\.(txt|tsv|csv)$/i.test(f.name))throw Error('format');
    entry.text=await f.text();
    if(/[\u0000\uFFFD]/.test(entry.text))throw Error('format');
    entry.data=parse(entry.text);
   }catch(e){entry.error=describe(e);}
   if(token!==version)return;
   files.push(entry);
  }
  busy=false;preflight();panel.scrollIntoView({block:'start'});
 }
 async function calculate(){
  if(busy)return;
  preflight();const token=++version,out=[];
  busy=true;run.disabled=save.disabled=true;
  for(const [i,entry] of files.entries()){
   status.textContent=T('Analyzing','Auswertung','分析中')+' '+(i+1)+' / '+files.length;
   await new Promise(resolve=>setTimeout(resolve,0));if(token!==version)return;
   if(entry.error){out.push({entry,status:'error'});continue;}
   try{
    const value=analyze(entry.data,entry.p);
    for(const r of Array.isArray(value)?value:[value]){
     const flagged=r.warnings.length||r.kk&&r.kk.status!=='consistent';
     out.push({entry,scan:r.index,direction:r.direction,values:metrics(id,r),status:flagged?'review':'ok',note:r.warnings.map(warning).join(' ')});
    }
   }catch(e){out.push({entry,status:'error',note:describe(e)});}
  }
  results=out;busy=false;render();
  const first=results.find(row=>row.values);
  if(first){
   load(first.entry,first.scan);
   table.querySelector('.batch-link').closest('tr').setAttribute('aria-current','true');
  }
 }
 function download(){
  const keys=Object.keys(results.find(r=>r.values)?.values||{});
  window.CSVExport.save(id+'-batch.csv',[
   ['file','scan','direction','status','input_points','units',...keys,'notes','settings_json'],
   ...results.map(({entry,scan,direction,status,values,note})=>[
    safe(entry.name),scan??'',direction??'',status,entry.data?.points.length??'',entry.p?units(entry.p):'',
    ...keys.map(k=>values?.[k]??''),safe(entry.error||note),entry.p?JSON.stringify(entry.p):''
   ])
  ]);
 }
 for(const evt of ['input','change'])controls.addEventListener(evt,event=>{
  if(panel.hidden||event.target===file)return;
  if(event.target.id===id+'-data'){clear();return;}
  if(event.target.matches('input[type=text]'))return;
  captureUnits(event.target);
  if(!files.length)return;
  if(busy&&table.rows.length){version++;busy=false;}
  if(!busy)preflight();
 });
 for(const button of [$(id+'-reset'),$(id+'-example')])button?.addEventListener('click',clear);
 return {queue,clear};
}
window.MeasurementBatch={attach};
})();
