/* Atlas – literary geography. No user data is sent to the map provider.
   Natural Earth land, public domain; World Atlas TopoJSON distribution.
   A coarse offline outline is included so the gazetteer remains usable. */
(function (global) {
  "use strict";
  const W=1000,H=500;
  const project=(lat,lon)=>[(lon+180)*W/360,(90-lat)*H/180];
  const completed=(position)=>Boolean(position && (position.finished || position.completedOnce));
  const fold=s=>String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  function records(works,positions={},origins=global.logosOrigins){
    return works.map(work=>{
      const origin=origins.lookup(work);
      return {work,origin,place:origin.place?origins.places[origin.place]:null,read:completed(positions[work.slug])};
    });
  }
  function groups(rows) {
    const places=new Map();
    for (const row of rows) {
      if(!row.place) continue;
      if(!places.has(row.origin.place)){
        const [name,lat,lon]=row.place,[x,y]=project(lat,lon);
        places.set(row.origin.place,{key:row.origin.place,name,x,y,rows:[]});
      }
      places.get(row.origin.place).rows.push(row);
    }
    return [...places.values()];
  }
  function clusters(places,zoom,pixelScale=1){
    const result=[];
    // Screen-space clustering; member coordinates never move in the data.
    const radius=37/(zoom*pixelScale);
    for(const place of places){
      let nearest=result.find(c=>Math.hypot(c.x-place.x,c.y-place.y)<radius);
      if(!nearest){result.push({x:place.x,y:place.y,places:[place]});continue;}
      nearest.places.push(place);
      nearest.x=nearest.places.reduce((s,p)=>s+p.x,0)/nearest.places.length;
      nearest.y=nearest.places.reduce((s,p)=>s+p.y,0)/nearest.places.length;
    }
    return result;
  }
  function line(coords) {
    return coords.map(([lon,lat],i)=>{
      const [x,y]=project(lat,lon);
      return (i?'L':'M')+x.toFixed(2)+','+y.toFixed(2);
    }).join('')+'Z';
  }
  // Low-detail schematic fallback. All pins and graticule still use exact projection.
  const offline=[
    [[-168,66],[-163,59],[-151,59],[-141,60],[-133,55],[-130,50],[-124,48],[-124,40],[-117,32],[-109,23],[-105,20],[-97,19],[-88,20],[-84,12],[-80,9],[-77,8],[-79,18],[-87,21],[-83,26],[-81,31],[-77,35],[-74,40],[-67,45],[-60,48],[-55,51],[-60,59],[-77,62],[-82,69],[-96,73],[-110,74],[-124,71],[-141,70],[-153,71],[-168,66]],
    [[-74,81],[-58,83],[-31,81],[-20,73],[-23,65],[-43,60],[-52,64],[-59,74],[-74,81]],
    [[-80,8],[-73,12],[-63,10],[-50,4],[-35,-6],[-39,-14],[-46,-24],[-52,-34],[-65,-50],[-69,-55],[-75,-44],[-72,-30],[-79,-12],[-81,0],[-80,8]],
    [[-10,36],[-10,43],[-4,48],[3,51],[9,55],[5,59],[15,71],[25,71],[36,66],[42,69],[65,73],[91,75],[110,76],[135,73],[160,70],[179,66],[179,57],[161,57],[151,48],[137,44],[130,39],[121,32],[117,24],[108,19],[104,8],[98,5],[91,22],[82,22],[77,8],[70,20],[60,25],[52,26],[46,30],[36,36],[28,39],[23,38],[17,42],[15,45],[12,43],[16,38],[10,38],[5,43],[-1,43],[-10,36]],
    [[-17,15],[-15,27],[-7,35],[12,37],[24,32],[33,31],[35,22],[44,12],[51,11],[43,0],[40,-11],[34,-23],[28,-34],[18,-35],[11,-23],[9,-5],[0,5],[-11,5],[-17,15]],
    [[34,30],[48,30],[56,24],[51,14],[43,12],[39,20],[34,30]],
    [[-8,50],[-5,58],[0,57],[2,51],[-5,50]], [[-10,51],[-10,55],[-6,55],[-6,51]],
    [[48,-13],[50,-17],[47,-26],[43,-24],[44,-17],[48,-13]],
    [[112,-22],[115,-34],[135,-36],[147,-39],[153,-27],[145,-15],[137,-12],[127,-15],[115,-20],[112,-22]],
    [[130,31],[135,34],[141,40],[145,44],[142,36],[136,32],[130,31]],
    [[95,5],[106,0],[117,-7],[110,-8],[100,-3]],[[109,7],[119,8],[120,-4],[111,-3]],
    [[130,-2],[151,-5],[151,-10],[140,-8],[130,-2]],[[166,-46],[174,-41],[179,-36],[175,-35],[169,-43]],
    [[-180,-70],[-150,-73],[-110,-74],[-70,-67],[-55,-64],[-20,-71],[20,-71],[60,-68],[100,-66],[150,-72],[180,-70],[180,-90],[-180,-90]],
    [[-24,65],[-20,67],[-14,65],[-18,63]]
  ].map(line).join("");
  function topoPath(topo) {
    if (!topo?.arcs || !topo?.objects?.land) throw new Error("Invalid land data");
    const transform=topo.transform;
    const arcs=topo.arcs.map(arc=>{
      let x=0,y=0;
      return arc.map(([a,b])=>{
        if(!transform)return [a,b];
        x+=a;y+=b;
        return [x*transform.scale[0]+transform.translate[0],y*transform.scale[1]+transform.translate[1]];
      });
    });
    function ring(ids) {
      return line(ids.flatMap(id=>id<0?[...arcs[~id]].reverse():arcs[id]));
    }
    function geometry(g) {
      if(g.type==="GeometryCollection")return g.geometries.map(geometry).join("");
      if(g.type==="MultiPolygon")return g.arcs.flatMap(p=>p.map(ring)).join("");
      if(g.type==="Polygon")return g.arcs.map(ring).join("");
      return "";
    }
    return geometry(topo.objects.land);
  }
  let landPromise;
  function loadLand() {
    if(!landPromise)landPromise=(async()=>{
      for(const url of ["https://cdn.jsdelivr.net/npm/world-atlas@2/land-110m.json","https://unpkg.com/world-atlas@2.0.2/land-110m.json"]){
        try {
          const response=await fetch(url,{signal:AbortSignal.timeout(6500)});
          if(response.ok){const path=topoPath(await response.json());if(path)return path;}
        } catch {}
      }
      return null;
    })();
    return landPromise;
  }
  const titles={documented:"Documented",approximate:"Approximate",unknown:"Unlocated"};
  function Globe({React}) {
    const h=React.createElement;
    return h("svg",{viewBox:"0 0 32 32",width:25,height:25,fill:"none",stroke:"currentColor",strokeWidth:1.55,"aria-hidden":true},
      h("circle",{cx:16,cy:16,r:12}),h("ellipse",{cx:16,cy:16,rx:5.6,ry:12}),
      h("path",{d:"M4 16h24M6.7 9.5c5.6 3 13 3 18.6 0M6.7 22.5c5.6-3 13-3 18.6 0"}));
  }
  function OriginMap({React,works,positions,openBook,close}){
    const h=React.createElement;
    const [highlight,setHighlight]=React.useState(false),[q,setQ]=React.useState(""),
      [selection,select]=React.useState(null),[view,setView]=React.useState({z:1,x:0,y:0}),
      [land,setLand]=React.useState(null),[mapStatus,setMapStatus]=React.useState("loading"),[pixelScale,setPixelScale]=React.useState(1);
    const dialog=React.useRef(null),svg=React.useRef(null),pointers=React.useRef(new Map()),moved=React.useRef(false),viewRef=React.useRef(view);
    viewRef.current=view;
    const all=React.useMemo(()=>records(works,positions),[works,positions]);
    const filtered=React.useMemo(()=>{
      const query=fold(q.trim());
      return all.filter(({work,place,origin})=>!query||fold([work.title,work.englishTitle,work.authorName,place?.[0],titles[origin.quality]].join(" ")).includes(query));
    },[all,q]);
    const places=React.useMemo(()=>groups(filtered),[filtered]);
    const markers=React.useMemo(()=>clusters(places,view.z,pixelScale),[places,view.z,pixelScale]);
    const unknown=filtered.filter(r=>!r.place);
    const shown=selection==="unknown"?unknown:selection?filtered.filter(r=>selection.includes(r.origin.place)):filtered;
    const read=all.filter(r=>r.read).length,located=all.filter(r=>r.place).length;
    const selectedName=selection==="unknown"?"Location uncertain":selection ? (selection.length===1?global.logosOrigins.places[selection[0]]?.[0]:"Selected locations"):"All works";
    React.useEffect(()=>{
      const element=dialog.current;
      element.showModal();
      const measure=()=>{const bounds=svg.current?.getBoundingClientRect();if(bounds)setPixelScale(Math.max(.15,Math.min(bounds.width/W,bounds.height/H)));};
      measure();
      const observer=typeof ResizeObserver==="function"?new ResizeObserver(measure):null;
      if(observer&&svg.current)observer.observe(svg.current);
      let active=true;
      loadLand().then(p=>{if(active){setLand(p);setMapStatus(p?"ready":"offline");}});
      return ()=>{active=false;observer?.disconnect();if(element.open)element.close();};
    },[]);
    function changeView(fn){
      setView(prev=>{
        const next=fn(prev),z=Math.max(1,Math.min(48,next.z));
        return {z,x:Math.max(W-W*z,Math.min(0,next.x)),y:Math.max(H-H*z,Math.min(0,next.y))};
      });
    }
    function zoom(scale,anchor=[W/2,H/2]){
      changeView(prev=>{
        const z=Math.max(1,Math.min(48,prev.z*scale)),r=z/prev.z;
        return {z,x:anchor[0]-(anchor[0]-prev.x)*r,y:anchor[1]-(anchor[1]-prev.y)*r};
      });
    }
    function local(event) {
      const matrix=svg.current?.getScreenCTM();
      if(!matrix)return [W/2,H/2];
      const pt=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
      return [pt.x,pt.y];
    }
    React.useEffect(()=>{
      const element=svg.current;
      const wheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.002),local(e));};
      element.addEventListener("wheel",wheel,{passive:false});
      return ()=>element.removeEventListener("wheel",wheel);
    },[]);
    function pointerDown(e){
      if(e.button!==0 && e.pointerType==="mouse") return;
      if(!pointers.current.size)moved.current=false;
      const p=local(e);
      pointers.current.set(e.pointerId,{current:p,start:p});
    }
    function pointerMove(e){
      const map=pointers.current,stored=map.get(e.pointerId);
      if(!stored)return;
      const point=local(e);
      const dx=point[0]-stored.current[0],dy=point[1]-stored.current[1];
      if(Math.hypot(point[0]-stored.start[0],point[1]-stored.start[1])>3 || map.size>1){
        moved.current=true;
        try{svg.current.setPointerCapture(e.pointerId);}catch{}
      }
      if(!moved.current)return;
      if(map.size===1)changeView(prev=>({...prev,x:prev.x+dx,y:prev.y+dy}));
      else {
        const other=[...map.entries()].find(([key])=>key!==e.pointerId)?.[1].current;
        if(other){
          const oldDistance=Math.hypot(stored.current[0]-other[0],stored.current[1]-other[1]);
          const distance=Math.hypot(point[0]-other[0],point[1]-other[1]);
          if(oldDistance>0){
            const a=[(stored.current[0]+other[0])/2,(stored.current[1]+other[1])/2],b=[(point[0]+other[0])/2,(point[1]+other[1])/2];
            changeView(prev=>{const z=Math.max(1,Math.min(48,prev.z*distance/oldDistance)),r=z/prev.z;return {z,x:b[0]-(a[0]-prev.x)*r,y:b[1]-(a[1]-prev.y)*r};});
          }
        }
      }
      stored.current=point;
    }
    function pointerUp(e){pointers.current.delete(e.pointerId);}
    function chooseCluster(cluster){
      if(moved.current)return;
      select(cluster.places.map(p=>p.key));
      if(cluster.places.length>1 && view.z<48){
        const z=Math.min(48,Math.max(view.z*2.6,4));
        changeView(()=>({z,x:W/2-cluster.x*z,y:H/2-cluster.y*z}));
      }
    }
    function focusPlace(key){
      if(!key){select("unknown");return;}
      const p=places.find(p=>p.key===key);
      if(!p)return;
      select([key]);
      changeView(prev=>{const z=Math.max(prev.z,6);return {z,x:W/2-p.x*z,y:H/2-p.y*z};});
    }
    function reset(){setView({z:1,x:0,y:0});select(null);}
    const labels=[["NORTH AMERICA",46,-108],["SOUTH AMERICA",-22,-60],["EUROPE",54,16],["AFRICA",8,22],["ASIA",48,93],["OCEANIA",-24,134]];
    const grat=[];
    for(let lon=-150;lon<=150;lon+=30){const [x]=project(0,lon);grat.push(h("line",{key:"l"+lon,x1:x,x2:x,y1:0,y2:H}));}
    for(let lat=-60;lat<=60;lat+=30){const [,y]=project(lat,0);grat.push(h("line",{key:"a"+lat,y1:y,y2:y,x1:0,x2:W}));}
    const readBtn=h("button",{type:"button",className:"origin-highlight"+(highlight?" active":""),"aria-pressed":highlight,onClick:()=>setHighlight(value=>!value)},h("span",{"aria-hidden":true},"✦")," Highlight read",h("span",{className:"origin-switch","aria-hidden":true}));
    return h("dialog",{className:"origin-dialog",ref:dialog,onCancel:e=>{e.preventDefault();close();},onClick:e=>{if(e.target===e.currentTarget)close();},"aria-labelledby":"origin-map-title"},
      h("div",{className:"origin-shell"},
        h("header",{className:"origin-header"},
          h("div",{className:"origin-heading"},h(Globe,{React}),h("div",null,h("h2",{id:"origin-map-title"},"Literary atlas"),h("p",null,located+" located · "+all.length+" works · "+read+" read"))),
          h("button",{type:"button",className:"origin-close","aria-label":"Close literary atlas",onClick:close},"×")),
        h("div",{className:"origin-toolbar"},h("input",{type:"search",placeholder:"Search works, authors or places",value:q,"aria-label":"Search literary atlas",onChange:e=>{setQ(e.target.value);select(null);}}),readBtn),
        h("div",{className:"origin-content"},
          h("section",{className:"origin-map-panel","aria-label":"Interactive world map"},
            h("div",{className:"origin-map-frame"},
              h("svg",{ref:svg,viewBox:"0 0 1000 500",className:"origin-map-svg",tabIndex:0,role:"group","aria-label":"World map. Scroll or pinch to zoom; drag to pan. Use plus, minus or arrow keys.",
                onPointerDown:pointerDown,onPointerMove:pointerMove,onPointerUp:pointerUp,onPointerCancel:pointerUp,
                onPointerLeave:e=>{if(!svg.current.hasPointerCapture(e.pointerId))pointerUp(e);},
                onKeyDown:e=>{if(e.key==="+"||e.key==="="){e.preventDefault();zoom(1.6);}else if(e.key==="-"){e.preventDefault();zoom(1/1.6);}else if(e.key.startsWith("Arrow")){e.preventDefault();changeView(v=>({...v,x:v.x+(e.key==="ArrowLeft"?90:e.key==="ArrowRight"?-90:0),y:v.y+(e.key==="ArrowUp"?90:e.key==="ArrowDown"?-90:0)}));}}},
                h("rect",{width:W,height:H,className:"origin-ocean"}),
                h("g",{transform:"translate("+view.x+" "+view.y+") scale("+view.z+")"},
                  h("path",{d:land||offline,className:"origin-land",fillRule:"evenodd",vectorEffect:"non-scaling-stroke"}),
                  h("g",{className:"origin-grid"},grat),
                  view.z<3&&labels.map(([label,lat,lon])=>{const [x,y]=project(lat,lon);return h("text",{key:label,x,y,className:"origin-continent",textAnchor:"middle",fontSize:10/(view.z*Math.max(.7,pixelScale))},label);}),
                  markers.map(cluster=>{
                    const rows=cluster.places.flatMap(p=>p.rows),count=rows.length,nRead=rows.filter(r=>r.read).length;
                    const active=Array.isArray(selection)&&cluster.places.some(p=>selection.includes(p.key));
                    const unit=1/(view.z*pixelScale),radius=(count>19?17:count>5?14:count>1?12:10)*unit;
                    const label=cluster.places.length===1?cluster.places[0].name:cluster.places.length+" locations";
                    return h("g",{key:cluster.places.map(p=>p.key).join("-"),className:"origin-pin"+(active?" selected":"")+(highlight&&!nRead?" dim":"")+(highlight&&nRead?" read":""),transform:"translate("+cluster.x+" "+cluster.y+")",role:"button",tabIndex:0,"aria-label":label+", "+count+" works, "+nRead+" read",onClick:()=>chooseCluster(cluster),onKeyDown:e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();moved.current=false;chooseCluster(cluster);}}},
                      h("title",null,label+" · "+count+" works · "+nRead+" read"),
                      h("circle",{r:radius+3*unit,className:"origin-pin-halo",strokeWidth:unit}),
                      h("circle",{r:radius,className:"origin-pin-body",strokeWidth:1.2*unit}),
                      h("text",{x:0,y:0,dominantBaseline:"central",textAnchor:"middle",fontSize:Math.min(11,10+count/10)*unit},highlight&&nRead?nRead:count));
                  }))),
              h("div",{className:"origin-map-controls"},h("button",{type:"button",onClick:()=>zoom(1.7),disabled:view.z>=48,"aria-label":"Zoom in"},"+"),
                h("button",{type:"button",onClick:()=>zoom(1/1.7),disabled:view.z<=1,"aria-label":"Zoom out"},"−"),
                h("button",{type:"button",onClick:reset,"aria-label":"Reset map view",title:"Reset map"},"⌂")),
              h("span",{className:"origin-map-scale"},view.z.toFixed(1)+"×")),
            h("div",{className:"origin-legend"},h("span",null,h("i",{className:"origin-key"}),highlight?"Read works":"Works"),
              highlight&&h("span",null,h("i",{className:"origin-key muted"}),"Unread"),
              h("button",{type:"button",onClick:()=>select("unknown"),className:selection==="unknown"?"active":""},"Unlocated · "+unknown.length),
              h("span",{className:"origin-map-credit"},mapStatus==="ready"?h("a",{href:"https://www.naturalearthdata.com/about/terms-of-use/",target:"_blank",rel:"noopener noreferrer"},"Natural Earth"):mapStatus==="loading"?"Loading coastline…":"Simplified offline coastline")),
            h("p",{className:"origin-explanation"},"Pins represent estimated writing or compilation sites, not authors’ birthplaces or story settings. Select a marker to explore works and evidence.")),
          h("aside",{className:"origin-sidebar"},
            h("div",{className:"origin-list-heading"},h("div",null,h("h3",null,selectedName),h("p",null,shown.length+" "+(shown.length===1?"work":"works"))),selection&&h("button",{type:"button",onClick:()=>select(null)},"Show all")),
            h("div",{className:"origin-list",tabIndex:0,"aria-label":"Works in selected locations"},
              shown.length===0?h("p",{className:"origin-no-results"},"No matching works. Try a different search."):
              shown.map(row=>h("article",{key:row.work.slug,className:"origin-work"+(highlight&&!row.read?" dim":"")},
                h("div",{className:"origin-work-title"},h("button",{type:"button",onClick:()=>openBook(row.work.slug)},row.work.title),row.read&&h("span",{className:"origin-read-mark",title:"Read"},"✦")),
                row.work.englishTitle&&row.work.englishTitle!==row.work.title&&h("p",{className:"origin-translation"},row.work.englishTitle),
                h("p",{className:"origin-author"},row.work.authorName),
                h("div",{className:"origin-detail"},h("button",{type:"button",className:"origin-location",onClick:()=>focusPlace(row.origin.place)},row.place?row.place[0]:"No reliable location"),
                  h("span",{className:"origin-confidence "+row.origin.quality},titles[row.origin.quality])),
                h("details",null,h("summary",null,"Evidence & sources"),h("p",null,row.origin.note),
                  row.origin.sources.map((url,i)=>h("a",{key:url,href:url,target:"_blank",rel:"noopener noreferrer"},"Source "+(i+1)+" ↗"))))))))));
  }
  const api={Globe,OriginMap,project,records,groups,clusters,completed,topoPath};
  if(typeof module==="object"&&module.exports)module.exports=api;
  else global.logosMap=api;
})(typeof window==="object"?window:globalThis);
