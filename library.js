// Only the library is sorted. Keep recommendations, author bibliographies
// and the order of the underlying catalog untouched.
window.logosLibrary = (() => {
  const order = window.logosRanking ?? [];
  const rank = new Map(order.map((slug, i) => [slug, i]));
  function sorted(works) {
    return [...works].sort(
      (a, b) => (rank.get(a.slug) ?? Infinity) - (rank.get(b.slug) ?? Infinity),
    );
  }
  function heading(React, count) {
    return count;
  }

  function rangeTrack(React, min, max, low, high, format, names, change) {
    const h = React.createElement;
    const percent = value => (value-min)/(max-min)*100 + "%";
    const handles = [true,false].map(lower => {
      const value = lower ? low : high;
      return h("input", {key:String(lower), type:"range", min, max, step:1, value,
        "aria-label":names[lower ? 0 : 1], "aria-valuetext":format(value),
        onChange:event=>change(lower, Number(event.target.value))});
    });
    return h("div", {className:"year-track",
      style:{"--year-start":percent(low),"--year-end":percent(high)},
      onPointerDown:event=>{
        if (event.target !== event.currentTarget) return;
        const rect=event.currentTarget.getBoundingClientRect();
        const value=Math.max(min,Math.min(max,Math.round(min+(event.clientX-rect.left)/rect.width*(max-min))));
        change(Math.abs(value-low)<=Math.abs(value-high), value);
      }}, handles);
  }

  function timeSlider(React, filters, setFilters) {
    const h = React.createElement;
    const low = Number(filters.minutesMin) || 1;
    const high = filters.minutes ? Math.max(...[filters.minutes].flat().map(Number)) : 61;
    const format = value => value === 61 ? "60+ min" : value + " min";
    function change(lower, value) {
      const start = lower ? Math.min(value,high) : low;
      const end = lower ? high : Math.max(value,low);
      setFilters(previous=>({...previous, minutesMin:start===1 ? "" : String(start),
        minutes:end===61 ? "" : [String(end)]}));
    }
    return h("div", {className:"year-slider time-slider"},
      h("span", null, format(low), " – ", format(high)),
      rangeTrack(React,1,61,low,high,format,["Minimum reading time","Maximum reading time"],change));
  }

  function yearSlider(React, filters, setFilters, works) {
    const h = React.createElement;
    const min = Math.min(...works.map(work=>work.year));
    const max = Math.max(...works.map(work=>work.yearEnd ?? work.year));
    const clamp = value=>Math.max(min, Math.min(max, value));
    const read = (field, era, fallback)=>filters[field]
      ? clamp(Number(filters[field]) * (filters[era] === "BCE" ? -1 : 1)) : fallback;
    const low = read("yearMin","fromEra",min);
    const high = read("yearMax","throughEra",max);
    const label = year=>Math.abs(year || 1) + (year < 0 ? " BCE" : " CE");
    function change(lower, year) {
      const value = lower ? Math.min(year, high) : Math.max(year, low);
      const field = lower ? "yearMin" : "yearMax";
      const era = lower ? "fromEra" : "throughEra";
      const atEdge = lower ? value === min : value === max;
      setFilters(previous=>({...previous, [field]:atEdge ? "" : String(Math.abs(value || 1)),
        [era]:!atEdge && value < 0 ? "BCE" : ""}));
    }
    return h("div", {className:"year-slider"},
      h("span", null, label(low), " – ", label(high)),
      rangeTrack(React,min,max,low,high,label,["Earliest year","Latest year"],change));
  }
  // The flag follows the catalog country. The translation badge represents
  // English regardless of the translator's nationality.
  const flags = {
    Germany: '<path fill="#171719" d="M0 0h30v11H0z"/><path fill="#dc3036" d="M0 11h30v10H0z"/><path fill="#ffce37" d="M0 21h30v13H0z"/>',
    France: '<path fill="#163e85" d="M0 0h10v34H0z"/><path fill="#e13942" d="M20 0h10v34H20z"/>',
    Italy: '<path fill="#00845c" d="M0 0h10v34H0z"/><path fill="#d32e42" d="M20 0h10v34H20z"/>',
    Ireland: '<path fill="#009765" d="M0 0h10v34H0z"/><path fill="#ff883e" d="M20 0h10v34H20z"/>',
    Russia: '<path fill="#204799" d="M0 11h30v10H0z"/><path fill="#d63638" d="M0 21h30v13H0z"/>',
    Czechoslovakia: '<path fill="#cf2839" d="M0 16h30v18H0z"/><path fill="#174682" d="M0 0l16 16L0 32z"/>',
    Spain: '<path fill="#bd142b" d="M0 0h30v34H0z"/><path fill="#ffca28" d="M0 9h30v14H0z"/><path fill="#aa192a" d="M7 14h6v4l-3 2-3-2zM7 13l-1-3 3 1 1-2 1 2 3-1-1 3z"/><path stroke="white" d="M10 14v5m-3-3h6"/>',
    "United Kingdom": '<path fill="#173877" d="M0 0h30v34H0z"/><path stroke="white" stroke-width="6" d="M0 2l30 27M30 2L0 29"/><path stroke="#cb1838" stroke-width="2" d="M0 2l30 27M30 2L0 29"/><path stroke="white" stroke-width="10" d="M15 0v34M0 15h30"/><path stroke="#cb1838" stroke-width="6" d="M15 0v34M0 15h30"/>',
    "United States": '<path stroke="#b41e3e" stroke-width="2.4" d="M0 3h30M0 7.6h30M0 12.2h30M0 16.8h30M0 21.4h30M0 26h30M0 30.6h30"/><path fill="#203967" d="M0 0h16v15.6H0z"/><path stroke="white" stroke-width="1.6" stroke-linecap="round" stroke-dasharray=".1 3.8" d="M4 5h10M6 8.4h9M4 12h10"/>',
    Rome: '<path fill="#8e152a" d="M0 0h30v34H0z"/><g fill="#ffda73"><path d="M15 10l-4-3-6 1 4 6 4 1-2 6 4-2 4 2-2-6 4-1 4-6-6-1zM13 7V5l5 1-2 2z"/><path d="M9 22h12v2H9z"/></g>',
  };

  const crests = new Map();
  function crest(country) {
    const key = country?.startsWith("Roman ") ? "Rome" : country;
    if (!flags[key]) return null;
    if (!crests.has(key)) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 34">
        <defs>
          <path id="rim" d="M2 3Q15 0 28 3V15Q28 26 15 32Q2 26 2 15Z"/>
          <clipPath id="shield"><use href="#rim"/></clipPath>
          <linearGradient id="gold" x2=".75" y2="1">
            <stop stop-color="#fff1ac"/><stop offset=".38" stop-color="#c58731"/>
            <stop offset=".68" stop-color="#ffe59a"/><stop offset="1" stop-color="#bb812a"/>
          </linearGradient>
        </defs>
        <g clip-path="url(#shield)"><rect width="30" height="34" fill="#fffdf6"/>${flags[key]}
          <path fill="#171217" opacity=".1" d="M15 0h15v34H15z"/>
        </g>
        <use href="#rim" fill="none" stroke="url(#gold)" stroke-width="2.3"/>
      </svg>`;
      crests.set(key, "data:image/svg+xml," + encodeURIComponent(svg));
    }
    return crests.get(key);
  }

  function badge(h, country, label) {
    const src = crest(country);
    return src ? h("img", {className:"work-crest", src, width:22, height:25,
      title:label, alt:label, draggable:false}) : h("span", null, label);
  }

  function editions(h, work, language) {
    return h("span", {className:"work-editions"},
      badge(h, work.country, language + " · " + work.country),
      work.translator && badge(h, "United Kingdom", "English translation"));
  }
  function status(position) {
    if (!position) return "new";
    return position.finished || position.completedOnce ? "read" : "started";
  }

  function unstarted(picks, positions) {
    const slugs = picks.slugs.filter(slug => !positions[slug]);
    const current = picks.slugs.slice(picks.index).find(slug => !positions[slug]);
    return {...picks, slugs, index: Math.max(0, slugs.indexOf(current))};
  }

  function author(h, country, name) {
    return h("span", {className:"atlas-author"}, badge(h, country, country), name);
  }

  function searchField(React, Input, props) {
    const h = React.createElement;
    return h("div", {className:"search-field"},
      h(Input, props),
      !!props.value && h("button", {
        type:"button", className:"search-clear", "aria-label":"Clear search",
        title:"Clear search", onMouseDown:event=>event.preventDefault(),
        onClick:()=>props.onChangeText("")
      }, "×"));
  }

  // Omitted fields mean all options. An empty selection means none.
  function edition(work, prefs = {}) {
    const accepts = (key,value) => !prefs[key] || prefs[key].includes(value);
    if (!accepts("country",work.country) || !accepts("kind",work.kind) ||
        !accepts("authorSlug",work.authorSlug) ||
        (prefs.from && (work.yearEnd ?? work.year) < Number(prefs.from)) ||
        (prefs.to && work.year > Number(prefs.to))) return null;
    const fits = minutes => (!prefs.minutesMin || minutes >= Number(prefs.minutesMin)) &&
      (!prefs.minutes || minutes <= Number(prefs.minutes));
    const original = accepts("language",work.language) && fits(work.readingMinutes);
    const translation = !!work.translator && accepts("language","en") &&
      fits(work.translationMinutes ?? work.readingMinutes);
    if (!original && !translation) return null;
    return {original,translation};
  }

  const englishSummaries = {
    "es-elefante":"No one should take a general remark as a personal insult.",
    "es-gusano":"Judge a work by its quality, not by the time it took to make.",
    "es-oso":"Nothing casts more doubt on a work than the applause of fools.",
    "es-zanganos":"It is easy to impress others by quoting and praising the great figures of antiquity. The real merit lies in following their example.",
    "es-campana":"Many earn a reputation for greatness by speaking little and sounding solemn.",
    "es-flautista":"Without knowing the rules of an art, any success is a matter of chance.",
    "es-hormiga":"Some people would rather call a fine work easy to make than give it praise.",
    "es-conejos":"A quarrel over trifles can make us forget what matters most.",
    "es-pato":"Better to know one thing well than many things poorly.",
    "es-cuclillo":"Variety is essential to a work of art.",
    "es-cancion-del-pirata":"In this poem of Spanish Romanticism, a pirate scorns wealth and society’s rules. He prizes freedom above all else."
  };
  function englishCover(work) {
    return {...work,title:work.englishTitle,summaryLanguage:"en",
      summary:englishSummaries[work.slug] ?? work.summary};
  }

  function recommendations(picks,positions,works,prefs) {
    prefs = prefs ?? {};
    const bySlug = new Map(works.map(work=>[work.slug,work]));
    const eligible = slug => {
      const work=bySlug.get(slug);
      return work && (prefs.status ?? ["new","started"]).includes(status(positions[slug])) &&
        edition(work,prefs);
    };
    const slugs=picks.slugs.filter(eligible);
    const current=picks.slugs.slice(picks.index).find(eligible);
    return {...picks,slugs,index:Math.max(0,slugs.indexOf(current))};
  }

  // Adapt Folio's persisted preferences to the shared Atlas range controls.
  function folioRanges(prefs = {}) {
    return {
      minutesMin: prefs.minutesMin || "",
      minutes: prefs.minutes ? [String(prefs.minutes)] : "",
      yearMin: prefs.from ? String(Math.abs(Number(prefs.from))) : "",
      fromEra: Number(prefs.from) < 0 ? "BCE" : "",
      yearMax: prefs.to ? String(Math.abs(Number(prefs.to))) : "",
      throughEra: Number(prefs.to) < 0 ? "BCE" : "",
    };
  }
  function applyFolioRanges(prefs, ranges) {
    const result = {...prefs};
    const year = (value, era) => value ? String(Number(value) * (era === "BCE" ? -1 : 1)) : undefined;
    const fields = {minutesMin:ranges.minutesMin || undefined,
      minutes:ranges.minutes ? String([ranges.minutes].flat()[0]) : undefined,
      from:year(ranges.yearMin,ranges.fromEra),to:year(ranges.yearMax,ranges.throughEra)};
    for (const [key,value] of Object.entries(fields)) {
      if (value === undefined) delete result[key];
      else result[key]=value;
    }
    return result;
  }

  function FolioSettings({React,works,languages,journal,update,Action,Inline,close}) {
    const h=React.createElement;
    const prefs=journal.folioFilters ?? {};
    const [authorsOpen,setAuthorsOpen]=React.useState(false);
    const [authorQuery,setAuthorQuery]=React.useState("");
    const change=transform=>update(j=>{
      const next=transform(j.folioFilters ?? {});
      return {...j,folioFilters:Object.keys(next).length ? next : undefined};
    });
    const set=(field,value)=>change(previous=>{
      const next={...previous};
      if(value===undefined) delete next[field]; else next[field]=value;
      return next;
    });
    const ranges=folioRanges(prefs);
    const setRanges=transform=>change(previous=>applyFolioRanges(previous,transform(folioRanges(previous))));
    const values=(field,label=field)=>[...new Map(works.map(w=>[w[field],[w[field],w[label],field==="authorSlug"?w.country:null]])).values()]
      .sort((a,b)=>a[1].localeCompare(b[1]));
    const defaultStatus=["new","started"];
    function choices(field,title,options) {
      const authors=field==="authorSlug";
      const active=prefs[field] ?? (field==="status"?defaultStatus:options.map(([id])=>id));
      const filtered=authors && authorQuery ? options.filter(([,name])=>name.toLocaleLowerCase().includes(authorQuery.toLocaleLowerCase().trim())):options;
      return h("div",{key:field,className:"folio-filter-group"},
        h("div",{className:"folio-filter-label"},
          h("span",null,title),
          authors && h(Inline,{expanded:authorsOpen,onPress:()=>setAuthorsOpen(!authorsOpen)},
            authorsOpen?"Hide choices":active.length+" of "+options.length+" selected"),
          h(Inline,{onPress:()=>set(field,active.length===options.length?[]:field==="status"?options.map(([id])=>id):undefined)},active.length===options.length?"Select none":"Select all")),
        authors && authorsOpen && h("input",{className:"folio-author-search",type:"search",value:authorQuery,
          placeholder:"Find an author", "aria-label":"Find an author",onChange:e=>setAuthorQuery(e.target.value)}),
        (!authors||authorsOpen) && h("div",{className:"folio-filter-chips"+(authors?" folio-author-chips":"")},
          filtered.map(([id,name,country])=>h(Action,{key:id,active:active.includes(id),label:name,compact:true,
            onPress:()=>{
              const next=active.includes(id)?active.filter(v=>v!==id):[...active,id];
              set(field,field!=="status" && next.length===options.length?undefined:next);
            }},country?author(h,country,name):name)))) ;
    }
    const count=works.filter(w=>(prefs.status??defaultStatus).includes(status(journal.positions[w.slug])) && edition(w,prefs)).length;
    return h("section",{className:"folio-preferences"},
      h("div",{className:"folio-filter-summary"},
        h("span",{"aria-live":"polite"},count," matching ",count===1?"work":"works"),
        h(Inline,{onPress:()=>{update(j=>({...j,folioFilters:undefined}));setAuthorQuery("");}},"Reset filters")),
      choices("status","Reading status",[["new","Not started yet"],["started","Started"],["read","Read"]]),
      choices("language","Edition language",Object.entries(languages).filter(([id])=>works.some(w=>w.language===id || id==="en" && w.translator))),
      choices("country","Country",values("country")),
      choices("kind","Kind",values("kind")),
      choices("authorSlug","Author",values("authorSlug","authorName")),
      h("div",{className:"folio-filter-group"},
        h("div",{className:"folio-filter-label"},h("span",null,"Reading time"),
          (prefs.minutes || prefs.minutesMin) && h(Inline,{onPress:()=>setRanges(r=>({...r,minutes:"",minutesMin:""}))},"Clear reading time")),
        h("div",{className:"folio-filter-chips"},[5,10,15,30,60].map(n=>h(Action,{key:n,compact:true,
          active:Number(prefs.minutes)===n,onPress:()=>setRanges(r=>({...r,minutes:Number(prefs.minutes)===n?"":[String(n)],
            minutesMin:Number(r.minutesMin)>n?String(n):r.minutesMin}))},"Up to "+n+" min"))),
        timeSlider(React,ranges,setRanges)),
      h("div",{className:"folio-filter-group"},
        h("div",{className:"folio-filter-label"},h("span",null,"Year"),
          (prefs.from || prefs.to) && h(Inline,{onPress:()=>setRanges(r=>({...r,yearMin:"",fromEra:"",yearMax:"",throughEra:""}))},"Clear year")),
        yearSlider(React,ranges,setRanges,works)),
      h("div",{className:"folio-filter-footer"},
        h("span",null,"Filters save automatically · Folio only"),
        h(Action,{active:true,stretch:true,onPress:close},"Show recommendations · "+count)));
  }

  // Original fine-line vignettes drawn for the binding's 120 × 92 plate.
  // Specific subjects take precedence over the older broad genre motifs.
  const coverPlates = [
    [/oysters/, // scalloped shell
      "M60 64Q22 60 24 32Q25 18 38 20Q44 7 56 16Q68 8 76 20Q91 16 97 33Q98 60 60 64ZM60 64L30 30M60 64L40 24M60 64L55 18M60 64L70 21M60 64L86 27M60 64L94 41M41 60q19 8 38 0M27 38q10 4 13-6m42 0q3 10 13 6"],
    [/master-cat/, // a boot with a turned cuff
      "M43 15H77L75 24H45ZM48 24L50 44Q42 51 28 53Q20 58 28 64H74L77 54L72 47L73 24M28 60H75M51 28h18M50 44q11 5 23 3M60 29v14m-25 9 8 4M21 18l6 5m62 28 9 2"],
    [/mother-holle/, // falling feathers and snow
      "M46 12Q72 11 75 32Q70 53 44 61Q53 47 43 35Q36 22 46 12ZM46 61L66 20M50 53l-5-15m11 6 12-13m-16 8-7-13m15 3 10-7M24 26v14m-7-7h14m-12-5 10 10m0-10-10 10M90 41v16m-8-8h16m-14-6 12 12m0-12-12 12M29 55v8m-4-4h8"],
    [/frog-and-ox/, // frog in reeds
      "M29 51Q35 38 47 41Q42 22 53 22Q60 22 62 32Q67 22 74 25Q83 28 80 42Q93 47 92 56H72Q63 65 51 57H28ZM50 28h1m22 3h1M52 43q12 8 24 0M43 53l-8 9h15m31-9 9 9H76M21 62V39m0 11-6-7m6 12 7-9M100 62V34m0 16-6-8M18 65h86"],

    [/yellow-wallpaper/, // patterned wallpaper, overlaid with a trailing vine
      "M32 13H88V65H32ZM40 13V65M80 13V65M34 17h4m44 0h4M46 22q14-16 28 0-14 16-28 0Zm14-10v52M46 42q14-16 28 0-14 16-28 0ZM46 62q14-16 28 0M46 32Q57 30 60 39Q63 30 74 32M46 52Q57 50 60 59Q63 50 74 52M48 18l5 4-5 4m24-8-5 4 5 4M48 38l5 4-5 4m24-8-5 4 5 4"],
    [/owl-creek-bridge|bridge/, // a stone bridge over a river
      "M17 41Q60 7 103 41V47Q60 17 17 47ZM17 47V62M103 47V62M32 38V61M88 38V61M40 62V49Q60 29 80 49V62M26 47l-1 13m70-13 1 13M16 64q11-4 22 0t22 0t22 0t22 0M32 67h19m18 0h17M31 36l5 6m9-14 3 7m12-11v8m12-4-3 7m19 1-5 6"],
    [/open-window/, // casement with a distant landscape
      "M29 12H91V64H29ZM34 17H86V59H34ZM60 17V59M34 37H86M26 64H94v4H26ZM35 48l10-8 10 9m11-4 9-6 10 11M34 53Q45 49 59 53M61 53Q74 47 86 53M25 15l-8 8v34l12 7M95 15l8 8v34l-12 7M20 28v24m80-24v24M72 26a4 4 0 1 0 8 0a4 4 0 1 0-8 0"],
    [/telltale-heart/, // heartbeat below the floorboards
      "M60 54C44 43 32 35 34 24C36 14 48 11 60 24C72 11 84 14 86 24C88 35 76 43 60 54ZM17 36h23l7-7 7 16 6-24 7 22 7-7h29M21 60h78M26 64h68M23 16l6-4m62 4-6-4"],
    [/icarus/, // wings approaching the rising sun
      "M60 13a10 10 0 1 0 0 20a10 10 0 1 0 0-20M60 5v4m0 28v4M43 23h-5m44 0h-5M48 11l-4-4m28 4 4-4M56 48Q35 24 17 26Q25 45 51 57M64 48Q85 24 103 26Q95 45 69 57M56 47Q60 44 64 47L66 61L60 67L54 61ZM22 30l21 16M29 43l18 9M98 30L77 46M91 43l-18 9M60 50v12"],
    [/cinder/, // the glass slipper
      "M32 46Q46 49 58 35Q67 25 70 17Q82 18 85 30L82 56H75V40Q62 57 39 60Q24 62 26 52ZM29 53q24 4 42-17M72 18l4 8m-20 8 9 7M22 21v12m-6-6h12M94 39v12m-6-6h12M42 18v8m-4-4h8"],
    [/rumpelstilzchen/, // spinning wheel
      "M62 39a22 22 0 1 0 44 0a22 22 0 1 0-44 0M66 39h36M84 21v36M71 26l26 26m0-26L71 52M84 39l-5 24M57 66h47M28 63l10-36h12l10 36M34 28h20M44 29v-16M37 13h14M51 38l22-8M51 42l23 7M40 51h9"],
    [/pygmalion/, // a carved bust on a plinth
      "M47 64H73V60H47ZM51 59l2-12Q46 43 45 37L43 32 49 28Q47 15 58 12Q71 8 77 21Q80 28 74 40L70 44 69 59M53 25q4-4 8 0m-6 8 4 1M60 39q6 2 10-2M60 44l-6 8m15-3 5 4M46 60H74M43 64H77V68H43ZM49 18q12-6 22 0m-18 2 13-2M26 48l9-9m-15 7 6 6 5-5m55-2 8-10m-11 6 6 6"],
    [/self-reliance|give-it-up|wanderer/, // compass rose, direction and independence
      "M60 12a26 26 0 1 0 0 52a26 26 0 1 0 0-52M60 17l5 16 16 5-16 5-5 16-5-16-16-5 16-5ZM60 24v28M46 38h28M38 16l6 6m38-6-6 6M38 60l6-6m38 6-6-6M60 9v5m0 48v5M31 38h4m50 0h4"],
    [/metamorphoses/, // three stages in flight, from seed to wing
      "M54 31Q36 7 25 17Q20 29 43 38Q22 33 27 52Q34 62 54 44M66 31Q84 7 95 17Q100 29 77 38Q98 33 93 52Q86 62 66 44M60 23v35M56 29Q52 20 46 20M64 29Q68 20 74 20M54 34Q41 18 32 22M54 42Q40 53 32 48M66 34Q79 18 88 22M66 42Q80 53 88 48M60 11v5M21 61h14m50 0h14"],
    [/remarkable-rocket/, // firework and falling sparks
      "M57 53l-2-26L65 17 75 27l-2 18-8 7ZM55 27h20M60 55l-9 12M70 55l8 12M65 55v11M65 17v-8M65 7v-4M45 19l-9-8m49 8 9-8M42 30l-13-1m59 1 13-1M38 46l-9 5m63-5 9 5M27 17v9m-4-4h8M99 15v10m-5-5h10M39 56v8m-4-4h8M91 56v8m-4-4h8"],
    [/village-blacksmith/, // anvil, hammer and forge
      "M24 35H94L85 45H69L64 55H75V64H43V55H54L50 45H35ZM35 40H85M43 64H75M33 24l9-12 14 10-8 12ZM50 28l25 20M29 34l5-5M84 17q-6 4-3 9m5-15q8 9 5 17M94 21l7-7m-4 22 6 2M20 59h13m54 0h13"],
    [/cask-of-amontillado/, // barrel and vaulted cellar
      "M33 61V36Q33 12 60 12T87 36V61M27 61V36Q27 6 60 6T93 36V61M40 42Q60 36 80 42L76 64Q60 70 44 64ZM43 47Q60 51 77 47M44 60Q60 64 76 60M51 43l2 22m7-22v23m9-23-2 22M34 32h12m30 0h11M28 44h11m42 0h11M43 14l7 10m27-10-7 10"],
    [/piece-of-string/, // spool, knot and loose strand
      "M40 23H69V28H40ZM40 56H69V61H40ZM43 28L46 56M66 28L63 56M46 32h18m-18 4h18m-18 4h18m-18 4h18m-18 4h18m-18 4h18M65 44q24-3 17 13c-3 8-21 4-18-4 3-5 12-3 17 1q9 7 20 5M26 18q-7 11 6 16M24 51q-9 7 3 13"],
    [/grapes|atramuzes/, // vine leaves and fruit
      "M60 12Q67 22 61 31M60 19Q38 6 27 23Q43 24 54 20M61 21Q79 8 94 22Q78 27 67 22M62 28q16-5 22 7q5 11-8 18M57 35a7 7 0 1 0 0 14a7 7 0 1 0 0-14M69 35a7 7 0 1 0 0 14a7 7 0 1 0 0-14M51 46a7 7 0 1 0 0 14a7 7 0 1 0 0-14M64 47a7 7 0 1 0 0 14a7 7 0 1 0 0-14M57 57a6 6 0 1 0 0 12a6 6 0 1 0 0-12M37 31l9-5m35 4-7-4"],
    [/hare-and-tortoise/, // a tortoise in motion
      "M27 52Q30 24 56 24Q80 24 90 52ZM39 51Q43 31 56 24Q70 33 77 51M30 41h54M48 30l-10 11 10 10m17-21 12 11-12 10M86 49Q96 36 103 44L101 52H89M98 44h1M37 52l-6 9h12l4-9m27 0 1 9h12l-6-9M28 51l-10-5 7 10M19 65h85"],
    [/elephant|elefante/, // elephant, a monumental animal silhouette
      "M30 54V40Q29 24 45 21H68Q89 19 94 36V55Q91 64 85 59L87 46Q79 51 74 41V63H66l-4-16H46l-4 16H34V45M45 23Q59 26 59 42Q47 51 43 36L45 23M82 33h1M82 42l11 2M23 30q-8 10 7 17M27 66h72"],
    [/monkey-and-the-spectacles/, // spectacles and the act of seeing
      "M22 34Q42 24 53 39L67 39Q78 24 98 34L95 47Q92 58 78 57Q66 56 64 45H56Q54 56 42 57Q28 58 25 47ZM22 34l-8-13m84 13 8-13M29 36Q43 29 50 40L48 48Q40 58 32 49ZM91 36Q77 29 70 40L72 48Q80 58 88 49ZM34 41l8-7m36 8 8-8"],
    [/elegy-written|churchyard|catullus-101/, // memorial and cypress
      "M47 62V33Q47 20 60 16Q73 20 73 33V62ZM52 56h16M55 38h10m-5-5v10M41 62H79V67H41ZM21 61Q18 44 24 29Q27 19 29 15Q39 33 34 50Q32 59 30 61M29 24v37M89 61Q82 43 90 22Q100 40 97 54L94 61M90 30v31M17 67h85"],
    [/prometheus|student|emerson|oretta|cavalcanti|on-his-blindness/, // lamp of learning
      "M38 57Q32 48 42 43L63 39Q76 38 84 47L91 49L84 55H68Q64 63 48 63Q39 63 38 57ZM42 43l-9-10-10 7 6 7 9-1M55 39l5-6 5 6M60 32Q48 23 63 10Q59 20 68 23Q70 29 60 32ZM76 48l9 1M43 57q13 3 21-1M33 67h61"],
    [/little-girls|boys|children|grisha|ransom/, // a rocking horse
      "M39 54L44 42Q35 35 44 26L53 19 61 28 56 37H76L86 48 78 54 70 45H55L48 57M54 21l2-8 5 15M45 31h1M37 36l-12-3-3 8 9 2 9-4M49 54l-6 10m30-13 5 12M20 60Q60 77 100 60M22 60l5 7m71-7-5 7M35 66h50"],
    [/grain-as-big|ilyas|egloga|eclogue/, // wheat in a field
      "M60 67V18M60 29Q42 10 35 21Q43 34 60 35M60 40Q42 25 35 36Q43 48 60 47M60 52Q42 37 35 49Q43 61 60 60M60 29Q78 10 85 21Q77 34 60 35M60 40Q78 25 85 36Q77 48 60 47M60 52Q78 37 85 49Q77 61 60 60M26 66V34m0 8-7-8m7 17 8-10M94 66V34m0 8 7-8m-7 17-8-10M43 64h34"],
    [/figado|truhana|officials|small-fry|saltykov|clerk/, // ledger and coinage
      "M29 21H68V63H29ZM33 26H64V58H33ZM38 27v30m5-25h16m-16 8h16m-16 8h16m-16 8h12M76 47a13 6 0 1 0 26 0a13 6 0 1 0-26 0M76 47v12q13 11 26 0V47M76 53q13 11 26 0M86 45h6m-3-2v4M73 66h32"],
    [/trishkas-caftan/, // fine tailoring and a spool of thread
      "M48 15L31 27 36 42 46 37 43 64H77L74 37 84 42 89 27 72 15 60 23ZM48 15L60 34 72 15M60 34v30M53 38h2m11 0h2M53 48h2m11 0h2M53 58h2m11 0h2M45 58h10m10 0h10M28 65h10m44 0h10"],
    [/gusano|oso|conejos|wolf-and-seven-kids/, // animal tracks
      "M27 36Q22 27 27 24Q31 23 34 29Q40 21 45 26Q48 31 43 37Q53 43 46 50Q37 55 30 48Q20 47 27 36ZM30 15q0-5 4-5t4 5q-2 6-6 3M42 16q1-5 5-4t3 6q-4 4-7 1M69 42Q64 33 69 30Q73 29 76 35Q82 27 87 32Q90 37 85 43Q95 49 88 56Q79 61 72 54Q62 53 69 42ZM72 21q0-5 4-5t4 5q-2 6-6 3M84 22q1-5 5-4t3 6q-4 4-7 1M24 61h24m24 7h23"],
    [/soneto|catullus-1$|amores-1-1$|amores-1-15$|modest-proposal|fear|idleness/, // inkpot and quill
      "M33 54H56V60H33ZM36 54V47Q44 38 53 47V54M39 44V39H50V44M48 47Q62 26 92 11Q91 40 56 49M52 48L84 21M62 38l-1-8m10 2v-8m2 14 11-4M31 64H58M66 59q14-8 31 1M66 64q14-6 30 0"],
  ];
  function coverEngraving(slug) {
    return coverPlates.find(([pattern])=>pattern.test(slug))?.[1];
  }

  function dismissBackdrop(event) {
    const dialog=event.currentTarget;
    if(event.target!==dialog) return;
    const r=dialog.getBoundingClientRect();
    if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom)
      dialog.close();
  }

  function readDates(journal) {
    const completed={};
    for(const [date,day] of Object.entries(journal.days))
      for(const slug of day.short||[]) if(!completed[slug] || date>completed[slug]) completed[slug]=date;
    const dates={};
    for(const [slug,pos] of Object.entries(journal.positions)){
      const day=pos.finishedOn||completed[slug];
      const date=new Date(day?day+"T12:00:00":pos.updated);
      dates[slug]={time:date.getTime()||0,label:isNaN(date)?"Date unavailable":
        (day?"Read ":"Last active ")+date.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})};
    }
    return dates;
  }

  function ratingOrder(dates,order){
    return ([a,left],[b,right])=>{
      if(order==="high"||order==="low"){
        if(!!left.rating!==!!right.rating) return left.rating?-1:1;
        if(left.rating!==right.rating) return (left.rating-right.rating)*(order==="high"?-1:1);
      }
      const x=dates[a].time,y=dates[b].time;
      if(!x||!y) return y-x;
      return (x-y)*(order==="oldest"?1:-1);
    };
  }

  // Shared Atlas/Bibliotheca dimensions, including Atlas's wide two-column list.
  function atlasCardWidth(viewport) {
    const width=Math.min(1120,viewport-(viewport<600?40:72));
    const columns=width>=860?2:1;
    return Math.floor((width-36*(columns-1))/columns);
  }
  function coverWidthForCard(width) {return Math.max(96,Math.min(138,width*.31));}

  return { atlasCardWidth, coverWidthForCard, dismissBackdrop, readDates, ratingOrder, folioRanges, applyFolioRanges, coverEngraving, englishCover, edition, recommendations, FolioSettings, sorted, heading, editions, badge, status, unstarted, author, searchField, timeSlider, yearSlider };
})();
