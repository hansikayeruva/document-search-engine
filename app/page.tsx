"use client";
import {useEffect,useMemo,useState,useRef} from "react";
import type {FormEvent,ReactNode,ChangeEvent} from "react";
import {sampleDocuments,validateDocuments,tokenize,MAX_DOCS,MAX_TEXT} from "../lib/search";
import type {Document,SearchResponse,Mode} from "../lib/search";
const STORE="indexlab-demo-v1", defaultQuery="inverted index";
const catPalette:Record<string,string>={"Engineering":"mint","Computer science":"blue","Research notes":"amber","Imported":"purple"};
const fmt=(n:number)=>n.toLocaleString("en-US");
function Icon({name,size=20}:{name:string,size?:number}){
 const shapes:Record<string,ReactNode>={
 logo:<><path d="M3 5h12M3 10h8M3 15h7"/><circle cx="16" cy="15" r="5"/><path d="m20 19 3 3"/></>,
 search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
 folder:<path d="M3 6h7l2 3h9v11H3z"/>,file:<><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/></>,
 upload:<><path d="M12 16V4m-5 5 5-5 5 5M4 15v5h16v-5"/></>,
 plus:<path d="M12 5v14M5 12h14"/>,x:<path d="m6 6 12 12M18 6 6 18"/>,
 layers:<><path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/></>,
 code:<><path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18"/></>,
 chart:<><path d="M4 4v16h16M8 16v-4m5 4V8m5 8V5"/></>,
 check:<path d="m5 12 4 4 10-10"/>,info:<><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
 trash:<><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6"/></>,
 reset:<><path d="M20 8a8 8 0 1 0 0 8m0-8V3m0 5h-5"/></>,
 chevron:<path d="m9 18 6-6-6-6"/>,
 lock:<><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>
 };
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shapes[name]||shapes.file}</svg>
}
function Highlight({value,terms}:{value:string,terms:string[]}){
 const set=new Set(terms);return <>{value.split(/([\p{L}\p{N}]+)/u).map((part,i)=>set.has(part.toLowerCase())?<mark key={i}>{part}</mark>:<span key={i}>{part}</span>)}</>
}
const DocBadge=({category}:{category:string})=><span className={"category "+(catPalette[category]??"gray")}>{category}</span>;
export default function Page(){
 const [documents,setDocuments]=useState<Document[]>(sampleDocuments),[ready,setReady]=useState(false);
 const [query,setQuery]=useState(defaultQuery),[searchRun,setSearchRun]=useState(0),[mode,setMode]=useState<Mode>("all"),[category,setCategory]=useState("All documents");
 const [result,setResult]=useState<SearchResponse|null>(null),[selected,setSelected]=useState<string|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [modal,setModal]=useState<"library"|"add"|"about"|"reset"|null>(null);
 const [newTitle,setNewTitle]=useState(""),[newBody,setNewBody]=useState(""),[newCat,setNewCat]=useState("Imported"),[formError,setFormError]=useState("");
 const fileInput=useRef<HTMLInputElement>(null);const searchInput=useRef<HTMLInputElement>(null);
 useEffect(()=>{try{const raw=localStorage.getItem(STORE);if(raw)setDocuments(validateDocuments(JSON.parse(raw)))}catch{}setReady(true)},[]);
 useEffect(()=>{if(ready){try{localStorage.setItem(STORE,JSON.stringify(documents))}catch{setNotice("Browser storage is full. Changes will last until reload.")}}},[documents,ready]);
 useEffect(()=>{
  if(!ready)return;const controller=new AbortController();setLoading(true);setError("");
  const t=setTimeout(async()=>{try{
   const r=await fetch("/api/search",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({documents,query,mode,category}),signal:controller.signal});
   const raw=await r.json() as SearchResponse & {error?:string};if(!r.ok)throw Error(raw.error||"The search service is unavailable.");
   const data=raw;
   if(controller.signal.aborted)return;
   setResult(data);setSelected(prev=>data.hits.some((h:{id:string})=>h.id===prev)?prev:data.hits[0]?.id??null);setLoading(false);
  }catch(e){if(!controller.signal.aborted){setError(e instanceof Error?e.message:"Search failed.");setResult(null);setLoading(false)}}},130);
  return ()=>{clearTimeout(t);controller.abort()};
 },[documents,query,mode,category,ready,searchRun]);
 useEffect(()=>{if(notice){const t=setTimeout(()=>setNotice(""),4200);return ()=>clearTimeout(t)}},[notice]);
 const categories=useMemo(()=>["All documents",...Array.from(new Set(documents.map(d=>d.category))).sort()],[documents]);
 const hit=result?.hits.find(h=>h.id===selected),doc=documents.find(d=>d.id===selected),stats=result?.stats;
 useEffect(()=>{if(!modal)return;const escape=(e:KeyboardEvent)=>{if(e.key==="Escape")setModal(null)};window.addEventListener("keydown",escape);return()=>window.removeEventListener("keydown",escape)},[modal]);
 const count=(c:string)=>c==="All documents"?documents.length:documents.filter(d=>d.category===c).length;
 const queryTerms=result?.query.terms??tokenize(query);
 function openAdd(){setNewTitle("");setNewBody("");setNewCat("Imported");setFormError("");setModal("add")}
 function addDocument(e:FormEvent){e.preventDefault();try{setDocuments(validateDocuments([...documents,{id:crypto.randomUUID(),title:newTitle,body:newBody,category:newCat,source:"Manual entry"}]));setCategory("All documents");setQuery("");setModal(null);setNotice("Document added to the search index.")}catch(e){setFormError(e instanceof Error?e.message:"Invalid document")}}
 async function addFiles(e:ChangeEvent<HTMLInputElement>){const input=e.target,files=Array.from(input.files??[]);input.value="";if(!files.length)return;
  try{const imported:Document[]=[];for(const f of files){if(!/\.(txt|md|markdown)$/i.test(f.name))throw Error("Please upload plain-text or Markdown files only.");if(f.size>MAX_TEXT*4)throw Error(f.name+" exceeds the text size limit.");const body=await f.text();imported.push({id:crypto.randomUUID(),title:f.name.replace(/\.[^.]+$/,"").slice(0,160),category:"Imported",body,source:f.name})}
   const next=validateDocuments([...documents,...imported]);setDocuments(next);setCategory("All documents");setQuery("");setModal(null);setNotice(imported.length+" document"+(imported.length===1?"":"s")+" added to the search index.");
  }catch(e){setNotice(e instanceof Error?e.message:"Could not import documents.")}}
 function remove(id:string){const next=documents.filter(d=>d.id!==id);setDocuments(next);if(!next.some(d=>d.category===category))setCategory("All documents");setNotice("Document removed.")}
 function reset(){setDocuments(sampleDocuments);setQuery(defaultQuery);setMode("all");setCategory("All documents");setModal(null);setNotice("Sample collection restored.")}
 const suggestions=["BM25 ranking","hash map",'"term frequency"',"API testing"];
 return <div className="shell">
  <aside className="side">
   <div className="brand"><div className="brand-logo"><Icon name="logo" size={27}/></div><div><strong>IndexLab<span>.</span></strong><small>DOCUMENT SEARCH STUDIO</small></div></div>
   <div className="side-section"><p className="eyebrow">WORKSPACE</p><button className="side-link active" onClick={()=>{setModal(null);setCategory("All documents");searchInput.current?.focus()}}><Icon name="search"/>Search explorer</button><button className="side-link" onClick={()=>setModal("library")}><Icon name="folder"/>Document library <span className="side-count">{documents.length}</span></button><button className="side-link" onClick={()=>setModal("about")}><Icon name="code"/>Ranking & API</button></div>
   <div className="side-section corpus"><p className="eyebrow">COLLECTIONS</p>{categories.map(c=><button key={c} className={"collection "+(category===c?"selected":"")} onClick={()=>setCategory(c)}><i className={catPalette[c]??"gray"}/><span>{c}</span><b>{count(c)}</b></button>)}</div>
   <div className="side-bottom"><div className="side-info"><Icon name="layers" size={19}/><strong>Search smarter</strong><p>Real inverted indexing and BM25 relevance ranking, computed by the server.</p><button onClick={()=>setModal("about")}>Explore the engine <Icon name="chevron" size={13}/></button></div><div className="version"><Icon name="lock" size={16}/><span>Demo collection<br/><small>Saved in your browser</small></span></div></div>
  </aside>
  <main className="main">
   <header className="top"><div><span>Workspace</span><Icon name="chevron" size={14}/><strong>Search explorer</strong></div><div className="top-actions"><span className="demo-tag">LIVE DEMO</span><button className="btn ghost" onClick={()=>setModal("reset")}><Icon name="reset" size={16}/>Reset</button></div></header>
   <div className="content">
    <div className="head"><div><div className="kicker"><b/> INFORMATION RETRIEVAL LAB</div><h1>Find what matters<span>.</span></h1><p>Explore a document collection, search with precision, and understand why each result ranks.</p></div><div className="head-actions"><button className="btn secondary" onClick={()=>fileInput.current?.click()}><Icon name="upload" size={18}/>Import TXT / MD</button><button className="btn primary" onClick={openAdd}><Icon name="plus" size={18}/>Add document</button></div></div>
    <input type="file" ref={fileInput} accept=".txt,.md,.markdown,text/plain,text/markdown" multiple onChange={addFiles} hidden/>
    <section className="search-panel">
     <div className="search-field"><Icon name="search" size={23}/><input ref={searchInput} value={query} onChange={e=>setQuery(e.target.value.slice(0,180))} placeholder="Search documents by topic, keyword or phrase" aria-label="Search documents" onKeyDown={e=>{if(e.key==="Enter")setSearchRun(n=>n+1)}}/>{query&&<button className="clear" onClick={()=>{setQuery("");searchInput.current?.focus()}} aria-label="Clear search"><Icon name="x" size={17}/></button>}<button className="btn primary" onClick={()=>setSearchRun(n=>n+1)}>Search</button></div>
     <div className="search-options"><div className="filter"><span>Match:</span><div className="segmented"><button className={mode==="all"?"on":""} aria-pressed={mode==="all"} onClick={()=>setMode("all")}>All terms</button><button className={mode==="any"?"on":""} aria-pressed={mode==="any"} onClick={()=>setMode("any")}>Any term</button></div></div><label className="filter category-select">Collection: <select value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select></label><span className="query-hint"><Icon name="info" size={15}/>Use quotes for exact phrases</span></div>
     <div className="suggestions"><span>Try:</span>{suggestions.map(s=><button key={s} onClick={()=>{setQuery(s);setCategory("All documents")}}>{s}</button>)}</div>
    </section>
    <div className="metrics">
     {[["Documents",fmt(stats?.documents??documents.length),"file","In your collection"],["Vocabulary",stats?fmt(stats.vocabulary):"—","layers","Unique indexed terms"],["Postings",stats?fmt(stats.postings):"—","chart","Term-document entries"],["Candidates",stats?fmt(stats.candidates):"—","search","Retrieved from index"]].map(([label,value,icon,description])=><div className="metric" key={label}><div><span>{label}</span><span className="metric-icon"><Icon name={icon} size={19}/></span></div><strong>{value}</strong><small>{description}</small></div>)}
    </div>
    <div className="work-grid">
     <section className="panel results">
      <div className="panel-head"><div><h2>Search results</h2><p>{loading?"Searching the index…":error?"Search unavailable":<><strong>{stats?.matched??0} {(stats?.matched??0)===1?"result":"results"}</strong> · {query.trim()?"Ranked by BM25 relevance":"Browse all documents"}</>}</p></div><span className="rank-label"><Icon name="chart" size={15}/>BM25 ranking</span></div>
      {error?<div className="empty"><Icon name="info" size={32}/><strong>{error}</strong><p>Adjust your query and try again.</p></div>:!loading&&(!result?.hits.length)?<div className="empty"><Icon name="search" size={34}/><strong>No matching documents</strong><p>Try any-term matching, another collection or a broader query.</p><button className="btn secondary" onClick={()=>{setQuery("");setCategory("All documents")}}>Browse everything</button></div>:<div className={loading?"result-list loading":"result-list"}>{result?.hits.map((h,i)=><button key={h.id} className={"result-card "+(selected===h.id?"selected":"")} aria-pressed={selected===h.id} onClick={()=>setSelected(h.id)}><div className="result-meta"><DocBadge category={h.category}/><small>{h.wordCount} words</small><span className="score"><b>{h.score.toFixed(2)}</b> score</span></div><div className="result-title"><span className="rank">#{i+1}</span><strong>{h.title}</strong><Icon name="chevron" size={17}/></div><p><Highlight value={h.snippet} terms={queryTerms}/></p><div className="match-row">{h.matches.slice(0,6).map(t=><span key={t}>{t}</span>)}{h.matches.length>6&&<span>+{h.matches.length-6}</span>}</div></button>)}</div>}
      <div className="result-foot"><span className={result&&!loading?"server-status live":"server-status"}><i/>{loading?"Querying server":result?"Results generated by server":"No results"}</span><button onClick={()=>setModal("about")}>How ranking works</button></div>
     </section>
     <aside className="right">
      <section className="panel detail"><div className="panel-head"><div><h2>Result inspector</h2><p>Understand the match</p></div><span className="metric-icon"><Icon name="file"/></span></div>
       {doc&&hit?<><DocBadge category={doc.category}/><h3>{doc.title}</h3><div className="detail-text"><Highlight value={doc.body} terms={queryTerms}/></div><div className="detail-score"><div><span>Relevance score</span><strong>{hit.score.toFixed(2)}</strong></div><small>Relative to this query; higher ranks first.</small></div><h4>Term contributions</h4>{hit.termScores.length?<div className="contributions">{hit.termScores.map(t=><div key={t.term}><div><strong>{t.term}</strong><span>{t.frequency}× · {t.score.toFixed(2)}</span></div><div className="bar"><i style={{width:`${Math.min(100,t.score/(hit.score||1)*100)}%`}}/></div></div>)}</div>:<p className="small-note">Enter keywords to see individual score contributions.</p>}</>:<div className="empty"><Icon name="file" size={32}/><strong>Select a result</strong><p>Its full text and relevance breakdown will appear here.</p></div>}
      </section>
      <section className="panel index-panel"><div className="panel-head"><div><h2>Inside the index</h2><p>Query execution statistics</p></div><span className="metric-icon"><Icon name="layers"/></span></div>
       <div className="execution"><div><span>Corpus size</span><b>{stats?fmt(stats.naiveDocuments):"—"} documents</b></div><div><span>Candidate set</span><b>{stats?fmt(stats.candidates):"—"} documents</b></div><div><span>Posting visits / lookups</span><b>{stats?fmt(stats.postingsVisited):"—"}</b></div></div>
       <div className="index-note"><Icon name="info" size={18}/><p>These are observed operation counts, not a latency benchmark. The demo builds an index per request.</p></div><button className="text-btn" onClick={()=>setModal("about")}>Read architecture <Icon name="chevron" size={15}/></button>
      </section>
     </aside>
    </div>
    <footer><span>IndexLab · Portfolio demonstration · Synthetic document collection</span><span><Icon name="lock" size={14}/>No sensitive uploads; text is sent to the server for retrieval.</span></footer>
   </div>
  </main>
  {modal&&<div className="overlay" onClick={()=>setModal(null)}><div className={"modal "+(modal==="library"?"wide":"")} role="dialog" aria-modal="true" aria-label={modal==="add"?"Add document":modal==="library"?"Document library":"About IndexLab"} onClick={e=>e.stopPropagation()}><div className="modal-head"><h2>{modal==="library"?"Document library":modal==="add"?"Add a document":modal==="reset"?"Restore sample collection?":"How IndexLab works"}</h2><button className="clear" aria-label="Close dialog" onClick={()=>setModal(null)}><Icon name="x"/></button></div>
   {modal==="library"&&<><p className="modal-sub">{documents.length} of {MAX_DOCS} documents · Text is saved locally and re-indexed by the server.</p><div className="library-list">{documents.map(d=><div key={d.id}><span className="metric-icon"><Icon name="file" size={17}/></span><div><strong>{d.title}</strong><small>{d.category} · {tokenize(d.body).length} words</small></div><button className="clear" title={"Remove "+d.title} aria-label={"Remove "+d.title} onClick={()=>remove(d.id)}><Icon name="trash" size={18}/></button></div>)}</div><div className="modal-actions"><button className="btn secondary" onClick={()=>fileInput.current?.click()}><Icon name="upload" size={17}/>Import</button><button className="btn primary" onClick={openAdd}>Add document</button></div></>}
   {modal==="add"&&<form onSubmit={addDocument}><p className="modal-sub">Use sample or non-sensitive text. Up to {fmt(MAX_TEXT)} characters per document.</p><label>Title<input value={newTitle} maxLength={160} onChange={e=>setNewTitle(e.target.value)} required placeholder="e.g. Search systems notes"/></label><label>Collection<select value={newCat} onChange={e=>setNewCat(e.target.value)}>{["Imported","Engineering","Computer science","Research notes"].map(c=><option key={c}>{c}</option>)}</select></label><label>Document text<textarea value={newBody} maxLength={MAX_TEXT} onChange={e=>setNewBody(e.target.value)} placeholder="Paste your document text here…" rows={7} required/></label><p className="counter">{fmt(newBody.length)} / {fmt(MAX_TEXT)} characters</p>{formError&&<p className="form-error">{formError}</p>}<div className="modal-actions"><button className="btn secondary" type="button" onClick={()=>setModal(null)}>Cancel</button><button className="btn primary" type="submit">Add to index</button></div></form>}
   {modal==="reset"&&<><p className="modal-sub">This replaces this browser’s document collection with the 12 synthetic sample documents. Imported and manually added documents are removed.</p><div className="modal-actions"><button className="btn secondary" onClick={()=>setModal(null)}>Cancel</button><button className="btn primary" onClick={reset}>Restore demo</button></div></>}
   {modal==="about"&&<div className="about"><p>IndexLab is a full-stack information retrieval demo. The client sends the current document collection and query to a stateless search API.</p><ol><li><strong>Tokenize.</strong> Normalize Unicode letters and numbers.</li><li><strong>Index.</strong> Map tokens to postings containing document IDs and frequencies.</li><li><strong>Retrieve.</strong> Intersect or union posting lists; apply exact phrase and category checks.</li><li><strong>Rank.</strong> Score candidates with BM25 (k1 = 1.2, b = 0.75), then sort by score.</li></ol><p>Each result explains its term contribution. Scores are comparable within a query, not a confidence percentage. Documents are stored only on this browser; search requests contain document text, so use non-sensitive data.</p><a href="/api/search" target="_blank" rel="noreferrer" className="text-btn">View API status <Icon name="code" size={16}/></a></div>}
  </div></div>}
  {notice&&<div className="toast" role="status"><Icon name="info" size={20}/>{notice}<button className="clear" onClick={()=>setNotice("")} aria-label="Dismiss notification"><Icon name="x" size={17}/></button></div>}
 </div>
}
