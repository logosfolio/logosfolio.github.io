const fs = require("node:fs");
const assert = require("node:assert/strict");
const test = require("node:test");
const root = __dirname + "/../";
const dir = root + "_expo/static/js/web/";
const app = fs.readFileSync(dir + fs.readdirSync(dir).find(n => /^entry-.*\.js$/.test(n)), "utf8");

test("Expo screens, GitHub Pages entry points and installed app agree", () => {
  const page = fs.readFileSync(root + "folio.html", "utf8");
  for (const route of ["atlas", "folio", "logos"]) {
    assert.ok(app.includes("./(tabs)/" + route + ".tsx"));
    assert.ok(app.includes('name:"' + route + '",options:{title:"' +
      route[0].toUpperCase() + route.slice(1) + '"'));
    for (const suffix of [".html", "/index.html"]) {
      assert.equal(fs.readFileSync(root + route + suffix, "utf8"), page);
    }
  }
  assert.match(app, /initialRouteName:"folio"/);
  assert.doesNotMatch(app, /"\/(library|notes|profile)"/);
  assert.match(fs.readFileSync(root + "index.html", "utf8"), /location.replace\("\/folio"/);
  assert.equal(JSON.parse(fs.readFileSync(root + "manifest.webmanifest")).start_url, "/folio");
});

test("every catalog country has a labeled shield and translations get a second one", () => {
  const window = {};
  Function("window", fs.readFileSync(root + "library.js", "utf8"))(window);
  const h = (tag, props, ...children) => ({tag, props, children});
  const works = [...app.matchAll(/language:"(\w+)",authorName:[^}]+?country:"([^"]+)"/g)];
  assert.ok(works.length > 0);
  for (const [, language, country] of works) {
    const translator = language !== "en";
    const {children} = window.logosLibrary.editions(h, {country, translator}, language);
    const badges = children.filter(Boolean);
    assert.equal(badges.length, translator ? 2 : 1);
    for (const {tag, props} of badges) {
      assert.equal(tag, "img");
      assert.ok(props.alt);
      assert.equal(props.alt, props.title);
      assert.match(decodeURIComponent(props.src), /stroke="url\(#gold\)"/);
    }
  }
});

function library() {
  const window = {};
  Function("window", fs.readFileSync(root + "library.js","utf8"))(window);
  return window.logosLibrary;
}

test("reading status filters compose with author and language filters", () => {
  const api = library(), filters = {};
  const end = app.indexOf("},1334,[]);");
  const source = app.slice(app.lastIndexOf("__d(function",end),end+"},1334,[]);".length);
  Function("__d","window",source)(factory=>factory(null,null,null,null,null,filters),{logosLibrary:api});
  const positions = {a:{finished:true}, b:{finished:false}, c:{completedOnce:true,finished:false}};
  const works = ["a","b","c","d"].map(slug=>({slug,authorSlug:slug==="c"?"other":"writer",language:"en"}));
  const match = fields => filters.applyFilters(works,{...filters.EMPTY_FILTERS,...fields},{},positions).map(work=>work.slug);
  assert.deepEqual(match({status:"read"}),["a","c"]);
  assert.deepEqual(match({status:"read",authorSlug:"writer"}),["a"]);
  assert.deepEqual(match({status:"started"}),["b"]);
  assert.deepEqual(match({status:"new"}),["d"]);
  assert.deepEqual(match({status:"new",language:"de"}),[]);
  assert.deepEqual(match({}),["a","b","c","d"]);
});

test("Folio skips opened titles, advances to the next unread work and wraps", () => {
  const {unstarted} = library();
  const picks = {date:"day", slugs:["a","b","c","d"],index:1};
  const positions = {b:{finished:false}, c:{finished:true}};
  assert.deepEqual(unstarted(picks,positions),{date:"day",slugs:["a","d"],index:1});
  positions.d = {completedOnce:true};
  assert.deepEqual(unstarted(picks,positions),{date:"day",slugs:["a"],index:0});
  positions.a = {};
  assert.deepEqual(unstarted(picks,positions),{date:"day",slugs:[],index:0});
  assert.equal(picks.slugs.length,4);
});

