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
    const fits = minutes => !prefs.minutes || minutes <= Number(prefs.minutes);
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

  function FolioSettings({React,works,languages,journal,update}) {
    const h=React.createElement;
    const prefs=journal.folioFilters ?? {};
    const set=(field,value)=>update(j=>{
      const next={...j.folioFilters,[field]:value};
      if(value===undefined) delete next[field];
      return {...j,folioFilters:next};
    });
    const values=(field,label=field)=>[...new Map(works.map(w=>[w[field],w[label]]))]
      .sort((a,b)=>a[1].localeCompare(b[1]));
    function choices(field,title,options) {
      const all=options.map(([id])=>id);
      const checked=prefs[field] ?? (field==="status"?["new","started"]:all);
      const choose=ids=>set(field,ids.length===all.length && field!=="status"?undefined:ids);
      return h("details",{key:field},
        h("summary",null,title," · ",checked.length===all.length?"All":checked.length+" / "+all.length),
        h("div",{className:"choice-actions"},["All","None"].map(label=>
          h("button",{type:"button",key:label,onClick:()=>choose(label==="All"?all:[])},label))),
        h("div",{className:"choice-list"},options.map(([id,name])=>
          h("label",{key:id},h("input",{type:"checkbox",checked:checked.includes(id),
            onChange:e=>choose(e.target.checked?[...checked,id]:checked.filter(v=>v!==id))}),name))));
    }
    const count=works.filter(w=>(prefs.status??["new","started"]).includes(status(journal.positions[w.slug])) && edition(w,prefs)).length;
    return h("section",{className:"folio-preferences"},
      h("h3",null,"Folio recommendations"),
      h("p",null,"Languages apply to editions. Excluding a country hides all its works, including translations."),
      h("div",{className:"choice-actions"},
        h("span",{"aria-live":"polite"},count," matching ",count===1?"work":"works"),
        h("button",{type:"button",onClick:()=>update(j=>({...j,folioFilters:undefined}))},"Reset filters")),
      choices("language","Languages",Object.entries(languages).filter(([id])=>works.some(w=>w.language===id))),
      choices("country","Countries of origin",values("country")),
      choices("kind","Kinds",values("kind")),
      choices("authorSlug","Authors",values("authorSlug","authorName")),
      choices("status","Reading status",[["new","Not started yet"],["started","Started"],["read","Read"]]),
      h("label",null,"Reading time",h("select",{value:prefs.minutes||"",onChange:e=>set("minutes",e.target.value)},
        h("option",{value:""},"Any length"),[5,10,15,30,60].map(n=>h("option",{key:n,value:n},"Up to "+n+" min")))),
      h("details",null,h("summary",null,"Year range"),
        ["from","to"].map(key=>h("label",{key},key==="from"?"From":"Through",
          h("input",{type:"number",placeholder:"Any year",value:prefs[key]??"",onChange:e=>set(key,e.target.value)}))),
        h("small",null,"Use negative years for BCE.")),
      h("small",null,"Filters save automatically and only affect Folio."));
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

  return { dismissBackdrop, readDates, ratingOrder, englishCover, edition, recommendations, FolioSettings, sorted, heading, editions, badge, status, unstarted, author, searchField, timeSlider, yearSlider };
})();
