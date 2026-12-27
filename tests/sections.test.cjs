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
    784:{languages:{},loadWork:slug=>({slug,englishTitle:slug})},1334:{fold:s=>s.toLowerCase()},
    988:{canRate:pos=>pos?.finished},1308:{WorkCover:"cover"},1337:{RatingPicker:"stars"}};
  const screen={};
  Function("__d","innerWidth",source)((factory,id,deps)=>factory(null,i=>modules[i]||{},null,null,null,screen,deps),390);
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
