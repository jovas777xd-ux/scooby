const db=window.scoobyDB, $=id=>document.getElementById(id);
const msg=t=>$("mensaje").textContent=t;
async function refresh(){
 const {data,error}=await db.from("scooby_revisiones").select("*").order("fecha",{ascending:false});
 if(error){msg(error.message);return;}
 $("historial").replaceChildren();
 for(const r of data){const li=document.createElement("li");li.textContent=r.referencia+" — "+r.estado+" — "+(r.observaciones||"");$("historial").append(li);}
}
async function session(){
 const {data:{session}}=await db.auth.getSession();
 $("panel").hidden=true;$("login").hidden=false;
 if(!session)return;
 const {data,error}=await db.from("scooby_administradores").select("correo").eq("correo",session.user.email).maybeSingle();
 if(error||!data){await db.auth.signOut();msg("Acceso no autorizado.");return;}
 $("panel").hidden=false;$("login").hidden=true;msg("");await refresh();
}
$("login").onsubmit=async e=>{e.preventDefault();const {error}=await db.auth.signInWithPassword({email:$("correo").value,password:$("clave").value});$("clave").value="";if(error)msg(error.message);else await session();};
$("salir").onclick=async()=>{await db.auth.signOut();await session();};
$("revision").onsubmit=async e=>{e.preventDefault();const {error}=await db.from("scooby_revisiones").insert({referencia:$("referencia").value,estado:$("estado").value,observaciones:$("observaciones").value});if(error)msg(error.message);else{e.target.reset();msg("Revisión registrada.");await refresh();}};
session().catch(e=>msg(e.message));