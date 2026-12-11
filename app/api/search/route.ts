import {searchCorpus} from "../../../lib/search";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 try{
  const raw=await request.text();
  if(raw.length>1000000)return Response.json({error:"Request too large."},{status:413});
  const {documents,query,mode,category}=JSON.parse(raw);
  return Response.json(searchCorpus(documents,query,mode,category),{headers:{"Cache-Control":"no-store"}});
 }catch(e){return Response.json({error:e instanceof Error?e.message:"Invalid search request."},{status:400});}
}
export async function GET(){return Response.json({status:"ok",engine:"bm25-inverted-index-v1",queries:"all, any, quoted phrases, category filter"});}
