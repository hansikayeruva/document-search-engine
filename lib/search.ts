export type Document = {id:string; title:string; category:string; body:string; source?:string};
export type Mode = "all" | "any";
export type Query = {text:string; terms:string[]; phrases:string[]; mode:Mode; category:string};
export type Hit = {id:string; title:string; category:string; score:number; snippet:string; matches:string[]; termScores:{term:string;frequency:number;score:number}[]; wordCount:number};
export type SearchResponse = {hits:Hit[]; query:Query; stats:{documents:number; vocabulary:number; postings:number; tokens:number; candidates:number; matched:number; postingsVisited:number; naiveDocuments:number}; engine:string};
export const MAX_DOCS=60,MAX_TEXT=12000,MAX_TOTAL=220000;
export const tokenize=(s:string)=>s.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
const normalized=(s:string)=>tokenize(s).join(" ");
export function validateDocuments(value:unknown):Document[]{
 if(!Array.isArray(value)||value.length>MAX_DOCS)throw Error("Use up to 60 documents.");
 const ids=new Set<string>();let total=0;
 return value.map((d:unknown,i)=>{
  if(!d||typeof d!=="object")throw Error("Invalid document "+(i+1));
  const v=d as Record<string,unknown>;
  if(typeof v.id!=="string"||!v.id||v.id.length>120||ids.has(v.id))throw Error("Document IDs must be unique.");
  if(typeof v.title!=="string"||!v.title.trim()||v.title.length>160)throw Error("A document needs a title of up to 160 characters.");
  if(typeof v.category!=="string"||!v.category.trim()||v.category.length>40)throw Error("Invalid category.");
  if(typeof v.body!=="string"||!v.body.trim()||v.body.length>MAX_TEXT)throw Error("Document text must be between 1 and 12,000 characters.");
  ids.add(v.id);total+=v.body.length;
  if(total>MAX_TOTAL)throw Error("The collection is too large.");
  return {id:v.id,title:v.title.trim(),category:v.category.trim(),body:v.body,...(typeof v.source==="string"?{source:v.source.slice(0,120)}:{})};
 });
}
export function parseQuery(text:unknown,mode:unknown="all",category:unknown="All documents"):Query{
 if(typeof text!=="string"||text.length>180)throw Error("Search text must be at most 180 characters.");
 if(mode!=="all"&&mode!=="any")throw Error("Invalid search mode.");
 if(typeof category!=="string"||category.length>40)throw Error("Invalid category filter.");
 const phrases=[...text.matchAll(/"([^"]+)"/g)].map(m=>normalized(m[1])).filter(Boolean);
 if((text.match(/"/g)?.length??0)%2)throw Error("Close the quotation marks for phrase search.");
 return {text:text.trim(),terms:[...new Set(tokenize(text))].slice(0,30),phrases,mode,category};
}
function snippet(body:string,terms:string[]){
 const lower=body.toLowerCase();let at=Infinity;
 for(const term of terms){const i=lower.indexOf(term);if(i!==-1)at=Math.min(at,i)}
 const start=Number.isFinite(at)?Math.max(0,at-50):0,end=Math.min(body.length,start+220);
 return (start>0?"…":"")+body.slice(start,end).trim()+(end<body.length?"…":"");
}
export class InvertedIndex{
 private documents:Document[];
 private byId=new Map<string,Document>();
 private lengths=new Map<string,number>();
 private textById=new Map<string,string>();
 private index=new Map<string,Map<string,number>>();
 private tokenCount=0;
 constructor(docs:Document[]){
  this.documents=docs;
  for(const d of docs){
   this.byId.set(d.id,d);
   const tokens=tokenize(d.title+" "+d.body);this.lengths.set(d.id,tokens.length);this.textById.set(d.id," "+tokens.join(" ")+" ");this.tokenCount+=tokens.length;
   const counts=new Map<string,number>();for(const token of tokens)counts.set(token,(counts.get(token)??0)+1);
   for(const [term,count] of counts){let bucket=this.index.get(term);if(!bucket){bucket=new Map();this.index.set(term,bucket)}bucket.set(d.id,count)}
  }
 }
 get stats(){return {documents:this.documents.length,vocabulary:this.index.size,postings:[...this.index.values()].reduce((n,p)=>n+p.size,0),tokens:this.tokenCount}}
 search(query:Query):SearchResponse{
  const N=this.documents.length,avg=this.tokenCount/Math.max(1,N)||1,k1=1.2,b=.75;
  const ids=new Set<string>();let postingsVisited=0;
  if(query.terms.length===0){for(const d of this.documents)ids.add(d.id)}
  else if(query.mode==="all"){
   const sorted=query.terms.map(t=>this.index.get(t)??new Map<string,number>()).sort((a,b)=>a.size-b.size);
   for(const id of sorted[0].keys()){postingsVisited++;let valid=true;for(const p of sorted.slice(1)){postingsVisited++;if(!p.has(id)){valid=false;break}}if(valid)ids.add(id)}
  } else {
   for(const term of query.terms){for(const id of (this.index.get(term)??new Map<string,number>()).keys()){postingsVisited++;ids.add(id)}}
  }
  const hits:Hit[]=[];
  for(const id of ids){
   const d=this.byId.get(id)!;
   if(query.category!=="All documents"&&d.category!==query.category)continue;
   if(query.phrases.some(p=>!this.textById.get(id)!.includes(" "+p+" ")))continue;
   const len=this.lengths.get(id)!;
   const termScores=query.terms.flatMap(term=>{
    const p=this.index.get(term),tf=p?.get(id)??0;if(!tf||!p)return [];
    const idf=Math.log(1+(N-p.size+.5)/(p.size+.5));
    return [{term,frequency:tf,score:idf*tf*(k1+1)/(tf+k1*(1-b+b*len/avg))}];
   });
   const score=termScores.reduce((sum,x)=>sum+x.score,0);
   hits.push({id,title:d.title,category:d.category,score,wordCount:len,snippet:snippet(d.body,query.terms),termScores,matches:termScores.map(t=>t.term)});
  }
  hits.sort((a,b)=>b.score-a.score||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
  return {hits,query,stats:{...this.stats,candidates:ids.size,matched:hits.length,postingsVisited,naiveDocuments:N},engine:"bm25-inverted-index-v1"};
 }
}
export function searchCorpus(raw:unknown,text:unknown,mode:unknown,category:unknown){
 const docs=validateDocuments(raw),query=parseQuery(text,mode,category);return new InvertedIndex(docs).search(query);
}
export const sampleDocuments:Document[]=[
{id:"01",title:"Inverted indexes explained",category:"Engineering",body:"A search engine builds an inverted index that maps each token to the documents containing it. Instead of scanning an entire collection for a query, it retrieves the postings lists for the terms. Intersecting small postings lists makes multi-term retrieval efficient. Store term frequency to support relevance ranking and track document length for normalization."},
{id:"02",title:"Ranking documents with BM25",category:"Engineering",body:"BM25 is a probabilistic relevance ranking function. It combines inverse document frequency with a saturating term frequency contribution and document length normalization. Rare search terms contribute more than common terms. Parameters k1 and b control frequency saturation and length normalization. BM25 scores are useful for comparing documents for the same query, not for measuring absolute quality."},
{id:"03",title:"Designing REST APIs",category:"Engineering",body:"A REST API exposes resources through HTTP methods. GET retrieves information, POST creates or processes data, and status codes describe the outcome. Validate untrusted input on the server, return predictable JSON errors, and avoid embedding authentication credentials in URLs. Integration testing verifies endpoints and client behavior."},
{id:"04",title:"Hash maps and lookup complexity",category:"Computer science",body:"A hash map stores key value pairs and offers expected constant-time lookup under good hashing assumptions. Collision handling and resizing affect memory and performance. An inverted index commonly uses a hash map from a term to a postings list. Worst-case lookup is not always constant, so benchmark realistic inputs."},
{id:"05",title:"Dynamic programming fundamentals",category:"Computer science",body:"Dynamic programming solves overlapping subproblems by remembering previously computed results. Define a state, recurrence, transition and base case. Bottom-up tabulation and top-down memoization are two ways to solve the same recurrence. Examples include knapsack, edit distance and longest common subsequence."},
{id:"06",title:"Scheduling and deadline constraints",category:"Computer science",body:"Greedy scheduling picks the next action according to a priority rule. Least slack combines remaining processing effort with available time before the deadline. A priority queue can accelerate selection. Some scheduling problems require more powerful optimization to guarantee a globally optimal assignment. Test boundary cases for infeasible workloads."},
{id:"07",title:"Testing the search pipeline",category:"Engineering",body:"A useful test suite checks empty queries, missing terms, Unicode text, phrase search, boolean matching, ranking and malformed input. Test term frequency and inverse document frequency separately. Use a known collection and expected result ordering. A regression test ensures an index update does not change unrelated search results."},
{id:"08",title:"Introduction to database indexes",category:"Engineering",body:"Database indexes trade extra storage and write overhead for faster reads. A B-tree index supports ordered lookup and range queries; hash indexes favor equality comparison. Full text search often uses an inverted index. Inspect query plans instead of assuming an index always improves performance."},
{id:"09",title:"Writing useful technical documentation",category:"Research notes",body:"Good technical documentation includes a concise problem statement, setup instructions, examples and constraints. Use architecture diagrams for system relationships. Describe what was tested and how to reproduce results. Be explicit about assumptions and known limitations so a teammate can maintain the project."},
{id:"10",title:"Privacy by design for student applications",category:"Research notes",body:"Minimize collection of personal information and use synthetic data for a public demo. Browser local storage can support a no-account workflow. A stateless server processes requests without retaining document content. Users should be told where information is processed and should never upload sensitive or confidential files to a public demonstration."},
{id:"11",title:"Precision and recall in information retrieval",category:"Research notes",body:"Precision measures the fraction of retrieved documents that are relevant. Recall measures the fraction of all relevant documents that were retrieved. Ranked search may use average precision or normalized discounted cumulative gain. Evaluation needs judged relevant results, a representative query set, and repeatable measurements."},
{id:"12",title:"Collaborative Git workflows",category:"Engineering",body:"Create a branch for a focused change, commit clearly described work, and review changes before merging. Continuous integration runs automated tests and compilation on each pull request. Keep secrets out of version control; use a gitignore file for generated artifacts and local credentials."}
];
