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
console.log(process.exitCode ? 'CON FALLAS' : 'TODO BIEN: ' + n + ' comprobaciones');
