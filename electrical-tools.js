(function(){
'use strict';
const M=window.ElectricalModel,JV=window.MeasurementModel;if(!M||!JV)return;
const lang=document.documentElement.lang,T=(en,de,zh)=>lang==='de'?de:lang.startsWith('zh')?zh:en,$=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(v,n=4)=>Number.isFinite(v)?(v!==0&&(Math.abs(v)<.001||Math.abs(v)>=10000)?v.toExponential(3):String(Number(v.toFixed(n)))):'—';
const tick=v=>v===0?'0':Math.abs(v)<.01||Math.abs(v)>=10000?v.toExponential(1).replace('e+','e'):String(Number(v.toPrecision(3)));
const safe=s=>/^[=+@-]/.test(String(s).trimStart())?"'"+s:s;
const field=(id,label,value='',extra='')=>'<div class="rl-field"><label for="'+id+'">'+label+'</label><input id="'+id+'" type="number" step="any" value="'+value+'" '+extra+'></div>';
const select=(id,label,opts)=>'<div class="rl-field"><label for="'+id+'">'+label+'</label><select id="'+id+'">'+opts.map(([v,s])=>'<option value="'+v+'">'+s+'</option>').join('')+'</select></div>';
const button=(id,text,primary=false)=>'<button id="'+id+'" type="button" class="rl-action'+(primary?' sp-calculate':'')+'">'+text+'</button>';
const number=id=>$(id).validity.badInput?NaN:$(id).value.trim()===''?null:Number($(id).value);
const messages={
 size:T('Use a text file under 2 MB.','Eine Textdatei unter 2 MB verwenden.','请使用小于 2 MB 的文本文件。'),
 format:T('Check the numeric columns and decimal points. Only one optional header is accepted.','Zahlenspalten und Dezimalpunkte prüfen. Nur eine optionale Kopfzeile ist zulässig.','请检查数字列和小数点；仅接受一行可选表头，不接受缺失或非有限数。'),
 eis_columns:T('Use three columns in order, f, Re Z, Im Z.','Drei Spalten in dieser Reihenfolge verwenden, f, Re Z, Im Z.','请按顺序输入三列数据，频率、实部、虚部。'),
 eis_area:T('Enter a positive area or leave it blank.','Positive Fläche angeben oder Feld leer lassen.','面积请填正数或留空。'),
 eis_count:T('Select 8–5,000 impedance points.','8–5.000 Impedanzpunkte auswählen.','EIS 导入及拟合需 8–5,000 个点。'),
 frequency:T('Frequencies must be positive and unique. Separate different sweeps or biases.','Frequenzen müssen positiv und eindeutig sein. Scans oder Vorspannungen trennen.','频率须为正数且不重复；不同扫描或偏压请拆分后导入。'),
 eis_arc:T('The selected window has insufficient arc information for this circuit.','Das gewählte Fenster enthält zu wenig Bogeninformation für diese Schaltung.','所选频率区间缺少可辨认的弧形变化，无法可靠拟合该电路。'),
 mismatch:T('Selected units or imaginary convention conflict with the header.','Einheiten oder Vorzeichenkonvention widersprechen der Kopfzeile.','所选单位或虚部符号与表头不一致。'),
 unit:T('Check units and signs. Use Hz or kHz and absolute Ω or kΩ for EIS.','Einheiten und Vorzeichen prüfen. Für EIS Hz oder kHz und absolute Ω oder kΩ verwenden.','请核对单位与符号。阻抗谱支持 Hz 或 kHz，阻抗使用 Ω 或 kΩ。'),
 range:T('Values exceed the numerical range.','Werte überschreiten den Zahlenbereich.','数据超出数值范围。'),
 window:T('Enter an increasing, positive fit interval.','Ein positives, aufsteigendes Fitintervall eingeben.','拟合区间须为递增的正数；留空可选区间时请同时清空上下限。'),
 fit_count:T('Each enabled SCLC interval needs at least three measured points.','Jedes aktive SCLC-Intervall benötigt mindestens drei Messpunkte.','每个启用的 SCLC 拟合区间至少需要三个实测点。'),
 overlap:T('SCLC windows must be ordered and must not overlap.','SCLC-Fenster müssen geordnet sein und dürfen sich nicht überlappen.','SCLC 各分区须按电压递增排列且不能重叠。'),
 material:T('Enter positive thickness (nm) and relative permittivity.','Positive Dicke (nm) und relative Permittivität eingeben.','请输入正的厚度（nm）和相对介电常数。'),
 area:T('Current I requires a positive device area in cm².','Strom I benötigt eine positive Fläche in cm².','输入电流 I 时需填写正的器件面积（cm²）。'),
 positive:T('Fewer than five points have positive effective voltage and current. Check signs and offset.','Weniger als fünf Punkte mit positiver effektiver Spannung und Strom. Vorzeichen und Offset prüfen.','正有效电压、正电流点不足五个；请检查极性及电压修正。'),
 sweep:T('Use monotonic scans with at least five points each; split ambiguous repeated voltages.','Monotone Scans mit mindestens fünf Punkten verwenden; mehrdeutige Spannungen trennen.','每个扫描需电压单调且至少五点；重复电压有歧义时请先拆分。'),
 tfl:T('Manual V₂ must lie within the measured positive range and at or below the mobility window.','Manuelles V₂ muss im positiven Messbereich und unterhalb des Mobilitätsfensters liegen.','手动 V₂ 须位于实测正有效电压范围内，且不高于迁移率区间下限。'),
 count:T('Import 5–20,000 SCLC points.','5–20.000 SCLC-Punkte importieren.','SCLC 需 5–20,000 个点。'),
 loading:T('Wait for file reading to finish.','Datei vollständig laden lassen.','请等待文件读取完成。')
};
const warn={
 convergence:T('Optimizer did not converge; treat parameters as provisional.','Optimierung nicht konvergiert; Parameter vorläufig.','优化器未收敛；当前参数仅为暂定值。'),
 bounds:T('A parameter reached its numerical bound.','Ein Parameter erreicht seine numerische Grenze.','有参数触及数值边界，需重新审视模型和区间。'),
 peak:T('The fitted arc peak lies outside the selected frequency range.','Der angepasste Scheitel liegt außerhalb des Frequenzfensters.','拟合弧峰位于所选频率范围外，参数可辨识性不足。'),
 inductive:T('The circuit excludes inductance. Inspect the positive Im Z points.','Die Schaltung enthält keine Induktivität. Positive Im-Z-Werte prüfen.','电路未包含电感，请检查虚部为正的数据点。'),
 uncertain:T('An interval extends to zero. Check the parameter precision.','Ein Intervall reicht bis null. Parameterpräzision prüfen.','有参数的区间覆盖零点，请检查该参数的估计精度。'),
 singular:T('Parameters are strongly correlated or poorly constrained.','Parameter stark korreliert oder unzureichend bestimmt.','参数强相关或约束不足。'),
 unresolved:T('The branches are too close or one is too weak to resolve.','Zeitkonstanten zu ähnlich oder ein Zweig zu schwach.','时间常数太接近或某支路过弱，难以区分。'),
 poor:T('Complex R² below 0.5.','Komplexes R² unter 0,5.','复数 R² 低于 0.5。'),
 kkReview:T('Inspect the Lin-KK residuals.','Lin-KK-Residuen prüfen.','请复核 Lin-KK 残差和频段覆盖。'),
 kkUnavailable:T('Lin-KK unavailable. See the Lin-KK tab.','Lin-KK nicht verfügbar. Hinweise unter Lin-KK.','Lin-KK 无法判断，详情见 Lin-KK 页签。'),
 residual:T('Normalized complex RMSE exceeds 5%; inspect residuals and circuit choice.','Normierter komplexer RMSE über 5 %; Residuen und Schaltung prüfen.','归一化复数 RMSE 超过 5%；请检查残差与电路适用性。'),
 quadratic:T('High-voltage slope is not near 2 or R² < 0.98; mobility is withheld.','Hochspannungssteigung nicht nahe 2 oder R² < 0,98; keine Mobilität.','高压区斜率偏离 2 或 R² < 0.98，暂不输出迁移率。'),
 ohmic:T('The low-voltage fit is not consistent with a slope near 1.','Der Niederspannungsfit passt nicht zu einer Steigung nahe 1.','低压区拟合与斜率约 1 的欧姆区不符。'),
 tfl:T('No supported upper intersection V₂; choose windows or enter a justified manual value.','Kein gestützter oberer Schnittpunkt V₂; Fenster anpassen oder begründeten Wert eingeben.','无法确定有支持的上端交点 V₂；请调整区间或输入有依据的手动值。')
};
function chart(svg,series,xlabel,ylabel,{logX=false,logY=false,equal=false,marker=null}={}){
 const xx=x=>logX?Math.log10(x):x,yy=y=>logY?Math.log10(y):y;
 const sets=series.map(s=>({...s,points:s.points.filter(p=>p.every(Number.isFinite)&&(!logX||p[0]>0)&&(!logY||p[1]>0))})),all=sets.flatMap(s=>s.points);
 if(!all.length){svg.setAttribute('hidden','');return;}
 let xmin=Math.min(...all.map(p=>xx(p[0]))),xmax=Math.max(...all.map(p=>xx(p[0]))),ymin=Math.min(...all.map(p=>yy(p[1]))),ymax=Math.max(...all.map(p=>yy(p[1])));
 const dx=(xmax-xmin)*.06||1,dy=(ymax-ymin)*.09||1;xmin-=dx;xmax+=dx;ymin-=dy;ymax+=dy;
 const l=112,r=590,t=50,b=240;if(equal){const scale=Math.max((xmax-xmin)/(r-l),(ymax-ymin)/(b-t)),cx=(xmax+xmin)/2,cy=(ymax+ymin)/2;xmin=cx-scale*(r-l)/2;xmax=cx+scale*(r-l)/2;ymin=cy-scale*(b-t)/2;ymax=cy+scale*(b-t)/2;}
 const x=v=>l+(xx(v)-xmin)/(xmax-xmin)*(r-l),y=v=>b-(yy(v)-ymin)/(ymax-ymin)*(b-t);
 let s='<title>'+esc(xlabel+' / '+ylabel)+'</title><text x="'+l+'" y="30">'+esc(ylabel)+'</text>';
 for(let i=0;i<5;i++){const a=xmin+(xmax-xmin)*i/4,c=ymin+(ymax-ymin)*i/4,X=l+(r-l)*i/4,Y=b-(b-t)*i/4;s+='<path class="bg-grid" d="M'+X+' '+t+'V'+b+'M'+l+' '+Y+'H'+r+'"/><text x="'+X+'" y="282" text-anchor="middle">'+tick(logX?10**a:a)+'</text><text x="'+(l-9)+'" y="'+(Y+4)+'" text-anchor="end">'+tick(logY?10**c:c)+'</text>';}
 // shortcut: SVG series are thinned above 700 points; use canvas when dense-curve detail must be displayed.
 for(const set of sets){const stride=Math.max(1,Math.ceil(set.points.length/700)),ps=set.points.filter((_,i)=>i%stride===0||i===set.points.length-1);s+=set.dots?ps.map(p=>'<circle class="el-point" cx="'+x(p[0])+'" cy="'+y(p[1])+'" r="2">'+(p.length>2?'<title>'+esc(p[2]+' Hz · '+fmt(p[0])+', '+fmt(p[1]))+'</title>':'')+'</circle>').join(''):'<path class="'+(set.fit?'el-fit':'el-line')+'" d="'+ps.map((p,i)=>(i?'L':'M')+x(p[0])+' '+y(p[1])).join(' ')+'"/>';}
 if(marker&&marker>0&&(!logX||marker>0)&&xx(marker)>=xmin&&xx(marker)<=xmax)s+='<path class="el-marker" d="M'+x(marker)+' '+t+'V'+b+'"/>';
 svg.innerHTML=s+'<text x="353" y="330" text-anchor="middle">'+esc(xlabel)+'</text>';svg.removeAttribute('hidden');
}
const graphic=(id,label)=>'<h4 class="el-chart-title">'+label+'</h4><svg id="'+id+'" class="bg-chart el-chart" role="img" aria-label="'+esc(label)+'" viewBox="0 0 640 345" hidden></svg>';
const metric=(label,value,unit,precision=4)=>'<div><dt>'+label+'</dt><dd>'+fmt(value,precision)+'</dd><span class="rl-small">'+unit+'</span></div>';
function shell(id,title,fields,graphs,help){
 help+='<p class="rl-small">'+T('Dense plots are subsampled; fitting and CSV retain all points.','Dichte Diagramme werden ausgedünnt; Fit und CSV behalten alle Punkte.','密集曲线绘图会抽样显示；拟合及 CSV 保留全部点。')+'</p>';
 const host=$(id+'-calculator');if(!host)return null;host.setAttribute('data-literal','');host.classList.add('electrical-tool');
 host.innerHTML='<div class="sp-shell"><div class="rl-main"><div class="rl-controls"><h3>'+title+'</h3><div class="calc-import"><div class="calc-import-toolbar">'+button(id+'-choose',T('Choose file','Datei auswählen','选择文件'))+button(id+'-example',T('Synthetic example','Synthetisches Beispiel','模拟示例'))+'</div><p class="rl-small calc-file-status" role="status" id="'+id+'-source">'+T('No file selected','Keine Datei ausgewählt','未选择文件')+'</p><input id="'+id+'-file" type="file" accept=".csv,.tsv,.txt" hidden><label for="'+id+'-data">'+T('CSV / TSV / TXT data','CSV- / TSV- / TXT-Daten','CSV／TSV／TXT 数据')+'</label><textarea id="'+id+'-data" rows="5" spellcheck="false"></textarea></div>'+fields+'<div class="rl-field"><label for="'+id+'-sampleid">'+T('Sample / device ID','Proben- / Geräte-ID','样品／器件 ID')+'</label><input id="'+id+'-sampleid" type="text" maxlength="80"></div><div class="rl-field"><label for="'+id+'-conditions">'+T('Measurement conditions (bias, light, T)','Messbedingungen (Bias, Licht, T)','测量条件（偏压、光照、温度）')+'</label><input id="'+id+'-conditions" type="text" maxlength="240"></div><details class="el-method"><summary>'+T('Method & assumptions','Methode & Annahmen','方法与适用条件')+'</summary>'+help+'</details><div class="sp-row">'+button(id+'-calc',T('Analyze data','Daten analysieren','分析数据'),true)+button(id+'-reset',T('Clear','Leeren','清空'))+'</div><p class="sp-message" id="'+id+'-message" role="status"></p></div><div class="rl-output"><h3>'+title+'</h3><dl class="rl-metrics measurement-metrics" id="'+id+'-metrics"></dl><p class="rl-small" id="'+id+'-context" role="status"></p><p class="rl-small el-warnings" id="'+id+'-warnings" role="status"></p>'+graphs+'<div id="'+id+'-table"></div><div class="sp-row">'+button(id+'-export',T('Export results + data ↓','Ergebnisse + Daten exportieren ↓','导出结果与数据 ↓'))+button(id+'-compare',T('Send to module 03','An Modul 03 senden','发送到模块 03'))+(id==='sclc'?button('sclc-to-pl',T('Compare with PL · 04','Mit PL · 04 vergleichen','与 PL · 04 对照'))+button('sclc-to-trpl',T('Compare with TRPL · 05','Mit TRPL · 05 vergleichen','与 TRPL · 05 对照')):'')+'</div></div></div></div>';
 return host;
}
messages.dark_single_carrier=T('Confirm a suitable single-carrier device before applying SCLC to this dark scan.','Geeignete Einträgerstruktur vor SCLC-Analyse bestätigen.','对本暗态扫描使用 SCLC 前，须确认适用的单载流子器件结构。');
function wire(id,parse,metadata,analyze,show,rows,example,preview,settings){
 const host=$(id+'-calculator');let version=0,pending=false,result=null,source='',fromDark=false;
 if(id==='sclc'){const guard=document.createElement('fieldset');guard.id='sclc-dark-guard';guard.className='rl-field';guard.hidden=true;guard.innerHTML='<label><input type="checkbox" id="sclc-dark-confirm"> '+T('I confirm a suitable single-carrier device for classical SCLC analysis.','Ich bestätige eine geeignete Einträgerstruktur für klassische SCLC-Analyse.','我确认这是适用于经典 SCLC 分析的单载流子器件。')+'</label>';host.querySelector('.rl-controls h3').after(guard);}
 const clear=()=>{result=null;$(id+'-export').disabled=true;$(id+'-compare').disabled=true;if(id==='sclc')for(const dest of ['pl','trpl'])$('sclc-to-'+dest).disabled=true;$(id+'-metrics').replaceChildren();$(id+'-table').replaceChildren();$(id+'-context').textContent=T('Import data, choose a fit window, then analyze.','Daten importieren, Fitfenster wählen und analysieren.','导入数据，设置拟合区间后分析。');$(id+'-warnings').textContent='';$(id+'-message').textContent='';for(const svg of host.querySelectorAll('svg')){svg.setAttribute('hidden','');svg.replaceChildren();}if(id==='eis')circuitPreview();};
 function calculate(){clear();try{if(pending)throw Error('loading');if(fromDark&&!$('sclc-dark-confirm').checked)throw Error('dark_single_carrier');const data=parse($(id+'-data').value);preview(data);result=analyze(data);show(result);$(id+'-export').disabled=false;$(id+'-compare').disabled=!window.ResistanceLab?.compareElectrical||result.parameters.model==='kk';if(id==='sclc')for(const dest of ['pl','trpl'])$('sclc-to-'+dest).disabled=!window.CharacterizationLink;}catch(e){result=null;$(id+'-message').textContent=(id==='eis'&&e.message==='area'?messages.eis_area:messages[e.message])||messages.format;}}
 function leaveDark(){fromDark=false;if(id==='sclc')$('sclc-dark-guard').hidden=true;}
 if(id==='sclc')$('sclc-dark-confirm').addEventListener('change',clear);
 $(id+'-calc').addEventListener('click',calculate);$(id+'-choose').addEventListener('click',()=>$(id+'-file').click());
 $(id+'-data').addEventListener('input',()=>{version++;pending=false;leaveDark();$(id+'-sampleid').value='';$(id+'-conditions').value='';source=T('Pasted data','Eingefügte Daten','粘贴数据');$(id+'-source').textContent=source;$(id+'-file').value='';clear();try{metadata(parse($(id+'-data').value));}catch{}});
 for(const input of host.querySelectorAll('input[type=number],input[type=text],select,#eis-kk'))for(const event of ['input','change'])input.addEventListener(event,clear);
 const batch=window.MeasurementBatch?.attach(id,{
  parse,settings,analyze:id==='eis'?M.fitEIS:M.analyzeSCLC,
  describe:e=>id==='eis'&&e.message==='area'?messages.eis_area:messages[e.message]||messages.format,warning:k=>warn[k]||k,
  load({name,text,p,data}){
   version++;pending=false;leaveDark();source=name;$(id+'-source').textContent=name;$(id+'-data').value=text;
   $(id+'-sampleid').value='';$(id+'-conditions').value='';
   if(id==='eis')metadata({header:p});
   else{metadata({...data,voltageUnit:p.voltageUnit,currentUnit:p.currentUnit});$('sclc-scan').value=p.scan;}
   calculate();
  }
 });
 $(id+'-file').addEventListener('change',async()=>{
  const files=$(id+'-file').files;
  if(files.length&&batch)batch.clear();
  if(files.length>1&&batch){
   version++;pending=false;leaveDark();clear();source='';$(id+'-sampleid').value='';$(id+'-conditions').value='';$(id+'-data').value='';
   $(id+'-source').textContent=T('Batch','Stapel','批次')+' · '+files.length;
   return batch.queue(files);
  }
  const f=$(id+'-file').files[0],v=++version;if(!f)return;leaveDark();$(id+'-sampleid').value='';$(id+'-conditions').value='';clear();pending=true;source=f.name;$(id+'-source').textContent=source;$(id+'-message').textContent=messages.loading;
  try{if(f.size>2000000)throw Error('size');if(!/\.(csv|tsv|txt)$/i.test(f.name))throw Error('format');const text=await f.text();if(v!==version)return;const data=parse(text);$(id+'-data').value=text;metadata(data);pending=false;calculate();}
  catch(e){if(v===version){pending=false;$(id+'-data').value='';clear();$(id+'-message').textContent=messages[e.message]||messages.format;}}
 });
 $(id+'-example').addEventListener('click',()=>{version++;pending=false;leaveDark();clear();example();$(id+'-sampleid').value='synthetic-demo';$(id+'-conditions').value=id==='eis'&&!['rc','kk'].includes($('eis-model').value)?T('Synthetic · ±0.3% modulation','Simuliert · ±0,3 % Modulation','模拟数据 · ±0.3% 扰动'):T('Synthetic example','Synthetisches Beispiel','模拟示例');source=T('Synthetic example','Synthetisches Beispiel','模拟示例');$(id+'-source').textContent=source;$(id+'-file').value='';metadata(parse($(id+'-data').value));calculate();});
 $(id+'-reset').addEventListener('click',()=>{version++;pending=false;leaveDark();$(id+'-data').value='';$(id+'-file').value='';source='';$(id+'-sampleid').value='';$(id+'-conditions').value='';if(id==='sclc')window.CharacterizationLink?.clear();$(id+'-source').textContent=T('No file selected','Keine Datei ausgewählt','未选择文件');clear();});
 $(id+'-export').addEventListener('click',()=>{if(!result)return;const data=[['source',safe(source)],['raw_input_text',safe($(id+'-data').value)],...rows(result)];if(fromDark)data.push(['input_origin','selected dark J-V scan; single-carrier assumption explicitly confirmed']);if(id==='sclc')window.CharacterizationLink?.appendRows('sclc',data);window.DarkJVLab?.appendRows(id,data);window.CSVExport.save(id+'-analysis.csv',data);});
 $(id+'-compare').addEventListener('click',()=>{if(result&&window.ResistanceLab?.compareElectrical(id,result,source)){if(id==='sclc'&&result.parameters.sampleId)window.CharacterizationLink?.receive(result,source);$('pv-tab-resistance').click();$('solar-cell-tools').scrollIntoView({behavior:'smooth',block:'start'});}});
 if(id==='sclc')for(const dest of ['pl','trpl'])$('sclc-to-'+dest).addEventListener('click',()=>{if(!result)return;if(!window.CharacterizationLink?.receive(result,source)){$('sclc-message').textContent=T('Enter a sample ID, analyze again, then send the comparison.','Proben-ID eingeben, neu analysieren und Vergleich senden.','请填写样品 ID，重新分析后再发送对照。');return;}$('pv-tab-'+dest).click();$(dest==='pl'?'pl-voltage':'trpl').scrollIntoView({behavior:'smooth',block:'start'});});
 window.ElectricalTools??={};
 window.ElectricalTools[id]={summary(){if(!result||result.parameters.model==='kk')return null;const r=result;return {source,sampleId:r.parameters.sampleId,conditions:r.parameters.conditions,warnings:r.warnings.join(';'),weak:r.warnings.length>0, ...(id==='eis'?{rs:r.rs,r:r.r,tau:r.tau,r2:r.r2,nrmse:r.nrmse,converged:r.converged,model:r.parameters.model,kk:r.kk?.status,rSlow:r.branches[1]?.r,tauSlow:r.branches[1]?.tau,sigma:r.sigma}:{nt:r.nt,mu:r.mu,tfl:r.tfl,slope:r.high.slope,r2:r.high.r2})};},importDark(r,label){
  if(id!=='sclc'||typeof label!=='string'||label.length>2000||!r?.parameters||!Array.isArray(r.original)||r.original.length<5||r.original.length>20000||r.original.some(a=>!Array.isArray(a)||a.length!==2||!a.every(Number.isFinite)))return false;
  const p=r.parameters;if(!Number.isInteger(r.index)||r.index<1||r.index>20||p.area!=null&&(!Number.isFinite(p.area)||p.area<=0)||p.thickness!=null&&(!Number.isFinite(p.thickness)||p.thickness<=0))return false;if(![-1,1].includes(p.reverseSign)||![-1,1].includes(p.currentSign)||typeof p.sampleId!=='string'||p.sampleId.length>80||typeof p.conditions!=='string'||p.conditions.length>240)return false;
  const text='Voltage_V,Current_density_A/cm2\n'+r.original.map(a=>a.join(',')).join('\n');try{const parsed=parse(text);JV.splitSweeps(parsed.points);}catch{return false;}
  version++;pending=false;batch?.clear();clear();fromDark=true;$('sclc-data').value=text;$('sclc-file').value='';source=('06 · '+label+' · scan '+r.index).slice(0,2000);$('sclc-source').textContent=source;
  metadata(parse(text));for(const [key,value]of Object.entries({area:p.area??'',vsign:-p.reverseSign,isign:p.currentSign,offset:0,thickness:p.thickness??'',epsilon:'',tfl:'',sampleid:p.sampleId,conditions:p.conditions,ohmicLo:'',ohmicHi:'',trapLo:'',trapHi:'',highLo:'',highHi:''}))$('sclc-'+key).value=value;
  $('sclc-dark-guard').hidden=false;$('sclc-dark-confirm').checked=false;$('sclc-message').textContent=T('Selected dark scan loaded; no SCLC fit performed. Confirm the device and set material values/windows.','Gewählter Dunkelscan geladen; kein SCLC-Fit. Struktur bestätigen und Materialwerte/Fenster setzen.','已载入所选暗态扫描，尚未进行 SCLC 拟合。请确认器件类型并填写材料参数、区间。');return true;
 }};
 clear();
}
const eisHelp='<p class="rl-small">ω = 2πf · Y(CPE) = Q(jω)ⁿ · 0.05 ≤ n ≤ 1 · Z(W) = σ(1−j)/√ω</p>'+
 '<p class="rl-small">'+T(
 'Fit Re and Im together. Modulus weighting divides both residuals by d = max(|Z|, 10⁻⁶ median |Z|, 10⁻¹² Ω). Uniform weighting treats all points equally. Both plots use (fit − input) / d.',
 'Real- und Imaginärteil werden gemeinsam angepasst. Betragsgewichtung teilt beide Residuen durch d = max(|Z|, 10⁻⁶ Median |Z|, 10⁻¹² Ω). Bei gleicher Gewichtung zählen alle Punkte gleich. Die Residuen zeigen (Fit − Eingabe) / d.',
 '实部与虚部共同拟合。模值加权将两项残差都除以 d = max(|Z|, 10⁻⁶ × |Z| 中位数, 10⁻¹² Ω)。等权时各点权重相同。两种残差图均显示（计算值 − 输入值）/ d。')+'</p>'+
 '<p class="rl-small">'+T(
 'Isolated branches use τ = (RQ)¹⁄ⁿ, f₀ = 1/(2πτ) and Ceff = τ/R. Q equals C only at n = 1. Two branches are sorted by τ. A diffusion branch has no single τ. The circuit alone cannot identify a physical process.',
 'Für einzelne parallele Zweige gelten τ = (RQ)¹⁄ⁿ, f₀ = 1/(2πτ) und Ceff = τ/R. Nur bei n = 1 ist Q eine Kapazität. Zwei Zweige sind nach τ sortiert. Der Diffusionszweig hat kein einzelnes τ. Die Prozesszuordnung erfordert weitere Messungen.',
 '独立并联支路用 τ = (RQ)¹⁄ⁿ、f₀ = 1/(2πτ)、Ceff = τ/R。仅 n = 1 时 Q 等于电容。双支路按 τ 从小到大排序。扩散支路不报告单一 τ。电路拟合本身无法确定物理过程。')+'</p>'+
 '<p class="rl-small">'+T(
 'Local 95% intervals assume independent, equally variable weighted errors and a locally linear response. They omit model uncertainty. Lin-KK checks the selected frequency band independently of the circuit. Its thresholds are screening rules.',
 'Lokale 95-%-Intervalle setzen unabhängige gewichtete Fehler gleicher Varianz und lokale Linearität voraus. Modellunsicherheit bleibt unberücksichtigt. Lin-KK prüft das Frequenzband unabhängig von der Schaltung mit heuristischen Schwellen.',
 '局部近似 95% 区间假设加权误差独立同方差、模型局部线性，未计入模型选择误差。Lin-KK 单独筛查所选频段的一致性，阈值为经验规则，不能据此判定电路正确。')+'</p>'+
 '<a class="inline-link" href="https://impedancepy.readthedocs.io/en/latest/validation.html" target="_blank" rel="noopener noreferrer">Lin-KK ↗</a> · <a class="inline-link" href="https://github.com/Sunnnnch/electro_data_process_tool/blob/main/docs/eis_fitting.md" target="_blank" rel="noopener noreferrer">ElectroChem ↗</a>';
const kkOnly=T('Lin-KK only','Nur Lin-KK','仅做 Lin-KK 检查');
const eisFields=
 select('eis-model',T('Equivalent circuit','Ersatzschaltung','等效电路'),[['rc','Rs + (R ∥ C)'],['cpe','Rs + (R ∥ CPE)'],['wrc','RC · Warburg'],['wcpe','CPE · Warburg'],['rc2','Rs + 2 × (R ∥ C)'],['cpe2','Rs + 2 × (R ∥ CPE)'],['kk',kkOnly]])+
 '<div class="eis-pair">'+select('eis-frequency',T('Frequency','Frequenz','频率单位'),[['Hz','Hz'],['kHz','kHz']])+
 select('eis-unit',T('Impedance','Impedanz','阻抗单位'),[['ohm','Ω'],['kohm','kΩ']])+'</div>'+
 select('eis-imag',T('Imaginary column','Imaginärspalte','虚部约定'),[['signed',T('Im Z (signed)','Im Z (±)','Im Z（带符号）')],['negative','−Im Z']])+
 '<div class="eis-pair">'+field('eis-fmin',T('Min. f (Hz)','Min. f (Hz)','下限（Hz）'),'','min="0" placeholder="Auto"')+
 field('eis-fmax',T('Max. f (Hz)','Max. f (Hz)','上限（Hz）'),'','min="0" placeholder="Auto"')+'</div>'+
 select('eis-weight',T('Fit weighting','Fitgewichtung','拟合权重'),[['modulus',T('Modulus · 1/|Z|²','Betrag · 1/|Z|²','模值加权 · 1/|Z|²')],['uniform',T('Uniform','Gleich','等权')]])+
 '<label class="eis-check"><input id="eis-kk" type="checkbox" checked>'+T('Check consistency with Lin-KK','Konsistenz mit Lin-KK prüfen','同时做 Lin-KK 一致性检查')+'</label>'+
 field('eis-area',T('Measured area for module 03 (cm²)','Messfläche für Modul 03 (cm²)','测量面积（cm²，供模块 03 使用）'),'','min="0"');
const eisGraphViews=[
 ['nyquist','Nyquist',graphic('eis-nyquist','Nyquist · Z′ / −Z″ (Ω)')],
 ['bode','Bode',graphic('eis-bode','Bode · |Z| (Ω)')+graphic('eis-phase',T('Phase (°)','Phase (°)','相位（°）'))],
 ['residual',T('Residuals','Residuen','拟合残差'),graphic('eis-residual',T('Fit residuals (%)','Fitresiduen (%)','拟合残差（%）'))],
 ['kk','Lin-KK','<p class="rl-small" id="eis-kk-details"></p>'+graphic('eis-kk-residual','Lin-KK · ΔZ (%)')]
];
const eisGraphs='<div id="eis-circuit"></div><div id="eis-plots" hidden>'+
 '<div class="eis-switch" role="group" aria-label="'+T('Chart','Diagramm','图表')+'">'+
 eisGraphViews.map(([id,label])=>'<button type="button" aria-controls="eis-view-'+id+'" data-eis-plot="'+id+'">'+label+'</button>').join('')+
 '</div><div class="eis-legend" id="eis-legend"></div>'+
 eisGraphViews.map(([id,,graph])=>'<div id="eis-view-'+id+'" hidden>'+graph+'</div>').join('')+'</div>';
function circuitPreview(){
 const key=$('eis-model').value,kk=key==='kk',cpe=key.includes('cpe'),two=key.endsWith('2'),w=key.startsWith('w');
 $('eis-weight').disabled=kk;$('eis-kk').disabled=kk;$('eis-area').disabled=kk;
 $('eis-plots').hidden=true;
 $('eis-context').textContent=T('Import a spectrum or try the selected circuit with synthetic data.','Spektrum laden oder die Schaltung mit simulierten Daten testen.','导入阻抗谱，或点击「模拟示例」试算当前电路。');
 const label=(x,y,s)=>'<text x="'+x+'" y="'+y+'">'+s+'</text>';
 const line=d=>'<path d="'+d+'"/>';
 const resistor=(x,y,name)=>line('M'+(x-37)+' '+y+'h10l5 -9 9 18 9 -18 9 18 9 -18 9 18 4 -9h10')+label(x,y-18,name);
 function arc(x,i){
  const suffix=two?['₁','₂'][i]:'';
  const half=two?80:130;
  const wire=line('M'+(x-half)+' 88v-37H'+(x-37-(w?44:0))+' M'+(x+37+(w?44:0))+' 51H'+(x+half)+'v74H'+(x+6)+' M'+(x-6)+' 125H'+(x-half)+'V88');
  const storage=cpe?line('M'+(x-10)+' 113l10 12 -10 12 M'+x+' 113l10 12 -10 12 M'+(x-6)+' 125h6 M'+(x+6)+' 125h4'):line('M'+(x-6)+' 112v26 M'+(x+6)+' 112v26');
  return wire+resistor(x-(w?44:0),51,'R'+suffix)+storage+label(x,158,(cpe?'CPE':'C')+suffix)+
   (w?line('M'+(x-7)+' 51h23m56 0h9 M'+(x+16)+' 39h56v24h-56z')+label(x+44,33,'W'):'');
 }
 const picture=kk?'':'<svg role="img" aria-label="'+esc(M.circuits[key])+'" viewBox="0 0 530 176">'+
  '<circle cx="17" cy="88" r="4"/>'+line('M21 88H41')+resistor(78,88,'Rs')+
  (two?line('M115 88H139 M299 88h28 M487 88h22')+arc(219,0)+arc(407,1):line('M115 88H180 M440 88h69')+arc(310,0))+
  '<circle cx="513" cy="88" r="4"/></svg>';
 $('eis-circuit').innerHTML=picture+'<p class="rl-small">'+(kk?kkOnly:M.circuits[key])+' · '+
  (kk?T('At least 10 frequencies spanning 2–12 decades','Mindestens 10 Frequenzen über 2–12 Dekaden','至少 10 个频率，跨度 2–12 个数量级'):
   w?T('Semi-infinite diffusion','Halbunendliche Diffusion','半无限扩散'):
   two?T('Fast and slow branches','Schneller und langsamer Zweig','快、慢两条支路'):
   T('One time constant','Eine Zeitkonstante','单时间常数'))+'</p>';
 $('eis-circuit').hidden=false;
}
const kkLabel={consistent:T('consistent','konsistent','符合筛查阈值'),review:T('review','prüfen','需复核'),unavailable:T('unavailable','nicht verfügbar','无法判断')};
function selectView(key){
 for(const b of document.querySelectorAll('[data-eis-plot]')){
  const active=b.dataset.eisPlot===key;
  b.setAttribute('aria-pressed',String(active));$(b.getAttribute('aria-controls')).hidden=!active;
 }
 const components=key==='residual'||key==='kk',showFit=$('eis-plots').dataset.fit==='yes';
 const item=(cls,s)=>'<span class="'+cls+'">'+s+'</span>';
 $('eis-legend').innerHTML=components?(key==='kk'&&$('eis-kk-residual').hasAttribute('hidden')?'':item('real','Re')+item('fit','Im')):
  item('input',T('Input','Eingabe','输入数据'))+(showFit?item('fit',T('Circuit fit','Schaltungsfit','电路拟合')):'');
}
function drawSpectrum(all,fit=[],kk=null){
 const modes=document.querySelectorAll('[data-eis-plot]');
 $('eis-circuit').hidden=true;$('eis-plots').hidden=false;$('eis-plots').dataset.fit=fit.length?'yes':'no';
 for(const b of modes)b.hidden=(b.dataset.eisPlot==='residual'&&!fit.length)||(b.dataset.eisPlot==='kk'&&!kk);
 const traces=fn=>[{points:all.map(([f,x,y])=>[...fn(f,x,y),f]),dots:true},{points:fit.map(([f,,,x,y])=>fn(f,x,y)),fit:true}];
 chart($('eis-nyquist'),traces((f,x,y)=>[x,-y]),'Z′ (Ω)','−Z″ (Ω)',{equal:true});
 chart($('eis-bode'),traces((f,x,y)=>[f,Math.hypot(x,y)]),'f (Hz) · log','|Z| (Ω) · log',{logX:true,logY:true});
 chart($('eis-phase'),traces((f,x,y)=>[f,Math.atan2(y,x)*180/Math.PI]),'f (Hz) · log','φ (°)',{logX:true});
 const residual=(id,lines)=>chart($(id),[1,2].map(j=>({points:lines.map(row=>[row[0],row[j]]),fit:j===2})),'f (Hz) · log','ΔZ / d (%)',{logX:true});
 if(fit.length)residual('eis-residual',fit.map(row=>[row[0],row[5],row[6]]));
 if(kk){
  if(kk.residuals.length)residual('eis-kk-residual',kk.residuals.map(([f,x,y])=>[f,100*x,100*y]));
  $('eis-kk-details').textContent='Lin-KK · '+kkLabel[kk.status]+' · '+
   (kk.residuals.length?'RMS '+fmt(100*kk.rms)+'% · max '+fmt(100*kk.max)+'% · μ '+fmt(kk.mu)+' · M '+kk.order+' · '+
    T('Screening limits','Prüfgrenzen','筛查阈值')+' RMS ≤ 2%, max ≤ 5%, μ ≥ 0.5.':
    kk.reason==='coverage'?T('Use ≥10 frequencies across 2–12 decades.','≥10 Frequenzen über 2–12 Dekaden wählen.','至少需要 10 个频率，跨度为 2–12 个数量级。'):
    T('Insufficient signal variation or numerical rank.','Zu wenig Signalvariation oder unzureichender Rang.','信号变化不足或数值秩不足。'));
 }
 selectView(kk&&!fit.length?'kk':'nyquist');
}
function showEIS(r){
 const {points,all,kk,branches,ci}=r;
 const frequency=f=>String(Number(f.toPrecision(5)));
 const s=points.length+'/'+all.length+T(' points',' Punkte',' 点')+' · '+frequency(points[0][0])+'–'+frequency(points.at(-1)[0])+' Hz';
 const fit=branches?M.circuits[r.parameters.model]+' · '+(r.converged?T('converged','konvergiert','已收敛'):T('provisional','vorläufig','暂定'))+' · ':'';
 $('eis-context').textContent=fit+s+(kk?' · Lin-KK '+kkLabel[kk.status]:'');
 $('eis-warnings').textContent=r.warnings.map(k=>warn[k]).join(' ');
 drawSpectrum(all,r.fitted,kk);
 if(!branches)return;
 const m=metric('Rs',r.rs,'Ω')+(branches.length===2?metric('R₁',r.r,'Ω')+metric('R₂',branches[1].r,'Ω'):
  metric('R',r.r,'Ω')+(r.sigma!==null?metric('σ',r.sigma,'Ω·s⁻¹ᐟ²'):metric('τ',r.tau,'s')));
 $('eis-metrics').innerHTML=m+metric('R²',r.r2,'',6)+metric('RMSE',r.rmse,'Ω')+metric('NRMSE',100*r.nrmse,'%');
 const table=(heads,rows)=>'<div class="el-table-wrap"><table><thead><tr>'+heads.map(h=>'<th scope="col">'+h+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 const val=v=>Number(v.toPrecision(5)).toString();
 let html=table([T('Parameter','Parameter','参数'),T('Fit','Fit','拟合值'),T('Approx. 95% interval','Ca. 95-%-Intervall','近似 95% 区间')],
  ci.values.map(p=>[p.name+(p.unit?' ('+p.unit+')':''),val(p.value),p.low==null?'—':val(p.low)+' … '+val(p.high)]));
 if(ci.reason)html+='<p class="rl-small">'+T('Interval unavailable.','Intervall nicht bestimmbar.','当前无法可靠估计区间。')+' '+(warn[ci.reason]||'')+'</p>';
 if(ci.bound.length||ci.correlated.length)html+='<p class="rl-small">'+[...ci.bound,...ci.correlated].join(' · ')+'</p>';
 if(r.sigma===null)html+=table([T('Branch','Zweig','支路'),'τ (s)','f₀ (Hz)','Ceff (F)'],branches.map((b,i)=>[i+1,fmt(b.tau),fmt(b.fc),fmt(b.ceff)]));
 $('eis-table').innerHTML=html;
}
function eisCSV(r){
 const rows=[['circuit',r.parameters.model],['topology',M.circuits[r.parameters.model]||'Lin-KK'],
  ['weighting',r.branches?r.weighting:'KK only'],['residual_convention','calculated minus input, divided by max(|Z|, 1e-6 median |Z|, 1e-12 ohm)'],
  ...Object.entries(r.parameters).map(([k,v])=>['input_'+k,typeof v==='string'?safe(v):v??'']),
  ['selected_points',r.points.length],['excluded_points',r.all.length-r.points.length],['actual_min_Hz',r.points[0][0]],['actual_max_Hz',r.points.at(-1)[0]]];
 if(r.branches){
  rows.push(['initialization',r.initialization],...['rs','r','q','n','tau','fc','ceff','sigma','r2','rmse','rmseRe','rmseIm','nrmse','converged','iterations','floor'].map(k=>[k,r[k]??'']),
   ['warnings',r.warnings.join(';')],['interval_unavailable',r.ci.reason||''],['bounds',r.ci.bound.join(';')],['correlated',r.ci.correlated.join(';')],
   [],['parameter','unit','estimate','approx_95_low','approx_95_high'],...r.ci.values.map(p=>[p.name,p.unit,p.value,p.low??'',p.high??'']),
   [],['branch','R_ohm','C_F_or_Q_S_s^n','n','tau_s','fc_Hz','Ceff_F'],...r.branches.map((b,i)=>[i+1,b.r,b.q,b.n,b.tau??'',b.fc??'',b.ceff??'']),
   [],['f_Hz','Re_Z_ohm','Im_Z_ohm','Re_fit_ohm','Im_fit_ohm','Re_residual_percent_modulus','Im_residual_percent_modulus'],...r.fitted);
 }
 if(r.kk)rows.push([],['Lin-KK','RMS<=0.02, max<=0.05, mu>=0.5; heuristic only'],
  ...['status','reason','order','rms','max','mu','sampled'].map(k=>['kk_'+k,r.kk[k]??'']),
  ['f_Hz','KK_Re_residual_fraction','KK_Im_residual_fraction'],...r.kk.residuals);
 rows.push([],['all_imported_f_Hz','all_Re_Z_ohm','all_Im_Z_ohm'],...r.all);
 return rows;
}
function exampleEIS(){
 const key=$('eis-model').value,n=key.includes('cpe') ? .84 : 1;
 for(const [id,value] of Object.entries({frequency:'Hz',unit:'ohm',imag:'signed',area:'',fmin:'',fmax:''}))$('eis-'+id).value=value;
 $('eis-data').value='Frequency_Hz,Re_Z_ohm,Im_Z_ohm\n'+Array.from({length:81},(_,i)=>{
  const f=10**(-1+i*.075),omega=2*Math.PI*f;
  let z=M.impedance(f,20,1000,1e-6,n);
  if(key.endsWith('2')){
   const a=M.impedance(f,20,220,6e-7,n),b=M.impedance(f,0,820,4e-5,n===1?1:.92);
   z=[a[0]+b[0],a[1]+b[1]];
  }else if(key.startsWith('w')){
   const w=160/Math.sqrt(omega),r=1000+w,d=r*r+w*w;
   const a=r/d+1e-6*omega**n*Math.cos(Math.PI*n/2),b=w/d+1e-6*omega**n*Math.sin(Math.PI*n/2);
   z=[20+a/(a*a+b*b),-b/(a*a+b*b)];
  }
  // A small deterministic modulation makes the interval calculation visible in the advanced examples.
  if(key!=='rc'&&key!=='kk')z=[z[0]*(1+.003*Math.sin(i)),z[1]*(1+.003*Math.cos(i))];
  return [f,...z].join(',');
 }).join('\n');
}
if(shell('eis',T('EIS · impedance analysis','EIS · Impedanzanalyse','EIS · 阻抗分析'),eisFields,eisGraphs,eisHelp)){
 $('eis-data').placeholder='f_Hz,Re_Z_ohm,Im_Z_ohm';
 $('eis-data').insertAdjacentHTML('afterend','<p class="rl-small">'+T('Three columns in order. Absolute impedance, decimal point, optional header. Up to 2 MB and 5,000 points per file.','Drei geordnete Spalten. Absolute Impedanz, Dezimalpunkt, optionaler Kopf. Bis 2 MB und 5.000 Punkte je Datei.','按顺序输入频率、实部、虚部。使用绝对阻抗与小数点，可带表头。每份最多 2 MB、5,000 点。')+'</p>');
 for(const b of document.querySelectorAll('[data-eis-plot]'))b.addEventListener('click',()=>selectView(b.dataset.eisPlot));
 function settings(){
  const model=$('eis-model').value;
  return {sampleId:$('eis-sampleid').value.trim(),conditions:$('eis-conditions').value.trim(),area:model==='kk'?null:number('eis-area'),
   frequencyUnit:$('eis-frequency').value,unit:$('eis-unit').value,imag:$('eis-imag').value,model,
   weighting:$('eis-weight').value,kk:model==='kk'||$('eis-kk').checked,fmin:number('eis-fmin'),fmax:number('eis-fmax')};
 }
 function metadata(d){
  if(!d.header)return;
  if(d.header.frequencyUnit)$('eis-frequency').value=d.header.frequencyUnit;
  if(d.header.unit)$('eis-unit').value=d.header.unit;
  $('eis-imag').value=d.header.imag;
 }
 wire('eis',M.parseEIS,metadata,d=>M.fitEIS(d,settings()),showEIS,eisCSV,exampleEIS,d=>{
  const ps=M.normalizeEIS(d,settings());
  $('eis-context').textContent=T('Input preview','Eingabevorschau','输入预览')+' · '+ps.length+' · '+fmt(ps[0][0])+'–'+fmt(ps.at(-1)[0])+' Hz';
  drawSpectrum(ps);
 },settings);
 const demo=new URLSearchParams(location.search).get('eis-demo');
 if(location.hash==='#eis-analysis'&&Object.hasOwn(M.circuits,demo)&&!$('eis-data').value){
  $('eis-model').value=demo;$('eis-example').click();
 }
}
const sclcHelp='<p class="rl-small">Veff = sV·V − Voffset; J = sI·I/A. Nt,app = 2ε₀εr V₂/(qL²). J = (9/8)ε₀εr μapp Veff²/L³.</p><p class="rl-small">'+T('Choose measured log–log windows. V₂ is the upper intersection of the steep and quadratic fits. A manual value uses effective voltage. Mobility uses a linear least-squares fit of J against Veff² through the origin; the free log slope is checked separately.','Gemessene Log-Log-Fenster wählen. V₂ ist der obere Schnittpunkt des steilen und quadratischen Fits. Ein manueller Wert verwendet effektive Spannung. Mobilität aus J gegen Veff² durch den Ursprung; freie Log-Steigung separat prüfen.','手动选择双对数拟合区间。V₂ 采用陡升区与平方区的上端交点；手动值也使用有效电压。迁移率由 J 对 Veff² 的过原点最小二乘拟合求得，另行检查自由双对数斜率。')+'</p><p class="rl-small">'+T('Classical apparent estimates assume a dark single-carrier device, ohmic injection and a trap-free quadratic window. Ionic motion, injection barriers, transport layers and series resistance can invalidate this interpretation. In perovskites, these estimates do not establish intrinsic trap density or mobility.','Klassische scheinbare Werte setzen eine unbeleuchtete Einträgerdiode, ohmsche Injektion und einen fallenfreien quadratischen Bereich voraus. Ionenbewegung, Injektionsbarrieren, Transportschichten und Serienwiderstand können die Auswertung verfälschen. Bei Perowskiten belegen diese Werte keine intrinsische Fallendichte oder Mobilität.','经典表观估算假设暗态单载流子器件、欧姆注入及无陷阱的平方区。离子迁移、注入势垒、传输层和串联电阻均可能使解释失效；钙钛矿中的这些估算不等于已确定的本征陷阱密度或迁移率。')+'</p><p class="rl-small">'+T('Software checks: quadratic |slope−2| ≤ 0.3 and R² ≥ 0.98; steep slope > max(2.3, quadratic slope + 0.3) and R² ≥ 0.95. These thresholds do not validate the physical assumptions.','Softwareprüfung: quadratisch |Steigung−2| ≤ 0,3 und R² ≥ 0,98; steil > max(2,3, quadratisch + 0,3) und R² ≥ 0,95. Diese Schwellen prüfen keine physikalischen Annahmen.','软件检查：平方区 |斜率−2| ≤ 0.3 且 R² ≥ 0.98；陡升区斜率 > max(2.3, 平方区斜率+0.3) 且 R² ≥ 0.95。这些阈值不能验证物理假设。')+'</p><a class="inline-link" href="https://doi.org/10.1021/acsenergylett.0c02599" target="_blank" rel="noopener noreferrer">Le Corre et al. · ACS Energy Lett. (2021) ↗</a> · <a class="inline-link" href="https://doi.org/10.1021/acsenergylett.9b02720" target="_blank" rel="noopener noreferrer">Duijnstee et al. (2020) ↗</a>';
const interval=(key,name,lo,hi)=>'<fieldset class="el-interval"><legend>'+name+'</legend>'+field('sclc-'+key+'Lo',T('From Veff (V)','Ab Veff (V)','起始 Veff（V）'),lo)+field('sclc-'+key+'Hi',T('To Veff (V)','Bis Veff (V)','终止 Veff（V）'),hi)+'</fieldset>';
const sclcFields='<p class="rl-small">'+T('Two columns: V and I or J. CSV / TSV / TXT; decimal point; max. 2 MB / 20,000 points. Scans are analyzed separately. Thickness and permittivity presets are illustrative; enter your sample values.','Zwei Spalten: V und I oder J. CSV / TSV / TXT; Dezimalpunkt; max. 2 MB / 20.000 Punkte. Scans werden getrennt analysiert. Dicke und Permittivität sind Beispielwerte; eigene Probenwerte eingeben.','两列：V 与 I 或 J。CSV／TSV／TXT，使用小数点；上限 2 MB／20,000 点。各扫描独立分析。厚度与介电常数预设仅作示例，请按样品修改。')+'</p>'+select('sclc-scan',T('Scan','Scan','扫描'),[['0','1']])+select('sclc-vunit',T('Voltage unit','Spannungseinheit','电压单位'),[['V','V'],['mV','mV']])+select('sclc-unit',T('Current / current density','Strom / Stromdichte','电流／电流密度'),[['mAcm2','J (mA/cm²)'],['Acm2','J (A/cm²)'],['mA','I (mA)'],['A','I (A)']])+field('sclc-area',T('Area (cm²; required for I)','Fläche (cm²; für I erforderlich)','面积（cm²；输入 I 时必填）'))+select('sclc-vsign',T('Voltage branch','Spannungszweig','电压分支'),[['1',T('Positive V','Positive V','正电压')],['-1',T('Negative V → −V','Negative V → −V','负电压 → −V')]])+select('sclc-isign',T('Measured current sign','Vorzeichen des Messstroms','实测电流符号'),[['1',T('Positive I / J','Positiver I / J','正 I／J')],['-1',T('Negative I / J → change sign','Negativer I / J → umkehren','负 I／J → 反号')]])+field('sclc-offset',T('Subtract voltage offset (V)','Spannungsoffset abziehen (V)','扣除电压修正值（V）'),0)+field('sclc-thickness',T('Active-layer thickness (nm)','Dicke der aktiven Schicht (nm)','活性层厚度（nm）'),500,'min="0"')+field('sclc-epsilon',T('Relative permittivity εr','Relative Permittivität εr','相对介电常数 εr'),25,'min="0"')+interval('ohmic',T('Low-voltage window (optional)','Niederspannungsfenster (optional)','低压区（可选）'),.01,.08)+interval('trap',T('Steep window (optional)','Steiles Fenster (optional)','陡升区（可选）'),.15,.4)+interval('high',T('Quadratic mobility window','Quadratisches Mobilitätsfenster','平方区／迁移率区间'),.8,2)+field('sclc-tfl',T('Manual V₂ (Veff; blank = upper intersection)','Manuelles V₂ (Veff; leer = oberer Schnittpunkt)','手动 V₂（Veff；留空取上端交点）'));
if(shell('sclc',T('SCLC · transport analysis','SCLC · Transportanalyse','SCLC · 载流子输运分析'),sclcFields,graphic('sclc-log',T('Measured curve & segment fits','Messkurve & Bereichs-Fits','实测曲线与分区拟合'))+graphic('sclc-square',T('Quadratic window · J vs Veff²','Quadratisches Fenster · J gegen Veff²','平方区 · J 对 Veff²')),sclcHelp)){
 function sclcSettings(){const p={sampleId:$('sclc-sampleid').value.trim(),conditions:$('sclc-conditions').value.trim(),voltageUnit:$('sclc-vunit').value,currentUnit:$('sclc-unit').value,area:number('sclc-area'),vsign:Number($('sclc-vsign').value),isign:Number($('sclc-isign').value),offset:number('sclc-offset'),thickness:number('sclc-thickness'),epsilon:number('sclc-epsilon'),scan:Number($('sclc-scan').value),tfl:number('sclc-tfl')};for(const key of ['ohmicLo','ohmicHi','trapLo','trapHi','highLo','highHi'])p[key]=number('sclc-'+key);return p;}
 function metadata(d){if(d.voltageUnit)$('sclc-vunit').value=d.voltageUnit;if(d.currentUnit)$('sclc-unit').value=d.currentUnit;const sweeps=JV.splitSweeps(d.points),current=$('sclc-scan').value;$('sclc-scan').innerHTML=sweeps.map((s,i)=>'<option value="'+i+'">'+(i+1)+' · '+(s.direction>0?T('increasing V','V aufsteigend','电压递增'):T('decreasing V','V absteigend','电压递减'))+'</option>').join('');$('sclc-scan').value=Number(current)<sweeps.length?current:'0';}
 wire('sclc',JV.parseJV,metadata,d=>M.analyzeSCLC(d,sclcSettings()),r=>{
  $('sclc-metrics').innerHTML=metric('V₂',r.tfl,'Veff (V)')+metric('Nt,app',r.nt,'cm⁻³')+metric('μapp',r.mu,'cm² V⁻¹ s⁻¹');
  $('sclc-context').textContent=T('Classical apparent estimates. Scan ','Klassische scheinbare Werte. Scan ','经典表观估算。扫描 ')+(r.parameters.scan+1)+'/'+r.scanCount+' · '+r.points.length+T(' positive points; excluded ',' positive Punkte; ausgeschlossen ',' 个正有效电压／正电流点；排除 ')+r.excluded+'. '+T('V₂ source: ','V₂-Quelle: ','V₂ 来源：')+(r.tflSource==='upper_intersection_V2'?T('upper intersection','oberer Schnittpunkt','陡升区与平方区上端交点'):r.tflSource==='manual_effective_voltage'?T('manual','manuell','手动值'):'—')+'. '+T('Dashed: segment fits; vertical: V₂.','Gestrichelt: Bereichs-Fits; vertikal: V₂.','虚线为分区拟合，竖线为 V₂。');
  $('sclc-warnings').textContent=r.warnings.map(k=>warn[k]).join(' ');
  const fits=[r.ohmic,r.trap,r.high].filter(Boolean),overlays=fits.map(f=>({fit:true,points:[[f.lo,10**(f.intercept+f.slope*Math.log10(f.lo))],[f.hi,10**(f.intercept+f.slope*Math.log10(f.hi))]]}));
  chart($('sclc-log'),[{points:r.points,dots:true},...overlays],'Veff (V) · log','J (A/cm²) · log',{logX:true,logY:true,marker:r.tfl});
  chart($('sclc-square'),[{points:r.high.rows.map(([v,j])=>[v*v,j]),dots:true},...(r.mu===null?[]:[{fit:true,points:r.high.rows.map(([v])=>[v*v,r.coefficient*v*v])}])],'Veff² (V²)','J (A/cm²)');
  const labels=[T('Low','Niedrig','低压区'),T('Steep','Steil','陡升区'),T('High','Hoch','平方区')];
  $('sclc-table').innerHTML='<div class="el-table-wrap"><table><caption>'+T('Actual fit windows','Tatsächliche Fitfenster','实际拟合区间')+'</caption><thead><tr><th>'+T('Region','Bereich','分区')+'</th><th>Veff (V)</th><th>N</th><th>'+T('Slope','Steigung','斜率')+'</th><th>R²</th></tr></thead><tbody>'+[r.ohmic,r.trap,r.high].map((f,i)=>'<tr><th>'+labels[i]+'</th><td>'+(f?fmt(f.lo)+'–'+fmt(f.hi):'—')+'</td><td>'+(f?f.count:'—')+'</td><td>'+(f?fmt(f.slope):'—')+'</td><td>'+(f?fmt(f.r2):'—')+'</td></tr>').join('')+'</tbody></table></div>';
 },r=>[['reference_DOI','10.1021/acsenergylett.0c02599'],['interpretation',r.model],['tfl_source',r.tflSource],['V2_effective_V',r.tfl??''],['Nt_apparent_cm-3',r.nt??''],['mu_apparent_cm2_V-1_s-1',r.mu??''],['J_vs_V2_origin_coefficient_A_cm-2_V-2',r.coefficient],['scan_direction',r.direction],['excluded_nonpositive_points',r.excluded],['warnings',r.warnings.join(';')],...Object.entries(r.parameters).map(([k,v])=>['input_'+k,typeof v==='string'?safe(v):v??'']),[],['segment','actual_lo_Veff','actual_hi_Veff','N','log_slope','log_intercept_A_cm-2','R2'],...['ohmic','trap','high'].filter(k=>r[k]).map(k=>[k,r[k].lo,r[k].hi,r[k].count,r[k].slope,r[k].intercept,r[k].r2]),[],['Veff_V','J_A_cm-2'],...r.points,[],['selected_original_voltage','selected_original_current'],...r.original],()=>{
  const settings={'sclc-vunit':'V','sclc-unit':'mAcm2','sclc-vsign':1,'sclc-isign':1,'sclc-offset':0,'sclc-thickness':500,'sclc-epsilon':25,'sclc-ohmicLo':.01,'sclc-ohmicHi':.08,'sclc-trapLo':.15,'sclc-trapHi':.4,'sclc-highLo':.8,'sclc-highHi':2,'sclc-tfl':''};for(const [id,value]of Object.entries(settings))$(id).value=value;
  const k=9/8*M.EPS0*25*.001/(500e-7)**3,v2=.6,join=.1,j2=k*v2*v2,jlow=j2*(join/v2)**4;
  $('sclc-data').value='Voltage_V,Current_density_mA/cm2\n'+Array.from({length:161},(_,i)=>{const v=10**(-2+i*Math.log10(250)/160),j=v<join?jlow*v/join:v<v2?j2*(v/v2)**4:k*v*v;return [v,j*1000].join(',');}).join('\n');
 },d=>{
  const r=M.prepareSCLC(d,sclcSettings());
  $('sclc-context').textContent=T('Measured preview; choose fit windows within Veff = ','Messvorschau; Fitfenster innerhalb Veff = ','实测数据预览；请在以下有效电压范围内选择拟合区间：')+fmt(r.points[0][0])+'–'+fmt(r.points.at(-1)[0])+' V';
  chart($('sclc-log'),[{points:r.points,dots:true}],'Veff (V) · log','J (A/cm²) · log',{logX:true,logY:true});
 },sclcSettings);
}
})();
