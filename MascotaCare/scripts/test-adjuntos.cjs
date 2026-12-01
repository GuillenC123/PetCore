const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { crearReact, crearCargador } = require('./helpers/react-cargador.cjs');
const pdf = Buffer.from('%PDF-1.4\nPrueba\n%%EOF').toString('base64');
const uri = `data:application/pdf;base64,${pdf}`;
const archivo = { nombre: 'consulta.pdf', mime: 'application/pdf', uri };

async function main() {
  // Lectura portable del selector y escritura completa antes de compartir.
  let contenido = pdf, tamano = 24, compartido = false, escrito = false, plataforma = 'android';
  class File {
    constructor(...partes) { this.uri = partes.join('/'); this.size = tamano; }
    async base64() { return contenido; }
    create() {}
    async write(bytes, opciones) { await new Promise(r => setImmediate(r)); assert.equal(bytes,pdf); assert.equal(opciones.encoding,'base64'); escrito = true; }
  }
  const modulo = { exports: {} };
  const codigo = ts.transpileModule(fs.readFileSync('src/services/adjuntos.ts','utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('require','module','exports','setTimeout',codigo)((nombre) => {
    if (nombre === 'react-native') return { Platform: { get OS() { return plataforma; } } };
    if (nombre === 'expo-file-system') return { File, Paths: { cache: 'file:///cache' } };
    if (nombre === 'expo-sharing') return { isAvailableAsync: async () => true, shareAsync: async () => { assert.equal(escrito,true); compartido = true; } };
    throw Error(nombre);
  },modulo,modulo.exports,(fn) => { fn(); return 0; });
  const preparado = await modulo.exports.prepararAdjuntos([{ uri: 'file:///temporal', name: 'consulta.pdf', mimeType: 'application/pdf' }]);
  assert.equal(preparado[0].uri, uri);
  await assert.rejects(modulo.exports.prepararAdjuntos([]));
  await assert.rejects(modulo.exports.prepararAdjuntos([{ uri:'x', name:'a.svg', mimeType:'image/svg+xml' }]));
  tamano = 6*1024*1024;
  await assert.rejects(modulo.exports.prepararAdjuntos([{ uri:'x', name:'a.pdf' }]), /5 MiB/); tamano = 24;
  contenido = Buffer.alloc(3*1024*1024).toString('base64');
  await assert.rejects(modulo.exports.prepararAdjuntos([{ uri:'x', name:'a.pdf' },{ uri:'y', name:'b.pdf' }]), /5 MiB/); contenido = pdf;
  await modulo.exports.compartirDocumento(uri,'consulta.pdf'); assert.equal(compartido,true);
  const lectorAnterior=global.FileReader, documentoAnterior=global.document;
  try {
    plataforma='web';
    global.FileReader=class { readAsDataURL() { this.result=uri; queueMicrotask(()=>this.onload()); } };
    assert.equal((await modulo.exports.prepararAdjuntos([{uri:'blob:temporal',name:'consulta.pdf',file:{}}]))[0].uri,uri);
    let descargado=false;
    global.document={body:{appendChild(){}},createElement:()=>({click(){assert.equal(this.download,'consulta.pdf');assert.match(this.href,/^blob:/);descargado=true;},remove(){}})};
    await modulo.exports.compartirDocumento(uri,'consulta.pdf'); assert.equal(descargado,true);
  } finally { plataforma='android'; global.FileReader=lectorAnterior; global.document=documentoAnterior; }

  // La interfaz espera la confirmación, evita dobles pulsaciones y pide confirmar el borrado.
  const ui=crearReact(), pantalla={exports:{}};
  let confirmarSubida, subidas=0, eliminaciones=0;
  const authUI={citas:[],tratamientos:[],modoDemo:false,adjuntarHistorial:async()=>{subidas++;await new Promise(resolve=>confirmarSubida=resolve);},eliminarAdjuntoHistorial:async()=>{eliminaciones++;}};
  const codigoUI=ts.transpileModule(fs.readFileSync('src/components/HealthTimeline.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
  new Function('require','module','exports',codigoUI)(nombre=>{
    if(nombre==='react')return ui.react;
    if(nombre==='react-native')return {Platform:{OS:'android'},StyleSheet:{create:x=>x},View:'View',Text:'Text',Pressable:'Pressable',Modal:'Modal',Image:'Image'};
    if(nombre==='react-native-safe-area-context')return {SafeAreaView:'SafeAreaView'};
    if(nombre==='@/context/AppearanceContext')return {useAppColors:()=>({})};
    if(nombre==='@/context/HealthEditContext')return {useFormularioSalud:()=>({})};
    if(nombre==='@/context/AuthContext')return {useAuth:()=>authUI};
    if(nombre==='@/hooks/use-ahora')return {useAhora:()=>Date.now()};
    if(nombre==='@/utils/historial')return {crearHistorial:()=>[{clave:'observacion-1',fecha:new Date().toISOString(),titulo:'Control',adjuntos:[{...archivo,id:1}]}]};
    if(nombre==='expo-document-picker')return {getDocumentAsync:async()=>({canceled:false,assets:[{}]})};
    if(nombre==='@/services/adjuntos')return {prepararAdjuntos:async()=>[archivo]};
    if(nombre.startsWith('@/')||nombre.startsWith('./'))return {};
    return require(nombre);
  },pantalla,pantalla.exports);
  const renderUI=()=>ui.render(()=>pantalla.exports.default({mascota:{id:1}}));
  const elementos=n=>[n,...(Array.isArray(n?.props?.children)?n.props.children:[n?.props?.children]).flatMap(x=>Array.isArray(x)?x.flatMap(elementos):x&&typeof x==='object'?elementos(x):[])];
  const boton=label=>elementos(renderUI()).find(n=>n?.props?.label===label);
  const enCurso=boton('Adjuntar PDF o fotografía').props.onPress();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(subidas,1); assert.doesNotMatch(JSON.stringify(renderUI()),/Archivos guardados en tu cuenta/);
  await boton('Adjuntar PDF o fotografía').props.onPress(); assert.equal(subidas,1);
  confirmarSubida(); await enCurso; assert.match(JSON.stringify(renderUI()),/Archivos guardados en tu cuenta/);
  boton('Eliminar adjunto: consulta.pdf').props.onPress(); assert.equal(eliminaciones,0);
  boton('Confirmar eliminación').props.onPress(); await new Promise(resolve=>setImmediate(resolve)); assert.equal(eliminaciones,1);
  ui.unmount();

  const hooks = crearReact(), cargar = crearCargador(hooks.react);
  const { AuthProvider } = cargar('src/context/AuthContext.tsx');
  const render = () => hooks.render(() => AuthProvider({ children:null })).props.value;
  const mascota = { id:1, nombre:'Luna', raza:'Mestiza', especie:'Perro', edad:'2 años', estado:'saludable', imagen:null };
  let guardados = [], falla = false, eliminarFalla = false, resolverPendiente;
  const anterior = global.fetch;
  const respuesta = (datos,status=200) => new Response(JSON.stringify(datos),{status});
  try {
    global.fetch = async (url,opciones={}) => {
      if (url.endsWith('/login')) return respuesta({usuario:{id:1,nombre:'Ana',correo:'ana@example.com'},token:'REAL'});
      if (url.endsWith('/adjuntos') && opciones.method==='POST') {
        if (resolverPendiente) await new Promise(resolve => { resolverPendiente(resolve); });
        if (falla) return respuesta({error:'No se pudo guardar'},503);
        const datos = JSON.parse(opciones.body);
        assert.equal(datos.archivos[0].contenido,pdf); assert.equal(datos.archivos[0].uri,undefined);
        guardados = [{id:1,clave:datos.clave,nombre:'consulta.pdf',mime:'application/pdf',bytes:Buffer.from(pdf,'base64').length}];
        return respuesta(guardados,201);
      }
      if (url.endsWith('/adjuntos/1')) {
        assert.equal(opciones.headers.Authorization,'Bearer REAL');
        if (opciones.method==='DELETE') {
          if(eliminarFalla) return respuesta({error:'No se pudo eliminar'},503);
          guardados=[]; return new Response(null,{status:204});
        }
        return respuesta({mime:'application/pdf',contenido:pdf});
      }
      return respuesta(url.endsWith('/mascotas') ? [{...mascota,archivos_historial:guardados}] : []);
    };
    await render().login('ana@example.com','123456'); await render().cargarDatos();
    falla=true;
    await assert.rejects(render().adjuntarHistorial(1,'observacion-1',[archivo]), /No se pudo guardar/);
    assert.equal(render().mascotas[0].adjuntos_historial['observacion-1'],undefined);
    falla=false; await render().adjuntarHistorial(1,'observacion-1',[archivo]);
    let adjunto = render().mascotas[0].adjuntos_historial['observacion-1'][0];
    assert.equal(adjunto.uri,''); assert.equal(adjunto.id,1);
    assert.equal(await render().leerAdjuntoHistorial(1,adjunto),uri);
    render().logout(); await render().login('ana@example.com','123456'); await render().cargarDatos();
    adjunto = render().mascotas[0].adjuntos_historial['observacion-1'][0];
    assert.equal(await render().leerAdjuntoHistorial(1,adjunto),uri,'Se recupera tras un nuevo acceso sin URI temporal');
    eliminarFalla=true; await assert.rejects(render().eliminarAdjuntoHistorial(1,'observacion-1',1));
    assert.equal(render().mascotas[0].adjuntos_historial['observacion-1'].length,1);
    eliminarFalla=false; await render().eliminarAdjuntoHistorial(1,'observacion-1',1);
    await render().cargarDatos(); assert.equal(render().mascotas[0].adjuntos_historial['observacion-1'],undefined,'Actualizar no restaura un archivo eliminado');
    let liberar;
    resolverPendiente = resolve => { liberar=resolve; };
    const pendiente = render().adjuntarHistorial(1,'observacion-1',[archivo]);
    await new Promise(resolve => setImmediate(resolve));
    render().logout(); liberar(); await assert.rejects(pendiente,/sesión/);
    assert.equal(render().mascotas.length,0,'Una respuesta tardía no restaura los datos tras logout');
  } finally { global.fetch=anterior; hooks.unmount(); }
  console.log('OK: lectura y límites, PDF compartido tras escritura, API autenticada, nuevo acceso, errores, borrado y logout concurrente.');
}
main().catch(error => { console.error(error); process.exitCode=1; });
