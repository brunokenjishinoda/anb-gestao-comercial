'use strict';
const BITOLAS=[4.2,5,6.3,8,10,12.5,16,20,25];
const baseProducts={"ARAME RECOZIDO":5,"FERRO CA-60 5.0":30,"FERRO CA-60 4.2":20,"FERRO CA-50 6.3":40,"FERRO CA-50 8.0":60,"FERRO CA-50 10.0":90,"FERRO CA-50 12.5":120,"FERRO CA-50 16.0":200,"FERRO CA-50 20.0":300,"FERRO CA-50 25.0":450,"TRELIA 8X12":35,"TRELIA 12X12":50,"MALHA 20X20 LEVE":70,"MALHA 15X15 MEDIA":100,"MALHA 15X15 REFORCADA":140,"MALHA 10X10 PESADA":200};
const money=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const fmt=(n,d=2)=>Number(n).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const norm=s=>s.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();
const normCut=s=>norm(s).replace(/(\d+)\s*,\s*(\d+)(?=\s+(?:4[.,]2|5[.,]0|6[.,]3|8[.,]0|10[.,]0)\s)/g,'$1X$2').replace(/,/g,'.');
const porKg=b=>b===4.2||b===5, kgm=b=>b*b/162;
const bit=v=>({'1/4':6.3,'5/16':8,'3/8':10,'1/2':12.5,'5/8':16,'3/4':20,'1':25}[v]??Number(v));
const positive=n=>Number.isFinite(n)&&n>0;
const safeQty=n=>Number.isSafeInteger(n)&&n>0&&n<=100000;
const fail=s=>{throw Error(s)};
function calcGeneral(text,settings){
 const items=[],missing=[],comp={penante27:0,penante30:0,congos27:0,congos30:0,amapa:0},complete={penante:true,congos:true,amapa:true};
 const names=Object.keys(settings.products).sort((a,b)=>b.length-a.length);
 for(const raw of text.split(/\n+/).filter(s=>s.trim())){
  const l=norm(raw).replace(/(?<=\d),(?=\d)/g,'.');
  if(/^(?:ORCAMENTO(?: - ACO NORTE BRASIL)?|CLIENTE:.*|DATA:.*|ITENS:|TOTAL(?: GERAL)?:.*|OBRIGADO PELA PREFERENCIA\.?)$/.test(l))continue;
  let found=false;
  for(const p of names){
   const escaped=norm(p).replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/X/g,' ?X ?');
   const m=l.match(new RegExp('(?:^|\\s)(\\d+)\\s*(?:X\\s+)?'+escaped+'(?=$|[^0-9A-Z.])'));
   if(!m)continue;
   const q=Number(m[1]),v=Number(settings.products[p]);if(!safeQty(q))fail('Quantidade inválida: '+raw);
   if(!positive(v))missing.push(p);
   items.push({line:raw,description:p,q,cost:q*v,unit:v});
   const c=settings.competitors[p]||{};
   for(const k of ['penante','congos','amapa'])if(!positive(Number(c[k])))complete[k]=false;
   comp.penante27+=q*(Number(c.penante)||0)*.73;comp.penante30+=q*(Number(c.penante)||0)*.70;
   comp.congos27+=q*(Number(c.congos)||0)*.73;comp.congos30+=q*(Number(c.congos)||0)*.70;comp.amapa+=q*(Number(c.amapa)||0);
   found=true;break;
  }
  if(!found) fail('Linha não reconhecida: '+raw);
 }
 if(!items.length)fail('Cole pelo menos um produto.');
 if(missing.length)fail('Cadastre o custo de: '+[...new Set(missing)].join(', '));
 return {items,cost:items.reduce((s,i)=>s+i.cost,0),comp,complete};
}
function calcCut(text,s){
 const pieces=[],lines=[],columns=[];
 function add(line,type,b,len,q,desc,obs='',fab=0){
  if(!BITOLAS.includes(b)||!positive(len)||!safeQty(q)||len>12&&!porKg(b))fail('Medida, bitola ou quantidade inválida: '+line.label);
  const p={line:line.id,type,b,len,q,desc,obs,fab};pieces.push(p);return p;
 }
 for(const raw of text.split(/\n+/).filter(x=>x.trim())){
  const l=normCut(raw);const line={id:lines.length,label:l};lines.push(line);
  let m=l.match(/^(\d+)\s+COLUNAS?\s+(.+?)\s+(\d+(?:\.\d+)?)\s*X\s*(\d+(?:\.\d+)?)\s+([0-9/.]+)\s+(\d+(?:\.\d+)?)\s*(?:M|MT|MTS|METRO|METROS)\s+ESP(?:AC|ACAMENTO)?\.?\s*(\d+(?:\.\d+)?)\s*CM(?:\s+(\d+(?:\.\d+)?)\s*CM)?$/);
  if(m){
   const [q,spec,a,h,be,alt,esp,dobra]=[+m[1],m[2],+m[3],+m[4],bit(m[5]),+m[6],+m[7],+(m[8]||0)];
   if(!safeQty(q)||![a,h,alt,esp].every(positive)||!BITOLAS.includes(be))fail('Coluna inválida: '+l);
   const groups=[];const re=/(\d+)\s+FERROS?\s+(?:DE\s+)?(\d+\/\d+|\d+(?:\.\d+)?)/g;
   let gm;while((gm=re.exec(spec)))groups.push({q:+gm[1],b:bit(gm[2])});
   if(!groups.length||spec.replace(re,'').replace(/[+\s]/g,''))fail('Ferros principais não reconhecidos: '+l);
   const ferros=groups.reduce((t,g)=>t+g.q,0);columns.push({q,alt,esp,ferros,line:line.id});
   for(const g of groups)add(line,'Ferro principal',g.b,alt+dobra/100,q*g.q,'Ferro '+g.b.toFixed(1)+' '+fmt(alt+dobra/100)+' m',dobra?'Dobra '+dobra+' cm em uma ponta':'Sem dobra',q*alt*g.q/ferros*Number(s.fabricacao));
   const qtd=Math.floor(alt*100/esp)*q;
   if(qtd>0)add(line,'Estribo '+a+'x'+h,be,(2*a+2*h+7)/100,qtd,'Estribo '+a+'x'+h+' - '+be.toFixed(1),'Espaç. '+esp+' cm');
   continue;
  }
  m=l.match(/^(\d+)\s+ESTRIBOS?\s+(\d+(?:\.\d+)?)\s*X\s*(\d+(?:\.\d+)?)\s+(?:FERRO\s+)?([0-9/.]+)$/);
  if(m){const a=+m[2],b=+m[3],g=bit(m[4]);if(!positive(a)||!positive(b))fail('Estribo inválido: '+l);add(line,'Estribo '+a+'x'+b,g,(2*a+2*b+7)/100,+m[1],'Estribo '+a+'x'+b+' - '+g.toFixed(1),'Avulso');continue;}
  m=l.match(/^(\d+)\s+ARANHAS?\s+(\d+(?:\.\d+)?)\s*X\s*(\d+(?:\.\d+)?)\s+(?:NO\s+)?FERRO\s+([0-9/.]+)(?:\s+DOBRA\s+(\d+(?:\.\d+)?)\s*CM)?\s+(?:CADA|ESP(?:AC|ACAMENTO)?\.?)\s*(\d+(?:\.\d+)?)\s*CM$/);
  if(m){const q=+m[1],a=+m[2],b=+m[3],g=bit(m[4]),d=+(m[5]??10),e=+m[6],fa=a-2*d,fb=b-2*d;
   if(!safeQty(q)||![fa,fb,e].every(positive))fail('Aranha inválida: '+l);
   const fab=q*fa*fb/10000*Number(s.fabricacaoM2)/2;
   for(const [len,n] of [[a,Math.ceil(fb/e)],[b,Math.ceil(fa/e)]])add(line,'Aranha - peça '+len+' cm',g,len/100,q*n,'Peça '+len+'cm ferro '+g.toFixed(1)+' com dobra '+d+'cm dois lados',n+' por aranha | dobra '+d+'+'+d,fab);
   continue;
  }
  fail('Linha não reconhecida: '+raw);
 }
 if(!pieces.length)fail('Cole pelo menos um item.');
 const by={};for(const p of pieces){const r=by[p.b]??={b:p.b,meters:0,bins:[],pieces:[]};r.meters+=p.len*p.q;r.pieces.push(p);}
 let steel=0,scrap=0,weight=0;
 for(const r of Object.values(by)){
  if(!positive(Number(s.steel[r.b])))fail('Cadastre o preço do aço '+r.b+' mm.');
  if(porKg(r.b)){r.cost=r.meters*kgm(r.b)*s.steel[r.b];r.bought=r.meters;r.waste=0;}
  else{
   const cuts=[];for(const p of r.pieces){if(cuts.length+p.q>100000)fail('Pedido grande demais para calcular de uma vez.');for(let i=0;i<p.q;i++)cuts.push(Math.round(p.len*1000));}
   cuts.sort((a,b)=>b-a);
   for(const mm of cuts){let best=-1,remaining=12001;for(let i=0;i<r.bins.length;i++){const rest=12000-r.bins[i].total-mm;if(rest>=0&&rest<remaining){remaining=rest;best=i;if(!rest)break;}}if(best<0)r.bins.push({total:mm,cuts:[mm]});else{r.bins[best].total+=mm;r.bins[best].cuts.push(mm);}}
   r.bought=r.bins.length*12;r.waste=r.bins.reduce((t,b)=>t+(12000-b.total)/1000,0);r.cost=r.bins.length*s.steel[r.b];scrap+=r.waste/12*s.steel[r.b];
  }
  r.weight=r.bought*kgm(r.b);steel+=r.cost;weight+=r.weight;
  for(const p of r.pieces)p.cost=r.cost*p.len*p.q/r.meters+p.fab;
 }
 const arameTech=columns.reduce((t,c)=>t+.4*(c.alt*c.q/12)*(c.ferros/4)*(20/c.esp),0),arameKg=Math.ceil(arameTech-1e-9);
 if(arameKg>0&&!positive(Number(s.wire)))fail('Cadastre o custo do arame recozido.');
 const wire=arameKg*Number(s.wire||0),fab=pieces.reduce((t,p)=>t+p.fab,0);
 const items=lines.map(l=>({description:l.label,cost:pieces.filter(p=>p.line===l.id).reduce((t,p)=>t+p.cost,0)}));
 const ci=new Set(columns.map(c=>c.line)),cb=items.reduce((t,p,i)=>t+(ci.has(i)?p.cost:0),0);
 if(cb)items.forEach((p,i)=>{if(ci.has(i))p.cost+=wire*p.cost/cb});
 const grouped=new Map();for(const p of pieces){const k=p.type+'|'+p.desc;let i=grouped.get(k)||{description:p.desc,q:0,cost:0};i.q+=p.q;i.cost+=p.cost;grouped.set(k,i);}
 const cutItems=[...grouped.values()];if(arameKg)cutItems.push({description:'Arame recozido '+arameKg+' kg',cost:wire});
 return {items,cutItems,by,pieces,steel,scrap,weight,wire,arameKg,arameTech,fab,cost:steel+wire+fab};
}
function price(cost,margin,manual){if(!Number.isFinite(margin)||margin<0||margin>=100)fail('Margem deve estar entre 0 e menos de 100%.');const original=cost/(1-margin/100);const sale=manual===''?original:Number(manual);if(!positive(sale))fail('Valor negociado precisa ser maior que zero.');return {original,sale,profit:sale-cost,margin:(sale-cost)/sale*100,discount:original-sale};}
function allocate(items,sale,cost){const target=Math.round(sale*100);let rest=target;return items.map((i,n)=>{const cents=n===items.length-1?rest:Math.round(target*i.cost/cost);rest-=cents;return {...i,sale:cents/100}});}
if(typeof module!=='undefined')module.exports={calcGeneral,calcCut,price,allocate,baseProducts,BITOLAS};
