const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const root=process.argv[2],types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.txt':'text/plain'};
let so=1;const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));
if(q.url==='/host'){r.setHeader('content-type','text/html');return r.end(`<body style="margin:0"><iframe src="/a/b/index.html" sandbox="allow-scripts ${so?'allow-same-origin':''}" style="width:1240px;height:860px;border:0"></iframe>`)}
fs.readFile(f,(e,d)=>{if(e){r.statusCode=404;console.log('404',q.url);return r.end()}r.setHeader('access-control-allow-origin','*');r.setHeader('content-type',types[path.extname(f)]||'x');r.end(d)})}).listen(0,async()=>{
const b=await chromium.launch();
for(so of [1,0]){const p=await b.newPage({viewport:{width:1240,height:860}});
p.on('console',m=>m.type()==='error'&&console.log('console',m.text()));p.on('pageerror',e=>console.log('pageerror',e.message));p.on('worker',w=>console.log('worker',w.url()));
const f=()=>p.frames().at(-1);
for(const g of ['Hearts']){
await p.goto(`http://localhost:${s.address().port}/host`);await p.waitForTimeout(700);
await f().locator('.tiles').getByRole('link',{name:new RegExp('^'+g)}).click();await p.waitForTimeout(1500);
if(g==='Checkers'){await f().getByRole('gridcell',{name:/^c3/}).click();await f().getByRole('gridcell',{name:/^d4/}).click();await p.waitForTimeout(5000);
console.log(so,g,await f().getByRole('gridcell',{name:/^d4/}).getAttribute('aria-label'),'|',(await f().locator('.players').innerText()).replace(/\n/g,' '))}
else{const h=f().getByRole('group',{name:/Your hand/}).getByRole('button');for(const i of [0,1,2])await h.nth(i).click();await f().getByRole('button',{name:'Pass 3 cards'}).click();await p.waitForTimeout(7000);
console.log(so,g,(await f().locator('.hearts').first().innerText()).replace(/\n+/g,' ').slice(0,330))}}
await p.close()}
await b.close();s.close()});
