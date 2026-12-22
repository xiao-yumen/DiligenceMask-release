
'use strict';
const $=id=>document.getElementById(id), encode=s=>new TextEncoder().encode(s), decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const fail=s=>{throw Error(s)}, msg=s=>$('msg').textContent=s, un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
$('license').textContent=decode(un64($('licenses').textContent));
let busy=false,ready=false,docs=[],rows=[],pages=[],candidates=new Set(),notes=new Set(),index=0,pos=0,total=0,replace;
function run(f){return async e=>{if(busy)return;busy=true;try{await f(e)}catch(err){msg(err.message);ready=false}finally{busy=false;enable()}}}
function enable(){$("textOnly").disabled=busy||!ready||pending||!$("check").checked;$('save').disabled=busy||!ready||!$('check').checked||pages.some(p=>!p.done)}
function invalidate(){clearReader();ready=false;$('check').checked=false;$('pdf').hidden=true;$('view').textContent='请重新生成预览';enable()}
function reset(){$('which').replaceChildren();clearCuts();start=null;invalidate();docs=[];rows=[];pages=[];candidates.clear();notes.clear();index=pos=total=0;for(let i of ['map','query','pick','dict'])$(i).value='';for(let i of ['stats','list','status','page'])$(i).textContent='';msg('')}
const crcTable=Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0});
function zip(items){
 let parts=[],dir=[],off=0,len=0;
 function header(n,fields){let a=new Uint8Array(n),d=new DataView(a.buffer);for(let [i,x,b=2] of fields)d['setUint'+b*8](i,x,true);return a}
 for(let [name,data] of items){
 let a=encode(name),b=typeof data==='string'?encode(data):data,c=-1;
 for(let x of b)c=(c>>>8)^crcTable[(c^x)&255];c=~c;
 let h=[[4,20],[6,2048],[12,33],[14,c,4],[18,b.length,4],[22,b.length,4],[26,a.length]];
 parts.push(header(30,[[0,0x04034b50,4],...h]),a,b);
 dir.push(header(46,[[0,0x02014b50,4],[4,20],...h.map(([i,...v])=>[i+2,...v]),[42,off,4]]),a);
 off+=30+a.length+b.length;len+=46+a.length}
 return new Blob([...parts,...dir,header(22,[[0,0x06054b50,4],[8,items.length],[10,items.length],[12,len,4],[16,off,4]])],{type:'application/zip'})
}
async function unpack(a){
 let d=new DataView(a.buffer,a.byteOffset,a.length),w=i=>d.getUint16(i,true),u=i=>d.getUint32(i,true),k=a.length-22,out=new Map();
 while(k>=0&&u(k)!==0x06054b50)k--;
 if(k<0||w(k+10)>4000)fail('无法读取，可能加密或文件过大');
 for(let j=0,i=u(k+16);j<w(k+10);j++){
 if(u(i)!==0x02014b50||w(i+8)&1)fail('无效或加密的文档');
 let name=decode(a.slice(i+46,i+46+w(i+28))),p=u(i+42),s=p+30+w(p+26)+w(p+28),b=a.slice(s,s+u(i+20));
 total+=u(i+24);if(total>100e6||name.includes('..')||out.has(name))fail('包结构异常或解压超过 100 MB');
 if(w(i+10)===8){
 let reader=new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),r=new Uint8Array(u(i+24)),n=0;
 while(true){let {done,value}=await reader.read();if(done)break;r.set(value,n);n+=value.length}if(n!==r.length)fail('内容损坏');b=r
 }else if(w(i+10)!==0)fail('不支持的压缩方式');
 if(!name.endsWith('/'))out.set(name,b);i+=46+w(i+28)+w(i+30)+w(i+32)}
 return out
}
function download(name,b){let a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(b);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
const risks=['公司|集团|合伙|银行|姓名|地址|签名|客户|供应商|股东|律师|电话|开户|证号|简称|曾用|专利|[0-9]{8}','银行|账户|往来|回款|客户|发票|关联|供应商|债权|担保','法院|案号|权证|专利|股东|法人|地址|签署|曾用|简称|合同|律师','渠道|供应商|品牌|客户|经销|终端|订单|型号|专利','编制单位|银行|应收|应付|关联|审计|客户|供应商|附注|签字'];
$('mode').onchange=()=>{$('tip').textContent='复核关键词 · '+risks[$('mode').selectedIndex].split('|').join(' / ');pos=0;if(ready)show()};$('mode').onchange();
function unit(raw,loc,nodes=[]){
 if(!raw.trim())return;
 if(rows.length>=150000)fail('文本单元超过 15 万，请分批处理');
 let row={raw,loc,nodes,found:[]};let found=a=>{row.found.push(a);candidates.add(a)};rows.push(row);
 identify(raw,found);
 return row
}
function parse(s=$('map').value){
 let m=new Map();
 for(let l of s.split(/\r?\n/)){if(!l.trim())continue;let [a,b,...rest]=l.split('=').map(x=>x.trim());
 if(!a||!b||rest.length||a===b||m.has(a)&&m.get(a)!==b)fail('字典格式或重复定义有误，请检查：'+l.slice(0,60));m.set(a,b)}
 return m
}
function suggest(){
 let m=parse(),i=1,used=new Set(m.values());
 for(let a of candidates){if(m.has(a))continue;let b;do b='主体'+String(i++).padStart(3,'0');while(used.has(b));m.set(a,b);autoKeys.add(a);used.add(b)}
 $('map').value=Array.from(m,([a,b])=>a+' = '+b).join('\n');invalidate()
}
function engine(m){
 let tree=new Map();
 for(let [s,v] of m){let t=tree;for(let c of s.replace(/\s/g,'').split('')){if(!t.has(c))t.set(c,new Map());t=t.get(c)}if(t.v&&t.v!==v)fail('去空格后字典冲突');t.v=v}
 let auto=$('auto').checked;
 return s=>{
 let out='';
 for(let i=0;i<s.length;){let t=tree,end=i,v;
 for(let j=i;j<s.length;j++){if(j>i&&/\s/.test(s[j]))continue;t=t.get(s[j]);if(!t)break;if(t.v){end=j+1;v=t.v}}
 if(v){out+=v;i=end}else out+=s[i++]}
 if(!auto)return out;
 return out.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[邮箱]').replace(/(银行账号|账户号码|开户账号|银行卡号|账号)[：:\s]*\d(?:[ -]?\d){7,24}/g,'$1[已隐去]').replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g,'[手机]').replace(/(?<![A-Z0-9])[0-9A-Z]{2}\d{6}[0-9A-Z]{9}[0-9A-Zx](?![A-Z0-9])/g,'[证件代码]').replace(/[（(]\d{4}[）)][\u4e00-\u9fa50-9]{1,15}\d号/g,'[案号]')
 }
}


const all=(x,k)=>Array.from(x.getElementsByTagNameNS('*',k));
function xml(s){let x=new DOMParser().parseFromString(s,'application/xml');if(x.doctype||all(x,'parsererror').length)fail('XML 无法安全处理');return x}
function blank(type){let c=document.createElement('canvas');c.width=c.height=2;return un64(c.toDataURL(type).split(',')[1])}
async function office(d,a){
 d.parts=await unpack(a);d.num=[];d.fx=[];d.sheets=[];
 if(!d.parts.has(({xlsx:'xl/workbook.xml',docx:'word/document.xml',pptx:'ppt/presentation.xml'})[d.ext]))fail('格式与扩展名不符');
 for(let [path,b] of d.parts){
 if(/^(customXml|(?:ppt|xl|word)\/printerSettings)\//i.test(path)){d.parts.delete(path);notes.add('已移除自定义数据与打印设置');continue}
 let loc=d.id+' · '+path;
 if(/^docProps\/thumbnail|\/media\/.*\.(png|jpe?g)$/i.test(path)){d.parts.set(path,blank(/png$/i.test(path)?'image/png':'image/jpeg'));notes.add('已清空图片及缩略图');continue}
 if(!/\.(xml|rels)$/i.test(path)||/pivot|externalLink|connections|customXml|embeddings|queryTable|signature|activeX|printerSettings|slicer|richData|macrosheet/i.test(path))fail(loc+' 为复杂部件，请在副本中移除后再试');
 let x=xml(decode(b));d.parts.set(path,x);
 if(/^docProps\//.test(path)){x.documentElement.replaceChildren();continue}
 for(let r of all(x,'Override'))if(/\/(customXml|printerSettings)\//i.test(r.getAttribute('PartName')))r.remove()
 for(let r of all(x,'Relationship'))if(/\/(customXml|printerSettings)$/i.test(r.getAttribute('Type')))r.remove()
 for(let r of all(x,'Relationship'))if(r.getAttribute('TargetMode')==='External'){
 if(!r.getAttribute('Type')?.endsWith('/hyperlink'))fail(loc+' 存在外部引用');r.setAttribute('Target','about:blank');notes.add('已停用外部超链接')}
 let walk=x.createTreeWalker(x,128|64|8),trash=[];while(walk.nextNode())trash.push(walk.currentNode);for(let n of trash){if(n.nodeType===4)fail('含 CDATA');n.remove()}
 let used=new Set();
 function group(el,tag,where){
 let ns=all(el,tag).filter(n=>!used.has(n));ns.forEach(n=>used.add(n));if(ns.length)unit(ns.map(n=>n.textContent).join(''),where,ns)
 }
 for(let el of all(x,'*')){
 let k=el.localName;
 if(['del','moveFrom','delText','instrText','fldSimple','dataBinding','altChunk'].includes(k))fail(loc+' 含修订或域，请接受修订、将域转为文本后再处理');
 if(k==='pageSetup')for(let a of Array.from(el.attributes))if(a.localName==='id')el.removeAttributeNode(a)
 if(k==='sheet'){let n=el.getAttributeNode('name');if(n){d.sheets.push(n);unit(n.value,loc+' 页签',[n])}}
 if(k==='p')group(el,'t',loc+' 段落');
 if(['si','is','text'].includes(k))group(el,'t',loc+' '+(el.parentElement?.getAttribute('r')||'共享文字'));
 if(k==='c'&&d.ext==='xlsx'){
 let type=el.getAttribute('t')||'n',v=all(el,'v')[0],address=el.getAttribute('r');
 if(v&&type==='n'){d.num.push([v,v.textContent]);if(/^\d{11,}$/.test(v.textContent))notes.add('长数字单元格未改动，请检查 '+loc+' '+address)}
 if(v&&type==='str')unit(v.textContent,loc+' '+address,[v])
 }
 if(['f','formula','formula1','formula2','definedName'].includes(k)){d.fx.push([el,el.textContent]);if(/WEBSERVICE\s*\(|HYPERLINK\s*\(|DDE\s*\(|https?:\/\/|\|.*!/i.test(el.textContent))fail(loc+' 含外部或动态公式')}
 if(['oddHeader','evenHeader','firstHeader','oddFooter','evenFooter','firstFooter','author','v','t'].includes(k)&&!used.has(el)&&!(k==='v'&&el.parentElement?.localName==='c')&&!el.children.length&&!/^[\d.Ee+-]+$/.test(el.textContent))unit(el.textContent,loc,[el]);
 for(let attr of Array.from(el.attributes)){
 if(['author','initials','lastModifiedBy','userId','providerId','email','descr','title','tooltip'].includes(attr.localName))attr.value='';
 if(['name','displayName'].includes(attr.localName)&&['cNvPr','docPr'].includes(k))attr.value='Object'+el.getAttribute('id');
 }
 if(el.getAttribute('hidden')==='1'||/hidden/i.test(el.getAttribute('state')||''))notes.add('含隐藏内容，导出后请取消隐藏检查')
 }
 }
}
function assign(row,s){
 let n=row.nodes;if(!n.length)return;
 if(n.length===1){n[0].textContent=s;return}
 let a=row.raw,i=0,j=0;while(i<a.length&&a[i]===s[i])i++;
 while(j<a.length-i&&j<s.length-i&&a[a.length-1-j]===s[s.length-1-j])j++;
 let p=0;for(let node of n){
 let end=p+node.textContent.length;
 node.textContent=a.slice(p,Math.max(p,Math.min(i,end)))+(p<=i&&end>i?s.slice(i,s.length-j):'')+a.slice(Math.max(p,a.length-j),end);p=end}
}
async function exportOffice(d){
 let backups=[],out=[];
 try{
 for(let r of rows)if(r.nodes.length&&r.raw!==r.after&&r.loc.startsWith(d.id+' · ')){
 for(let n of r.nodes)backups.push([n,n.textContent]);assign(r,r.after);
 if(r.nodes.map(n=>n.textContent).join('')!==r.after)fail('分段替换校验失败')}
 let names=d.sheets.map(n=>n.value.toLowerCase());
 if(new Set(names).size!==names.length||names.some(s=>s.length>31||/[:\\/?*\[\]]/.test(s)))fail('工作表代号重名或含无效字符');
 for(let [node,old] of backups)if(d.sheets.includes(node)&&d.fx.some(([_,s])=>s.toLowerCase().includes(old.toLowerCase())))fail('有公式引用被更名页签，已拦截');
 for(let [n,s] of [...d.num,...d.fx])if(n.textContent!==s)fail('数值或公式发生变化，已拦截');
 for(let [k,x] of d.parts){
 if(x instanceof Uint8Array){out.push([k,x]);continue}
 let audit=s=>{if(s&&replace(s)!==s)fail(d.id+' 在 '+k+' 仍有匹配（可能为公式、页签引用或属性），请先在源副本中处理。')};
 audit(k);
 for(let el of all(x,'*')){for(let a of el.attributes)if(!a.name.startsWith('xmlns'))audit(a.value);if(!el.children.length)audit(el.textContent)}
 let s=new XMLSerializer().serializeToString(x);xml(s);out.push([k,s])
 }
 return new Uint8Array(await zip(out).arrayBuffer())
 }finally{for(let [n,v] of backups)n.textContent=v}
}
let lib,resources;
class OfflineAssets {
 async fetch({filename}){
 resources??=JSON.parse($('assets').textContent);
 if(!Object.hasOwn(resources,filename))fail('缺少 PDF 字体资源');
 return un64(resources[filename])
 }
}
async function pdf(d,a){
 if(!lib){let url=id=>URL.createObjectURL(new Blob([un64($(id).textContent)],{type:'text/javascript'}));lib=await import(url('core'));lib.GlobalWorkerOptions.workerSrc=url('worker')}
 let doc=await lib.getDocument({data:a,BinaryDataFactory:OfflineAssets,useWorkerFetch:false,isEvalSupported:false,useWasm:false,isOffscreenCanvasSupported:false,disableFontFace:false,useSystemFonts:true}).promise;
 d.pages=[];
 for(let i=1;i<=doc.numPages;i++){
 let page=await doc.getPage(i),vp=page.getViewport({scale:1}),v=page.getViewport({scale:Math.min(2,Math.sqrt(4500000/(vp.width*vp.height)))}),p={page,v,vp,manual:[],lines:[],loc:d.id+' · 第 '+i+' 页'};
 pages.push(p);d.pages.push(p);
 let line=[],flush=()=>{
 let r=unit(line.map(x=>x.str).join(''),p.loc);
 if(r){r.items=line;r.p=p;p.lines.push(r)}line=[]};
 for(let it of (await page.getTextContent()).items){
 if(!it.str){if(it.hasEOL)flush();continue}
 let [a,b,c,e,x,y]=lib.Util.transform(v.transform,it.transform),h=Math.max(7,Math.hypot(c,e)),w=it.width*v.scale;
 it.box=Math.abs(b)>0.1||a<0?[x-h-w,y-h-w,2*(w+h),2*(w+h)]:[x-3,y-h*1.35-2,w+6,h*1.9+4];
 line.push(it);if(it.hasEOL)flush()
 }flush();if(!p.lines.length)notes.add('扫描页需手动画框，未进行 OCR')
 }
}
function margins(p){
 let h=Math.ceil(p.v.height),size=k=>$(k+'On').checked?Math.ceil(h*Number($(k+'Pct').value)/100):0;
 return [size('top'),h-size('bottom'),h]
}
function edgeLine(p,r){
 let [t,b,h]=margins(p);
 return r.items.some(({box:[x,y,w,z]})=>(t>0&&y<t)||(b<h&&y+z>b))
}
function paint(p,c){
 let ctx=c.getContext('2d');ctx.drawImage(p.base,0,0);ctx.fillStyle='#000';
 for(let r of p.lines)if(r.after!==r.raw)for(let it of r.items)ctx.fillRect(...it.box);
 hideBands(p,ctx);
 let [top,bottom,height]=margins(p);
 ctx.fillRect(0,0,c.width,top);ctx.fillRect(0,bottom,c.width,height-bottom);
 for(let box of p.manual)ctx.fillRect(...box)
}
async function render(p,c){
 let b=document.createElement('canvas');b.width=c.width=Math.ceil(p.v.width);b.height=c.height=Math.ceil(p.v.height);
 await p.page.render({canvasContext:b.getContext('2d'),viewport:p.v,annotationMode:0}).promise;
 p.base=b;paint(p,c)
}
async function display(){
 let p=pages[index];if(!p)return;
 $('pdf').hidden=false;await render(p,$('paper'));number()
}
function number(){$('number').textContent=pages[index].loc+'　已确认 '+pages.filter(p=>p.done).length+'/'+pages.length+(pages[index].done?' ✓':'');enable()}
let start,canvas=$('paper');
function point(e){let b=canvas.getBoundingClientRect();return [(e.clientX-b.left)*canvas.width/b.width,(e.clientY-b.top)*canvas.height/b.height]}
function rect(e){let [x,y]=point(e),[a,b]=start;return [Math.min(a,x),Math.min(b,y),Math.abs(x-a),Math.abs(y-b)]}
canvas.onpointerdown=e=>{if(!busy){start=point(e);canvas.setPointerCapture(e.pointerId)}};
canvas.onpointermove=e=>{if(start){paint(pages[index],canvas);canvas.getContext('2d').fillRect(...rect(e))}};
canvas.onpointerup=e=>{if(start){let r=rect(e);start=null;if(r[2]>1&&r[3]>1)pages[index].manual.push(r);repaint()}};
function repaint(){clearReader();let p=pages[index];p.done=false;$('check').checked=false;paint(p,canvas);number();show()}
$('undo').onclick=()=>{if(!busy){pages[index].manual.pop();repaint()}};
async function move(n){start=null;pages[index].base=null;let j=index+n;while(pages[j]?.drop)j+=n;if(pages[j])index=j;await display()}
$('left').onclick=run(()=>move(-1));$('right').onclick=run(()=>move(1));$('ok').onclick=run(async()=>{pages[index].jpg=un64(canvas.toDataURL("image/jpeg",.95).split(",")[1]);pages[index].done=true;number();if(index<pages.length-1)await move(1)});
function result(r){
 if(r.p&&r.p.manual.some(([a,b,w,h])=>r.items.some(({box:[x,y,u,v]})=>x<a+w&&a<x+u&&y<b+h&&b<y+v)))return '[手动遮盖整行]';
 return r.after
}


async function flat(pages){
 let chunks=[],offset=[0],size=0;
 function put(x){if(typeof x==='string')x=encode(x);chunks.push(x);size+=x.length}
 function obj(n,s,b){offset[n]=size;put(n+' 0 obj\n<<'+s+(b?' /Length '+b.length:'')+'>>\n');if(b){put('stream\n');put(b);put('\nendstream\n')}put('endobj\n')}
 put('%PDF-1.4\n');obj(1,'/Type /Catalog /Pages 2 0 R');obj(2,'/Type /Pages /Count '+pages.length+' /Kids ['+pages.map((p,i)=>3+3*i+' 0 R').join(' ')+']');
 pages.forEach((p,i)=>{
 let n=3+i*3,w=p.vp.width,h=p.vp.height;
 obj(n,'/Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /X '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R');
 obj(n+1,'/Type /XObject /Subtype /Image /Width '+Math.ceil(p.v.width)+' /Height '+Math.ceil(p.v.height)+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',p.jpg);
 obj(n+2,'',encode('q '+w+' 0 0 '+h+' 0 0 cm /X Do Q'))
 });
 let x=size;put('xref\n0 '+offset.length+'\n0000000000 65535 f \n');for(let o of offset.slice(1))put(String(o).padStart(10,'0')+' 00000 n \n');
 put('trailer\n<< /Root 1 0 R /Size '+offset.length+' >>\nstartxref\n'+x+'\n%%EOF');
 return new Uint8Array(await new Blob(chunks).arrayBuffer())
}
function show(){
 let q=$('query').value,k=$('filter').selectedIndex,re=new RegExp(risks[$('mode').selectedIndex]);
 let arr=rows.filter(r=>!r.cut&&(!q||r.raw.includes(q)||result(r).includes(q))&&(!k||(k===1?r.raw!==result(r):re.test(r.raw))));
 pos=Math.min(Math.max(pos,0),Math.max(0,Math.ceil(arr.length/60)-1));$('page').textContent=(pos+1)+' / '+Math.max(1,Math.ceil(arr.length/60));
 $('view').textContent=arr.slice(pos*60,pos*60+60).map(r=>r.loc+'\n↑ '+r.raw+(result(r)!==r.raw?'\n↓ '+result(r):'')).join('\n\n')||'无匹配文字';$('view').scrollTop=0;
 $('stats').textContent=rows.filter(r=>r.raw!==result(r)).length+' 处改动 / '+rows.length+' 个文本单元'
}
async function preview(){
 if(pending)fail("请先应用剔除范围");
 invalidate();replace=engine(parse());for(let r of rows)r.after=r.cut?"【内容已移除】":replace(r.raw);
 mergeSplits(parse());for(let p of pages){p.done=!!p.drop;p.jpg=null;p.base=null}
 index=Math.max(0,pages.findIndex(p=>!p.drop));pos=0;show();msg([...notes].slice(0,6).join(' · '));await display();ready=docs.length>0
}
async function load(files){
 reset();try{
 if(files.reduce((n,f)=>n+f.size,0)>35e6)fail('请分批导入，单批上限 35 MB');
 for(let f of files){
 let ext=f.name.split('.').pop().toLowerCase(),id='材料'+String(docs.length+1).padStart(2,'0'),d={ext,id};
 msg('正在读取 '+id);let a=new Uint8Array(await f.arrayBuffer());
 if(['docx','pptx','xlsx'].includes(ext))await office(d,a);
 else if(ext==='pdf')await pdf(d,a);
 else if(['txt','md'].includes(ext))d.lines=decode(a).split('\n').map((s,i)=>unit(s,id+' · 行 '+(i+1))||{after:s});
 else fail('不支持此格式，请另存为标准 Office 或 PDF');
 docs.push(d);$('list').textContent+=id+'　'+f.name+(d.num?'　数值 '+d.num.length+' · 公式 '+d.fx.length:'')+'\n';$('list').style.whiteSpace='pre-wrap'
 }
 $('which').replaceChildren();for(let [i,d] of docs.entries())if(d.pages||d.lines)$('which').add(new Option(d.id,i));setup();findSplits();suggest();await preview()
 }catch(e){reset();throw e}
}
$('pick').onchange=run(e=>load([...e.target.files]));$('choose').onclick=()=>{if(!busy)$('pick').click()};
window.ondragover=e=>e.preventDefault();window.ondrop=e=>{e.preventDefault();run(()=>load([...e.dataTransfer.files]))()};
$('clear').onclick=()=>location.reload();
$('demo').onclick=run(()=>load([new File(['股东：北京青岚科技有限公司（简称“青岚科技”）\n曾用名：北京青岚信息有限公司\n客户：南城远帆电子有限公司\n联系人：张明，13800000000'], '法律尽调.txt'),new File(['南城远帆电子有限公司，2025 年收入 3,500 万元\n青岚科技，净利润 620 万元'],'财务尽调.txt')]));
$('map').oninput=$('auto').onchange=invalidate;$('suggest').onclick=run(suggest);
$('read').onclick=()=>$('dict').click();$('dict').onchange=run(async e=>{let m=parse(await e.target.files[0].text());for(let a of parse().keys())candidates.add(a);for(let a of m.keys())autoKeys.delete(a);$('map').value=[...m].map(v=>v.join(' = ')).join('\n');suggest();msg('已优先使用导入字典。请核对新增代号。')});
$('write').onclick=run(()=>{parse();if(confirm('明文字典含原始身份，请仅保存在本地安全位置。'))download('仅限本地-明文字典.txt',new Blob([$('map').value]))});
$('preview').onclick=run(preview);$('check').onchange=enable;
$('query').oninput=$('filter').onchange=()=>{pos=0;if(ready)show()};$('prev').onclick=()=>{if(ready){pos--;show()}};$('next').onclick=()=>{if(ready){pos++;show()}};
$('add').onmousedown=e=>e.preventDefault();$('add').onclick=run(()=>{let a=getSelection().toString().trim();if(!a||/[\n=]/.test(a))fail('请先选中一段单行文字');candidates.add(a);suggest();$('map').scrollTop=$('map').scrollHeight;$('map').focus()});
$('save').onclick=run(async()=>{
 if(!ready||!$('check').checked||pages.some(p=>!p.done))return;
 let items=[];
 for(let d of docs){
 let name=d.id+'-复核副本.';
 if(d.parts)items.push([name+d.ext,await exportOffice(d)]);
 else if(d.pages){
 items.push([name+'pdf',await flat(d.pages.filter(p=>!p.drop))]);
 items.push([name+'txt',d.pages.filter(p=>!p.drop).every(p=>p.lines.length)?cloud(d):'存在无文本页，仅提供图像 PDF'])
 }else items.push([name+'txt',d.lines.map(result).join('\n')])
 }
 if(!ready||!$('check').checked)fail('设置已变化，请重新检查');
 download('DiligenceMask-review.zip',zip(items));$('status').textContent='已生成 '+items.length+' 份副本。请解压复查。'
})

$('self').onclick=run(async()=>{
 if(docs.length||$('map').value)fail('请在空白页面运行自检，避免丢失当前工作');
 try{
 $("auto").checked=true;
 let fixtures=JSON.parse($('fixtures').textContent);
 await load(Object.entries(fixtures).map(([name,s])=>new File([un64(s)],name)));
 $('map').value='南城远帆电子有限公司 = 客户A\n远帆 = 客户A\n李明 = 人员A';
 await preview();
 let count=0;
 for(let d of docs)if(d.parts){
 let data=await exportOffice(d),x=await unpack(data),s=[...x].filter(([k])=>k.endsWith('.xml')).map(([k,b])=>decode(b)).join('');
 if(s.includes('远帆')||!s.includes('客户A')||s.includes('13800000000')||s.includes('李明'))fail(d.ext+' 替换失败');
 if(d.ext==="xlsx"&&(!s.includes('3500')||!s.includes('B2-C2')))fail('数值或公式校验失败');
 count++
 }
 let p=pages[0],s=p.lines.map(result).join('');
 if(count!==3||!s.includes('客户A')||!s.includes('3500')||canvas.getContext('2d').getImageData(120,92,1,1).data[0]>20)fail('PDF 字体或遮盖未通过');
 p.jpg=un64(canvas.toDataURL('image/jpeg',.95).split(',')[1]);
 let doc=await lib.getDocument({data:await flat([p]),isEvalSupported:false}).promise;
 if((await(await doc.getPage(1)).getTextContent()).items.length)fail('PDF 仍有文字层');
 reset();msg('本机自检通过 · 4 份虚构文件。已检查 Office 替换、财报数值与公式、PDF 中文读取、遮盖和文字层。仍需复核真实副本。')
 }catch(e){reset();fail('本机自检未通过，请勿用于真实资料。'+e.message)}
});

;
let reports=[],pending=false,autoKeys=new Set();
function clearCuts(){
 $('edges').hidden=true;for(let side of ['top','bottom']){$(side+'On').checked=false;$(side+'Pct').value=side==='top'?7:8;$(side+'Out').textContent=$(side+'Pct').value+'%'}$('edgeNote').textContent='';
 reports=[];pending=false;autoKeys.clear();$('cuts').hidden=true;$('fileNo').replaceChildren();$('lines').textContent='';$('textOnly').hidden=true
}
function setup(){
 reports=docs.filter(d=>d.pages);
 if(!reports.length)return;
 $('edges').hidden=false;$('cuts').hidden=false;$('textOnly').hidden=false;
 for(let d of reports){
  d.span='';d.seq=[];d.heads=[];d.toc=[];
  $('fileNo').add(new Option(d.id+' · '+d.pages.length+' 页',reports.indexOf(d)));
  for(let [i,p] of d.pages.entries()){
   p.no=i+1;p.doc=d;
   p.toc=p.lines.slice(0,6).some(r=>/^(目录|目次|CONTENTS)$/i.test(r.raw.replace(/\s/g,'')))||p.lines.filter(r=>/[.…·]{2,}\s*\d+\s*$/.test(r.raw)).length>=2;
   if(p.toc)d.toc.push(p.no);
   for(let [j,r] of p.lines.entries()){
    r.no=j+1;r.idx=d.seq.length;d.seq.push(r);r.key=p.no+':'+r.no;
    if(p.toc)continue;
    let t=r.raw.replace(/\s/g,''),level=0;
    if(!t||t.length>45||/[。；，！？]|[.…·]{2,}\d+$/.test(t))continue;
    let m=t.match(/^(\d+(?:[.．]\d+)*)(?:[、.．)]|(?=[\u4e00-\u9fff]))/);
    let focus=/历史沿革|设立及演变|股本演变|历次增资|工商变更记录|设立及变更|历次股权转让/.test(t);
    if(/^第[一二三四五六七八九十百零〇\d]+[章篇部分]/.test(t))level=1;
    else if(/^第[一二三四五六七八九十百零〇\d]+节/.test(t))level=2;
    else if(/^[一二三四五六七八九十百]+[、.．]/.test(t))level=3;
    else if(/^[（(][一二三四五六七八九十百]+[）)]/.test(t))level=4;
    else if(m&&+m[1].split(/[.．]/)[0]<150)level=4+m[1].split(/[.．]/).length;
    else if(/^[（(]\d+[）)]/.test(t))level=9;
    else if(t.length<=20&&(focus||/^(股权结构|当前股权结构|重大合同|知识产权|关联交易|财务报表|主营业务|诉讼与仲裁|公司治理|基本情况|风险提示|结论|附件|对外担保)$/.test(t)))level=1;
    if(level)d.heads.push({r,level,focus,checked:false})
   }
  }
  for(let [i,h] of d.heads.entries()){
   let next=d.heads.slice(i+1).find(x=>x.level<=h.level);
   h.end=next?next.r.idx-1:d.seq.length-1;h.tail=!next;
  }
 }
 reportView()
}
const current=()=>reports[+$('fileNo').value];
function inspect(){
 let p=current().pages[+$('jump').value-1];
 $('lines').textContent=p?p.lines.map(r=>(r.cut?'移除　':'保留　')+r.key+'　'+r.raw).join('\n')||'无文字层，请核对页面':'页码超出范围'
}
function reportView(){
 let d=current();$('heads').replaceChildren();$('spans').value=d.span;$('jump').value=1;
 for(let h of d.heads){
 let l=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.checked=h.checked;
 c.onchange=()=>{h.checked=c.checked;dirty()};
 l.append(c,document.createTextNode(' '+h.r.key+' → '+d.seq[h.end].key+'　'+h.r.raw+(h.tail?'　⚠ 到文末':'')+(h.focus?'　· 建议复核':'')));
 if(h.focus)l.style.background='#fff3d3';$('heads').append(l)
 }
 if(!d.heads.length)$('heads').textContent='未找到可靠标题，请手动指定范围';
 calculate()
}
function ranges(d){
 let blocks=d.heads.filter(h=>h.checked).map(h=>[h.r.idx,h.end]);
 for(let s of d.span.replace(/：/g,':').split(/[,，、;；]/).map(x=>x.trim()).filter(Boolean)){
 let m=s.match(/^(\d+)(?::(\d+))?(?:\s*[-–—至]\s*(\d+)(?::(\d+))?)?$/);
 if(!m)fail('范围格式有误：'+s);
 let p=d.pages[+m[1]-1],q=d.pages[+(m[3]||m[1])-1],last=m[3]?m[4]:m[2];
 if(!p||!q||p.no>q.no||m[2]&&!p.lines[+m[2]-1]||last&&!q.lines[+last-1])fail('页码或行号超出范围：'+s);
 let a=m[2]?p.lines[+m[2]-1].idx:p.lines[0]?.idx,b=last?q.lines[+last-1].idx:q.lines.at(-1)?.idx;
 if(a>b)fail('范围倒置：'+s);
 for(let page of d.pages.slice(p.no-1,q.no)){
 if(page===p&&m[2]||page===q&&last)continue;page.drop=true
 }
 if(a!=null&&b!=null)blocks.push([a,b])
 }
 for(let [a,b] of blocks){
 for(let i=a;i<=b;i++)d.seq[i].cut=true;
 for(let p of d.pages)if(p.no>d.seq[a].p.no&&p.no<d.seq[b].p.no)p.drop=true
 }
}
function calculate(){
 let tips=[],removed=0,whole=0;
 try{
 for(let d of reports){
 for(let p of d.pages){p.drop=false;for(let r of p.lines){r.cut=false;r.edge=edgeLine(p,r)}}
 ranges(d);
 if(d.toc.length)tips.push(d.id+' 目录候选页 '+d.toc.join('、')+'，请检查是否需要单独删除。');
 for(let p of d.pages){
 for(let r of p.lines){r.section=!!(p.drop||r.cut);r.cut=r.section||r.edge}
 if(p.lines.length&&p.lines.every(r=>r.section))p.drop=true;
 if(p.drop)whole++;
 for(let r of p.lines)if(r.cut){
 removed++;let hits=r.raw.match(/对赌|回购|代持|出资瑕疵|抽逃|虚假出资|优先清算|反稀释|质押|冻结|特殊权利|业绩承诺|补偿义务|争议|未实缴/g);
 if(hits)tips.push(d.id+' '+r.key+' 即将移除 · '+[...new Set(hits)].join('、')+'　'+r.raw.slice(0,90))
 }
 }
 if(d.pages.every(p=>p.drop))fail(d.id+' 全部页面被选中，请至少保留一页')
 }
 $('edgeNote').textContent='边缘命中 '+rows.filter(r=>r.edge&&!r.section).length+' 行';
 $('summary').textContent=whole+' 整页 · 共 '+removed+' 行';
 $('risk').textContent=tips.join('\n')||(removed?'已选范围未命中风险词，仍请核对首尾。':'');
 inspect();return true
 }catch(e){$('risk').textContent=e.message;$('summary').textContent='范围无效';return false}
}
function dirty(){pending=true;invalidate();calculate();msg('范围已变更，请点击「应用范围并更新字典」。')}
$('fileNo').onchange=reportView;$('inspect').onclick=inspect;
$('spans').oninput=()=>{current().span=$('spans').value;dirty()};
$('history').onclick=()=>{for(let h of current().heads)if(h.focus&&!h.tail)h.checked=true;reportView();dirty();msg('请核对勾选范围。延伸到文末的候选需手动勾选。')};
$('none').onclick=()=>{for(let h of current().heads)h.checked=false;current().span='';reportView();dirty()};
async function applyAll(){
 if(!calculate())fail('请修正范围');
 let m=parse();candidates.clear();
 for(let r of rows)if(!r.cut)for(let a of r.found||[])candidates.add(a);
 for(let a of autoKeys)if(!candidates.has(a)&&!rows.some(r=>!r.cut&&r.raw.includes(a)))m.delete(a);
 $('map').value=[...m].map(([a,b])=>a+' = '+b).join('\n');
 pending=false;suggest();await preview()
}
$('apply').onclick=run(applyAll);
$('edgeApply').onclick=run(async()=>{await applyAll();$('pdf').scrollIntoView({block:'start'})});
for(let k of ['top','bottom']){
 let change=()=>{$(k+'Out').textContent=$(k+'Pct').value+'%';dirty();msg('遮挡范围已变更。可直接预览阅读版，或点击「应用并查看原版式」。')};
 $(k+'On').onchange=change;
 $(k+'Pct').oninput=()=>{$(k+'On').checked=true;change()}
};
function hideBands(p,ctx){
 let lines=p.lines,top=r=>Math.min(...r.items.map(it=>it.box[1])),bottom=r=>Math.max(...r.items.map(it=>it.box[1]+it.box[3]));
 for(let i=0;i<lines.length;i++)if(lines[i].section){
 let start=i;while(lines[i+1]?.section)i++;
 let part=lines.slice(start,i+1);
 let y=start?Math.min(...part.map(top)):0,end=lines[i+1]?Math.max(...part.map(bottom),top(lines[i+1])-1):ctx.canvas.height;
 if(start&&lines[start-1].p===p)y=Math.min(y,bottom(lines[start-1])+1);
 ctx.fillRect(0,Math.floor(y),ctx.canvas.width,Math.ceil(end-y)+1)
 }
}
function cloud(d){
 let data=[],gap=false;
 for(let p of d.pages){
 if(p.drop){gap=true;continue}
 if(!p.lines.length)fail('保留页没有文本层，请剔除无文字页或改用图像副本');
 data.push('【原 PDF 第 '+p.no+' 页】');
 for(let r of p.lines){
 if(r.cut){if(r.section)gap=true;continue}
 if(gap)data.push('【内容已移除】');gap=false;
 let s=result(r);if(replace(s)!==s)fail('文字稿中仍有字典命中，请核对 '+r.key);
 data.push(s)
 }
 }
 if(gap)data.push('【内容已移除】');
 return data.join('\n')
}
$('textOnly').onclick=run(()=>{
 if(!ready||pending||!$('check').checked)fail('请应用范围并复核后再导出');
 let out=reports.map(d=>[d.id+'-分析稿.txt',cloud(d)]);
 if(out.length===1)download('分析稿.txt',new Blob([out[0][1]],{type:'text/plain;charset=utf-8'}));else download('分析稿.zip',zip(out))
})
;
const tailOnly=/^(?:资|权投资|股权投资|投资|创业投资|私募股权投资|私募投资|产业投资|产业发展|创业|私募|发展|证券投资|管理|投资管理|产业)?(?:基金)?(?:管理)?合伙企业(?:[（(]有限合伙[）)])?$/;
const generic=/^(?:姓名|名称|简称|职务|职位|含义|定义|释义|人员|股东|序号|持股比例|发行人|本公司|公司|集团|本基金|基金|企业|合伙企业|本所|下文|如下|标的公司|该公司|客户|供应商|实际控制人|董事长|总经理|法定代表人|董事|监事|身份证号码|身份证号|联系电话|国籍|性别|出资额|年龄|住所|地址|单位|合计|不适用)$|具有以下|所规定的|下列含义|以下含义|如无特别|另有说明|所指的/;
function identify(raw,found){
 const s=raw.replace(/[\s\u200b\ufeff]/g,'');
 for(let m of s.matchAll(/[\u3400-\u9fffA-Za-z0-9（）()·]{2,70}?(?:股份有限公司|有限责任公司|有限公司|合伙企业(?:[（(]有限合伙[）)])?|律师事务所|会计师事务所|有限合伙基金)/g)){
 let a=m[0].split(/更名为|变更为|原名为|曾用名为|设立了|收购了|控股股东为|供应商为|客户为|投资于|持有|转让给|以及|^与|^向|^由|^系|^为|^自|^于/).pop().replace(/^(?:股东名称|公司名称|企业名称|客户名称|供应商名称|曾用名|全称|名称|股东|客户|供应商|指)(?=.{6})/,'').replace(/^\d{1,3}(?=[\u3400-\u9fff])/,'');
 if(!a||tailOnly.test(a)||generic.test(a)||/^(?:资基金|权投资基金|资管理|投资基金合伙|股权投资基金合伙)/.test(a))continue;
 let stem=a.replace(/(?:股份有限公司|有限责任公司|有限公司|合伙企业(?:[（(]有限合伙[）)])?|律师事务所|会计师事务所|有限合伙基金)$/,'');
 if(stem.length>=2&&!generic.test(stem))found(a)
 }
 for(let m of raw.matchAll(/(?:简称|下称|曾用名)\s*(?:为|[:：])?\s*[“「"《]([^”」"》\n]{2,26})[”」"》]|(?:简称|下称|曾用名|客户名称|供应商名称)\s*[:：]\s*([\u3400-\u9fffA-Za-z0-9]{2,32})(?=$|[\s，。；、])|(?:法定代表人|实际控制人|联系人|签字人|姓名)\s*(?:为|[:：])\s*([\u3400-\u9fff]{2,4})(?=$|[\s，。；、])/g)){
 let a=(m[1]||m[2]||m[3]).trim();if(!generic.test(a)&&!tailOnly.test(a)&&!/[具有为的]以下|规定|含义|职务|释义|[，。；：]/.test(a))found(a)
 }
}
function findSplits(){
 for(let d of reports){
 for(let [i,r] of d.seq.entries()){
 let s=r.raw.replace(/\s/g,'');if(!tailOnly.test(s)&&!/^.{0,6}(?:股份有限公司|有限责任公司|有限公司|合伙企业[（(]有限合伙[）)])/.test(s))continue;
 let last=d.seq[i-1];if(!last||last.p!==r.p)continue;
 let prefix=last.raw.trim().split(/[，。；：:、\s]/).pop();
 if(!prefix||!/^([\u3400-\u9fffA-Za-z0-9（）()·]{3,38})$/.test(prefix)||generic.test(prefix)||/公司$|企业$|合伙[）)]$/.test(prefix))continue;
 if(!/股$|股权$|投$|基金$|有限$|股份$|私募$|创业$|投资$|管理$|资本$|产业$/.test(prefix))continue;
 identify(prefix+s,a=>{if(a.startsWith(prefix)&&a.length>prefix.length){
 r.pair={a,last,prefix,end:a.slice(prefix.length)};r.found.push(a);candidates.add(a);
 if(tailOnly.test(s))return;
 if(r.found.includes(s)){r.found=r.found.filter(v=>v!==s);if(!rows.some(x=>x.found.includes(s)))candidates.delete(s)}
 }})
 }
 }
}
function mergeSplits(m){
 for(let r of rows){
 let pair=r.pair;if(!pair||r.cut||pair.last.cut||!m.has(pair.a))continue;
 let {last,a,prefix,end}=pair;
 last.after=replace(last.raw.trimEnd().slice(0,-prefix.length))+m.get(a);
 let n=0,i=0;while(i<r.raw.length&&n<end.length){if(!/\s/.test(r.raw[i]))n++;i++}
 r.after=replace(r.raw.slice(i))||'【接上行】'
 }
}
function readerText(d){
 let t=d.pages?cloud(d):d.lines.map(result).join('\n');
 if(d.pages&&!d.seq.some(r=>!r.cut))fail('遮挡后没有正文，请缩小范围');if(!t.trim()||replace(t)!==t)fail('稿件仍有字典匹配或正文为空，请核查后再导出');
 return t
}
function drawBook(t){
 let c=document.createElement('canvas');c.width=1240;c.height=1754;
 let g=c.getContext('2d'),out=[],y,body='28px "Microsoft YaHei", sans-serif';
 function begin(){
 g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.fillStyle='#0a7667';g.fillRect(92,67,10,38);g.font='bold 30px "Microsoft YaHei"';g.fillText('尽调报告   /   脱敏阅读稿',122,97);
 g.fillStyle='#637780';g.font='22px sans-serif';g.fillText('文字重排版    ·    表格及金额请核对原报告',92,1684);g.fillText(String(out.length+1).padStart(2,'0'),1080,1684);
 g.fillStyle='#dbe5e7';g.fillRect(92,1637,1056,2);y=172
 }
 function end(){out.push({v:c,vp:{width:595,height:842},jpg:un64(c.toDataURL('image/jpeg',.92).split(',')[1])})}
 begin();
 for(let line of t.split(/\r?\n/)){
 if(!line.trim()){y+=14;continue}
 let marker=line.startsWith('【'),title=line.length<45&&/^(第.{1,7}[章节]|[一二三四五六七八九十]+、)/.test(line);
 let font=marker?'23px sans-serif':title?'bold 32px "Microsoft YaHei"':body;
 if(marker||title)y+=14;
 g.font=font;
 let buf='',width=0;
 function print(){if(y>1595){end();begin()}g.font=font;g.fillStyle=marker?'#507979':title?'#00685f':'#1d3340';g.fillText(buf,92,y,1056);y+=marker?42:48;buf='';width=0}
 for(let ch of line){let w=g.measureText(ch).width;if(width+w>1056)print();buf+=ch;width+=w}
 if(buf)print()
 }
 end();return out
}
function clearReader(){$('proof').hidden=true;$('proofText').textContent='';$('approve').checked=false;$('publish').disabled=true}
$('quick').onclick=run(async()=>{
 if(pending)await applyAll();
 if(!docs.length)fail('请先导入一份文本型 PDF');
 if(!ready){await preview();ready=true}
 let d=docs[+$('which').value];if(!d||(!d.pages&&!d.lines))fail('阅读版支持文本 PDF、TXT 和 Markdown，请选择对应文件');
 let t=readerText(d);clearReader();$('proofText').textContent=t;
 let alerts=t.split('\n').filter(s=>/合伙企业|有限公司|有限责任公司|事务所|[0-9]{11,}|@|签字|地址|法定代表人|联系人|身份证|公司名称/.test(s));
 $('flags').textContent=alerts.length?'请核对 '+alerts.length+' 行疑似残留（显示前 20 行），尤其留意断行前后的文字。\n'+alerts.slice(0,20).join('\n'):'规则未发现常见残留，仍需检查简称、人名、隐形文字和财务数字。';
 $('proof').hidden=false;$('proof').scrollIntoView({block:'start'})
});
$('which').onchange=clearReader;
$('approve').onchange=()=>{$('publish').disabled=!$('approve').checked};
$('publish').onclick=run(async()=>{
 let t=$('proofText').textContent;
 if(!ready||pending||!$('approve').checked||!t||t!==readerText(docs[+$('which').value]))fail('内容有变化，请重新预览');
 msg('正在本机排版…');await new Promise(r=>setTimeout(r,30));
 let bytes=await flat(drawBook(t));
 if(!ready||pending||!$('approve').checked||t!==$('proofText').textContent)fail('内容有变化，请重新预览');
 download('尽调报告-脱敏阅读稿.pdf',new Blob([bytes],{type:'application/pdf'}));msg('已生成独立 PDF。请打开检查后再分享。')
})