// Prueba del Apps Script con servicios de Google simulados (no toca la planilla real).
const fs = require('fs'), vm = require('vm'), crypto = require('crypto');
// Uso: node herramientas/sabapp/pruebaTareas.js
const codigo = fs.readFileSync(process.argv[2] || require('path').join(__dirname, '..', '..', 'apps-script', 'Registro clientes carta Emporio.gs'), 'utf8');
const hojas = {}, props = {}, cache = {}, correos = [];
function Hoja(n) { this.n = n; this.f = []; }
Hoja.prototype = {
  getLastRow() { return this.f.length; },
  getRange(r, c, nr, nc) { const h = this; nr = nr || 1; nc = nc || 1; return {
    getValues() { const o = []; for (let i = 0; i < nr; i++) { const fila = h.f[r - 1 + i] || []; const x = []; for (let j = 0; j < nc; j++) x.push(fila[c - 1 + j] === undefined ? '' : fila[c - 1 + j]); o.push(x); } return o; },
    setValues(v) { v.forEach((fila, i) => { h.f[r - 1 + i] = h.f[r - 1 + i] || []; fila.forEach((x, j) => { h.f[r - 1 + i][c - 1 + j] = x; }); }); return this; },
    setValue(v) { h.f[r - 1] = h.f[r - 1] || []; h.f[r - 1][c - 1] = v; return this; },
    setFontWeight() { return this; } }; },
  appendRow(f) { this.f.push(f.slice()); }, setFrozenRows() {},
};
const libro = { getSheetByName: (n) => hojas[n] || null, insertSheet: (n) => (hojas[n] = new Hoja(n)), getUrl: () => 'x' };
const ctx = {
  SpreadsheetApp: { getActiveSpreadsheet: () => libro, getUi: () => ({ alert() {}, showModalDialog() {} }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: (k) => { delete props[k]; } }) },
  CacheService: { getScriptCache: () => ({ get: (k) => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) },
  Utilities: { getUuid: () => crypto.randomUUID(), formatDate: (d) => d.toISOString().slice(2, 10).replace(/-/g, ''),
    computeDigest: (a, t) => Array.from(crypto.createHash('sha256').update(t).digest()), DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
    parseDate: () => new Date(), base64Encode: (b) => Buffer.from(b).toString('base64'), base64EncodeWebSafe: (b) => Buffer.from(b).toString('base64url'), newBlob: (t) => ({ getBytes: () => Array.from(Buffer.from(t)) }) },
  MailApp: { sendEmail: (m) => correos.push(m) },
  ContentService: { createTextOutput: (t) => ({ t, setMimeType() { return this; } }), MimeType: { JSON: 1 } },
  HtmlService: { createHtmlOutput: () => ({ setWidth() { return this; }, setHeight() { return this; } }) },
  Session: { getActiveUser: () => ({ getEmail: () => 'jefatura@avicolasb.com' }) }, console,
};
vm.createContext(ctx); vm.runInContext(codigo, ctx);
ctx.hojasPrueba = hojas; vm.runInContext('panelDatos_ = function (u) { return { usuario: u, pedidos: [] }; }', ctx); // los pedidos no se prueban aquí
const post = (o) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(o) } }).t);
let n = 0; const ok = (c, m) => { n++; if (!c) { console.error('FALLA: ' + m); process.exitCode = 1; } };
// Trabajadores de mentira, creados con las funciones reales
vm.runInContext("guardarTrabajador_('Ana Prueba','ana@prueba.cl','clavesecreta1',false,false); guardarTrabajador_('Beto Prueba','beto@prueba.cl','clavesecreta2',false,false);", ctx);
const ana = post({ tipo: 'sabapp', accion: 'ingresar', correo: 'ana@prueba.cl', clave: 'clavesecreta1' }).token;
const beto = post({ tipo: 'sabapp', accion: 'ingresar', correo: 'beto@prueba.cl', clave: 'clavesecreta2' }).token;
ok(ana && beto, 'ingreso de los dos trabajadores');
// Sin clave configurada, el Centro de Mando no entra
ok(!post({ tipo: 'mando', accion: 'estado', clave: '' }).ok, 'sin clave no entra');
ok(!post({ tipo: 'mando', accion: 'estado', clave: 'x'.repeat(64) }).ok, 'con clave inventada no entra');
vm.runInContext('mandoNuevaClave()', ctx); const clave = props.MANDO_CLAVE; delete cache['mando-fallos'];
ok(clave.length === 64, 'clave creada');
ok(!post({ tipo: 'mando', accion: 'estado', clave: clave.slice(0, 63) + 'z' }).ok, 'clave casi igual no entra');
const e0 = post({ tipo: 'mando', accion: 'estado', clave });
ok(e0.ok && e0.trabajadores.length === 2 && !('hash' in e0.trabajadores[0]) && e0.tareas.length === 0, 'estado inicial sin huellas');
// Crear
ok(!post({ tipo: 'mando', accion: 'crear', clave, para: ['nadie@x.cl'], tarea: 'Hola' }).ok, 'correo desconocido se rechaza');
ok(!post({ tipo: 'mando', accion: 'crear', clave, para: ['ana@prueba.cl'], tarea: '' }).ok, 'tarea vacía se rechaza');
const c = post({ tipo: 'mando', accion: 'crear', clave, para: ['ana@prueba.cl', 'ANA@prueba.cl', 'beto@prueba.cl'], tarea: '=Revisar fechas de los lácteos', detalle: 'Vitrina 2', vence: Date.now() + 3600000 });
ok(c.ok && c.creadas.length === 2, 'crea una por persona, sin repetir');
ok(String(hojas.Tareas.f[1][4]).startsWith("'="), 'fórmulas neutralizadas en la planilla');
// Cada uno ve solo lo suyo
const dA = post({ tipo: 'sabapp', accion: 'datos', token: ana });
ok(dA.ok && dA.datos.tareasPend === 1, 'contador de pendientes en datos: ' + JSON.stringify(dA.error || dA.datos.tareasPend));
const tA = post({ tipo: 'sabapp', accion: 'tareas', token: ana });
ok(tA.ok && tA.tareas.length === 1 && tA.tareas[0].codigo === c.creadas[0].codigo && !('correo' in tA.tareas[0]), 'Ana ve solo su tarea');
ok(post({ tipo: 'mando', accion: 'estado', clave }).tareas[0].vista > 0, 'queda vista al abrir');
ok(!post({ tipo: 'sabapp', accion: 'tareaHecha', token: ana, args: [c.creadas[1].codigo, ''] }).ok, 'Ana no puede marcar la tarea de Beto');
ok(!post({ tipo: 'sabapp', accion: 'tareas', token: 'f'.repeat(64) }).ok, 'sin sesión no hay tareas');
const h = post({ tipo: 'sabapp', accion: 'tareaHecha', token: ana, args: [c.creadas[0].codigo, 'Listo, saqué 2 yogures'] });
ok(h.ok && h.tareas[0].estado === 'Hecha', 'Ana marca hecha');
ok(!post({ tipo: 'sabapp', accion: 'tareaHecha', token: ana, args: [c.creadas[0].codigo, ''] }).ok, 'no se marca dos veces');
// Avisos
const sus = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'P', auth: 'A' } };
ok(post({ tipo: 'sabapp', accion: 'avisos', token: beto, args: [sus] }).avisos === 1, 'Beto activa avisos');
ok(post({ tipo: 'sabapp', accion: 'avisos', token: beto, args: [sus] }).avisos === 1, 'el mismo celular no se repite');
ok(!post({ tipo: 'sabapp', accion: 'avisos', token: beto, args: [{ endpoint: 'http://malo', keys: {} }] }).ok, 'aviso no válido se rechaza');
for (let i = 0; i < 4; i++) post({ tipo: 'sabapp', accion: 'avisos', token: beto, args: [{ endpoint: 'https://fcm.googleapis.com/' + i, keys: { p256dh: 'P', auth: 'A' } }] });
const e1 = post({ tipo: 'mando', accion: 'estado', clave });
ok(e1.trabajadores.find((t) => t.correo === 'beto@prueba.cl').avisos.length === 3, 'máximo 3 celulares');
post({ tipo: 'mando', accion: 'quitarAviso', clave, correo: 'beto@prueba.cl', endpoint: 'https://fcm.googleapis.com/3' });
ok(post({ tipo: 'mando', accion: 'estado', clave }).trabajadores.find((t) => t.correo === 'beto@prueba.cl').avisos.length === 2, 'quitar aviso vencido');
// Correo de respaldo: solo la de Beto (sin ver), una sola vez, y solo pasada la media hora
ok(correos.length === 0, 'aún sin correos');
vm.runInContext('hojasPrueba.Tareas.f[2][1] = new Date(Date.now() - 31 * 60000)', ctx); delete cache['tareas-respaldo'];
post({ tipo: 'mando', accion: 'estado', clave }); delete cache['tareas-respaldo']; post({ tipo: 'mando', accion: 'estado', clave });
ok(correos.length === 1 && correos[0].to === 'beto@prueba.cl' && /Revisar fechas/.test(correos[0].subject), 'un correo de respaldo a Beto: ' + correos.length);
// Anular
ok(post({ tipo: 'mando', accion: 'anular', clave, codigo: c.creadas[1].codigo }).ok, 'anular');
ok(post({ tipo: 'sabapp', accion: 'tareas', token: beto }).tareas.length === 0, 'la anulada ya no aparece');
// Bloqueo por intentos
for (let i = 0; i < 11; i++) post({ tipo: 'mando', accion: 'estado', clave: 'y'.repeat(64) });
ok(!post({ tipo: 'mando', accion: 'estado', clave }).ok, 'bloqueo tras 10 claves erradas');
// Lo de antes sigue igual
ok(post({ tipo: 'sabapp', accion: 'datos', token: beto }).ok, 'los pedidos siguen respondiendo');
// ---------- Capacitaciones ----------
delete cache['mando-fallos'];
const foto = 'data:image/jpeg;base64,' + 'A1b2'.repeat(25000); // 100 mil letras: se guarda en trozos
const leccion = { codigo: 'L7-abc12345', titulo: 'Rotación de lácteos', texto: 'Lo que vence primero va adelante.\r\n\n\n\n  1. Revisa   las fechas.', fotos: [foto],
  preguntas: [{ pregunta: '¿Qué va adelante?', opciones: ['Lo nuevo', 'Lo que vence primero'], correcta: 1 }, { pregunta: '¿Cada cuánto se revisa?', opciones: ['Cada día', 'Cada mes', 'Nunca'], correcta: 0 }] };
