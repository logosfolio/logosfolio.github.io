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
    if (typeof id!=="string" || !id.startsWith("manual:") || !title || title.length>200 || author.length>150 ||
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

  // Manual entries are stored as one aggregate per book and local date.
  // Mutations only adjust that aggregate, preserving automatic reader credits.
  function manualEntries(journal,id) {
    return Object.entries(journal.days).filter(([,entry])=>entry.activity?.[id])
      .map(([day,entry])=>({day,...entry.activity[id]})).sort((a,b)=>b.day.localeCompare(a.day));
  }
  function validDate(day,today) {
    return /^\d{4}-\d{2}-\d{2}$/.test(day) && !isNaN(dateOf(day)) && localDay(dateOf(day))===day && day<=today;
  }
  function editBook(journal,id,fields,today=localDay()) {
    if (!id?.startsWith("manual:") || !journal.books?.[id]) throw Error("This manual book no longer exists.");
    const title=fields.title?.trim(), author=fields.author?.trim() ?? "", finishedOn=fields.finishedOn;
    if (!title || title.length>200 || author.length>150 || finishedOn && !validDate(finishedOn,today) ||
      fields.rating!=null && ![1,2,3,4,5].includes(fields.rating)) throw Error("Enter a title and a valid completion date.");
    const updated={...journal.books[id],title,author};
    if (finishedOn) {updated.finishedOn=finishedOn;if(fields.rating!=null)updated.rating=fields.rating;else delete updated.rating}
    else {delete updated.finishedOn;delete updated.rating}
    return {...journal,books:{...journal.books,[id]:updated}};
  }
  function removeReading(journal,id,day) {
    if (!id?.startsWith("manual:") || !journal.books?.[id]) return journal;
    const old=journal.days[day], counts=old?.activity?.[id];
    if (!counts) return journal;
    const activity={...old.activity};delete activity[id];
    const entry={...old,activity,words:Math.max(0,old.words-counts.words)};
    const days={...journal.days};
    if (!entry.words && !Object.keys(activity).length && !Object.values(entry.credited??{}).some(ids=>ids.length) && !entry.short?.length) delete days[day];
    else days[day]=entry;
    return {...journal,days};
  }
  function editReading(journal,id,from,item,today=localDay()) {
    if(!id?.startsWith("manual:") || !journal.books?.[id] || !journal.days[from]?.activity?.[id]) throw Error("This manual reading entry no longer exists.");
    const oldGoal=journal.days[from].goal;
    let next=removeReading(journal,id,from);
    // Preserve the original day's goal while replacing an entry on that day.
    if(item.day===from && !next.days[from] && oldGoal)
      next={...next,days:{...next.days,[from]:{...emptyDay(),goal:oldGoal}}};
    next=addReading(next,{id,day:item.day,pages:item.pages,words:item.words,finished:false},today);
    if(from!==item.day && journal.books[id].finishedOn===from)
      next={...next,books:{...next.books,[id]:{...next.books[id],finishedOn:item.day}}};
    return next;
  }
  function removeBook(journal,id) {
    if (!id?.startsWith("manual:") || !journal.books?.[id]) return journal;
    let next=journal;
    for(const {day} of manualEntries(journal,id)) next=removeReading(next,id,day);
    const books={...next.books};delete books[id];
    return {...next,books};
  }

  const periodLength=period=>period==="week"?7:period==="month"?30:365;
  const chartEnd=(today,selected,period)=>selected<offset(today,1-periodLength(period))?selected:today;
  const bucketContains=(bucket,day)=>bucket.from<=day&&day<=bucket.to;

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
    const length=periodLength(period);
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

  function Dashboard({React,journal,day,works,preview,manage}) {
    const h=React.createElement, [selected,select]=React.useState(day), [month,setMonth]=React.useState(day.slice(0,7)+"-01"),
      [period,setPeriod]=React.useState("month"),[metric,setMetric]=React.useState("words");
    const entries=journal.days, streak=streaks(entries,day), end=chartEnd(day,selected,period), buckets=series(entries,end,period);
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
        h("div",{className:"calendar-content"},h("div",{className:"calendar-grid-block"},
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
        h("div",{className:"stats-calendar-legend"},h("span",null,laurel(h),"Goal met"),h("span",null,h("i",null),"Reading logged"),h("span",null,h("b",null),"Selected day"))),
        h("div",{className:"day-details"},
          h("h3",null,todayActive?"Today · "+dateLabel(selected,{day:"numeric",month:"long"}):dateLabel(selected)),
          h("div",{className:"day-totals"},stat(activityPages(details),"Pages recorded"),stat(details?.words??0,"Words read")),
          worksToday.length?h("ul",{className:"day-books"},...worksToday.map(book=>h("li",{key:book.id},h("div",null,h("strong",null,book.title),h("span",null,book.author)),
            h("div",{className:"day-book-counts"},h("span",null,book.counts?number(book.counts.pages)+" p · "+number(book.counts.words)+" words":"Counts unavailable"),
              !preview&&journal.books?.[book.id]&&h("button",{type:"button",className:"stats-link mini-edit","aria-label":"Edit reading entry for "+book.title,onClick:()=>manage(book.id,selected)},"Edit"))))):h("p",{className:"stats-muted"},"No books logged for this day."),
          legacy&&h("p",{className:"stats-muted"},"Earlier reading records include word totals, but not exact page or per-book counts.")))),
      h("section",{className:"stats-panel"},
        h("div",{className:"stats-panel-heading"},h("h2",null,"Reading activity"),
          h("div",{className:"stats-segments"},...["week","month","year"].map(p=>h("button",{key:p,type:"button","aria-pressed":p===period,onClick:()=>setPeriod(p)},p[0].toUpperCase()+p.slice(1))))),
        h("div",{className:"stats-totals"},stat(sum("words"),"Words"),stat(sum("pages"),"Pages recorded"),stat(sum("laurels"),"Laurels")),
        h("div",{className:"stats-chart-heading"},h("small",null,dateLabel(buckets[0].from,{day:"numeric",month:"short",...period==="year"&&{year:"numeric"}})+" – "+dateLabel(end,{day:"numeric",month:"short",...period==="year"&&{year:"numeric"}})),
          h("div",{className:"stats-segments"},...["words","pages"].map(m=>h("button",{key:m,type:"button","aria-pressed":metric===m,onClick:()=>setMetric(m)},m[0].toUpperCase()+m.slice(1))))),
        h("div",{className:"stats-chart"},
          h("div",{className:"chart-axis","aria-hidden":true},h("span",null,number(max)),h("span",null,number(Math.round(max/2))),h("span",null,"0")),
          h("div",{className:"chart-bars",style:{"--bars":buckets.length}},...buckets.map((b,i)=>{
            const label=(b.from===b.to?dateLabel(b.from):dateLabel(b.from,{day:"numeric",month:"short"})+" – "+dateLabel(b.to,{day:"numeric",month:"short"}))+": "+number(b[metric])+" "+metric+", "+b.laurels+" laurels";
            const active=bucketContains(b,selected);
            return h("button",{key:b.from,type:"button",title:label,"aria-label":label,"aria-pressed":active,className:"chart-column"+(active?" selected":""),onClick:()=>choose(active?selected:b.to)},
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

  function ManualManager({React,journal,day,update,selection,close}) {
    const h=React.createElement,ref=React.useRef(null);
    const [id,setId]=React.useState(selection.id??null);
    const [entryDay,setEntryDay]=React.useState(selection.day??null);
    const book=journal.books?.[id];
    React.useLayoutEffect(()=>{const d=ref.current;d.showModal();return()=>d.close()},[]);
    const list=()=>{setEntryDay(null);setId(null)};
    return h("dialog",{ref,className:"reading-settings manual-reading-dialog manual-manager","aria-label":"Manage manual books",onClose:close,onClick:window.logosLibrary.dismissBackdrop},
      h("div",{className:"journal-heading"},h("h2",null,entryDay&&book?"Edit reading entry":book?"Edit book":"Manage books"),
        h("button",{type:"button","aria-label":"Close manage books",onClick:close},"×")),
      book?h(React.Fragment,null,
        h("div",{className:"manager-navigation"},h("button",{type:"button",className:"stats-link",onClick:entryDay?()=>setEntryDay(null):list},entryDay?"‹ Back to book":"‹ All manual books")),
        entryDay?h(EntryEditor,{key:id+"@"+entryDay,React,journal,id,from:entryDay,day,update,back:()=>setEntryDay(null)}):
          h(BookEditor,{key:id,React,journal,id,day,update,openEntry:setEntryDay,back:list})):
        h("div",{className:"manager-list"},
          ...Object.entries(journal.books??{}).sort(([,a],[,b])=>a.title.localeCompare(b.title)).map(([key,b])=>{
            const entries=manualEntries(journal,key);
            return h("button",{type:"button",className:"manager-book",key,onClick:()=>setId(key)},h("span",null,h("strong",null,b.title),h("small",null,b.author||"Unknown author")),
              h("span",null,b.finishedOn?"Finished":"In progress",h("small",null,entries.length+" reading "+(entries.length===1?"entry":"entries"))),h("i",{"aria-hidden":true},"›"));
          }),
          !Object.keys(journal.books??{}).length&&h("p",{className:"stats-muted"},"No manually added books yet. Use Log reading to add one.")));
  }

  function BookEditor({React,journal,id,day,update,openEntry,back}) {
    const h=React.createElement,book=journal.books[id],entries=manualEntries(journal,id);
    const [title,setTitle]=React.useState(book.title),[author,setAuthor]=React.useState(book.author||""),
      [finishedOn,setFinishedOn]=React.useState(book.finishedOn||""),[rating,setRating]=React.useState(book.rating??null),
      [error,setError]=React.useState(""),[confirm,setConfirm]=React.useState(false);
    const [saved,setSaved]=React.useState(false);
    const field=(label,props)=>h("label",null,label,h("input",props));
    function submit(e){
      e.preventDefault();
      try {
        const fields={title,author,finishedOn,rating};
        editBook(journal,id,fields,day);
        update(j=>editBook(j,id,fields,day));setError("");setSaved(true);
      }catch(err){setSaved(false);setError(err.message)}
    }
    return h(React.Fragment,null,
      h("form",{className:"manual-reading-form",onSubmit:submit},
        field("Title",{required:true,maxLength:200,value:title,onChange:e=>{setTitle(e.target.value);setSaved(false)}}),
        field("Author",{maxLength:150,value:author,onChange:e=>{setAuthor(e.target.value);setSaved(false)}}),
        field("Completion date (optional)",{type:"date",value:finishedOn,max:day,onChange:e=>{setFinishedOn(e.target.value);setSaved(false)}}),
        finishedOn&&h("div",{className:"manual-rating"},h("span",null,"Rating (optional)"),stars(React,{value:rating,onChange:n=>{setRating(n);setSaved(false)},compact:true}),
          rating&&h("button",{type:"button",className:"stats-link",onClick:()=>{setRating(null);setSaved(false)}},"Clear")),
        error&&h("p",{role:"alert"},error),
        h("div",{className:"manager-actions"},h("button",{type:"submit",className:"stats-primary"},"Save book"),saved&&h("span",{role:"status"},"Saved"))),
      h("section",{className:"manager-entries"},
        h("h3",null,"Reading entries"),
        entries.length?entries.map(e=>h("div",{key:e.day,className:"manager-entry"},
          h("div",null,h("strong",null,dateLabel(e.day)),h("small",null,number(e.pages)+" pages · "+number(e.words)+" words")),
          h("button",{type:"button",className:"stats-link",onClick:()=>openEntry(e.day),"aria-label":"Edit entry for "+dateLabel(e.day)},"Edit"))):
          h("p",{className:"stats-muted"},"No reading entries for this book.")),
      confirm?h("div",{className:"manager-confirm",role:"alert"},
        h("p",null,"Delete “"+book.title+"” and all "+entries.length+" reading "+(entries.length===1?"entry":"entries")+"? Its reading totals will be removed from the calendar, graphs and Bibliotheca."),
        h("div",{className:"manager-actions"},h("button",{type:"button",className:"stats-danger",onClick:()=>{update(j=>removeBook(j,id));back()}},"Delete book and entries"),
          h("button",{type:"button",className:"stats-link",onClick:()=>setConfirm(false)},"Cancel"))):
        h("button",{type:"button",className:"stats-danger",onClick:()=>setConfirm(true)},"Delete book"));
  }

  function EntryEditor({React,journal,id,from,day,update,back}) {
    const h=React.createElement,original=journal.days[from]?.activity?.[id];
    const [date,setDate]=React.useState(from),[pages,setPages]=React.useState(original?.pages??0),[words,setWords]=React.useState(original?.words??0),
      [error,setError]=React.useState(""),[confirm,setConfirm]=React.useState(false);
    const field=(label,props)=>h("label",null,label,h("input",props));
    function submit(e){
      e.preventDefault();
      try{
        const item={day:date,pages,words};
        editReading(journal,id,from,item,day);
        update(j=>editReading(j,id,from,item,day));back();
      }catch(err){setError(err.message)}
    }
    if(!original)return h("p",{className:"stats-muted"},"This entry no longer exists.");
    const merge=date!==from&&journal.days[date]?.activity?.[id];
    return h(React.Fragment,null,
      h("p",{className:"manager-entry-title"},journal.books[id].title),
      h("form",{className:"manual-reading-form",onSubmit:submit},
        field("Reading date",{required:true,type:"date",value:date,max:day,onChange:e=>setDate(e.target.value)}),
        h("div",{className:"manual-counts"},field("Pages read",{type:"number",min:0,step:1,required:true,value:pages,onChange:e=>setPages(e.target.value)}),
          field("Words read",{type:"number",min:0,step:1,required:true,value:words,onChange:e=>setWords(e.target.value)})),
        merge&&h("p",{className:"stats-muted"},"Entries for this book on the same date will be combined."),
        error&&h("p",{role:"alert"},error),
        h("button",{type:"submit",className:"stats-primary"},"Save entry")),
      confirm?h("div",{className:"manager-confirm",role:"alert"},h("p",null,"Delete this reading entry? Its pages and words will be removed; the book itself will remain."),
        h("div",{className:"manager-actions"},h("button",{type:"button",className:"stats-danger",onClick:()=>{update(j=>removeReading(j,id,from));back()}},"Delete entry"),
          h("button",{type:"button",className:"stats-link",onClick:()=>setConfirm(false)},"Cancel"))):
        h("button",{type:"button",className:"stats-danger",onClick:()=>setConfirm(true)},"Delete entry"));
  }

  function Bibliotheca({React,journal,works,WorkCover,update,openBook,preview,viewport,manage}) {
    const h=React.createElement,[query,setQuery]=React.useState(""),[order,setOrder]=React.useState("recent");
    const books=sortBooks(finishedBooks(journal,works),order);
    const filtered=books.filter(b=>(b.title+" "+b.author).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
    const coverWidth=window.logosLibrary.coverWidthForCard(window.logosLibrary.atlasCardWidth(viewport));
    return h("div",{className:"bibliotheca"},
      h("div",{className:"library-tools"},h("input",{type:"search",placeholder:"Find a finished book","aria-label":"Search Bibliotheca",value:query,onChange:e=>setQuery(e.target.value)}),
        h("label",{className:"ratings-sort"},"Sort by",h("select",{value:order,onChange:e=>setOrder(e.target.value)},...[["recent","Date · newest"],["oldest","Date · oldest"],["high","Rating · highest"],["low","Rating · lowest"]].map(([v,l])=>h("option",{key:v,value:v},l))))),
      h("div",{className:"library-count"},number(filtered.length)+" finished "+(filtered.length===1?"work":"works")),
      filtered.length?filtered.map(b=>{
        const rate=value=>update(j=>b.external?setBookRating(j,b.id,value):works.setRating(j,b.id,value));
        const cover=h(WorkCover,{work:b.work,width:coverWidth});
        return h("article",{key:b.id,className:"bibliotheca-book",style:{"--cover-width":coverWidth+"px","--cover-height":coverWidth*1.43+"px"}},
          b.external||preview?h("div",{className:"library-cover"},cover):h("button",{type:"button",className:"library-cover","aria-label":"Read "+b.title,onClick:e=>openBook(e.currentTarget,b.id)},cover),
          h("div",{className:"library-book-info"},h("h2",null,b.title),h("span",{className:"library-author"},b.author),
            h("time",null,b.date.label),b.counts&&h("small",null,number(b.counts.pages)+" pages · "+number(b.counts.words)+" words"),
            h("div",{className:"library-rating"},stars(React,{value:b.rating,onChange:rate,label:"Rate "+b.title,compact:true,disabled:preview}),
              h("div",{className:"library-rating-actions"},
                b.rating&&!preview&&h("button",{type:"button",className:"stats-link",onClick:()=>rate(undefined)},"Clear"),
                b.external&&!preview&&h("button",{type:"button",className:"stats-link",onClick:()=>manage(b.id),"aria-label":"Edit "+b.title},"Edit book")))));
      }):h("p",{className:"stats-muted"},query?"No matching finished books.":"Finish a book in Logos or log an external book to start your Bibliotheca."));
  }

  // Stable per title, independent of the binding colour and of render order.
  const ornamentDesigns=[
    null,
    "M0 13V0H13M0 9Q6 6 9 0M2 8Q2 3 8 2M2 5Q5 5 5 2M0 13q3-4 6-3M13 0q-4 3-3 6",
    "M0 11V0H11M0 6L6 0M2 8L8 2M4 4l2-2L8 4 6 6Z",
    "M0 12V0H12M0 10Q9 10 6 4Q3 0 3 5Q3 8 7 7M10 0Q10 9 4 6",
    "M0 11V0H11M0 7H3V3H7V0M2 10H5V5H10V2",
    "M0 11V0H11M0 7Q4 4 7 0M2 2L5 1 4 4 1 5Z M4 7Q7 4 10 5Q9 8 4 7Z",
    "M0 11V0H11M0 5Q4 5 5 0M1 8Q8 8 8 1M3 3l2-2 2 2-2 2Z",
  ];
  const ornamentPresets=[[0,0],[0,0],[0,0],[1,2],[1,0],[0,2],[3,4],[4,1],[5,2],[6,4],[2,5],[3,0],[0,6],[4,3],[5,0],[0,5],[6,2],[2,4]];
  function ornamentStyle(slug) {
    let hash=2166136261;
    for(const char of String(slug||""))hash=Math.imul(hash^char.charCodeAt(0),16777619);
    hash^=hash>>>16;hash=Math.imul(hash,0x85ebca6b);hash^=hash>>>13;hash=Math.imul(hash,0xc2b2ae35);hash^=hash>>>16;
    return ornamentPresets[(hash>>>0)%ornamentPresets.length];
  }
  function ornaments(React,color,slug) {
    const h=React.createElement,[outer,inner]=ornamentStyle(slug);
    if(!outer&&!inner)return null;
    const corners=(inner,design)=>design?[[1,1],[-1,1],[1,-1],[-1,-1]].map(([x,y],i)=>
      h("g",{key:(inner?"inner":"outer")+i,transform:"translate("+(x===1?(inner?12:7):(inner?88:93))+" "+(y===1?(inner?12:7):(inner?131:136))+") scale("+(.72*x)+" "+(.72*y)+")"},
        h("path",{d:ornamentDesigns[design]}))):[];
    return h("div",{className:"binding-ornaments","data-ornament-style":outer+"-"+inner,"aria-hidden":true},h("svg",{viewBox:"0 0 100 143",preserveAspectRatio:"none",fill:"none",stroke:color,strokeWidth:.74,strokeLinecap:"round",strokeLinejoin:"round"},
      ...corners(false,outer),...corners(true,inner)));
  }
  return {creditActivity,activityPages,activityWords,listDay,addReading,setBookRating,manualEntries,editBook,removeBook,editReading,removeReading,chartEnd,bucketContains,streaks,series,finishedBooks,sortBooks,demoJournal,isDemo,persistDemo,stars,Dashboard,AddReading,ManualManager,Bibliotheca,ornaments,ornamentStyle};
})();
