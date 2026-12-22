const {chromium}=require('playwright'),fs=require('fs'),{PDFDocument,rgb}=require('pdf-lib');
(async()=>{
let b=await chromium.launch({channel:'chrome',headless:true}),p=await b.newPage({offline:true});try{
p.on('pageerror',e=>console.log('error',e.message));p.on('request',r=>{if(r.url().startsWith('http'))throw Error('network')});
await p.goto(require('url').pathToFileURL(require('path').resolve('DiligenceMask-0.4.html')).href);
p.setDefaultTimeout(7000);
let wait=async()=>{await p.waitForFunction(()=>!busy);console.log(await p.innerText('#msg'))};
await p.click('#self');await wait();if(!(await p.innerText('#msg')).includes('自检通过'))throw Error('self');
let pdf=await PDFDocument.create(),font=await pdf.embedFont('Helvetica');
let {PDFName,PDFHexString,drawText,degrees}=require('pdf-lib'),ctx=pdf.context,sub=ctx.register(ctx.obj({Type:'Font',Subtype:'CIDFontType0',BaseFont:'STSong-Light',FontDescriptor:ctx.register(ctx.obj({Type:'FontDescriptor',FontName:'STSong-Light',Flags:4,FontBBox:[0,-200,1000,900],ItalicAngle:0,Ascent:880,Descent:-120,CapHeight:700,StemV:80})),CIDSystemInfo:{Registry:require('pdf-lib').PDFString.of('Adobe'),Ordering:require('pdf-lib').PDFString.of('GB1'),Supplement:4}})),cn=ctx.register(ctx.obj({Type:'Font',Subtype:'Type0',BaseFont:'STSong-Light',Encoding:'Identity-H',DescendantFonts:[sub],ToUnicode:ctx.register(ctx.flateStream('/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfrange <0000> <FFFF> <0000> endbfrange endcmap end end'))}));
for(let lines of [['CONTENTS','Chapter 1 ..... 2','Chapter 2 ..... 4'],['Public 3500','一、历史沿革','SecretAlpha'],['回购约定'],['SecretGamma','二、财务','Profit 520','南城远帆股权投','资基金合伙企业（有限合伙）']]){
 let pg=pdf.addPage([500,700]);let key=pg.node.newFontDictionary('F',cn);lines.forEach((text,i)=>{if(/[^\x00-\x7f]/.test(text))pg.pushOperators(...drawText(PDFHexString.of(Buffer.from(text,'utf16le').swap16().toString('hex')),{x:30,y:640-i*60,font:key,size:18,color:rgb(0,0,0),rotate:degrees(0),xSkew:degrees(0),ySkew:degrees(0)}));else pg.drawText(text,{x:30,y:640-i*60,font,size:18})})
}
await p.setInputFiles('#pick',{name:'case.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.save())});await wait();console.log(await p.innerText('#heads'));
await p.click('#history');console.log(await p.innerText('#risk'));await p.click('#apply');await wait();
if(!await p.evaluate(()=>reports[0].pages[2].drop&&cloud(reports[0]).includes('CONTENTS')&&!cloud(reports[0]).includes('Secret')&&$('risk').textContent.includes('回购')))throw Error('range');
await p.fill('#spans','1，2:2-4:1');await p.click('#apply');await wait();await p.check('#check');
let get=async id=>{let [dl]=await Promise.all([p.waitForEvent('download'),p.click(id)]);return fs.readFileSync(await dl.path())};
let txt=(await get('#textOnly')).toString();console.log(txt);if(/Secret|CONTENTS/.test(txt)||!txt.includes('520')||!txt.includes('3500'))throw Error('text');
for(let i=0;i<2;i++){await p.click('#ok');await wait()}
let z=await require('jszip').loadAsync(await get('#save'));let v=await Object.values(z.files).find(f=>f.name.endsWith('pdf')).async('nodebuffer');
if((await PDFDocument.load(v)).getPageCount()!==2)throw Error('pages');await p.click('#quick');await wait();let proof=await p.innerText('#proofText');console.log(proof);
if(!proof.includes('主体')||/Secret|远帆|合伙企业/.test(proof))throw Error('split');
await p.check('#approve');let book=await get('#publish'),doc=await PDFDocument.load(book);
if(doc.getPageCount()!==1)throw Error('book');
let visible=await p.evaluate(async arr=>{let f=await lib.getDocument({data:new Uint8Array(arr)}).promise;return (await(await f.getPage(1)).getTextContent()).items.length},Array.from(book));if(visible)throw Error('layer');
await p.setInputFiles('#pick',{name:'example.txt',mimeType:'text/plain',buffer:Buffer.from('资基金合伙企业（有限合伙）\n权投资基金合伙企业（有限合伙）\n简称具有以下所规定的含义\n简称：含义\n姓名 职务\n姓名：职务\n股东：南城远帆股权投资基金合伙企业（有限合伙）\n联系人：张明')});await wait();
let keys=await p.evaluate(()=>[...parse().keys()]);console.log(keys);if(keys.length!==2||!keys.includes('张明')||!keys.includes('南城远帆股权投资基金合伙企业（有限合伙）'))throw Error('false positives');
let pdf2=await PDFDocument.create(),pg=pdf2.addPage([500,700]);
for(let [text,y] of [['TopPrivate',675],['Revenue 3500',400],['BottomPrivate',18]])pg.drawText(text,{x:50,y,size:12});
await p.setInputFiles('#pick',{name:'edges.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf2.save())});await wait();
for(let [top,bottom] of [[false,false],[true,false],[false,true],[true,true]]){
 await p.setChecked('#topOn',top);await p.setChecked('#bottomOn',bottom);await p.click('#quick');await wait();
 let s=await p.innerText('#proofText');
 if(!s.includes('3500')||s.includes('TopPrivate')===top||s.includes('BottomPrivate')===bottom)throw Error('edge text');
 let marks=await p.evaluate(()=>[10,1390].map(y=>canvas.getContext('2d').getImageData(5,y,1,1).data[0]<20));
 if(marks[0]!==top||marks[1]!==bottom)throw Error('edge pixels')
}
await p.check('#check');let str=(await get('#textOnly')).toString();if(str.includes('Private')||!str.includes('3500'))throw Error('text only');
await p.check('#approve');if(!(await PDFDocument.load(await get('#publish'))).getPageCount())throw Error('pdf');
await p.click('#ok');await wait();let pack=await require('jszip').loadAsync(await get('#save')),f=await Object.values(pack.files).find(x=>x.name.endsWith('pdf')).async('nodebuffer');
if(!await p.evaluate(async arr=>{let pdf=await lib.getDocument({data:new Uint8Array(arr)}).promise,q=await pdf.getPage(1),c=document.createElement('canvas');c.width=500;c.height=700;let ctx=c.getContext('2d');await q.render({canvasContext:ctx,viewport:q.getViewport({scale:1})}).promise;return [8,690].every(y=>ctx.getImageData(8,y,1,1).data[0]<20)&&ctx.getImageData(8,350,1,1).data[0]>230},Array.from(f)))throw Error('export pixels');
console.log('PASS edges + exports');
}finally{await b.close()}
})().catch(e=>{console.log(e.message.slice(0,450));process.exitCode=1})