ok(!post({ tipo: 'mando', accion: 'crear', clave, para: ['ana@prueba.cl'], leccion: { ...leccion, preguntas: [] } }).ok, 'lección sin preguntas se rechaza');
ok(!post({ tipo: 'mando', accion: 'crear', clave, para: ['ana@prueba.cl'], leccion: { ...leccion, fotos: ['data:text/html;base64,AAAA'] } }).ok, 'foto que no es imagen se rechaza');
ok(!post({ tipo: 'mando', accion: 'crear', clave, para: ['ana@prueba.cl'], leccion: { ...leccion, preguntas: [{ pregunta: 'x', opciones: ['a', 'b'], correcta: 5 }] } }).ok, 'correcta fuera de rango se rechaza');
const cl = post({ tipo: 'mando', accion: 'crear', clave, para: ['ana@prueba.cl', 'beto@prueba.cl'], leccion });
ok(cl.ok && cl.creadas.length === 2, 'capacitación enviada a dos: ' + cl.error);
post({ tipo: 'mando', accion: 'crear', clave, para: ['ana@prueba.cl'], leccion });
ok(hojas.Lecciones.f.length === 2 && hojas['Lecciones fotos'].f.length === 4, 'la lección y sus fotos se guardan una sola vez, en trozos');
const tL = post({ tipo: 'sabapp', accion: 'tareas', token: ana }).tareas.filter((t) => t.leccion);
ok(tL.length === 2 && tL[0].tarea === 'Capacitación: Rotación de lácteos' && tL[0].leccion.completada === 0, 'Ana ve la capacitación como tarea');
ok(!post({ tipo: 'sabapp', accion: 'tareaHecha', token: ana, args: [tL[0].codigo, ''] }).ok, 'una capacitación no se marca hecha sin responder');
const lA = post({ tipo: 'sabapp', accion: 'leccion', token: ana, args: [tL[0].codigo] });
ok(lA.ok && lA.leccion.fotos[0] === foto && lA.leccion.preguntas.length === 2, 'la lección llega con su foto completa');
ok(lA.leccion.texto === 'Lo que vence primero va adelante.\n\n1. Revisa las fechas.', 'el texto conserva sus párrafos: ' + JSON.stringify(lA.leccion.texto));
ok(!JSON.stringify(lA).includes('correcta'), 'las respuestas correctas no viajan antes de responder');
ok(!post({ tipo: 'sabapp', accion: 'leccion', token: beto, args: [tL[0].codigo] }).ok, 'Beto no abre la capacitación de Ana');
ok(!post({ tipo: 'sabapp', accion: 'leccionResponder', token: ana, args: [tL[0].codigo, [1]] }).ok, 'faltan respuestas');
ok(!post({ tipo: 'sabapp', accion: 'leccionResponder', token: ana, args: [tL[0].codigo, [1, 9]] }).ok, 'alternativa que no existe');
const rA = post({ tipo: 'sabapp', accion: 'leccionResponder', token: ana, args: [tL[0].codigo, [1, 2]] });
ok(rA.ok && rA.buenas === 1 && rA.total === 2 && rA.correctas.join() === '1,0', 'corrige y muestra las correctas: ' + rA.error);
ok(rA.tareas.find((t) => t.codigo === tL[0].codigo).estado === 'Hecha', 'queda como hecha');
ok(!post({ tipo: 'sabapp', accion: 'leccionResponder', token: ana, args: [tL[0].codigo, [1, 0]] }).ok, 'no se responde dos veces');
const lA2 = post({ tipo: 'sabapp', accion: 'leccion', token: ana, args: [tL[0].codigo] }).leccion;
ok(lA2.correctas.join() === '1,0' && lA2.respuestas.join() === '1,2' && lA2.buenas === 1, 'al reabrirla ve su resultado');
const reg = post({ tipo: 'mando', accion: 'estado', clave }).capacitaciones;
ok(reg.length === 3 && reg.filter((x) => x.completada).length === 1 && reg.find((x) => x.completada).buenas === 1 && reg.find((x) => x.correo === 'beto@prueba.cl').buenas === null, 'registro para el Centro de Mando');
// Empresas: los de la Avícola entran por invitación, ven solo sus tareas y nunca los pedidos del Emporio
ctx.MailApp.getRemainingDailyQuota = () => 50; correos.length = 0;
ok(!post({ tipo: 'mando', accion: 'invitar', clave, nombre: 'Felipe', correo: 'felipe@prueba.cl' }).ok, 'invitar sin empresa se rechaza');
ok(!post({ tipo: 'mando', accion: 'invitar', clave, nombre: 'Ana', correo: 'ana@prueba.cl', empresa: 'avicola' }).ok, 'no pisa a quien ya tiene usuario');
const inv = post({ tipo: 'mando', accion: 'invitar', clave, nombre: 'Felipe Prueba', correo: 'Felipe@Prueba.cl', empresa: 'avicola' });
ok(inv.ok && inv.invitado.correo === 'felipe@prueba.cl' && !JSON.stringify(inv).match(/clave|hash/i), 'invita y no devuelve la clave: ' + inv.error);
const carta = correos[0], prov = carta && (carta.body.match(/Clave provisoria: ([a-z]{10})\n/) || [])[1];
ok(correos.length === 1 && carta.to === 'felipe@prueba.cl' && prov && carta.htmlBody.includes(prov) && carta.body.includes('https://www.avicolasb.com/sabapp/') && /cambiar la clave/.test(carta.body), 'el correo lleva enlace, correo y clave provisoria');
ok(!JSON.stringify(props).includes(prov), 'la clave provisoria no queda guardada en claro');
const iF = post({ tipo: 'sabapp', accion: 'ingresar', correo: 'felipe@prueba.cl', clave: prov });
ok(iF.ok && iF.cambiar === true, 'entra con la provisoria y debe cambiarla');
ok(post({ tipo: 'sabapp', accion: 'datos', token: iF.token }).cambiar === true, 'sin cambiar la clave no ve nada');
ok(post({ tipo: 'sabapp', accion: 'cambiarClave', token: iF.token, actual: prov, nueva: 'mi clave propia' }).ok, 'crea su clave');
ok(!post({ tipo: 'sabapp', accion: 'ingresar', correo: 'felipe@prueba.cl', clave: prov }).ok, 'la provisoria deja de servir');
const dF = post({ tipo: 'sabapp', accion: 'datos', token: iF.token });
ok(dF.ok && dF.datos.soloTareas === true && dF.datos.empresa === 'avicola' && dF.datos.pedidos.length === 0, 'Avícola: solo tareas, sin pedidos');
ok(['cambiar', 'asignar', 'avisado', 'editar', 'juntar', 'stock'].every((a) => !post({ tipo: 'sabapp', accion: a, token: iF.token, args: ['P1', 'x'] }).ok), 'Avícola no toca los pedidos del Emporio');
ok(post({ tipo: 'sabapp', accion: 'datos', token: ana }).datos.empresa === 'emporio' && !post({ tipo: 'sabapp', accion: 'datos', token: ana }).datos.soloTareas, 'los que ya existían siguen en el Emporio con pedidos');
const eE = post({ tipo: 'mando', accion: 'estado', clave }).trabajadores;
ok(eE.find((t) => t.correo === 'felipe@prueba.cl').empresa === 'avicola' && eE.find((t) => t.correo === 'ana@prueba.cl').empresa === 'emporio', 'el Centro de Mando recibe la empresa de cada uno');
const tF = post({ tipo: 'mando', accion: 'crear', clave, para: ['felipe@prueba.cl'], tarea: 'Revisar bebederos del pabellón 3' });
ok(tF.ok && post({ tipo: 'sabapp', accion: 'tareas', token: iF.token }).tareas.length === 1, 'Felipe recibe su tarea');
ok(!post({ tipo: 'mando', accion: 'invitar', clave, nombre: 'Felipe', correo: 'felipe@prueba.cl', empresa: 'emporio', reenviar: true }).ok, 'reenviar no cambia de empresa');
ok(post({ tipo: 'mando', accion: 'invitar', clave, nombre: 'Felipe Prueba', correo: 'felipe@prueba.cl', empresa: 'avicola', reenviar: true }).ok && correos.length === 2 && !post({ tipo: 'sabapp', accion: 'tareas', token: iF.token }).ok, 'reenviar manda clave nueva y cierra sus sesiones');
vm.runInContext("guardarTrabajador_('Jefa Prueba','jefa@prueba.cl','clavesecreta9',true,false)", ctx);
ok(!post({ tipo: 'mando', accion: 'invitar', clave, nombre: 'Jefa', correo: 'jefa@prueba.cl', empresa: 'emporio', reenviar: true }).ok, 'la clave de un administrador no se cambia desde el Centro de Mando');
ctx.MailApp.sendEmail = () => { throw new Error('sin servicio'); };
ok(!post({ tipo: 'mando', accion: 'invitar', clave, nombre: 'Paz', correo: 'paz@prueba.cl', empresa: 'avicola' }).ok && !JSON.parse(props.SABAPP_USUARIOS)['paz@prueba.cl'], 'si el correo no sale, no queda un usuario a medias');
// Editar el equipo desde el Centro de Mando: cambiar el nombre y quitar a una persona
ctx.MailApp.sendEmail = (m) => correos.push(m);
ok(!post({ tipo: 'mando', accion: 'editarPersona', clave: 'mala'.repeat(10), correo: 'felipe@prueba.cl', nombre: 'Otro' }).ok, 'editar exige la clave del Centro de Mando');
ok(!post({ tipo: 'mando', accion: 'editarPersona', clave, correo: 'jefa@prueba.cl', nombre: 'Otra' }).ok && !post({ tipo: 'mando', accion: 'quitarPersona', clave, correo: 'jefa@prueba.cl' }).ok, 'a un administrador no se le edita ni se le quita');
ok(!post({ tipo: 'mando', accion: 'quitarPersona', clave, correo: 'nadie@prueba.cl' }).ok, 'quitar a quien no existe se rechaza');
const hashAntes = JSON.parse(props.SABAPP_USUARIOS)['felipe@prueba.cl'].hash;
const tEd = post({ tipo: 'mando', accion: 'crear', clave, para: ['felipe@prueba.cl'], tarea: 'Revisar bebederos', detalle: '' });
const edP = post({ tipo: 'mando', accion: 'editarPersona', clave, correo: 'Felipe@Prueba.cl', nombre: 'Felipe Contreras' });
const uFe = JSON.parse(props.SABAPP_USUARIOS)['felipe@prueba.cl'];
ok(edP.ok && edP.persona.nombre === 'Felipe Contreras' && uFe.hash === hashAntes && uFe.empresa === 'avicola', 'cambia el nombre y conserva clave y empresa: ' + edP.error);
ok(post({ tipo: 'mando', accion: 'estado', clave }).tareas.find((t) => t.codigo === tEd.creadas[0].codigo).nombre === 'Felipe Contreras', 'sus tareas pendientes muestran el nombre nuevo');
const quP = post({ tipo: 'mando', accion: 'quitarPersona', clave, correo: 'felipe@prueba.cl' });
const estP = post({ tipo: 'mando', accion: 'estado', clave });
ok(quP.ok && quP.quitada.anuladas >= 1 && !JSON.parse(props.SABAPP_USUARIOS)['felipe@prueba.cl'] && !estP.trabajadores.find((t) => t.correo === 'felipe@prueba.cl'), 'quita a la persona: ' + quP.error);
ok(estP.tareas.find((t) => t.codigo === tEd.creadas[0].codigo).estado === 'Anulada' && JSON.parse(props.SABAPP_USUARIOS)['ana@prueba.cl'], 'sus pendientes quedan anuladas y los demás siguen');
// ---------- Tareas entre compañeros y en cadena ----------
vm.runInContext("guardarTrabajador_('Juan y Dorca','bodega@prueba.cl','clavesecreta5',false,false,'avicola'); guardarTrabajador_('Caro Prueba','caro@prueba.cl','clavesecreta6',false,false,'avicola');", ctx);
const bod = post({ tipo: 'sabapp', accion: 'ingresar', correo: 'bodega@prueba.cl', clave: 'clavesecreta5' }).token;
const caro = post({ tipo: 'sabapp', accion: 'ingresar', correo: 'caro@prueba.cl', clave: 'clavesecreta6' }).token;
const vA = post({ tipo: 'sabapp', accion: 'tareas', token: ana });
ok(vA.ok && vA.companeros.some((p) => p.correo === 'beto@prueba.cl') && !vA.companeros.some((p) => p.correo === 'caro@prueba.cl' || p.correo === 'ana@prueba.cl' || p.correo === 'jefa@prueba.cl') && vA.quienes.length === 0, 'compañeros: solo los de su empresa, sin ella ni administradores: ' + JSON.stringify(vA.companeros));
ok(!post({ tipo: 'sabapp', accion: 'tareaDejar', token: ana, args: [{ para: ['caro@prueba.cl'], tarea: 'Hola' }] }).ok, 'no se deja tarea a otra empresa');
ok(!post({ tipo: 'sabapp', accion: 'tareaDejar', token: ana, args: [{ para: ['ana@prueba.cl'], tarea: 'Hola' }] }).ok, 'no se deja tarea a uno mismo');
ok(!post({ tipo: 'sabapp', accion: 'tareaDejar', token: ana, args: [{ para: ['beto@prueba.cl'], tarea: '' }] }).ok, 'tarea vacía entre compañeros se rechaza');
const dj = post({ tipo: 'sabapp', accion: 'tareaDejar', token: ana, args: [{ para: ['beto@prueba.cl'], tarea: 'Reponer bandejas en vitrina' }] });
ok(dj.ok && dj.creadas === 1 && dj.dejadas.length === 1 && dj.dejadas[0].para === 'Beto Prueba' && dj.dejadas[0].estado === 'Pendiente', 'Ana deja una tarea a Beto: ' + dj.error);
const codDj = dj.dejadas[0].codigo;
const vB = post({ tipo: 'sabapp', accion: 'tareas', token: beto });
ok(vB.tareas.some((t) => t.codigo === codDj && t.origen === 'Ana Prueba'), 'Beto la ve, de parte de Ana');
const av1 = post({ tipo: 'mando', accion: 'porAvisar', clave });
ok(av1.ok && av1.tareas.length === 1 && av1.tareas[0].codigo === codDj && av1.tareas[0].de === 'Ana Prueba' && av1.tareas[0].correo === 'beto@prueba.cl' && av1.tareas[0].empresa === 'emporio' && !av1.tareas[0].liberada, 'el Centro de Mando recibe el aviso: ' + JSON.stringify(av1));
ok(post({ tipo: 'mando', accion: 'porAvisar', clave }).tareas.length === 0, 'el aviso se entrega una sola vez');
ok(!post({ tipo: 'mando', accion: 'porAvisar', clave: 'x'.repeat(64) }).ok, 'porAvisar exige la clave');
// Cadena: la segunda parte cuando la primera se termina
const cad = post({ tipo: 'sabapp', accion: 'tareaDejar', token: ana, args: [{ para: ['beto@prueba.cl'], tarea: 'Avisar al proveedor', despuesDe: codDj }] });
const codCad = cad.ok && cad.dejadas.find((t) => t.tarea === 'Avisar al proveedor').codigo;
ok(cad.ok && cad.dejadas.find((t) => t.codigo === codCad).estado === 'En espera', 'tarea en cadena queda en espera: ' + cad.error);
const vB2 = post({ tipo: 'sabapp', accion: 'tareas', token: beto }).tareas.find((t) => t.codigo === codCad);
ok(vB2 && vB2.estado === 'En espera' && vB2.espera && vB2.espera.tarea === 'Reponer bandejas en vitrina', 'Beto ve qué está esperando');
ok(!post({ tipo: 'sabapp', accion: 'tareaHecha', token: beto, args: [codCad, ''] }).ok, 'una tarea en espera no se puede marcar hecha');
ok(post({ tipo: 'mando', accion: 'porAvisar', clave }).tareas.length === 0, 'en espera no se avisa todavía');
ok(!post({ tipo: 'sabapp', accion: 'tareaDejar', token: bod, args: [{ para: ['caro@prueba.cl'], tarea: 'x', quien: 'Juan', despuesDe: codDj }] }).ok, 'no se encadena a una tarea ajena');
ok(post({ tipo: 'sabapp', accion: 'tareaHecha', token: beto, args: [codDj, 'Listo'] }).ok, 'Beto termina la primera');
ok(post({ tipo: 'sabapp', accion: 'tareas', token: beto }).tareas.find((t) => t.codigo === codCad).estado === 'Pendiente', 'la siguiente pasa a pendiente');
const av2 = post({ tipo: 'mando', accion: 'porAvisar', clave });
ok(av2.tareas.length === 1 && av2.tareas[0].codigo === codCad && av2.tareas[0].liberada, 'y se avisa que ya puede partir');
ok(post({ tipo: 'sabapp', accion: 'tareas', token: ana }).dejadas.find((t) => t.codigo === codDj).comentario === 'Listo', 'Ana ve que la terminaron y el comentario');
// Anular
ok(!post({ tipo: 'sabapp', accion: 'tareaAnular', token: beto, args: [codCad] }).ok, 'solo anula quien la dejó');
ok(post({ tipo: 'sabapp', accion: 'tareaAnular', token: ana, args: [codCad] }).ok && !post({ tipo: 'sabapp', accion: 'tareas', token: beto }).tareas.some((t) => t.codigo === codCad), 'Ana anula la suya y Beto deja de verla');
ok(!post({ tipo: 'sabapp', accion: 'tareaAnular', token: ana, args: [codDj] }).ok, 'una tarea hecha no se anula');
// Cuenta compartida: hay que decir quién es
const vBod = post({ tipo: 'sabapp', accion: 'tareas', token: bod });
ok(vBod.quienes.join('|') === 'Juan|Dorca' && vBod.companeros.length === 1 && vBod.companeros[0].correo === 'caro@prueba.cl', 'cuenta compartida ofrece los nombres: ' + JSON.stringify(vBod.quienes));
ok(!post({ tipo: 'sabapp', accion: 'tareaDejar', token: bod, args: [{ para: ['caro@prueba.cl'], tarea: 'Contar cajas' }] }).ok && !post({ tipo: 'sabapp', accion: 'tareaDejar', token: bod, args: [{ para: ['caro@prueba.cl'], tarea: 'Contar cajas', quien: 'Pedro' }] }).ok, 'cuenta compartida exige decir quién es');
const djB = post({ tipo: 'sabapp', accion: 'tareaDejar', token: bod, args: [{ para: ['caro@prueba.cl'], tarea: 'Contar cajas', quien: 'Dorca' }] });
ok(djB.ok && post({ tipo: 'sabapp', accion: 'tareas', token: caro }).tareas[0].origen === 'Dorca', 'la tarea queda a nombre de quien la dejó');
const estF = post({ tipo: 'mando', accion: 'estado', clave }).tareas.find((t) => t.tarea === 'Contar cajas');
ok(estF.deCorreo === 'bodega@prueba.cl' && estF.deNombre === 'Dorca', 'el Centro de Mando ve quién la dejó');
// Cadena del Centro de Mando y persona quitada: lo que esperaba no queda trabado
const m1 = post({ tipo: 'mando', accion: 'crear', clave, para: ['caro@prueba.cl'], tarea: 'Pesar aves' });
const m2 = post({ tipo: 'mando', accion: 'crear', clave, para: ['bodega@prueba.cl'], tarea: 'Anotar pesos', despuesDe: m1.creadas[0].codigo });
ok(m2.ok && m2.creadas[0].estado === 'En espera', 'David también puede encadenar: ' + m2.error);
ok(!post({ tipo: 'mando', accion: 'crear', clave, para: ['ana@prueba.cl'], tarea: 'x', despuesDe: m1.creadas[0].codigo }).ok, 'la cadena no cruza empresas');
ok(!post({ tipo: 'mando', accion: 'crear', clave, para: ['ana@prueba.cl'], tarea: 'x', despuesDe: 'T-no-existe' }).ok, 'cadena a tarea inexistente se rechaza');
post({ tipo: 'mando', accion: 'quitarPersona', clave, correo: 'caro@prueba.cl' });
ok(post({ tipo: 'sabapp', accion: 'tareas', token: bod }).tareas.find((t) => t.codigo === m2.creadas[0].codigo).estado === 'Pendiente', 'si quitan a la persona, lo que esperaba por ella se libera');
// Límite diario
let tope = true; for (let i = 0; i < 20; i++) tope = post({ tipo: 'sabapp', accion: 'tareaDejar', token: ana, args: [{ para: ['beto@prueba.cl'], tarea: 'Tarea ' + i }] }).ok;
ok(!tope, 'hay un máximo de tareas dejadas por día');
// La hoja antigua (13 columnas) se extiende sola
hojas.Tareas.f[0] = hojas.Tareas.f[0].slice(0, 13);
ok(post({ tipo: 'sabapp', accion: 'tareas', token: ana }).ok && hojas.Tareas.f[0].length === 17 && hojas.Tareas.f[0][16] === 'Avisada', 'la hoja con columnas antiguas recibe las nuevas');
console.log(process.exitCode ? 'CON FALLAS' : 'TODO BIEN: ' + n + ' comprobaciones');