test("navbar swipes cycle through Folio, Atlas and Logos once per gesture", () => {
  const source = fs.readFileSync(root+"goals.js","utf8");
  const handlers = {};
  Function("document","matchMedia",source.slice(source.indexOf("// Keep navbar gestures")))(
    {addEventListener:(name,fn)=>handlers[name]=fn},()=>({matches:true}));
  let current = 0;
  const tabs = [0,1,2].map(i=>({
    getAttribute:()=>String(current===i),click:()=>current=i
  }));
  const list = {textContent:"Folio Atlas Logos",clientWidth:400,
    querySelectorAll:()=>tabs,setPointerCapture(){}};
  const target = {closest:()=>list};
  const swipe = dx => {
    const e = {target, isPrimary:true, button:0, pointerId:1, clientX:200, clientY:10};
    handlers.pointerdown(e);
    handlers.pointermove({...e,clientX:200+dx});
    handlers.pointerup({...e,clientX:200+dx});
    return current;
  };
  assert.deepEqual([-80,-80,-80,-80,80,190,-190].map(swipe),[1,2,0,1,0,2,0]);
  for(let i=0;i<10;i++) handlers.wheel({target,deltaX:60,deltaY:2,timeStamp:i*30,preventDefault(){}});
  assert.equal(current,1);
});

test("Logos keeps its sort choices behind a filter toggle", () => {
  const start = app.indexOf("function PassageHeader(");
  const factory = Function("s","x","n","f",app.slice(start,app.indexOf("function p(e)",start))+";return PassageHeader");
  let expanded=false;
  const header = factory({createElement:(tag,props,...children)=>({tag,props,children}),
    useState:()=>[expanded,value=>expanded=value]}, {styles:{},Action:"button"},{},["Latest"]);
  const render = ()=>header({sort:"Latest",options:"choices"});
  const tree=render();
  assert.equal(tree.children[1],false);
  const button=tree.children[0].children[1].children[0].children[1];
  assert.equal(button.children[0],"Filters");
  button.props.onPress();
  assert.equal(render().children[1].children[0],"choices");
});

test("Logos groups notes by work and offers stars for every finished work", () => {
  const end = app.indexOf("},1335,");
  const source = app.slice(app.lastIndexOf("__d(",end),app.indexOf("]);",end)+3);
  const journal = {days:{today:{words:100}},positions:{a:{finished:true},b:{finished:false},c:{finished:true}},
    notes:["a","a","b"].map((slug,id)=>({slug,id,updated:id,text:"Saved"}))};
  let ratings=false;
  const react={createElement:(tag,props,...children)=>({tag,props,children}),
    useRef:()=>({}),useState:v=>[v===false?ratings:v,()=>{}],useEffect:()=>{}};
  const modules={3:react,779:{styles:{}},475:{useRouter:()=>({})},781:{useShelf:()=>({journal})},
    784:{languages:{},loadWorks:()=>[],loadWork:slug=>({slug,englishTitle:slug})},1334:{fold:s=>s.toLowerCase()},
    988:{canRate:pos=>pos?.finished},1308:{WorkCover:"cover"},1337:{RatingPicker:"stars"}};
  const screen={};
  Function("__d","innerWidth","window",source)((factory,id,deps)=>factory(null,i=>modules[i]||{},null,null,null,screen,deps),390,{logosLibrary:library()});
  function rows(){
    const tree=screen.default();
    return tree.children[0].children.at(-1).map(article=>{
      const content=article.children[1].children;
      return [article.props.key,!!content[2],content[3].length];
    });
  }
  assert.deepEqual(rows(),[["b",false,1],["a",true,2]]);
  ratings=true;
  assert.deepEqual(rows(),[["a",true,2],["c",true,0]]);
});

