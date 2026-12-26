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
