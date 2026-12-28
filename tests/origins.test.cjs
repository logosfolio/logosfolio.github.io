const fs=require("node:fs");
const vm=require("node:vm");
const assert=require("node:assert/strict");
const test=require("node:test");
const origins=require("../origins.js");
const map=require("../origin-map.js");
const root=__dirname+"/../";
const app=fs.readFileSync(root+"_expo/static/js/web/entry-871a75e729f1312c0f4c93535cf4161c.js","utf8");
const end=app.indexOf("},785,[]);");
const catalogue={};
new vm.Script(app.slice(app.lastIndexOf("__d(",end),end+10)).runInNewContext({__d:factory=>factory(null,null,null,null,catalogue)});
const {works}=catalogue.exports;
test("every catalogue work has a sourced, explicitly qualified composition record",()=>{
  const rows=map.records(works,{},origins);
  assert.equal(rows.length,works.length);
  assert.equal(new Set(rows.map(r=>r.work.slug)).size,works.length);
  for(const {origin,place} of rows){
    assert.ok(origin.note.length>30);
    assert.ok(origin.sources.length>0);
    assert.ok(origin.sources.every(source=>source.startsWith("https://")));
    assert.ok(["documented","approximate","unknown"].includes(origin.quality));
    if(origin.quality==="unknown")assert.equal(place,null);
    else {
      assert.ok(place);
      assert.ok(Math.abs(place[1])<=90 && Math.abs(place[2])<=180);
    }
  }
  const groups=map.groups(rows);
  assert.equal(groups.reduce((n,g)=>n+g.rows.length,0),rows.filter(row=>row.place).length);
});
test("composition locations distinguish settings, later publication and collections",()=>{
  const lookup=slug=>origins.lookup(works.find(w=>w.slug===slug));
  assert.equal(lookup("en-rikki-tikki-tavi").place,"vermont");
  assert.equal(lookup("en-gilman-the-yellow-wallpaper").place,"pasadena");
  assert.equal(lookup("de-goethe-wanderer").place,"ettersberg");
  assert.equal(lookup("ru-tolstoy-ilyas").place,"simeiz");
  assert.equal(lookup("fr-balzac-message").place,"paris");
  assert.equal(lookup("es-lucanor-cuervo").place,"salmeron");
  assert.equal(lookup("en-how-they-brought-the-good-news-from-ghent-to-aix").quality,"unknown");
});
test("read highlighting follows finished and completedOnce, not opening or progress",()=>{
  const positions={
    [works[0].slug]:{finished:true},[works[1].slug]:{completedOnce:true},
    [works[2].slug]:{progress:.9},[works[3].slug]:{finished:false}
  };
  const rows=map.records(works,positions,origins);
  assert.deepEqual(rows.filter(r=>r.read).map(r=>r.work.slug),works.slice(0,2).map(w=>w.slug));
  const all=map.groups(rows);
  const zoomed=map.clusters(all,30,.6),world=map.clusters(all,1,.6);
  assert.ok(zoomed.length>world.length);
  assert.equal(world.flatMap(c=>c.places).length,all.length);
  assert.equal(zoomed.flatMap(c=>c.places).length,all.length);
});
test("projection and TopoJSON coastline use identical longitude and latitude axes",()=>{
  assert.equal(map.project(0,0).join(","),"500,270");
  for(const lat of [-90,-60,0,60,90])for(const lon of [-180,-90,0,90,180]){
    const [x,y]=map.project(lat,lon),[rx,ry]=map.project(-lat,-lon);
    assert.ok(x>=0&&x<=1000&&y>=0&&y<=540);
    assert.ok(Math.abs(x+rx-1000)<1e-8&&Math.abs(y+ry-540)<1e-8);
  }
  const sample={transform:{scale:[1,1],translate:[0,0]},arcs:[[[0,0],[10,0],[0,10],[-10,0],[0,-10]]],objects:{land:{type:"MultiPolygon",arcs:[[[0]]]}}};
  const [x,y]=map.project(0,10);
  assert.ok(map.topoPath(sample).startsWith("M500.00,270.00"));
  assert.ok(map.topoPath(sample).includes("L"+x.toFixed(2)+","+y.toFixed(2)));

});
test("Atlas header opens the map and all entrypoints load dependencies before the Expo bundle",()=>{
  assert.match(app,/aria-label":"Open literary world map"/);
  assert.match(app,/works:x,positions,openBook:slug=>/);
  for(const route of ["folio.html","atlas.html","atlas/index.html","logos.html","read/en-the-raven/index.html"]){
    const html=fs.readFileSync(root+route,"utf8");
    assert.ok(html.indexOf("/origins.js?v=atlasrefine1")>=0);
    assert.ok(html.indexOf("/origins.js")<html.indexOf("/origin-map.js"));
    assert.ok(html.indexOf("/origin-map.js")<html.indexOf("/_expo/static/js/web/entry-"));
  }
});

test("bundled Natural Earth geometry has no false cross-world coastlines",()=>{
  const window={};
  Function("window",fs.readFileSync(root+"assets/atlas-land.js","utf8"))(window);
  const d=window.logosAtlasLand;
  assert.ok(d.length>60000);
  for(const ring of d.split("Z").filter(Boolean)){
    const pts=[...ring.matchAll(/[ML]([-\d.]+),([-\d.]+)/g)].map(m=>[+m[1],+m[2]]);
    for(let i=0;i<pts.length;i++){
      const a=pts[i],b=pts[(i+1)%pts.length];
      assert.ok(Math.abs(a[0]-b[0])<=500 || [0,500].includes(a[1]) || [0,500].includes(b[1]));
      assert.ok(a[0]>=0&&a[0]<=1000&&a[1]>=0&&a[1]<=500);
    }
  }
  const page=fs.readFileSync(root+"atlas.html","utf8");
  assert.ok(page.indexOf("/assets/atlas-land.js")<page.indexOf("/origin-map.js"));
});

test("detailed Natural Earth country data builds projected, labeled geography without trans-world seams",()=>{
  const topology=JSON.parse(fs.readFileSync(root+"assets/world-atlas-countries-50m.json","utf8"));
  assert.ok(topology.objects.countries.geometries.length>=240);
  assert.ok(topology.arcs.reduce((n,a)=>n+a.length,0)>70000);
  const base=map.buildBasemap(topology);
  assert.ok(base.land.length>500000&&base.borders.length>100000);
  assert.equal(base.fills.length,6);
  assert.ok(base.labels.length>=230);
  for(const path of [base.land,base.borders,...base.fills]){
    assert.ok(!/NaN|Infinity/.test(path));
    for(const segment of path.split(/M|Z/).filter(Boolean)){
      const pts=segment.split("L").map(p=>p.split(",").map(Number));
      for(let i=0;i<pts.length;i++){
        const [x,y]=pts[i];assert.ok(x>=0&&x<=1000&&y>=0&&y<=540);
        if(i)assert.ok(Math.abs(x-pts[i-1][0])<20);
      }
    }
  }
  const cross=map.clippedRings([[175,4],[-175,4],[-175,9],[175,9],[175,4]]);
  assert.equal(cross.length,2);
  assert.ok(cross.every(r=>Math.max(...r.map(p=>p[0]))-Math.min(...r.map(p=>p[0]))<=5));
  assert.ok(base.labels.some(l=>l.name==="Switzerland"));
  const labels=map.visibleLabels(base,{z:1,x:0,y:0},1,[]);
  assert.ok(labels.some(l=>l.type==="country"));
  assert.ok(labels.some(l=>l.type==="water"));
});
