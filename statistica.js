// Reading analytics extend the version-one journal without rewriting older days.
// Demo journals are generated independently and never passed to the journal writer.
window.logosStats = (() => {
  const demoKey = "logos.web.statistics.preview";
  const number = n => Number(n || 0).toLocaleString("en-GB");
  const localDay = (d = new Date()) => [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
  const dateOf = day => new Date(day+"T12:00:00");
  const offset = (day, delta) => { const d=dateOf(day); d.setDate(d.getDate()+delta); return localDay(d); };
  const dateLabel = (day, options={day:"numeric",month:"long",year:"numeric"}) => dateOf(day).toLocaleDateString("en-GB",options);
  const emptyDay = () => ({words:0,short:[],credited:{},activity:{}});
  const activityPages = entry => Object.values(entry?.activity ?? {}).reduce((sum, item)=>sum+item.pages,0);
  const activityWords = entry => Object.values(entry?.activity ?? {}).reduce((sum, item)=>sum+item.words,0);
  const qualified = entry => window.logosGoals.qualified(entry);

  // Credit a displayed reader page only when at least one group was newly read.
  // A second visit or switching language within that day adds no extra page.
  function creditActivity(entry, slug, newWords, newGroups) {
    if (!newGroups) return entry.activity ?? {};
    const previous = entry.activity?.[slug] ?? {words:0,pages:0};
    return {...entry.activity,[slug]:{words:previous.words+newWords,pages:previous.pages+1}};
  }

  function listDay(entry, loadWork, books={}) {
    if (!entry) return [];
    const entries = new Map(Object.entries(entry.activity ?? {}));
    // Old journal versions retained credited group IDs, but not the side read or
    // the page layout. Identify works without assigning imaginary totals.
    for (const key of Object.keys(entry.credited ?? {})) {
      const slug = key.split("@")[0];
      if (!entries.has(slug)) entries.set(slug, null);
    }
    for (const slug of entry.short ?? []) if (!entries.has(slug)) entries.set(slug,null);
    return [...entries].map(([id,counts])=>{
      const book = books?.[id] ?? loadWork(id);
      return {id,title:book?.englishTitle ?? book?.title ?? id,author:book?.authorName ?? book?.author ?? "",counts};
    });
  }

  function addReading(journal, item, today=localDay()) {
    const {id,day,finished,rating}=item;
    const pages=Number(item.pages), words=Number(item.words), previous=journal.books?.[id];
    const title=previous?.title ?? item.title?.trim(), author=previous?.author ?? item.author?.trim() ?? "";
    if (typeof id!=="string" || !id.startsWith("manual:") || !title ||
        !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(dateOf(day).getTime()) ||
        localDay(dateOf(day))!==day || day>today ||
        !Number.isSafeInteger(pages) || pages<0 || !Number.isSafeInteger(words) || words<0 ||
        pages+words===0 || (rating!=null && ![1,2,3,4,5].includes(rating))) throw Error("Enter a title, a valid reading date, and at least one page or word.");
    const entry=journal.days[day] ?? emptyDay();
    const counts=entry.activity?.[id] ?? {words:0,pages:0};
    const book={...previous,title,author};
    if (finished) {
      book.finishedOn=previous?.finishedOn ?? day;
      if (rating!=null) book.rating=rating;
    }
    const nextEntry={...entry,
      goal:entry.goal ?? (day===today?journal.dailyGoal:undefined) ?? {words:1000,short:true},
      words:entry.words+words,
      activity:{...entry.activity,[id]:{pages:counts.pages+pages,words:counts.words+words}}};
    return {...journal,books:{...journal.books,[id]:book},days:{...journal.days,[day]:nextEntry}};
  }

  function setBookRating(journal,id,value) {
    const prev=journal.books?.[id];
    if (!prev?.finishedOn || (value!=null && ![1,2,3,4,5].includes(value))) return journal;
    const book={...prev};
    if (value==null) delete book.rating; else book.rating=value;
    return {...journal,books:{...journal.books,[id]:book}};
  }

  function streaks(days,today) {
    let current=0, cursor=qualified(days[today])?today:offset(today,-1);
    while (qualified(days[cursor])) { current++;cursor=offset(cursor,-1); }
    let longest=0,run=0,last=null,earned=0;
    for (const key of Object.keys(days).filter(d=>d<=today).sort()) {
      if (!qualified(days[key])) continue;
      run=last===offset(key,-1)?run+1:1; longest=Math.max(longest,run);earned++;last=key;
    }
    return {current,longest,earned};
  }

  function series(days,today,period) {
    const length=period==="week"?7:period==="month"?30:365;
    const size=period==="year"?12:length;
    return Array.from({length:size},(_,i)=>{
      const start=Math.floor(i*length/size), end=Math.floor((i+1)*length/size)-1;
      const from=offset(today,start-length+1), to=offset(today,end-length+1);
      let words=0,pages=0,laurels=0,active=0;
      for (let j=start;j<=end;j++) {
        const entry=days[offset(today,j-length+1)];
        if (entry) { words+=entry.words;pages+=activityPages(entry);laurels+=Number(qualified(entry));active+=Number(entry.words>0||activityPages(entry)>0); }
      }
      return {from,to,words,pages,laurels,active,label:dateLabel(period==="year"?offset(from,Math.floor((end-start)/2)):from,period==="week"?{weekday:"short"}:period==="month"?{day:"numeric"}:{month:"short"})};
    });
  }

  function finishedBooks(journal, works) {
    const dates=window.logosLibrary.readDates(journal);
    const totals={};
    for(const entry of Object.values(journal.days)) for(const [id,counts] of Object.entries(entry.activity ?? {})) {
      const total=totals[id] ?? (totals[id]={words:0,pages:0});total.words+=counts.words;total.pages+=counts.pages;
    }
    const books=Object.entries(journal.positions).filter(([,p])=>p.finished||p.completedOnce).flatMap(([id,p])=>{
      const work=works.loadWork(id);
      if(!work) return [];
      return [{id,work,title:work.englishTitle??work.title,author:work.authorName,rating:p.rating,date:dates[id],counts:totals[id]}];
    });
    for (const [id,b] of Object.entries(journal.books ?? {})) if (b.finishedOn) {
      books.push({id,title:b.title,author:b.author,rating:b.rating,external:true,
        date:{time:dateOf(b.finishedOn).getTime(),label:"Read "+dateLabel(b.finishedOn)},counts:totals[id],
        work:{slug:id,title:b.title,authorName:b.author,kind:"Book",year:"",displayYear:""}});
    }
    return books;
  }

  function sortBooks(books,order) {
    return [...books].sort((a,b)=>{
      if(order==="high"||order==="low"){
        if(!!a.rating!==!!b.rating) return a.rating?-1:1;
        if(a.rating!==b.rating) return (a.rating-b.rating)*(order==="high"?-1:1);
      }
      if(!a.date.time||!b.date.time) return b.date.time-a.date.time;
      return (a.date.time-b.date.time)*(order==="oldest"?1:-1);
    });
  }

  function demoJournal(today, works) {
    const sample={schema:1,days:{},positions:{},notes:[],books:{}};
    const pool=works.loadWorks().filter(w=>w.language==="en" && w.readingMinutes>=2 && w.readingMinutes<=24);
    const external=[
      ["The Hobbit","J. R. R. Tolkien",310,95356],
      ["Pride and Prejudice","Jane Austen",279,122189],
      ["The Stranger","Albert Camus",123,36200],
      ["Meditations","Marcus Aurelius",196,51000],
      ["The Great Gatsby","F. Scott Fitzgerald",180,47000],
      ["The Little Prince","Antoine de Saint-Exupéry",96,16500],
    ];
    let next=0;
    for(let i=0;i<90;i++){
      // A realistic mix of regular reading, missed days and a strong recent streak.
      if(i<78 && (i%9===3||i%13===6||i%17===4)) continue;
      const day=offset(today,i-89), entry=emptyDay();
      entry.goal={words:1000,short:true};
      const part=Math.min(external.length-1,Math.floor(i/15)), id="manual:demo-"+part;
      const [title,author,totalPages,totalWords]=external[part];
      const pages=Math.max(2,Math.round(totalPages/12*(.55+(i*17%9)/10)));
      const words=Math.round(pages*totalWords/totalPages);
      sample.books[id]??={title,author};
      entry.activity[id]={pages,words};entry.words+=words;
      const light=i%11===5 && i<78;
      if((i%5===1 || i===89) && !light){
        const work=pool[(next++*7+5)%pool.length];
        if(work){const count=Math.round(work.readingMinutes*215), p=Math.max(1,Math.ceil(count/350));
          entry.activity[work.slug]={words:count,pages:p}; entry.words+=count;
          sample.positions[work.slug]={version:work.version,finished:true,completedOnce:true,finishedOn:day,rating:3+(i%3),updated:dateOf(day).getTime()};
          if(count<1000)entry.short.push(work.slug);
        }
      }
      if(part!==external.length-1) Object.assign(sample.books[id],{finishedOn:day,rating:4+(part%2)});
      if(light){entry.words=420;entry.activity={[id]:{pages:2,words:420}};}
      sample.days[day]=entry;
    }
    return sample;
  }

  function isDemo(){try{return localStorage.getItem(demoKey)==="1"}catch{return false}}
  function persistDemo(value){try{if(value)localStorage.setItem(demoKey,"1");else localStorage.removeItem(demoKey)}catch{}}

  function stars(React,{value,onChange,label="Rating",compact=false,disabled=false}) {
    const h=React.createElement;
    const points=Array.from({length:5},(_,i)=>{const a=(i*72-90)*Math.PI/180;return [50+35*Math.cos(a),50+35*Math.sin(a)]});
    return h("div",{className:"star-wheel"+(compact?" compact":""),role:"group","aria-label":label},
      h("svg",{viewBox:"0 0 100 100","aria-hidden":true},h("circle",{cx:50,cy:50,r:35}),h("polygon",{points:points.map(p=>p.join(",")).join(" ")})),
      ...points.map(([x,y],i)=>h("button",{key:i,type:"button",className:i+1<=(value??0)?"lit":"","aria-label":label+" "+(i+1)+" out of 5", "aria-pressed":value===i+1,disabled,onClick:()=>onChange(i+1),style:{left:x+"%",top:y+"%"}},i+1<=(value??0)?"★":"☆")),
      h("span",{className:"star-score","aria-live":"polite"},value?value+" / 5":"—"));
  }

  function laurel(h,props={}) {return h("img",{src:"/laurel.svg?v=crest2",alt:"","aria-hidden":true,...props});}

  function Dashboard({React,journal,day,works}) {
    const h=React.createElement, [selected,select]=React.useState(day), [month,setMonth]=React.useState(day.slice(0,7)+"-01"),
      [period,setPeriod]=React.useState("month"),[metric,setMetric]=React.useState("words");
    const entries=journal.days, streak=streaks(entries,day), buckets=series(entries,day,period);
    const sum=key=>buckets.reduce((s,b)=>s+b[key],0);
    const max=Math.max(1,...buckets.map(b=>b[metric]));
    const monthDate=dateOf(month), monthEnd=new Date(monthDate.getFullYear(),monthDate.getMonth()+1,0,12).getDate();
    const weekday=(monthDate.getDay()+6)%7;
    const days=Array.from({length:weekday+monthEnd},(_,i)=>i<weekday?null:offset(month,i-weekday));
    const moveMonth=delta=>{const d=dateOf(month);d.setMonth(d.getMonth()+delta);const next=localDay(d);setMonth(next);const latest=Object.keys(entries).filter(key=>key.startsWith(next.slice(0,7))&&key<=day).sort().at(-1);select(latest??next);};
    const details=entries[selected], worksToday=listDay(details,works.loadWork,journal.books);
    const legacy=details && details.words>activityWords(details);
    const todayActive=selected===day;
    const choose=key=>{select(key);if(key.slice(0,7)!==month.slice(0,7))setMonth(key.slice(0,7)+"-01")};
    const stat=(value,label)=>h("div",{className:"stat-number"},h("strong",null,number(value)),h("span",null,label));
    const streakCard=(value,label)=>h("div",{className:"streak-card"},laurel(h),h("div",null,h("strong",null,number(value)),h("span",null,label)));
    return h("div",{className:"statistica"},
      h("div",{className:"stats-streaks"},streakCard(streak.current,"Current streak · days"),streakCard(streak.longest,"Longest streak · days"),streakCard(streak.earned,"Laurels earned")),
      h("section",{className:"stats-panel calendar-panel"},
        h("div",{className:"stats-panel-heading"},h("h2",null,"Reading calendar"),h("button",{type:"button",className:"stats-link",onClick:()=>choose(day)},"Today")),
        h("div",{className:"stats-month"},h("button",{type:"button","aria-label":"Previous month",onClick:()=>moveMonth(-1)},"‹"),
          h("strong",null,dateLabel(month,{month:"long",year:"numeric"})),
          h("button",{type:"button","aria-label":"Next month",disabled:month.slice(0,7)>=day.slice(0,7),onClick:()=>moveMonth(1)},"›")),
        h("div",{className:"stats-calendar",role:"group","aria-label":"Reading days"},
          ...["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(d=>h("span",{key:d,className:"stats-weekday"},d)),
          ...days.map((key,i)=>key?h("button",{key,type:"button",className:"stats-day"+(qualified(entries[key])?" earned":entries[key]?" active":"")+(selected===key?" selected":""),disabled:key>day,
            "aria-label":dateLabel(key)+(entries[key]?", "+number(entries[key].words)+" words":"")+(qualified(entries[key])?", goal met":""),
            "aria-pressed":key===selected,"aria-current":key===day?"date":undefined,onClick:()=>choose(key)},
              h("span",null,dateOf(key).getDate()),qualified(entries[key])?laurel(h):entries[key]?h("i",null):null)
            :h("span",{key:"blank"+i}))),
        h("div",{className:"stats-calendar-legend"},h("span",null,laurel(h),"Goal met"),h("span",null,h("i",null),"Reading logged"),h("span",null,h("b",null),"Selected day")),
        h("div",{className:"day-details"},
          h("h3",null,todayActive?"Today · "+dateLabel(selected,{day:"numeric",month:"long"}):dateLabel(selected)),
          h("div",{className:"day-totals"},stat(activityPages(details),"Pages recorded"),stat(details?.words??0,"Words read")),
          worksToday.length?h("ul",{className:"day-books"},...worksToday.map(book=>h("li",{key:book.id},h("div",null,h("strong",null,book.title),h("span",null,book.author)),
            h("span",null,book.counts?number(book.counts.pages)+" p · "+number(book.counts.words)+" words":"Counts unavailable")))):h("p",{className:"stats-muted"},"No books logged for this day."),
          legacy&&h("p",{className:"stats-muted"},"Earlier reading records include word totals, but not exact page or per-book counts."))),
      h("section",{className:"stats-panel"},
        h("div",{className:"stats-panel-heading"},h("h2",null,"Reading activity"),
          h("div",{className:"stats-segments"},...["week","month","year"].map(p=>h("button",{key:p,type:"button","aria-pressed":p===period,onClick:()=>setPeriod(p)},p[0].toUpperCase()+p.slice(1))))),
        h("div",{className:"stats-totals"},stat(sum("words"),"Words"),stat(sum("pages"),"Pages recorded"),stat(sum("laurels"),"Laurels")),
        h("div",{className:"stats-chart-heading"},h("small",null,dateLabel(buckets[0].from,{day:"numeric",month:"short"})+" – "+dateLabel(day,{day:"numeric",month:"short"})),
          h("div",{className:"stats-segments"},...["words","pages"].map(m=>h("button",{key:m,type:"button","aria-pressed":metric===m,onClick:()=>setMetric(m)},m[0].toUpperCase()+m.slice(1))))),
        h("div",{className:"stats-chart"},
          h("div",{className:"chart-axis","aria-hidden":true},h("span",null,number(max)),h("span",null,number(Math.round(max/2))),h("span",null,"0")),
          h("div",{className:"chart-bars",style:{"--bars":buckets.length}},...buckets.map((b,i)=>{
            const label=(b.from===b.to?dateLabel(b.from):dateLabel(b.from,{day:"numeric",month:"short"})+" – "+dateLabel(b.to,{day:"numeric",month:"short"}))+": "+number(b[metric])+" "+metric+", "+b.laurels+" laurels";
            return h("button",{key:b.from,type:"button",title:label,"aria-label":label,className:"chart-column",onClick:()=>choose(b.to)},
              h("div",{className:"chart-track"},h("span",{className:"chart-bar",style:{height:(b[metric]/max*100)+"%"}})),
              h("span",{className:"chart-laurel"},b.laurels?laurel(h):null),
              h("small",null,period==="month"&&i%5!==0&&i!==buckets.length-1?"":b.label));
          }))),
        h("div",{className:"stats-chart-legend"},h("span",null,h("i",null),metric==="words"?"Words read":"Pages recorded"),h("span",null,laurel(h),"Days with laurels"))));
  }

  function AddReading({React,journal,day,update,close}) {
    const h=React.createElement,ref=React.useRef(null),[existing,setExisting]=React.useState(""),
      [title,setTitle]=React.useState(""),[author,setAuthor]=React.useState(""),[date,setDate]=React.useState(day),
      [pages,setPages]=React.useState(""),[words,setWords]=React.useState(""),[finished,setFinished]=React.useState(true),
      [rating,setRating]=React.useState(null),[error,setError]=React.useState("");
    React.useLayoutEffect(()=>{const d=ref.current;d.showModal();return()=>d.close()},[]);
    const field=(label,props)=>h("label",null,label,h("input",props));
    function submit(e){
      e.preventDefault();try{
        const item={id:existing||"manual:"+(crypto.randomUUID?.()??Date.now()+"-"+Math.random()),title,author,day:date,pages,words,finished,rating:finished?rating:null};
        addReading(journal,item,day); // Validate before calling the journal updater.
        update(j=>addReading(j,item,day));close();
      } catch(err){setError(err.message)}
    }
    return h("dialog",{ref,className:"reading-settings manual-reading-dialog","aria-label":"Log reading",onClose:close,onClick:window.logosLibrary.dismissBackdrop},
      h("div",{className:"journal-heading"},h("h2",null,"Log reading"),h("button",{type:"button","aria-label":"Close log reading",onClick:close},"×")),
      h("form",{className:"manual-reading-form",onSubmit:submit},
        h("label",null,"Book",h("select",{value:existing,onChange:e=>{setExisting(e.target.value);setRating(null)}},
          h("option",{value:""},"Add a new book"),...Object.entries(journal.books??{}).map(([id,b])=>h("option",{key:id,value:id},b.title)))),
        !existing&&field("Title",{required:true,value:title,maxLength:200,onChange:e=>setTitle(e.target.value),placeholder:"Book title"}),
        !existing&&field("Author",{value:author,maxLength:150,onChange:e=>setAuthor(e.target.value),placeholder:"Author name"}),
        field("Reading date",{type:"date",required:true,value:date,max:day,onChange:e=>setDate(e.target.value)}),
        h("div",{className:"manual-counts"},field("Pages read",{type:"number",min:0,step:1,required:true,value:pages,onChange:e=>setPages(e.target.value),placeholder:"0"}),
          field("Words read",{type:"number",min:0,step:1,required:true,value:words,onChange:e=>setWords(e.target.value),placeholder:"0"})),
        h("label",{className:"manual-checkbox"},h("input",{type:"checkbox",checked:finished,onChange:e=>setFinished(e.target.checked)}),"Finished this book on this date"),
        finished&&h("div",{className:"manual-rating"},h("span",null,"Rating (optional)"),stars(React,{value:rating,onChange:setRating,compact:true})),
        error&&h("p",{role:"alert"},error),
        h("button",{type:"submit",className:"stats-primary"},"Save reading")));
  }

  function Bibliotheca({React,journal,works,WorkCover,update,openBook,preview}) {
    const h=React.createElement,[query,setQuery]=React.useState(""),[order,setOrder]=React.useState("recent");
    const books=sortBooks(finishedBooks(journal,works),order);
    const filtered=books.filter(b=>(b.title+" "+b.author).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
    const coverWidth=typeof innerWidth==="number"&&innerWidth<=560?Math.max(76,Math.min(110,innerWidth*.23)):116;
    return h("div",{className:"bibliotheca"},
      h("div",{className:"library-tools"},h("input",{type:"search",placeholder:"Find a finished book","aria-label":"Search Bibliotheca",value:query,onChange:e=>setQuery(e.target.value)}),
        h("label",{className:"ratings-sort"},"Sort by",h("select",{value:order,onChange:e=>setOrder(e.target.value)},...[["recent","Date · newest"],["oldest","Date · oldest"],["high","Rating · highest"],["low","Rating · lowest"]].map(([v,l])=>h("option",{key:v,value:v},l))))),
      h("div",{className:"library-count"},number(filtered.length)+" finished "+(filtered.length===1?"work":"works")),
      filtered.length?filtered.map(b=>{
        const rate=value=>update(j=>b.external?setBookRating(j,b.id,value):works.setRating(j,b.id,value));
        const cover=h(WorkCover,{work:b.work,width:coverWidth});
        return h("article",{key:b.id,className:"bibliotheca-book"},
          b.external||preview?h("div",{className:"library-cover"},cover):h("button",{type:"button",className:"library-cover","aria-label":"Read "+b.title,onClick:e=>openBook(e.currentTarget,b.id)},cover),
          h("div",{className:"library-book-info"},h("h2",null,b.title),h("span",{className:"library-author"},b.author),
            h("time",null,b.date.label),b.counts&&h("small",null,number(b.counts.pages)+" pages · "+number(b.counts.words)+" words"),
            h("div",{className:"library-rating"},stars(React,{value:b.rating,onChange:rate,label:"Rate "+b.title,compact:true,disabled:preview}),
              b.rating&&!preview&&h("button",{type:"button",className:"stats-link",onClick:()=>rate(undefined)},"Clear"))));
      }):h("p",{className:"stats-muted"},query?"No matching finished books.":"Finish a book in Logos or log an external book to start your Bibliotheca."));
  }

  function ornaments(React,color) {
    const h=React.createElement;
    // Both frames have four mirrored corners, but use contrasting motifs.
    const corners=(inner,path)=>[[1,1],[-1,1],[1,-1],[-1,-1]].map(([x,y],i)=>
      h("g",{key:i,transform:"translate("+(x===1?(inner?12:7):(inner?88:93))+" "+(y===1?(inner?12:7):(inner?131:136))+") scale("+x+" "+y+")"},
        h("path",{d:path})));
    return h("div",{className:"binding-ornaments","aria-hidden":true},h("svg",{viewBox:"0 0 100 143",preserveAspectRatio:"none",fill:"none",stroke:color,strokeWidth:.66,strokeLinecap:"round",strokeLinejoin:"round"},
      ...corners(false,"M0 13V0H13M0 9Q6 6 9 0M2 8Q2 3 8 2M2 5Q5 5 5 2M0 13q3-4 6-3M13 0q-4 3-3 6"),
      ...corners(true,"M0 9V0H9M0 5L5 0M1 4L4 1M2 7L7 2M4 4l1.6-1.6L7.2 4 5.6 5.6Z")));
  }
  return {creditActivity,activityPages,activityWords,listDay,addReading,setBookRating,streaks,series,finishedBooks,sortBooks,demoJournal,isDemo,persistDemo,stars,Dashboard,AddReading,Bibliotheca,ornaments};
})();
