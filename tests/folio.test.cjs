// Exercise the exact exported hook without depending on a browser or Expo.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const dir = __dirname + "/../_expo/static/js/web/";
const app = fs.readFileSync(dir + fs.readdirSync(dir).find(n => /^entry-.*\.js$/.test(n)), "utf8");
const useReelInput = Function(app.slice(app.indexOf("function useReelInput("),
  app.indexOf("const {move:D, pan:K,")) + "\nreturn useReelInput")();

function reel(reduced = false) {
  const slugs = ["a","b","c","d","e"];
  let journal = {picks:{date:"test",slugs,current:"a"}};
  let ref, animation, dirty, input, reject = false;
  let cleanups = [];
  const handlers = {};
  const el = {
    addEventListener: (name, fn) => handlers[name] = fn,
    removeEventListener: name => delete handlers[name],
    clientHeight: 600
  };
  const react = {
    useRef: init => ref ??= {current:init},
    useReducer: () => [0, () => dirty = true],
    useLayoutEffect: fn => cleanups.push(fn())
  };
  const animated = { timing: () => ({start: fn => animation = fn}) };
  function render() {
    dirty = false;
    cleanups.forEach(fn => fn?.());
    cleanups = [];
    input = useReelInput(react, animated, {out:()=>{}}, {create:x=>x},
      {current:el}, {setValue(){},stopAnimation(){}}, 600, true, reduced,
      {...journal.picks,index:slugs.indexOf(journal.picks.current)},
      fn => { if (!reject) journal = fn(journal); });
  }
  render();
  return {
    wheel(deltaY,timeStamp,options={}) {
      let captured = false;
      handlers.wheel({deltaY,timeStamp,deltaX:0,preventDefault:()=>captured=true,...options});
      if (dirty) render();
      return captured;
    },
    finish(finished=true) {
      const cb = animation;
      animation = null;
      cb({finished});
      if (dirty) render();
      return journal.picks.current;
    },
    swipe(dy) { input.pan.onPanResponderRelease(null,{dy,vy:0}); },
    reject(value) { reject = value; },
    current: () => journal.picks.current,
    onTurn(fn) { input.input.turn = fn; },
    idle: () => !animation && !ref.current.moving
  };
}
test("one Mac scroll advances once even across renders and a long momentum tail", () => {
  const r = reel();
  for(let i=0;i<8;i++) r.wheel(100,i*25);
  assert.equal(r.finish(),"b");
  for(let i=8;i<50;i++) r.wheel(i%3===0 ? 130 : 15,i*25);
  r.wheel(-4,1250);
  assert.ok(r.idle());
  r.wheel(100,1450);
  assert.equal(r.finish(),"c");
  r.wheel(-100,1680);
  assert.equal(r.finish(),"b");
});
test("a reversal replaces queued forward swipes", () => {
  const r = reel();
  r.swipe(-120); r.swipe(-120); r.swipe(120);
  assert.equal(r.finish(),"b");
  assert.equal(r.finish(),"a");
  assert.ok(r.idle());
});
test("interruption and a failed journal write both release input", () => {
  const r = reel();
  r.wheel(100,0); r.finish(false);
  assert.ok(r.idle());
  r.reject(true); r.wheel(100,200); r.finish();
  assert.ok(r.idle());
  r.reject(false); r.wheel(100,400);
  assert.equal(r.finish(),"b");
});
test("reduced motion, momentum, fresh flick, zoom and horizontal input", () => {
  const r = reel(true);
  assert.equal(r.wheel(100,0,{ctrlKey:true}),false);
  assert.equal(r.wheel(30,5,{deltaX:40}),false);
  [200,80,40,20,9,3].forEach((v,i)=>r.wheel(v,i*24));
  assert.equal(r.current(),"b");
  r.wheel(100,340);
  assert.equal(r.current(),"c");
  r.wheel(-3,560,{deltaMode:1});
  assert.equal(r.current(),"b");
});

