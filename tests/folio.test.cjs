// Exercise the exact exported hook without depending on a browser or Expo.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const dir = __dirname + "/../_expo/static/js/web/";
const app = fs.readFileSync(dir + fs.readdirSync(dir).find(n => /^entry-.*\.js$/.test(n)), "utf8");
const useReelInput = Function(app.slice(app.indexOf("function useReelInput("),
  app.indexOf("const {move:D, pan:K}")) + "\nreturn useReelInput")();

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
