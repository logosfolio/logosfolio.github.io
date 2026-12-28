/* Atlas – literary geography. No user data is sent to the map provider.
   Natural Earth land, public domain; World Atlas TopoJSON distribution.
   Detailed Natural Earth 1:50m geography is loaded locally when the atlas opens.
   Source: https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json */
(function (global) {
  "use strict";
  // Natural Earth is a gently curved, compromise world projection. All layers
  // (including literary locations) use the same coordinates.
  const W=1000,H=540;
  const project=(lat,lon)=>{
    const p=lat*Math.PI/180,l=lon*Math.PI/180,p2=p*p,p4=p2*p2;
    return [W/2+178*l*(.8707-.131979*p2+p4*(-.013791+p4*(.003971-.001529*p2))),
      H/2-178*p*(1.007226+p2*(.015085+p4*(-.044475+.028874*p2-.005916*p4)))];
  };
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
  // Resample long geographic edges so the curved graticule and map edge agree.
  function line(coords,closed=true) {
    const out=[];
    for(let i=0;i<coords.length;i++){
      const [lon,lat]=coords[i];
      if(i){
        const [x,y]=coords[i-1],n=Math.ceil(Math.max(Math.abs(x-lon),Math.abs(y-lat))/2);
        for(let j=1;j<n;j++)out.push(project(y+(lat-y)*j/n,x+(lon-x)*j/n));
      }
      out.push(project(lat,lon));
    }
    return out.map(([x,y],i)=>(i?'L':'M')+x.toFixed(2)+','+y.toFixed(2)).join('')+(closed?'Z':'');
  }
  function clipEdge(ring,edge,greater){
    const result=[];
    for(let i=0;i<ring.length;i++){
      const a=ring[(i+ring.length-1)%ring.length],b=ring[i];
      const ai=greater?a[0]>=edge:a[0]<=edge,bi=greater?b[0]>=edge:b[0]<=edge;
      if(ai!==bi)result.push([edge,a[1]+(b[1]-a[1])*(edge-a[0])/(b[0]-a[0])]);
      if(bi)result.push(b);
    }
    return result;
  }
  function area(ring){return ring.reduce((sum,[x,y],i)=>{const [a,b]=ring[(i+1)%ring.length];return sum+x*b-a*y;},0)/2;}
  function clippedRings(coords){
    if(coords.length<3)return [];
    const ring=[];
    for(const [lng,lat] of coords){
      let lon=Math.max(-180,Math.min(180,lng));
      if(ring.length){
        const prev=ring[ring.length-1][0];
        while(lon-prev>180.00001)lon-=360;
        while(lon-prev< -180.00001)lon+=360;
      }
      ring.push([lon,lat]);
    }
    // Antarctica's encircling coastline includes the south pole.
    const first=ring[0],last=ring[ring.length-1];
    if(Math.abs(last[0]-first[0])>180){
      const pole=ring.reduce((sum,p)=>sum+p[1],0)<0?-90:90;
      ring.push([last[0],pole],[first[0],pole]);
    }
    let min=Infinity,max=-Infinity;
    for(const p of ring){min=Math.min(min,p[0]);max=Math.max(max,p[0]);}
    const result=[];
    for(let k=Math.floor((min+180)/360);k<=Math.floor((max+180)/360);k++){
      const shifted=ring.map(([lon,lat])=>[lon-360*k,lat]);
      const cut=clipEdge(clipEdge(shifted,-180,true),180,false);
      if(cut.length>=3&&Math.abs(area(cut))>1e-11)result.push([...cut,cut[0]]);
    }
    return result;
  }
  function decode(topo){
    if(!topo?.arcs||!topo?.objects?.land)throw new Error("Invalid land data");
    const t=topo.transform;
    const arcs=topo.arcs.map(arc=>{
      let x=0,y=0;
      return arc.map(([a,b])=>{
        if(!t)return [a,b];
        x+=a;y+=b;
        return [x*t.scale[0]+t.translate[0],y*t.scale[1]+t.translate[1]];
      });
    });
    const stitch=ids=>ids.flatMap((id,i)=>{const arc=id<0?[...arcs[~id]].reverse():arcs[id];return i?arc.slice(1):arc;});
    function polygons(g){
      if(g.type==="GeometryCollection")return g.geometries.flatMap(polygons);
      if(g.type==="MultiPolygon")return g.arcs.map(p=>p.map(stitch));
      if(g.type==="Polygon")return [g.arcs.map(stitch)];
      return [];
    }
    return {arcs,polygons};
  }
  const projectedRings=polygons=>polygons.flatMap(p=>p.flatMap(clippedRings));
  const topoPath=topo=>{const d=decode(topo);return projectedRings(d.polygons(topo.objects.land)).map(p=>line(p)).join("");};
  function borderLine(coords){
    const segments=[[]];
    for(const point of coords){
      const segment=segments[segments.length-1],prev=segment[segment.length-1];
      if(prev&&Math.abs(prev[0]-point[0])>180){
        const edge=prev[0]>0?180:-180,other=point[0]+(prev[0]>0?360:-360);
        const lat=prev[1]+(point[1]-prev[1])*(edge-prev[0])/(other-prev[0]||1);
        segment.push([edge,lat]);segments.push([[-edge,lat],point]);
      }else segment.push(point);
    }
    return segments.filter(s=>s.length>1).map(s=>line(s,false)).join("");
  }
  function inside(point,ring){
    let hit=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const [x,y]=ring[i],[a,b]=ring[j];
      if((y>point[1])!==(b>point[1])&&point[0]<(a-x)*(point[1]-y)/(b-y)+x)hit=!hit;
    }
    return hit;
  }
  function labelInfo(name,rings){
    let best=null,size=0;
    for(const ring of rings){
      const p=ring.map(([lon,lat])=>project(lat,lon)),a=Math.abs(area(p));
      if(a>size){best=p;size=a;}
    }
    if(!best||size<.0001)return null;
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity,cx=0,cy=0;
    const signed=area(best);
    best.forEach(([x,y],i)=>{
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      const [u,v]=best[(i+1)%best.length],cross=x*v-u*y;
      cx+=(x+u)*cross;cy+=(y+v)*cross;
    });
    const center=[cx/(6*signed),cy/(6*signed)];
    if(!inside(center,best)){
      let candidate=best[0],dist=Infinity;
      for(let i=1;i<12;i++)for(let j=1;j<12;j++){
        const p=[left+(right-left)*i/12,top+(bottom-top)*j/12],d=Math.hypot(p[0]-center[0],p[1]-center[1]);
        if(d<dist&&inside(p,best)){candidate=p;dist=d;}
      }
      center.splice(0,2,...candidate);
    }
    return {name:name==="United States of America"?"United States":name,x:center[0],y:center[1],width:right-left,height:bottom-top,area:size};
  }
  function buildBasemap(topo){
    const d=decode(topo),land=projectedRings(d.polygons(topo.objects.land)).map(p=>line(p)).join("");
    const countries=topo.objects.countries?.geometries||[],owners=new Map(),fills=Array.from({length:6},()=>""),labels=[];
    countries.forEach((country,index)=>{
      const rings=projectedRings(d.polygons(country)),name=country.properties?.name||"";
      const hash=Array.from(name).reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),0)>>>0;
      fills[hash%fills.length]+=rings.map(p=>line(p)).join("");
      const label=labelInfo(name,rings);if(label&&name)labels.push(label);
      country.arcs.flat(Infinity).forEach(id=>{const a=id<0?~id:id,previous=owners.get(a);if(previous===undefined)owners.set(a,index);else if(previous!==index)owners.set(a,-1);});
    });
    const borders=[...owners].filter(([,owner])=>owner===-1).map(([id])=>borderLine(d.arcs[id])).join("");
    return {land,fills,borders,labels:labels.sort((a,b)=>b.area-a.area)};
  }
  let basePromise=null;
  function loadBasemap(){
    if(!basePromise)basePromise=global.fetch("/assets/world-atlas-countries-50m.json?v=atlasrefine1")
      .then(response=>{if(!response.ok)throw new Error("Map unavailable");return response.json();})
      .then(buildBasemap).catch(error=>{basePromise=null;throw error;});
    return basePromise;
  }
  function fallbackLand(){
    return global.logosAtlasLand?global.logosAtlasLand.split("Z").filter(Boolean).map(ring=>{
      const pts=[...ring.matchAll(/[ML]([-\d.]+),([-\d.]+)/g)].map(m=>[+m[1]*.36-180,90-+m[2]*.36]);
      return line([...pts,pts[0]]);
    }).join(""):"";
  }
  const worldOutline=line([[-180,-90],[-180,90],[180,90],[180,-90],[-180,-90]]);
  const graticule=[];
  for(let lon=-150;lon<=150;lon+=30)graticule.push(line([[lon,-90],[lon,90]],false));
  for(let lat=-60;lat<=60;lat+=30)graticule.push(line([[-180,lat],[180,lat]],false));
  const waters=[["North Pacific Ocean",18,-145],["North Atlantic Ocean",25,-39],["South Pacific Ocean",-24,-120],["South Atlantic Ocean",-24,-15],["Indian Ocean",-23,78]];
  function visibleLabels(base,view,pixelScale,markers){
    const scale=view.z*pixelScale,unit=1/scale,used=markers.map(m=>({x:m.x,y:m.y,w:44*unit,h:40*unit}));
    const labels=[];
    function add(label,font,type,fit=false){
      const w=label.name.length*font*.57*unit,h=font*1.3*unit;
      if(fit&&(label.width<w*1.05||label.height<h))return;
      const x=label.x,y=label.y;
      if(x*view.z+view.x<0||x*view.z+view.x>W||y*view.z+view.y<0||y*view.z+view.y>H)return;
      if(used.some(b=>Math.abs(x-b.x)<(w+b.w)/2+3*unit&&Math.abs(y-b.y)<(h+b.h)/2+3*unit))return;
      used.push({x,y,w,h});labels.push({...label,font:font*unit,type});
    }
    if(base)for(const label of base.labels)add(label,view.z<2?10:11,"country",true);
    if(view.z<3)for(const [name,lat,lon] of waters){const [x,y]=project(lat,lon);add({name,x,y},11,"water");}
    if(view.z>=3)for(const marker of markers){
      if(marker.places.length!==1)continue;
      const name=marker.places[0].name.split(",")[0];
      add({name,x:marker.x,y:marker.y+30*unit},11,"place");
    }
    return labels;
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
      [pixelScale,setPixelScale]=React.useState(1);
    const [base,setBase]=React.useState(null),[mapStatus,setMapStatus]=React.useState("loading");
    const fallback=React.useMemo(fallbackLand,[]);
    React.useEffect(()=>{let active=true;loadBasemap().then(data=>{if(active){setBase(data);setMapStatus("ready");}}).catch(()=>{if(active)setMapStatus("offline");});return ()=>{active=false;};},[]);
    const geography=React.useMemo(()=>h("g",{className:"origin-geography","aria-hidden":true},
      h("path",{d:worldOutline,className:"origin-ocean",vectorEffect:"non-scaling-stroke"}),
      h("path",{d:base?.land||fallback,className:"origin-land",fillRule:"evenodd",vectorEffect:"non-scaling-stroke"}),
      base&&base.fills.map((d,i)=>h("path",{key:i,d,className:"origin-country tone-"+i,fillRule:"evenodd"})),
      base&&h("path",{d:base.borders,className:"origin-borders",vectorEffect:"non-scaling-stroke"}),
      h("g",{className:"origin-grid"},graticule.map((d,i)=>h("path",{key:i,d,vectorEffect:"non-scaling-stroke"})))),[base,fallback]);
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
      return ()=>{observer?.disconnect();if(element.open)element.close();};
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
    const labels=React.useMemo(()=>visibleLabels(base,view,pixelScale,markers),[base,view,pixelScale,markers]);
    const readBtn=h("button",{type:"button",className:"origin-highlight"+(highlight?" active":""),"aria-pressed":highlight,onClick:()=>setHighlight(value=>!value)},h("span",{"aria-hidden":true},"✦")," Highlight read",h("span",{className:"origin-switch","aria-hidden":true}));
    return h("dialog",{className:"origin-dialog",ref:dialog,onCancel:e=>{e.preventDefault();close();},onClick:e=>{if(e.target===e.currentTarget)close();},"aria-labelledby":"origin-map-title"},
      h("div",{className:"origin-shell"},
        h("header",{className:"origin-header"},
          h("div",{className:"origin-heading"},h(Globe,{React}),h("div",null,h("h2",{id:"origin-map-title"},"Literary atlas"),h("p",null,located+" located · "+all.length+" works · "+read+" read"))),
          h("button",{type:"button",className:"origin-close","aria-label":"Close literary atlas",onClick:close},"×")),
        h("div",{className:"origin-toolbar"},h("input",{type:"search",placeholder:"Search works, authors or places",value:q,"aria-label":"Search literary atlas",onChange:e=>{setQ(e.target.value);select(null);setView({z:1,x:0,y:0});}}),readBtn),
        h("div",{className:"origin-content"},
          h("section",{className:"origin-map-panel","aria-label":"Interactive world map"},
            h("div",{className:"origin-map-frame"},
              h("svg",{ref:svg,viewBox:"0 0 "+W+" "+H,className:"origin-map-svg",tabIndex:0,role:"group","aria-label":"World map. Scroll or pinch to zoom; drag to pan. Use plus, minus or arrow keys.",
                onPointerDown:pointerDown,onPointerMove:pointerMove,onPointerUp:pointerUp,onPointerCancel:pointerUp,
                onPointerLeave:e=>{if(!svg.current.hasPointerCapture(e.pointerId))pointerUp(e);},
                onKeyDown:e=>{if(e.key==="+"||e.key==="="){e.preventDefault();zoom(1.6);}else if(e.key==="-"){e.preventDefault();zoom(1/1.6);}else if(e.key.startsWith("Arrow")){e.preventDefault();changeView(v=>({...v,x:v.x+(e.key==="ArrowLeft"?90:e.key==="ArrowRight"?-90:0),y:v.y+(e.key==="ArrowUp"?90:e.key==="ArrowDown"?-90:0)}));}}},
                h("rect",{width:W,height:H,className:"origin-water-margin"}),
                h("g",{transform:"translate("+view.x+" "+view.y+") scale("+view.z+")"},
                  geography,
                  labels.map(label=>h("text",{key:label.type+label.name,x:label.x,y:label.y,className:"origin-"+label.type+"-label",textAnchor:"middle",dominantBaseline:"central",fontSize:label.font},label.name)),
                  markers.map(cluster=>{
                    const rows=cluster.places.flatMap(p=>p.rows),count=rows.length,nRead=rows.filter(r=>r.read).length;
                    const active=Array.isArray(selection)&&cluster.places.some(p=>selection.includes(p.key));
                    const unit=1/(view.z*pixelScale),radius=(count>19?16:count>5?13:count>1?11:9)*unit;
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
              h("span",{className:"origin-map-credit"},mapStatus==="ready"?h("a",{href:"https://www.naturalearthdata.com/about/terms-of-use/",target:"_blank",rel:"noopener noreferrer"},"Natural Earth · 1:50m"):mapStatus==="loading"?"Loading detailed geography…":"Simplified offline map")),
            h("p",{className:"origin-explanation"},"Pins represent estimated writing or compilation sites, not authors’ birthplaces or story settings. Modern boundaries are shown for orientation. Select a marker to explore works and evidence.")),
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
  const api={Globe,OriginMap,project,records,groups,clusters,completed,topoPath,buildBasemap,clippedRings,visibleLabels};
  if(typeof module==="object"&&module.exports)module.exports=api;
  else global.logosMap=api;
})(typeof window==="object"?window:globalThis);