test("each trackpad gesture chooses just one axis and one cover action", () => {
  const r = reel(), turns = [];
  r.onTurn(direction => turns.push(direction));
  r.wheel(2, 0, {deltaX:18});
  r.wheel(3, 15, {deltaX:19});
  r.wheel(60, 50, {deltaX:10});
  r.wheel(0, 80, {deltaX:60});
  assert.deepEqual(turns, [-1]);
  assert.ok(r.idle());
  r.wheel(0, 330, {deltaX:-65});
  r.wheel(0, 350, {deltaX:-120});
  assert.deepEqual(turns, [-1, 1]);
  r.wheel(80, 650);
  r.wheel(1, 670, {deltaX:-45});
  assert.equal(r.finish(), "b");
  assert.deepEqual(turns, [-1, 1]);
});

// Mount the active cover's input effect without requiring a DOM or Metro.
function cover() {
  const handlers = {}, input = {}, effects = [];
  let back = false, opens = 0;
  const target = {
    addEventListener(name, fn) { handlers[name] = fn; },
    removeEventListener(name) { delete handlers[name]; },
    setPointerCapture() {},
  };
  let angle, tap;
  const el = {style:{setProperty(k,v){if(k==="--rotation") angle=v}}, closest:()=>target, querySelector:()=>({})};
  const react = {
    createElement:(tag,props)=>{if(props.className==="folio-front") tap=props.onClick},
    useLayoutEffect:fn=>effects.push(fn),
    useRef:value=>({current:value === null ? el : value}),
    useState:()=>[back, value=>back=value],
  };
  const window = {};
  const src = fs.readFileSync(__dirname + "/../reader.js", "utf8");
  Function("window","document","matchMedia","getComputedStyle",src)(
    window, target, ()=>({matches:true}), ()=>({}));
  window.createFolioBook(react)({input,work:{slug:"test"},open:()=>opens++});
  const cleanup = effects[0]();
  return {
    swipe(dx, dy = 0, end = "pointerup") {
      const e = {pointerId:1,isPrimary:true,button:0,clientX:0,clientY:0,timeStamp:0};
      handlers.pointerdown(e);
      const release = {...e, clientX:dx, clientY:dy, timeStamp:300};
      handlers.pointermove(release);
      handlers[end]({...release, type:end});
    },
    angle:()=>angle, tap, back:()=>back, opens:()=>opens, cleanup, handlers, input
  };
}

test("both directions rotate continuously and only a press opens the reader", () => {
  const c = cover();
  for (const [dx, angle, back] of [[-110,-180,true],[-90,-360,false],[120,-180,true],[130,0,false],[90,180,true]]) {
    c.swipe(dx);
    assert.equal(c.back(),back);
    assert.equal(c.angle(),angle+"deg");
  }
  assert.equal(c.opens(),0);
  c.tap();
  assert.equal(c.opens(),1);
  c.cleanup();
  assert.deepEqual(c.handlers,{});
  assert.equal(c.input.turn,null);
});

test("cancelled, vertical and short swipes do not open or flip the book", () => {
  const c = cover();
  c.swipe(-120,0,"pointercancel");
  c.swipe(-70,140);
  c.swipe(-21);
  assert.equal(c.back(),false);
  c.swipe(120,0,"pointercancel");
  c.swipe(70,140);
  c.swipe(17);
  assert.equal(c.opens(),0);
});

