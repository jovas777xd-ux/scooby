"use strict";
// Importación manual. El archivo index.html original permanece intacto.
// Los productos e imágenes SIEMPRE salen del propio repositorio Scooby.
let originalesScooby = null;
let importacionEnCurso = false;
const botonAnalizar = document.getElementById("analizarOriginal");
const botonImportar = document.getElementById("importarOriginal");
const estadoImportacion = document.getElementById("estadoImportacion");
const avisoImportacion = texto => { estadoImportacion.textContent = texto; };

function codigoOriginal(producto) {
  return "SC-ORIG-" + producto.id;
}
function archivoOriginal(producto) {
  const id = String(producto.id || "");
  if (!/^[a-z0-9-]+$/i.test(id)) throw Error("Identificador inválido: " + id);
  return "catalogo/originales/" + id + ".jpg";
}
function blobDesdeBase64(dataUrl) {
  const coincidencia = String(dataUrl || "").match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=\s]+)$/);
  if (!coincidencia) throw Error("La fotografía original no tiene formato JPEG esperado.");
  const binario = atob(coincidencia[1].replace(/\s/g, ""));
  const bytes = new Uint8Array(binario.length);
  for (let i=0;i<binario.length;i++) bytes[i]=binario.charCodeAt(i);
  return new Blob([bytes], {type:"image/jpeg"});
}

async function leerCatalogoOriginal() {
  // Única fuente: HTML publicado, que incluye 219 fotos JPEG base64.
  const respuesta=await fetch("https://raw.githubusercontent.com/jovas777xd-ux/scooby/d130acc21b01f5e0e06e8b3f520b0a9d1fd8f266/index.html",{cache:"no-store"});
  if(!respuesta.ok)throw Error("No se pudo leer el catálogo original: HTTP "+respuesta.status);
  const html=await respuesta.text();
  const inicio=html.indexOf("const products = [");
  if(inicio<0)throw Error("El catálogo original no contiene la lista de productos esperada.");
  const fin=html.indexOf("];",inicio);
  if(fin<0)throw Error("No se encontró el final de la lista original.");
  const arreglo=html.slice(inicio+"const products = ".length,fin+1);
  const productos=JSON.parse(arreglo);
  if(!Array.isArray(productos)||productos.length!==219) {
    throw Error("Importación detenida: se esperaban 219 productos originales; se encontraron "+(productos.length||0)+".");
  }
  const ids=new Set();
  for(const p of productos) {
    if(!p.id||!p.name||!["Juguetería","Baterías"].includes(p.type)||!p.image?.startsWith("data:image/jpeg;base64,")){
      throw Error("Un producto original está incompleto. No se importará.");
    }
    if(ids.has(p.id))throw Error("Hay identificadores repetidos. No se importará.");
    ids.add(p.id);
    archivoOriginal(p);
  }
  return productos;
}

botonAnalizar.addEventListener("click",async()=>{
  if(!administradoraAutorizada) {
    avisoImportacion("Primero inicia sesión con la cuenta administradora autorizada.");
    return;
  }
  botonAnalizar.disabled=true;
  botonImportar.disabled=true;
  avisoImportacion("Leyendo y comprobando los archivos originales...");
  try {
    originalesScooby=await leerCatalogoOriginal();
    const cuenta={};
    for(const p of originalesScooby)cuenta[p.type]=(cuenta[p.type]||0)+1;
    avisoImportacion("Análisis correcto: "+originalesScooby.length+
      " productos con identificadores únicos y fotos originales ("+
      cuenta["Juguetería"]+" juguetería, "+cuenta["Baterías"]+
      " baterías). Aún NO se guardó nada. Pulsa Importar solo si deseas continuar.");
    botonImportar.disabled=false;
  }catch(error) {
    originalesScooby=null;
    avisoImportacion("No se importó nada: "+error.message);
  }finally{
    botonAnalizar.disabled=false;
  }
});

botonImportar.addEventListener("click",async()=>{
  if(!administradoraAutorizada||!originalesScooby||importacionEnCurso)return;
  if(!confirm("¿Importar "+originalesScooby.length+
     " productos y sus imágenes originales de Scooby a su tabla y bucket exclusivos? "+
     "Se omitirán los códigos que ya existan."))return;
  importacionEnCurso=true;
  botonImportar.disabled=true;
  botonAnalizar.disabled=true;
  let guardados=0,omitidos=0,errores=0;
  const {data:{user}}=await cliente.auth.getUser();
  if(!user){
    avisoImportacion("Sesión caducada. Inicia sesión nuevamente.");
    importacionEnCurso=false;botonAnalizar.disabled=false;
    return;
  }
  for(const [i,p] of originalesScooby.entries()){
    const codigo=codigoOriginal(p);
    avisoImportacion("Importando "+(i+1)+"/"+originalesScooby.length+
      " · "+p.name+" | Guardados: "+guardados+" · Omitidos: "+omitidos);
    try {
      // Comprobar ANTES de subir la foto: evita registros duplicados y subidas extra.
      const {data:previo,error:consultaError}=await cliente.from(TABLA_PRODUCTOS)
        .select("id").eq("codigo",codigo).maybeSingle();
      if(consultaError)throw consultaError;
      if(previo){omitidos++;continue;}
      const ruta=archivoOriginal(p);
      const archivo=blobDesdeBase64(p.image);
      if(archivo.size>5*1024*1024)throw Error("Fotografía supera 5 MB.");
      const {error:uploadError}=await cliente.storage.from(BUCKET_PRODUCTOS)
        .upload(ruta,archivo,{contentType:"image/jpeg",upsert:false});
      // 409 significa que existe un archivo original de un intento anterior.
      if(uploadError && String(uploadError.statusCode||uploadError.status)!=="409"
          && !/already exists|duplicate/i.test(uploadError.message||""))
        throw uploadError;
      const {data:imagen}=cliente.storage.from(BUCKET_PRODUCTOS).getPublicUrl(ruta);
      const {error:insertError}=await cliente.from(TABLA_PRODUCTOS).insert({
        codigo,nombre:p.name,categoria:p.type,precio:null,
        imagen:imagen.publicUrl,video:null,activo:true
      });
      if(insertError){
        if(insertError.code==="23505"){omitidos++;continue;}
        throw insertError;
      }
      guardados++;
    }catch(error){
      errores++;
      avisoImportacion("Importación detenida en "+p.name+": "+error.message+
        ". Guardados: "+guardados+", omitidos: "+omitidos+
        ". Puedes ejecutar Analizar y reintentar: no se duplicarán códigos.");
      break;
    }
  }
  if(!errores)avisoImportacion("Importación finalizada: "+guardados+
    " productos guardados, "+omitidos+" ya existentes. Los originales y sus fotos se conservan.");
  originalesScooby=null;
  importacionEnCurso=false;
  botonAnalizar.disabled=false;
  botonImportar.disabled=true;
  await cargarProductos();
});
