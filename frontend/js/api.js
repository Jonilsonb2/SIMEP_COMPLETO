const API_BASE = 'http://localhost:8080/api';
async function api(path,options={}) {
 const token=sessionStorage.getItem('simep_token');
 const headers={...(options.body instanceof FormData?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{}),...(options.headers||{})};
 let response;
 try{response=await fetch(API_BASE+path,{...options,headers});}catch(e){throw new Error('API indisponível. Inicie o back-end na porta 8080.');}
 const data=await response.json().catch(()=>null);
 if(!response.ok)throw new Error(data?.erro||data?.detail||data?.message||'Erro HTTP '+response.status);
 return data;
}
async function baixarArquivo(path,nome) {
 const token=sessionStorage.getItem('simep_token');
 let response;
 try{response=await fetch(API_BASE+path,{headers:token?{Authorization:'Bearer '+token}:{}});}catch(e){throw new Error('API indisponível. Inicie o back-end na porta 8080.');}
 if(!response.ok){const data=await response.json().catch(()=>null);throw new Error(data?.erro||data?.detail||data?.message||'Erro HTTP '+response.status);}
 const url=URL.createObjectURL(await response.blob());
 const link=document.createElement('a');link.href=url;link.download=nome;link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
