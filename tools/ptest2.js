const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const root=process.argv[2],types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.txt':'text/plain'};
let so=1;const s=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));
if(q.url==='/host'){r.setHeader('content-type','text/html');return r.end(`<body style="margin:0"><iframe src="/a/b/index.html" sandbox="allow-scripts ${so?'allow-same-origin':''}" style="width:1240px;height:860px;border:0"></iframe>`)}
fs.readFile(f,(e,d)=>{if(e){r.statusCode=404;console.log('404',q.url);return r.end()}r.setHeader('access-control-allow-origin','*');r.setHeader('content-type',types[path.extname(f)]||'x');r.end(d)})}).listen(0,async()=>{
const b=await chromium.launch();
for(so of [1,0]){const p=await b.newPage({viewport:{width:1240,height:860}});
p.on('console',m=>m.type()==='error'&&console.log('console',m.text()));p.on('pageerror',e=>console.log('pageerror',e.message));p.on('worker',w=>console.log('worker',w.url()));
const f=()=>p.frames().at(-1);
for(const g of ['Solitaire','FreeCell','Crazy Eights','Hearts','Checkers','Minesweeper','Sudoku','Hangman','Treasure Word']){
await p.goto(`http://localhost:${s.address().port}/host`);await p.waitForTimeout(700);
await f().locator('.tiles').getByRole('link',{name:new RegExp('^'+g)}).click();await p.waitForTimeout(1500);
let note='';
if(g==='Treasure Word'){for(const c of 'planet')await p.keyboard.press(c);await f().getByRole('button',{name:'Dig',exact:true}).click();await p.waitForTimeout(900);note=await f().getByText(/digs left/).first().innerText()}
if(g==='Hangman'){await p.keyboard.press('e');await p.waitForTimeout(300);note=await f().getByText(/miss/).first().innerText()}
if(g==='Crazy Eights'){for(let i=0;i<6;i++){const c=f().locator('button.card');if(await c.count()){await c.first().click();await p.waitForTimeout(1800)}}note=(await f().getByRole('status').first().innerText())}
console.log(so,g,f().url().split('/').pop(),'|',note);
await p.screenshot({path:`${root}/${so}-${g.replace(' ','')}.png`});}
await p.close()}
await b.close();s.close()});
