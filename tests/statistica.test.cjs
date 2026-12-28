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

test("editing and deleting manual entries preserves catalog credits and recomputes totals",()=>{
  const oldDay={words:850,credited:{"x@1":[1]},short:[],activity:{x:{words:350,pages:1}},goal:{words:1000,short:false}};
  const base={...empty(),days:{"2026-12-26":oldDay},positions:{x:{finished:true,finishedOn:"2026-12-26"}}};
  const id="manual:book", other="manual:other";
  let j=api.addReading(base,{id,title:"Original",author:"Old author",pages:9,words:1000,day:"2026-12-26",finished:true,rating:3},date);
  j=api.addReading(j,{id:other,title:"Other book",pages:6,words:300,day:"2026-12-26",finished:true},date);
  assert.equal(j.days["2026-12-26"].words,2150);
  j=api.editBook(j,id,{title:"Corrected",author:"Updated author",finishedOn:"2026-12-26",rating:4},date);
  assert.equal(j.books[id].title,"Corrected");assert.equal(j.books[id].rating,4);
  j=api.editReading(j,id,"2026-12-26",{day:date,pages:12,words:1200},date);
  assert.equal(j.days["2026-12-26"].words,1150);
  assert.equal(j.days[date].words,1200);
  assert.equal(j.books[id].finishedOn,date);
  assert.deepEqual(j.days["2026-12-26"].credited,oldDay.credited);
  assert.deepEqual(j.positions,base.positions);
  assert.equal(api.manualEntries(j,id).length,1);
  const untouched=j;
  assert.throws(()=>api.editReading(j,id,date,{day:date,pages:-1,words:1000},date));
  assert.deepEqual(j,untouched);
  j=api.removeReading(j,id,date);
  assert.equal(j.days[date],undefined);
  assert.ok(j.books[id]); // deleting an entry doesn't delete its book
  assert.equal(api.finishedBooks(j,catalog).find(b=>b.id===id).counts,undefined);
  j=api.removeBook(j,other);
  assert.equal(j.books[other],undefined);
  assert.deepEqual(j.days["2026-12-26"],oldDay);
  assert.deepEqual(j.positions,base.positions);
  assert.equal(api.streaks(j.days,date).earned,0);
  assert.deepEqual(base.days["2026-12-26"],oldDay);
});

test("manual entry edits merge same-day records, retain the goal and protect native data",()=>{
  const id="manual:example", item={id,title:"Book",pages:3,words:900,finished:false};
  let j=api.addReading({...empty(),dailyGoal:{words:600,short:false}},{...item,day:date},date);
  j=api.editReading(j,id,date,{day:date,pages:4,words:750},date);
  assert.deepEqual(j.days[date].goal,{words:600,short:false});
  j=api.addReading(j,{...item,day:"2026-12-26"},date);
  j=api.editReading(j,id,"2026-12-26",{day:date,pages:5,words:1500},date);
  assert.deepEqual(j.days[date].activity[id],{pages:9,words:2250});
  assert.equal(j.days[date].words,2250);
  assert.equal(j.days["2026-12-26"],undefined);
  j=api.editBook(j,id,{title:"Book",author:"",finishedOn:date,rating:5},date);
  j=api.editBook(j,id,{title:"Book",author:"",finishedOn:"",rating:5},date);
  assert.equal(api.finishedBooks(j,catalog).length,0);
  assert.equal(j.books[id].rating,undefined);
  assert.equal(api.removeBook(j,"x"),j);
  assert.equal(api.removeReading(j,"x",date),j);
  assert.throws(()=>api.editBook(j,id,{title:"Book",finishedOn:"2026-02-30"},date));
});

test("calendar selection highlights exactly one chart bucket even outside the trailing period",()=>{
  for(const period of ["week","month","year"]) for(const selected of [date,"2026-12-20","2026-08-10","2024-01-01"]){
    const end=api.chartEnd(date,selected,period);
    assert.ok(end<=date);
    const selectedBuckets=api.series({},end,period).filter(b=>api.bucketContains(b,selected));
    assert.equal(selectedBuckets.length,1,period+" "+selected);
  }
  assert.equal(api.chartEnd(date,"2026-12-25","week"),date);
  assert.equal(api.chartEnd(date,"2026-11-10","month"),"2026-11-10");
});

test("Bibliotheca and Atlas use the same responsive cover sizing",()=>{
  const {coverWidthForCard,atlasCardWidth}=window.logosLibrary;
  for(const viewport of [320,390,560,861,920,1440]){
    const width=Math.min(1120,viewport-(viewport<600?40:72));
    const columns=width>=860?2:1;
    assert.equal(coverWidthForCard(atlasCardWidth(viewport)),Math.max(96,Math.min(138,Math.floor((width-36*(columns-1))/columns)*.31)));
  }
  assert.match(app,/window\.logosLibrary\.coverWidthForCard\(width\)/);
  assert.match(fs.readFileSync(root+"statistica.js","utf8"),/coverWidthForCard\(window\.logosLibrary\.atlasCardWidth\(viewport\)\)/);
});

test("cloth bindings have smaller, deterministic and independently varied ornaments, including plain covers",()=>{
  const styles=Array.from({length:400},(_,n)=>api.ornamentStyle("work-"+n));
  assert.ok(new Set(styles.map(p=>p.join("-"))).size>=15);
  const plain=styles.filter(([a,b])=>!a&&!b).length;
  assert.ok(plain>35&&plain<125);
  assert.ok(styles.some(([a,b])=>a&&!b)&&styles.some(([a,b])=>!a&&b));
  const React={createElement:(tag,props,...children)=>({tag,props,children})};
  for(let n=0;n<400;n++){
    const slug="work-"+n,expected=styles[n].join("-");
    assert.equal(api.ornamentStyle(slug).join("-"),expected);
    const gold=api.ornaments(React,"#ffecc0",slug),ink=api.ornaments(React,"#29392e",slug);
    if(expected==="0-0"){assert.equal(gold,null);assert.equal(ink,null);}
    else {
      assert.equal(gold.props["data-ornament-style"],expected);
      assert.equal(ink.props["data-ornament-style"],expected);
      assert.ok(gold.children[0].children.every(g=>g.props.transform.includes("scale(")&&g.props.transform.includes(".72")));
    }
  }
  assert.match(app,/window\.logosStats\.ornaments\(r\(3\),x,o\.slug\)/);
});