test("the cover opens before navigation and only the matching reader reveals the page", () => {
  const src = fs.readFileSync(__dirname + "/../reader.js", "utf8");
  const animations = [];
  let mounted, navigations = 0;
  function node() {
    return {
      style:{}, append(){}, remove(){mounted = null},
      getBoundingClientRect:()=>({left:60,top:100,width:240,height:343}),
      querySelector:()=>({cloneNode:node}),
      animate(frames, timing) {
        const animation = {frames,timing};
        animations.push(animation);
        return animation;
      }
    };
  }
  const doc = {createElement:node, body:{append(el){mounted=el}}};
  const [open, reveal] = Function("window","document","matchMedia","innerWidth","innerHeight",
    src+"\nreturn [openFolioBook, revealFolioPage]")({}, doc, ()=>({matches:false}),390,844);
  const input = {};
  const start = ()=>open(node(),"a",()=>navigations++,input);
  start();
  start();
  assert.equal(input.opening,true);
  assert.equal(navigations,0);
  assert.equal(animations.length,3);
  const [,lid,zoom] = animations;
  assert.match(lid.frames[1].transform,/rotateY/);
  assert.ok(zoom.timing.delay>0);
  zoom.onfinish();
  assert.equal(navigations,1);
  reveal(node(),"b");
  assert.equal(animations.length,3);
  reveal(node(),"a");
  assert.ok(mounted);
  animations[3].onfinish();
  assert.equal(mounted,null);
  assert.equal(input.opening,false);
});

test("back cover lifts from the left and closing reverses the complete timeline", () => {
  const src=fs.readFileSync(__dirname+"/../reader.js","utf8");
  const animate=Function("window","innerWidth","innerHeight",src+";return animateBinding")({},390,844);
  const node=()=>({style:{},animate(frames,timing){this.frames=frames;this.timing=timing}});
  const layer=node(),page=node(),lid=node();
  animate(layer,page,lid,{left:12,top:48,width:320,height:458},true,true);
  assert.equal(lid.style.transformOrigin,"right center");
  assert.equal(lid.frames[1].transform,"rotateY(165deg)");
  for (const part of [page,lid,layer]) assert.equal(part.timing.direction,"reverse");
  assert.equal(page.timing.delay,0);
  assert.equal(lid.timing.delay+lid.timing.duration,900);
});

test("the footer belongs to each sheet and only a committed final swipe finishes",()=>{
  const src=fs.readFileSync(__dirname+"/../reader.js","utf8");
  const window={matchMedia:()=>({matches:false})};
  Function("window","innerWidth","innerHeight","cancelAnimationFrame",src)(window,390,844,()=>{});
  const react={createElement:(tag,props,...children)=>({tag,props,children}),
    forwardRef:f=>f,useRef:current=>({current}),useLayoutEffect(){},useImperativeHandle(){}};
  let finishes=0;
  const render=window.createLogosReader(react,"cover");
  const view=render({page:1,count:2,enabled:true,canForward:true,canBackward:true,
    onForward:()=>finishes++,preview:()=>"preview",children:"text",footer:i=>"footer "+i});
  assert.deepEqual(view.children.at(-1).children,["text","footer 1"]);
  assert.deepEqual(view.children.at(-3).children,["preview","footer 0"]);
  const el={clientWidth:390,dataset:{},setPointerCapture(){}};
  view.props.ref.current=el;
  const start={pointerType:"touch",isPrimary:true,pointerId:1,clientX:310,clientY:20,timeStamp:1,currentTarget:el};
  const end={...start,clientX:90,timeStamp:160};
  for(const release of ["onPointerCancel","onPointerUp"]){
    view.props.onPointerDown(start);
    view.props.onPointerMove(end);
    assert.equal(finishes,0);
    view.props[release](end);
  }
  assert.equal(finishes,1);
});

test("the rating prompt waits until the closing cover disappears",()=>{
  const src=fs.readFileSync(__dirname+"/../reader.js","utf8");
  const events=[],animations=[];
  const node=()=>({style:{},append(){},remove(){events.push("closed")},animate(){
    const anim={};animations.push(anim);return anim;
  }});
  const doc={createElement:node,querySelectorAll:()=>[],body:node()};
  const close=Function("window","document","innerWidth","innerHeight",src+";return closeBook")({},doc,390,844);
  close(node(),{width:200,height:286,top:40,left:20},false,()=>events.push("rate"));
  assert.deepEqual(events,[]);
  animations.at(-1).onfinish();
  assert.deepEqual(events,["closed","rate"]);
});
