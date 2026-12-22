import base64,pathlib,os
P=pathlib.Path
pdf=P(os.environ['NODE_PATH'])/'pdfjs-dist'
s=P('src/page.html').read_text()
import json
assets={};licenses=b''
for folder in ['cmaps','standard_fonts']:
 for f in sorted((pdf/folder).iterdir()):
  if f.name.startswith('LICENSE'):licenses+=b'\n'+f.read_bytes()
  else:assets[f.name]=base64.b64encode(f.read_bytes()).decode()
s+='<script id="assets" type="application/json">'+json.dumps(assets)+'</script>'
s+='<script id="fixtures" type="application/json">'+json.dumps({f.name:base64.b64encode(f.read_bytes()).decode() for f in [P("samples")/n for n in ["法律.docx","财报.xlsx","业务.pptx","财务.pdf"]]})+'</script>'
for key,b in [('licenses',P('LICENSE').read_bytes()+b'\nMozilla PDF.js 5.6.205\n'+(pdf/'LICENSE').read_bytes()+licenses),('core',(pdf/'build/pdf.min.mjs').read_bytes()),('worker',(pdf/'build/pdf.worker.min.mjs').read_bytes())]:
 s+=f'<script type="application/octet-stream" id="{key}">'+base64.b64encode(b).decode()+'</script>'
P('DiligenceMask-0.4.html').write_text(s+'<script>'+P('src/app.js').read_text()+'</script></html>')