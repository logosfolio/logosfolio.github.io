const fs = require("node:fs");
const assert = require("node:assert/strict");
const test = require("node:test");
const root = __dirname + "/../";
const dir = root + "_expo/static/js/web/";
const app = fs.readFileSync(dir + fs.readdirSync(dir).find(n => /^entry-.*\.js$/.test(n)), "utf8");

test("Expo screens, GitHub Pages entry points and installed app agree", () => {
  const page = fs.readFileSync(root + "folio.html", "utf8");
  for (const route of ["atlas", "folio", "logos", "persona"]) {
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
