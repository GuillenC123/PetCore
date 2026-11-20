const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {crearReact,crearAlmacenamiento}=require('./helpers/react-cargador.cjs');
function load(file,resolver,extra={}){const mod={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.resolve(file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','module','exports',...Object.keys(extra),code)(resolver,mod,mod.exports,...Object.values(extra));return mod.exports}
function pure(file){return load(file,n=>n.startsWith('.')?pure(path.resolve(path.dirname(file),n+'.ts')):require(n))}
const flush=()=>new Promise(r=>setImmediate(r));
const deferred=()=>{let resolve;return {promise:new Promise(r=>resolve=r),resolve:v=>resolve(v)}};
(async()=>{
 const u=pure('src/utils/avisos-locales.ts'),{crearSincronizadorAvisos}=pure('src/services/sincronizar-avisos.ts');
 const now=Date.now(),future=new Date(now+3600000).toISOString(),later=new Date(now+7200000).toISOString();
 const pets=[{id:'9223372036854775807',nombre:'Milo'}];
 const citas=[{id:1,mascota_id:pets[0].id,titulo:'Control',fecha_hora:future,estado:'programado'}, {id:2,fecha_hora:future,estado:'cancelado'}, {id:3,titulo:'Pasado',fecha_hora:new Date(now-1000).toISOString(),estado:'programado'}];
 const meds=[{id:5,mascota_id:pets[0].id,medicamento:'Dosis',indicaciones:'',tomas:[{fecha_hora:later,estado:'pendiente'},{fecha_hora:future,estado:'administrada'}]}];
 const reminders=[{id:6,mascota_id:pets[0].id,titulo:'Cita duplicada',cita_id:1,vence_en:future,completado:false},{id:7,titulo:'Agua',vence_en:later,completado:false},{id:8,titulo:'Terminado',vence_en:future,completado:true},{id:9,titulo:'Sin fecha',vence_en:null,completado:false}];
 const expected=u.crearAvisosLocales('api:1',pets,citas,meds,reminders,now);
 const exactos=u.crearAvisosLocales('api:1',pets,citas,meds,reminders,now,'Ana',true);
 assert.equal(exactos.find(a=>a.data.clave.startsWith('toma-')).delivery,'alarmClock');
 assert.ok(exactos.every(a=>a.delivery===(a.data.clave.startsWith('toma-')||a.identifier.endsWith('-hora')?'alarmClock':'bestEffort')));
 assert.notEqual(expected.find(a=>a.data.clave.startsWith('toma-')).data.firma,exactos.find(a=>a.data.clave.startsWith('toma-')).data.firma);
 assert.ok(expected.length >= 4 && expected.length <= 5);assert.match(expected[0].title,/Milo/);assert.equal(u.leerDestinoAviso(expected[0].data,'api:1'),'cita-1');
 assert.equal(u.leerDestinoAviso(expected[1].data,'api:1'),expected[1].data.clave);
 assert.equal(u.leerDestinoAviso(expected[0].data,'api:2'),null);assert.equal(u.leerDestinoAviso({...expected[0].data,clave:'../../perfil'},'api:1'),null);
 assert.equal(u.propietarioAvisos(1,true),'demo:1');
 const tomorrow=new Date(now);tomorrow.setDate(tomorrow.getDate()+1);const day=`${tomorrow.getFullYear()}-${String(tomorrow.getMonth()+1).padStart(2,'0')}-${String(tomorrow.getDate()).padStart(2,'0')}`;
 const dateOnly=u.crearAvisosLocales('api:1',[],[],[],[{id:1,titulo:'Día',vence_en:day,completado:false}],now);assert.equal(new Date(dateOnly[0].fecha).getHours(),9);
 const pospuesto = [{ ...reminders[0], vence_en: later }];
 const avisosPospuestos = u.crearAvisosLocales('api:1', pets, citas, [], pospuesto, now);
 assert.deepEqual(avisosPospuestos.map((aviso) => aviso.data.clave), ['recordatorio-6']);
 assert.equal(u.crearAvisosLocales('api:1', pets, citas, [], [{ ...pospuesto[0], completado: true }], now).length, 0);
 const proxima_fecha = day.split('-').reverse().join('/');
 const carnet = [{ id: 2, tipo: 'vacuna', nombre: 'Refuerzo', proxima_fecha }];
 const avisoCarnet = u.crearAvisosLocales('api:1', [{ ...pets[0], carnet }], [], [], [], now)[0];
 assert.equal(new Date(avisoCarnet.fecha).getHours(), 9);
 assert.equal(u.leerDestinoAviso(avisoCarnet.data, 'api:1'), 'carnet-9223372036854775807-2');
 assert.equal(u.crearAvisosLocales('api:1', [{ ...pets[0], carnet: [...carnet,
   { id: 3, tipo: 'vacuna', anterior_id: 2, fecha_aplicacion: proxima_fecha, proxima_fecha: null }] }], [], [], [], now).length, 0);
 const many=Array.from({length:70},(_,i)=>({id:i,titulo:'Cuidado',vence_en:new Date(now+100000+i*1000).toISOString(),completado:false}));assert.equal(u.crearAvisosLocales('api:1',[],[],[],many,now).length,50);
 const fechaCita=new Date(2030,0,15,15).getTime(),antes=new Date(2030,0,13,12).getTime();
 const visita={id:25,mascota_id:pets[0].id,titulo:'Revisión anual',tipo_visita:'control_preventivo',fecha_hora:new Date(fechaCita).toISOString(),estado:'programado'};
 const generar=(cita=visita,ahora=antes)=>u.crearAvisosLocales('api:1',pets,[cita],[],[],ahora,'Ana García');
 const anticipados=generar();
 assert.deepEqual(anticipados.map(a=>a.fecha),[fechaCita-86400000,new Date(2030,0,15,9).getTime(),fechaCita-1800000,fechaCita]);
 assert.equal(new Set(anticipados.map(a=>a.identifier)).size,4);
 assert.ok(anticipados.slice(0,3).every(a=>/Hola Ana, Milo tiene una cita pendiente/.test(a.body)));
 assert.match(anticipados[3].body,/Hola Ana, es hora de la cita de Milo/);
 assert.ok(anticipados[3].identifier.endsWith('-hora'));
 const conPermiso=u.crearAvisosLocales('api:1',pets,[visita],[],[],antes,'Ana García',true);
 assert.deepEqual(conPermiso.map(a=>a.delivery),['bestEffort','bestEffort','bestEffort','alarmClock']);
 assert.equal(anticipados[3].delivery,'bestEffort','Sin permiso mantiene la alternativa disponible');
 assert.match(anticipados[0].body,/24 horas/);assert.match(anticipados[1].body,/hoy/);assert.match(anticipados[2].body,/30 minutos/);
 assert.ok(anticipados.every(a=>u.leerDestinoAviso(a.data,'api:1')==='cita-25'));
 const horaTemprana=new Date(2030,0,15,8).getTime();
 assert.deepEqual(generar({...visita,fecha_hora:new Date(horaTemprana).toISOString()}).map(a=>a.fecha),[horaTemprana-86400000,horaTemprana-1800000,horaTemprana]);
 const tempranos=u.crearAvisosLocales('api:1',pets,[{...visita,fecha_hora:new Date(horaTemprana).toISOString()}],[],[],antes,'Ana',true);
 assert.equal(tempranos.at(-1).delivery,'alarmClock','Prioriza el aviso de la hora cuando coincide con el del día');
 assert.match(tempranos.at(-1).body,/es hora de la cita de Milo/);
 assert.equal(generar({...visita,fecha_hora:new Date(2030,0,15,9).toISOString()}).length,3,'Unifica el aviso del día con la hora exacta a las 09:00');
 assert.equal(generar({...visita,fecha_hora:new Date(2030,0,15,9,30).toISOString()}).length,3,'Unifica 09:00 y media hora antes');
 assert.equal(generar(visita,fechaCita-86400000).length,3,'Omite el aviso de 24 horas si su horario ya llegó');
 assert.deepEqual(generar(visita,fechaCita-600000).map(a=>a.fecha),[fechaCita],'Al registrar diez minutos antes conserva el aviso a la hora exacta');
 assert.equal(generar(visita,fechaCita).length,0,'No programa horarios que ya llegaron');
 assert.equal(generar({...visita,estado:'cancelado'}).length,0);
 assert.equal(generar({...visita,estado:'completado'}).length,0);
 assert.ok(generar({...visita,fecha_hora:new Date(fechaCita+86400000).toISOString()}).every((a,i)=>a.fecha===anticipados[i].fecha+86400000));
 const entregadosActivos=new Set(u.identificadoresAvisosActivos('api:1',[visita],[],[],pets));
 assert.ok(anticipados.every(a=>entregadosActivos.has(a.identifier)),'Conserva avisos entregados mientras la cita siga pendiente');
 assert.equal(u.identificadoresAvisosActivos('api:1',[{...visita,estado:'cancelado'}],[],[],pets).length,0);
 const multiples=Array.from({length:25},(_,i)=>({...visita,id:i+100,fecha_hora:new Date(fechaCita+i*86400000).toISOString()}));
 const limitados=u.crearAvisosLocales('api:1',pets,multiples,[],[],antes,'Ana');
 assert.equal(limitados.length,50);assert.ok(limitados.every((a,i)=>!i||a.fecha>=limitados[i-1].fecha));
 const scheduled=new Map(),calls=[];scheduled.set('ajeno',{identifier:'ajeno',content:{data:{}}});
 const antiguo=u.identificadorAviso('api:1','cita-1');
 scheduled.set(antiguo,{identifier:antiguo,content:{data:{petcore:true,owner:'api:1',clave:'cita-1'}}});
 let failure=false,gate=null;
 const sync=crearSincronizadorAvisos({listar:async()=>[...scheduled.values()],cancelar:async id=>{calls.push(['cancel',id]);scheduled.delete(id)},programar:async a=>{if(gate){const g=gate;gate=null;await g.promise}if(failure)throw Error('fallo');calls.push(['add',a.identifier]);scheduled.set(a.identifier,{identifier:a.identifier,content:{data:a.data}})},limpiarEntregados:async()=>{}});
 await sync('api:1',expected);assert.equal(scheduled.size,expected.length+1);const count=calls.length;await sync('api:1',expected);assert.equal(calls.length,count);
 assert.equal(scheduled.has(antiguo),false,'Retira el aviso único de la versión anterior');
 const edited=expected.map((a,i)=>i? a:{...a,fecha:now+10800000,data:{...a.data,firma:'editado'}});await sync('api:1',edited);assert.equal(calls.length,count+2);
 scheduled.set('petcore:prueba:api:1',{identifier:'petcore:prueba:api:1',content:{data:{petcore:true,owner:'api:1',pruebaHasta:Date.now()+15000}}});
 await sync('api:1',edited,undefined,true);assert.equal(scheduled.size,expected.length+2);
 await sync('api:1',edited);assert.equal(scheduled.size,expected.length+1);
 await sync('api:1',null);assert.equal(scheduled.size,expected.length+1); // recuperación conserva la misma cuenta
 await sync('api:2',null);assert.equal(scheduled.size,1); // cambio de cuenta elimina avisos antiguos
 failure=true;await assert.rejects(sync('api:1',expected));failure=false;await sync('api:1',expected);assert.equal(scheduled.size,expected.length+1);
 await sync(null,[]);assert.equal(scheduled.size,1);assert.ok(scheduled.has('ajeno'));
 const held=deferred();gate=held;const pending=sync('api:1',expected);await flush();const logout=sync(null,[]);held.resolve();
 // resolver la promesa retenida de la programación anterior
 await Promise.all([pending,logout]);assert.equal(scheduled.size,1);
 // Un aviso retrasado por Android no se cancela justo cuando llega su horario.
 const atrasado={...expected[0],fecha:Date.now()-60000};
 atrasado.data={...atrasado.data,fecha:atrasado.fecha,firma:JSON.stringify([atrasado.fecha,atrasado.title,atrasado.body])};
 scheduled.set(atrasado.identifier,{identifier:atrasado.identifier,content:{data:atrasado.data}});
 await sync('api:1',[],new Set([atrasado.identifier]));assert.equal(scheduled.has(atrasado.identifier),true);
 await sync('api:1',[],new Set());assert.equal(scheduled.has(atrasado.identifier),false,'Completar o cancelar retira el aviso retrasado');
 const antiguoRetrasado={...atrasado.data};delete antiguoRetrasado.fecha;
 scheduled.set(atrasado.identifier,{identifier:atrasado.identifier,content:{data:antiguoRetrasado}});
 await sync('api:1',[],new Set([atrasado.identifier]));assert.equal(scheduled.has(atrasado.identifier),true,'Compatibilidad con las firmas anteriores');
 await sync(null,[]);assert.equal(scheduled.has(atrasado.identifier),false);
 const expirado=Date.now()-25*60*60*1000;
 scheduled.set(atrasado.identifier,{identifier:atrasado.identifier,content:{data:{...atrasado.data,fecha:expirado}}});
 await sync('api:1',[],new Set([atrasado.identifier]));assert.equal(scheduled.has(atrasado.identifier),false,'Acota la conservación de avisos antiguos');
 // El proveedor real conecta preferencias, datos, permisos y apertura segura.
 const h=crearReact(),storage=crearAlmacenamiento(),syncs=[],routes=[];
 let auth={usuario:{id:1,nombre:'Ana García'},modoDemo:false,mascotas:pets,citas,tratamientos:meds,recordatorios:reminders,estadoDatos:{datosDisponibles:true}};
 let listener=null,requests=0,falloPermiso=false,exactasConcedidas=false,solicitudesExactas=0,faltaProgramacion=false;
 const notifications={setNotificationHandler:()=>{},addNotificationResponseReceivedListener:fn=>{listener=fn;return {remove(){}}},getLastNotificationResponseAsync:async()=>null,clearLastNotificationResponseAsync:async()=>{}};
 const mod=load('src/context/LocalNotificationsContext.tsx',n=>{
  if(n==='react')return h.react;
  if(n==='react-native')return {Platform:{OS:'android'},AppState:{currentState:'active',addEventListener:()=>({remove(){}})}};
  if(n==='expo-router')return {router:{push:r=>routes.push(r)}};
  if(n==='@/services/notificaciones-locales-api')return notifications;
  if(n==='@react-native-async-storage/async-storage')return {__esModule:true,default:storage};
  if(n==='./AuthContext')return {useAuth:()=>auth};
  if(n==='@/services/permisos')return {consultarPermiso:async()=> {if(falloPermiso)throw Error('fallo temporal');return 'permitido'},solicitarPermiso:async()=>{requests++;return 'permitido'},
   consultarAlarmasExactas:async()=>exactasConcedidas,solicitarAlarmasExactas:async()=>{solicitudesExactas++;exactasConcedidas=true;return true}};
  if(n==='@/services/avisos-dispositivo')return {sincronizarAvisosDispositivo:async(owner,list)=>{syncs.push([owner,list]);return list?.length??0},
   consultarAvisosProgramados:async()=>faltaProgramacion?[]:(syncs.at(-1)?.[1]??[]).map(a=>({identifier:a.identifier,titulo:a.title,fecha:a.fecha}))};
  if(n==='@/utils/avisos-locales')return u;
  if(n==='@/utils/agenda')return pure('src/utils/agenda.ts');
  return require(n);
 },{setInterval:()=>1,clearInterval:()=>{}});
 const render=()=>h.render(()=>mod.LocalNotificationsProvider({children:null})).props.value;
 render();await flush();assert.equal(render().habilitado,false);assert.equal(requests,0);
 await render().cambiar(true);render();await flush();assert.equal(render().habilitado,true);assert.equal(requests,1);assert.equal(storage.valores.get('petcore.avisos:api:1'),'true');assert.equal(syncs.at(-1)[1].length,expected.length);
 assert.match(syncs.at(-1)[1][0].body,/Hola Ana, Milo tiene una cita pendiente/);
 assert.equal(render().cantidad,expected.length);assert.equal(render().programados.length,expected.length);assert.equal(solicitudesExactas,0);
 await render().permitirAlarmas();render();await flush();
 assert.equal(solicitudesExactas,1);assert.equal(render().alarmasExactas,true);
 assert.equal(syncs.at(-1)[1].find(a=>a.data.clave.startsWith('toma-')).delivery,'alarmClock');
 faltaProgramacion=true;await render().actualizar();render();await flush();assert.match(render().error,/actualizar los avisos/);
 faltaProgramacion=false;await render().actualizar();render();await flush();assert.equal(render().error,'');
 auth={...auth,usuario:{...auth.usuario,nombre:'Rosa Pérez'}};render();
 assert.match(syncs.at(-1)[1][0].body,/Hola Rosa, Milo/);
 falloPermiso=true;await render().actualizar();assert.match(render().error,/consultar el permiso/);assert.equal(render().habilitado,true);
 falloPermiso=false;await render().actualizar();await flush();assert.equal(render().error,'');await flush();
 listener({notification:{request:{identifier:expected[0].identifier,content:{data:expected[0].data}}}});render();assert.equal(routes.at(-1).pathname,'/cuidado');assert.equal(routes.at(-1).params.clave,'cita-1');
 listener({notification:{request:{identifier:'extra',content:{data:{...expected[0].data,owner:'api:2'}}}}});render();assert.equal(routes.length,1);
 await render().cambiar(false);render();assert.deepEqual(syncs.at(-1)[1],[]);
 auth={...auth,usuario:null};render();assert.equal(syncs.at(-1)[0],null);assert.deepEqual(syncs.at(-1)[1],[]);
 h.unmount();
 // Adaptador Expo real: trigger de fecha, canal, entrega y limpieza selectiva.
 const nativeScheduled=[],dismissed=[],nativeRequests=[];
 const nativeNotifications={SchedulableTriggerInputTypes:{DATE:'date'},getAllScheduledNotificationsAsync:async()=>nativeScheduled,
  cancelScheduledNotificationAsync:async id=>{const i=nativeScheduled.findIndex(a=>a.identifier===id);if(i>=0)nativeScheduled.splice(i,1)},scheduleNotificationAsync:async request=>{nativeRequests.push(request);nativeScheduled.push(request)},
  getPresentedNotificationsAsync:async()=>[
   {request:{identifier:expected[0].identifier,content:{data:expected[0].data}}},
   {request:{identifier:'petcore:otra',content:{data:{petcore:true,owner:'api:2'}}}},
   {request:{identifier:'externa',content:{data:{}}}},
  ],dismissNotificationAsync:async id=>dismissed.push(id)};
 const adapter=load('src/services/avisos-dispositivo.ts',n=>n==='react-native'?{Platform:{OS:'android'}}:n==='./permisos'?{CANAL_CUIDADOS:'cuidados',prepararCanal:async()=>{}}:n==='./sincronizar-avisos'?{crearSincronizadorAvisos}:n==='@/services/notificaciones-locales-api'?nativeNotifications:require(n));
 await adapter.sincronizarAvisosDispositivo('api:1',expected,new Set(expected.map(x=>x.identifier)));
 assert.equal(nativeRequests.length,expected.length);assert.equal(nativeRequests[0].trigger.type,'date');assert.equal(nativeRequests[0].trigger.delivery,'bestEffort');assert.equal(nativeRequests[0].trigger.date.getTime(),expected[0].fecha);assert.equal(nativeRequests[0].trigger.channelId,'cuidados');
 assert.deepEqual(dismissed,['petcore:otra']);
 assert.equal((await adapter.consultarAvisosProgramados('api:1')).length,expected.length);
 assert.deepEqual(await adapter.consultarAvisosProgramados('api:2'),[]);
 const tomaExacta=exactos.find(a=>a.data.clave.startsWith('toma-'));
 await adapter.sincronizarAvisosDispositivo('api:1',[tomaExacta],new Set([tomaExacta.identifier]));
 assert.equal(nativeRequests.at(-1).trigger.delivery,'alarmClock');
 console.log('OK: agenda futura, duplicados, fechas locales, límite, edición, cancelación, logout concurrente, aislamiento, reintento, permisos, preferencias y apertura del cuidado.');
})().catch(e=>{console.error(e);process.exitCode=1});
