const fs=require("node:fs");
const assert=require("node:assert/strict");
const test=require("node:test");
const root=__dirname+"/../";
const app=fs.readFileSync(root+"_expo/static/js/web/entry-871a75e729f1312c0f4c93535cf4161c.js","utf8");
const window={};
Function("window",fs.readFileSync(root+"library.js","utf8"))(window);
// Keep the actual goal logic, omit document event handlers.
const goals=fs.readFileSync(root+"goals.js","utf8");
Function("window",goals.slice(0,goals.indexOf("\n(() => {")))(window);
Function("window",fs.readFileSync(root+"statistica.js","utf8"))(window);
const api=window.logosStats;
const date="2026-12-27";
const empty=()=>({schema:1,notes:[],days:{},positions:{}});
const work={slug:"x",title:"A short work",englishTitle:"A short work",authorName:"Author",version:"1",language:"en",readingMinutes:5};
const catalog={loadWork:slug=>slug==="x"?work:undefined,loadWorks:()=>[work]};
test("manual reading across days updates totals, library, dates and rating",()=>{
  const base={id:"manual:example",title:"Test book",author:"Writer",pages:12,words:3000};
  let j=api.addReading(empty(),{...base,day:"2026-12-26",finished:false},date);
  assert.equal(api.finishedBooks(j,catalog).length,0);
  j=api.addReading(j,{id:base.id,pages:10,words:2100,day:date,finished:true,rating:4},date);
  assert.equal(j.days[date].words,2100);
  assert.equal(api.activityPages(j.days[date]),10);
  assert.equal(api.streaks(j.days,date).current,2);
  const [b]=api.finishedBooks(j,catalog);
  assert.equal(b.title,base.title);assert.equal(b.rating,4);
  assert.deepEqual(b.counts,{pages:22,words:5100});
  assert.equal(b.date.label,"Read 27 December 2026");
  assert.equal(api.listDay(j.days[date],catalog.loadWork,j.books)[0].title,base.title);
  assert.equal(api.series(j.days,date,"week").reduce((n,b)=>n+b.words,0),5100);
  assert.equal(api.series(j.days,date,"month").reduce((n,b)=>n+b.pages,0),22);
  assert.equal(api.series(j.days,date,"year").reduce((n,b)=>n+b.laurels,0),2);
  assert.equal(api.setBookRating(j,base.id,2).books[base.id].rating,2);
  assert.equal(api.setBookRating(j,base.id,undefined).books[base.id].rating,undefined);
  assert.throws(()=>api.addReading(j,{...base,day:"2026-12-28"},date));
  assert.throws(()=>api.addReading(j,{...base,day:date,pages:-1},date));
});
test("reader credits a page exactly once for any newly credited groups",()=>{
  const end=app.indexOf("},988,[]);"), m={};
  Function("__d","window",app.slice(app.lastIndexOf("__d(",end),end+"},988,[]);".length))(
    factory=>factory(null,null,null,null,null,m),window);
  const a={id:1,words:500,translationWords:600,original:["a"],translation:["b"]};
  const b={id:2,words:550,translationWords:700,original:["c"],translation:["d"]};
  const book={slug:"x",version:"1",groups:[a,b]};
  let j=m.completePage(empty(),book,"original",[a],"c",date);
  assert.deepEqual(j.days[date].activity.x,{pages:1,words:500});
  j=m.completePage(j,book,"translation",[a],"d",date);
  assert.deepEqual(j.days[date].activity.x,{pages:1,words:500});
  j=m.completePage(j,book,"translation",[b],undefined,date);
  assert.equal(j.days[date].words,1200);
  assert.deepEqual(j.days[date].activity.x,{pages:2,words:1200});
  assert.equal(j.positions.x.finishedOn,date);
});
test("old day totals preserved; unknown per-work counts remain unknown",()=>{
  const day={words:322,credited:{"x@1":[3,4]},short:[]};
  assert.deepEqual(api.listDay(day,catalog.loadWork),[{id:"x",title:work.title,author:work.authorName,counts:null}]);
  assert.equal(api.activityPages(day),0);
  assert.equal(api.activityWords(day),0);
  assert.equal(api.series({[date]:day},date,"week").at(-1).words,322);
});
test("sample history is separate, contains 90-day range, and has coherent totals",()=>{
  const original=empty(), sample=api.demoJournal(date,catalog);
  assert.deepEqual(original,empty());
  assert.equal(Object.keys(sample.days).sort()[0],"2026-09-29");
  assert.equal(Object.keys(sample.days).sort().at(-1),date);
  assert.ok(api.finishedBooks(sample,catalog).length>=5);
  for(const d of Object.values(sample.days)) assert.equal(api.activityWords(d),d.words);
  const weekly=api.series(sample.days,date,"week"), yearly=api.series(sample.days,date,"year");
  assert.equal(weekly.length,7);assert.equal(yearly.length,12);
  assert.equal(yearly.reduce((sum,b)=>sum+b.words,0),Object.values(sample.days).reduce((sum,b)=>sum+b.words,0));
  assert.ok(api.streaks(sample.days,date).longest>=7);
});
test("Folio default choices include every option and empty selection is respected",()=>{
  const React={useState:v=>[v,()=>{}],createElement:(tag,props,...children)=>({tag,props,children})};
  let journal={positions:{}};
  const works=[{...work,kind:"Story",country:"Germany",authorSlug:"author",year:1900},{...work,slug:"y",kind:"Poem",country:"France",authorSlug:"other",authorName:"Other",year:1890,language:"fr"}];
  const render=()=>window.logosLibrary.FolioSettings({React,works,languages:{en:"English",fr:"French"},journal,update:fn=>{journal=fn(journal)},Action:"action",Inline:"inline",close(){}});
  function collect(tree,pred,out=[]){if(!tree||typeof tree!=="object")return out;if(Array.isArray(tree)){for(const c of tree)collect(c,pred,out);return out}if(pred(tree))out.push(tree);collect(tree.children,pred,out);return out}
  let chips=collect(render(),n=>n.tag==="action"&&["English","French","Germany","France","Story","Poem"].includes(n.props.label));
  assert.equal(chips.length,6);assert.ok(chips.every(n=>n.props.active));
  chips.find(n=>n.props.label==="English").props.onPress();
  assert.deepEqual(journal.folioFilters.language,["fr"]);
  chips=collect(render(),n=>n.tag==="action"&&n.props.label==="French");
  chips[0].props.onPress();
  assert.deepEqual(journal.folioFilters.language,[]);
  assert.equal(window.logosLibrary.edition(works[1],journal.folioFilters),null);
});