test("Atlas no longer offers theme or new arrival filters",()=>{
  assert.doesNotMatch(app,/\["theme","Theme"|New additions/);
  assert.match(app,/name:"persona",options:\{href:null\}/);
  assert.match(app,/Redirect,\{href:"\/logos"\}/);
});

test("Folio holds the open cover until the reader browses away",()=>{
  const end=app.indexOf("},780,");
  const source=app.slice(app.lastIndexOf("__d(",end),app.indexOf("]);",end)+3);
  const picks={date:"today",slugs:["a","b"],index:0};
  const positions={};
  let retained=null;
  const react={useMemo:fn=>fn(), useRef:()=>({current:null}), useState:()=>[retained,value=>retained=value],
    createElement:(tag,props,...children)=>({tag,props,children})};
  const modules={3:react,267:()=>({width:390,height:800}),475:{useRouter:()=>({})},
    781:{useShelf:()=>({journal:{picks,positions},day:"2026-12-27"})},
    784:{loadWorks:()=>picks.slugs.map(slug=>({slug,language:"en",readingMinutes:4,year:1900}))},988:{completedRatings:()=>[]},783:{personalize:(_,p)=>p},779:{styles:{}}};
  picks.date="2026-12-27";
  const screen={};
  Function("__d","window",source)((factory,id,deps)=>factory(null,i=>modules[i]||{},null,null,null,screen,deps),
    {logosLibrary:library()});
  const current=()=>screen.default().children[0].children[2].props.picks;
  current().retain();
  positions.a={finished:true};
  assert.equal(current().slugs[current().index],"a");
  current().release();
  assert.deepEqual(current().slugs,["b"]);
});

test("Folio selects English editions independently from country of origin across the catalog",()=>{
  const end=app.indexOf("},785,[]);"), catalog={};
  Function("__d",app.slice(app.lastIndexOf("__d(",end),end+10))(factory=>factory(null,null,null,null,catalog));
  const works=catalog.exports.works;
  const {edition,recommendations,englishCover}=library();
  const spanish=works.filter(w=>w.language==="es");
  assert.ok(spanish.length>0);
  for(const work of spanish){
    assert.deepEqual(edition(work,{language:["en"]}),work.translator?{original:false,translation:true}:null);
    assert.equal(edition(work,{language:["en"],country:["Germany"]}),null);
    assert.equal(edition(work,{language:["es"],country:["Germany"]}),null);
    if(work.summaryLanguage!=="en") assert.notEqual(englishCover(work).summary,work.summary);
  }
  const picks={slugs:works.map(w=>w.slug),index:0};
  const matches=recommendations(picks,{},works,{language:["en"],country:["Spain"],kind:["Fable"]});
  assert.ok(matches.slugs.length>0);
  assert.deepEqual(matches.slugs,works.filter(w=>w.country==="Spain"&&w.kind==="Fable"&&w.translator).map(w=>w.slug));
  assert.deepEqual(recommendations(picks,{},works,{language:[]}).slugs,[]);
});

test("Folio combines reading status, years, author and edition length",()=>{
  const {edition,recommendations}=library();
  const w={slug:"a",authorSlug:"writer",year:1782,language:"es",translator:{},readingMinutes:9,translationMinutes:4};
  const prefs={minutes:5,status:["read"],from:1700,to:1800,authorSlug:["writer"]};
  assert.deepEqual(edition(w,prefs),{original:false,translation:true});
  assert.equal(edition(w,{...prefs,language:["es"]}),null);
  assert.equal(edition(w,{...prefs,from:1800}),null);
  assert.equal(edition(w,{...prefs,authorSlug:[]}),null);
  const match=positions=>recommendations({slugs:["a"],index:0},positions,[w],prefs).slugs;
  assert.deepEqual(match({}),[]);
  assert.deepEqual(match({a:{finished:true}}),["a"]);
});

test("Atlas combines multiple countries with other tag groups",()=>{
  const end=app.indexOf("},1334,[]);"), filters={};
  Function("__d","window",app.slice(app.lastIndexOf("__d(",end),end+11))(
    factory=>factory(null,null,null,null,null,filters),{logosLibrary:library()});
  const works=["Germany","United States","Spain","Germany"].map((country,i)=>({
    country,kind:i===3?"Play":"Poem",slug:String(i),readingMinutes:7
  }));
  const selected={...filters.EMPTY_FILTERS,country:["Germany","United States"],kind:["Poem"],minutes:["5","10"]};
  assert.deepEqual(filters.applyFilters(works,selected).map(w=>w.slug),["0","1"]);
});

test("ratings sort by read date or stars, leaving unrated works last",()=>{
  const api=library();
  const positions={a:{rating:5,finishedOn:"2026-01-01",updated:Date.now()},b:{rating:2},c:{}};
  const dates=api.readDates({positions,days:{"2026-02-01":{short:["b"]}}});
  const sorted=order=>Object.entries(positions).sort(api.ratingOrder(dates,order)).map(([slug])=>slug);
  assert.deepEqual(sorted("recent"),["b","a","c"]);
  assert.deepEqual(sorted("oldest"),["a","b","c"]);
  assert.deepEqual(sorted("high"),["a","b","c"]);
  assert.deepEqual(sorted("low"),["b","a","c"]);
});

test("stars can be adjusted twice and an outside click only closes the dialog",()=>{
  const window={logosLibrary:library()};
  Function("window",fs.readFileSync(root+"reader.js","utf8"))(window);
  const React={useRef:()=>({}),useState:value=>[value,()=>{}],useLayoutEffect(){},createElement:(tag,props,...children)=>({tag,props,children})};
  const values=[];
  const ui=window.ReaderRating({React,work:{},rate:n=>values.push(n),close:()=>assert.fail("auto closed")});
  const stars=ui.children[2].children[0];
  stars[2].props.onClick();stars[1].props.onClick();
  let closed=0;
  const dialog={getBoundingClientRect:()=>({left:20,right:300,top:20,bottom:200}),close:()=>closed++};
  const click=clientX=>ui.props.onClick({target:dialog,currentTarget:dialog,clientX,clientY:80});
  click(25);
  assert.equal(closed,0);
  click(310);
  assert.equal(closed,1);
  assert.deepEqual(values,[3,2]);
});


test("Folio shares the Atlas range control representation and preserves edition filters",()=>{
  const api=library();
  const prefs={country:["Germany","United States"],minutesMin:"4",minutes:"15",from:"-300",to:"1900"};
  assert.deepEqual(api.folioRanges(prefs),{
    minutesMin:"4",minutes:["15"],yearMin:"300",fromEra:"BCE",yearMax:"1900",throughEra:""
  });
  assert.deepEqual(api.applyFolioRanges(prefs,api.folioRanges(prefs)),prefs);
  const work={country:"Germany",language:"de",translator:{},year:1800,readingMinutes:18,translationMinutes:6};
  assert.deepEqual(api.edition(work,prefs),{original:false,translation:true});
  assert.equal(api.edition(work,{...prefs,minutesMin:"7"}),null);
  assert.deepEqual(api.applyFolioRanges(prefs,{minutes:"",minutesMin:"",yearMin:"",yearMax:""}),{country:prefs.country});
});

test("Folio settings contain no goal editor; Logos settings retain it",()=>{
  const folio=app.slice(app.indexOf("exports.default = function Folio()"),app.indexOf("},780,"));
  assert.match(folio,/h\(Progress,\{compact\}\)/);
  assert.doesNotMatch(folio,/settingsOnly/);
  assert.match(folio,/FolioSettings,\{React,works:loadWorks\(\),languages,journal,update,Action,Inline/);
  assert.match(app,/el\(Progress,\{settingsOnly:true\}\)/);
});

test("Navigation icons remain separate from the achievement and website crest",()=>{
  for(const name of ["atlas","folio","logos"]){
    assert.match(fs.readFileSync(root+"assets/section-icons/"+name+".svg","utf8"),/<svg[^>]*viewBox=/);
  }
  assert.match(app,/sectionIcon\(o,"atlas"\)/);
  assert.match(app,/sectionIcon\(o,"folio"\)/);
  assert.match(app,/sectionIcon\(o,"logos"\)/);
  assert.match(app,/LaurelIcon=function\(e\).*?src:"\/laurel\.svg\?v=crest2"/);
  const css=fs.readFileSync(root+"goals.css","utf8");
  assert.doesNotMatch(css,/section-icons\/crest\.svg|background:\s*url\(\/laurel\.svg/);
  assert.match(css,/mask: url\("\/laurel\.svg\?v=crest2"\)/);
  assert.match(fs.readFileSync(root+"goals.js","utf8"),/src: "\/laurel\.svg\?v=crest2"/);
  const paths=file=>[...fs.readFileSync(root+file,"utf8").matchAll(/\bd="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(paths("favicon.svg"),paths("laurel.svg"));
  assert.notDeepEqual(paths("assets/section-icons/logos.svg"),paths("laurel.svg"));
  for(const [filename,size] of [["logos-icon.png",512],["logos-icon-192.png",192],["apple-touch-icon.png",180]]){
    const png=fs.readFileSync(root+filename);
    assert.equal(png.readUInt32BE(16),size);
    assert.equal(png.readUInt32BE(20),size);
  }
  assert.equal(fs.readFileSync(root+"favicon.ico").readUInt16LE(4),4);
});

test("New cover vignettes distinguish previously repeated cover themes",()=>{
  const {coverEngraving}=library();
  const slugs=["en-gilman-the-yellow-wallpaper","en-bierce-an-occurrence-at-owl-creek-bridge",
    "en-saki-the-open-window","la-ovid-icarus","de-rumpelstilzchen","en-the-village-blacksmith",
    "fr-maupassant-the-piece-of-string","fr-fox-and-grapes","fr-hare-and-tortoise","ru-oysters"];
  const plates=slugs.map(coverEngraving);
  assert.ok(plates.every(plate=>typeof plate==="string" && plate.startsWith("M")));
  assert.equal(new Set(plates).size,slugs.length);
});
