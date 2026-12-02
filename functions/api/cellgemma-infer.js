// Authenticated Cloudflare Pages gateway. Disabled until owner deploys a GPU worker.
// Browser sends a Supabase access token; GPU secret never reaches the browser.
const json=(message,status=200,data={})=>new Response(JSON.stringify({ok:status===200,message,...data}),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
const validUrl=u=>{try{let x=new URL(u);return x.protocol==="https:"&&!x.username&&!x.password&&!/localhost|127\.0\.0\.1/.test(x.hostname)}catch{return false}};
export async function onRequestGet({env}) {
 return json(env.CELLGEMMA_INFERENCE_ENABLED==="true"&&env.CELLGEMMA_ALLOWED_USER_IDS&&env.CELLGEMMA_GPU_URL&&env.CELLGEMMA_GPU_SECRET&&env.SUPABASE_URL&&env.SUPABASE_PUBLISHABLE_KEY?
   "GPU gateway configured; authentication and model validation required.":"GPU inference not yet configured.",200,{available:!!(env.CELLGEMMA_INFERENCE_ENABLED==="true"&&env.CELLGEMMA_ALLOWED_USER_IDS&&env.CELLGEMMA_GPU_URL&&env.CELLGEMMA_GPU_SECRET&&env.SUPABASE_URL&&env.SUPABASE_PUBLISHABLE_KEY)});
}
export async function onRequestPost({request,env}) {
 const u=new URL(request.url);
 if(request.headers.get("origin")!==u.origin)return json("Cross-origin requests are blocked.",403);
 if(env.CELLGEMMA_INFERENCE_ENABLED!=="true"||!env.CELLGEMMA_ALLOWED_USER_IDS||!env.CELLGEMMA_GPU_URL||!env.CELLGEMMA_GPU_SECRET||!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)
   return json("Model inference is not deployed yet; use evidence import.",503);
 if(!validUrl(env.CELLGEMMA_GPU_URL)||!validUrl(env.SUPABASE_URL))
   return json("Inference service configuration is invalid.",503);
 if(!/^application\/json\b/i.test(request.headers.get("content-type")||""))
   return json("JSON requests required.",415);
 const auth=request.headers.get("authorization")||"";
 if(!/^Bearer [A-Za-z0-9._~-]+$/.test(auth)||auth.length>6000)return json("Please sign in before running GPU inference.",401);
 const raw=await request.text();
 if(raw.length>4000)return json("Input exceeds the inference limit.",413);
 let data;try{data=JSON.parse(raw)}catch{return json("Invalid input.",400)}
 if(!data||typeof data!=="object"||Array.isArray(data))return json("Invalid input.",400);
 const allowed=["task","dataset","cell_index","drug_name","smiles","concentration_um","target_gene"];
 if(Object.keys(data).some(k=>!allowed.includes(k)))return json("Unexpected input field.",400);
 if(!["drug","knockdown"].includes(data.task)|| !["tahoe","k562"].includes(data.dataset))return json("Unsupported dataset or task.",400);
 if((data.task==="drug"&&data.dataset!=="tahoe")||(data.task==="knockdown"&&data.dataset!=="k562"))
  return json("Dataset and perturbation type must match.",400);
 if(!Number.isInteger(data.cell_index)||data.cell_index<0||data.cell_index>100)
  return json("Select a supported control-cell index.",400);
 const endpoint=new URL("/auth/v1/user",env.SUPABASE_URL);
 let verified;
 try{
  const result=await fetch(endpoint.toString(),{headers:{Authorization:auth,apikey:env.SUPABASE_PUBLISHABLE_KEY},signal:AbortSignal.timeout(8000)});
  if(!result.ok)return json("Session expired. Please sign in again.",401);
  verified=await result.json();
 }catch{return json("Authentication service unavailable.",503)}
 if(!verified?.id)return json("A verified account is required.",401);
 const permitted=new Set(env.CELLGEMMA_ALLOWED_USER_IDS.split(",").map(v=>v.trim()).filter(Boolean));
 if(!permitted.has(verified.id))return json("GPU inference is in limited research testing. Contact the site administrator for access.",403);
 let upstream;
 try{
  const url=new URL("/infer",env.CELLGEMMA_GPU_URL);
  upstream=await fetch(url.toString(),{
   method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+env.CELLGEMMA_GPU_SECRET},
   body:JSON.stringify(data),signal:AbortSignal.timeout(115000)
  });
 }catch{return json("GPU worker did not respond. Retry later.",502)}
 if(!upstream.ok){return json(upstream.status===422?"Input incompatible with selected CellGemma sample.":"GPU worker unavailable or inference failed.",upstream.status===422?422:502)}
 let output;
 try{output=await upstream.json()}catch{return json("Invalid model response.",502)}
 if(output.status!=="model_generated"||output.model!=="google/cellgemma-e4b"||
 !Array.isArray(output.ranked_residual_genes)||!Array.isArray(output.numeric_gene_changes))
  return json("Unrecognized model output.",502);
 // Do not store expression data in Cloudflare or Supabase.
 return json("CellGemma returned a model-generated research prediction.",200,{prediction:output});
}
