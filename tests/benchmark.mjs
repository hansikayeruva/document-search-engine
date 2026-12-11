import {performance} from "node:perf_hooks";
import assert from "node:assert/strict";
import {InvertedIndex,parseQuery,tokenize} from "../lib/search.ts";
const N=5000, terms=["quartz","nebula"], query=parseQuery(terms.join(" "));
const docs=Array.from({length:N},(_,i)=>({id:String(i),title:"Record "+i,category:"Benchmark",body:`document analysis engineering software record ${i} ${i%47===0?"quartz":""} ${i%71===0?"nebula":""} ${"common term retrieval data ".repeat(10)}`}));
const start=performance.now(),index=new InvertedIndex(docs),build=performance.now()-start;
const scan=()=>docs.filter(d=>{const words=new Set(tokenize(d.title+" "+d.body));return terms.every(t=>words.has(t))}).map(d=>d.id).sort();
const lookup=()=>index.search(query).hits.map(h=>h.id).sort();
assert.deepEqual(lookup(),scan());
for(let i=0;i<5;i++){lookup();scan()}
function measure(fn,runs=20){const samples=[];for(let i=0;i<runs;i++){let t=performance.now();fn();samples.push(performance.now()-t);}samples.sort((a,b)=>a-b);return samples[Math.floor(samples.length/2)]}
const ids=lookup(), stats=index.search(query).stats;
console.log(JSON.stringify({documents:N,matched:ids.length,indexBuildMs:+build.toFixed(3),indexedQueryMedianMs:+measure(lookup).toFixed(3),linearScanMedianMs:+measure(scan).toFixed(3),postingsVisited:stats.postingsVisited,linearDocumentsScanned:N,iterations:20,note:"Synthetic corpus; prebuilt index query includes BM25 ranking and snippets; baseline scans/tokenizes all documents for matching IDs only. Not a production latency claim."},null,2))
