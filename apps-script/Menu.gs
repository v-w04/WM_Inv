/**
 * ============================================================
 *  Menu — Menú de herramientas en la hoja de cálculo
 * ============================================================
 *
 *  El script es standalone (no está pegado al Sheet), así que un onOpen
 *  normal nunca se dispara. Hay que instalar un trigger de apertura
 *  apuntado al spreadsheet.
 *
 *  INSTALACIÓN — una sola vez:
 *    Corre  instalarMenu()  desde el editor.
 *    Cierra y vuelve a abrir el Sheet. Ya aparece el menú.
 */

/** Crea el trigger de apertura para tu hoja */
function instalarMenu() {
  // Limpia los previos para no duplicar el menú
  ScriptApp.getProjectTriggers().forEach(function(t){
    if (t.getHandlerFunction() === 'onOpenMenu') ScriptApp.deleteTrigger(t);
  });

  ScriptApp.newTrigger('onOpenMenu')
    .forSpreadsheet(WM_CONFIG.SHEET_ID)
    .onOpen()
    .create();

  Logger.log('✅ Menú instalado.');
  Logger.log('   Cierra y vuelve a abrir el Sheet para verlo.');
}

function quitarMenu() {
  let n = 0;
  ScriptApp.getProjectTriggers().forEach(function(t){
    if (t.getHandlerFunction() === 'onOpenMenu') { ScriptApp.deleteTrigger(t); n++; }
  });
  Logger.log('Removidos ' + n + ' triggers de menú.');
}

/** Se dispara al abrir la hoja */
function onOpenMenu(e) {
  const ui = SpreadsheetApp.getUi();

  ui.createMenu('⚡ WM Inventario')
    // ── Arriba, sin entrar a ningún submenú: lo que más se usa ─────
    .addItem('📸 Registrar estado ahora',             'mnu_registrarEstado')
    .addItem('🗂️ Ordenar hojas e índice',             'mnu_ordenarLibro')
    .addItem('🔗 Abrir el dashboard',                 'mnu_abrirDashboard')
    .addSeparator()

    // ── Lo de todos los días ──────────────────────────────────────
    .addSubMenu(ui.createMenu('📋 Publicación')
      .addItem('📋 Refrescar lista de no publicados', 'mnu_refrescarNoPub')
      .addItem('💰 ¿Dónde está el dinero parado?',    'mnu_resumenPub'))

    .addSubMenu(ui.createMenu('🔄 Sincronizar')
      .addItem('🔄 Catálogo + WFS  (~80 seg)',        'mnu_syncMain')
      .addItem('📦 Inventario propio  (un lote)',     'mnu_chunk')
      .addSeparator()
      .addItem('📚 Forzar catálogo completo ahora',   'mnu_forzarCatalogo'))

    .addSubMenu(ui.createMenu('📊 Estado')
      .addItem('📈 Avance del barrido',               'mnu_progreso')
      .addItem('📞 Llamadas usadas hoy',              'mnu_consumo')
      .addItem('⏱ Triggers activos (mi cuenta)',      'mnu_triggers')
      // Solo LEE: no muestra el hash ni permite cambiar nada.
      .addItem('🔐 Seguridad del dashboard',          'mnu_estadoPassword'))
    .addSeparator()

    // ── Lo que se usa poco ────────────────────────────────────────
    // ⚠️ NO poner aquí nada que toque credenciales ni la contraseña del
    // dashboard. Este menú lo ve cualquiera con permiso de edición en la
    // hoja, que es un permiso mucho más repartido que el de administrar
    // accesos. Esas funciones viven en Auth.gs y solo se corren desde el
    // editor de Apps Script, que exige permiso sobre el script.
    .addSubMenu(ui.createMenu('⏱ Corridas automáticas')
      .addItem('▶️ Instalar / reinstalar triggers',   'mnu_instalarTriggers')
      .addItem('🛑 Quitar triggers',                  'mnu_quitarTriggers'))

    .addSubMenu(ui.createMenu('🩺 Diagnóstico (si algo falla)')
      .addItem('🩺 ¿Por qué no está corriendo?',      'mnu_porQueNoCorre')
      .addItem('📭 SKUs sin dato de inventario',      'mnu_sinDato')
      .addItem('🧭 Revisar columnas de las hojas',    'mnu_revisarColumnas')
      .addSeparator()
      .addItem('🔌 Probar conexión al Sheet',         'mnu_testSheet')
      .addItem('🔑 Probar login con Walmart',         'mnu_testAuth')
      .addSeparator()
      .addSubMenu(ui.createMenu('🧰 Avanzado')
        .addItem('🧪 Probar todos los endpoints',     'mnu_diagEndpoints')
        .addItem('📄 Probar paginación del catálogo', 'mnu_diagPaginacion')
        .addItem('🗂️ Probar taxonomía de categorías', 'mnu_taxonomia')))

    .addSubMenu(ui.createMenu('🛠 Mantenimiento')
      .addItem('🧩 Reintentar WFS avanzado',          'mnu_resetWfs')
      .addItem('🔁 Reiniciar barrido desde cero',     'mnu_reiniciarBarrido')
      .addItem('🧮 Reiniciar contador de llamadas',   'mnu_reiniciarContador')
      .addItem('🧹 Quitar marca de cuota agotada',    'mnu_limpiarCuota'))

    .addToUi();
}

/* ============================================================
   Helpers de interfaz
   ============================================================ */

function ss_() {
  const activa = SpreadsheetApp.getActiveSpreadsheet();
  return activa || getSpreadsheet_();
}

function aviso_(msg, seg) {
  try { ss_().toast(msg, 'WM Inventario', seg || 5); } catch (e) { Logger.log(msg); }
}

function dialogo_(titulo, cuerpo) {
  // Todo aviso queda en Sync_Log y en la hoja Estado (columna ultimoAviso):
  // asi se lee ahi y no hay que copiarlo.
  try {
    var linea = (String(titulo) + ' \u00b7 ' + String(cuerpo)).replace(/\s+/g, ' ').slice(0, 450);
    PropertiesService.getScriptProperties().setProperty('AVISO_ULTIMO', linea);
    logRun_('AVISO', 0, 0, linea);
  } catch (eLog) {}
  try { SpreadsheetApp.getUi().alert(titulo, cuerpo, SpreadsheetApp.getUi().ButtonSet.OK); }
  catch (e) { Logger.log(titulo + '\n' + cuerpo); }
}

/** Corre algo largo mostrando aviso antes y resultado después */
function correr_(nombre, fn) {
  aviso_(nombre + ' — arrancando…', 8);
  try {
    const r = fn();
    return r;
  } catch (err) {
    dialogo_('❌ Falló ' + nombre, String(err && err.message || err));
    return null;
  }
}

/* ============================================================
   Sincronizar
   ============================================================ */

function mnu_syncMain() {
  const r = correr_('Catálogo + WFS', syncMain);
  if (!r) return;
  if (r.skipped) {
    dialogo_('Se saltó la corrida', 'Motivo: ' + (r.reason || 'desconocido') +
      '\n\nSi dice "sin presupuesto", ya se gastaron las llamadas del día.\n' +
      'Se reinicia a medianoche.');
    return;
  }
  dialogo_('✅ Sincronización lista',
    r.count + ' SKUs en catálogo\n' +
    r.wfs + ' de ellos en WFS\n\n' +
    'Tardó ' + r.elapsedSec + ' segundos.\n' +
    'Quedan ' + fetchRestantes_() + ' llamadas para hoy.');
}

function mnu_chunk() {
  const r = correr_('Barrido de inventario propio', syncRegularChunk);
  if (!r) return;
  if (r.skipped) {
    dialogo_('Se saltó el lote', 'Motivo: ' + (r.reason || 'desconocido'));
    return;
  }
  dialogo_('✅ Lote listo',
    r.processed + ' SKUs consultados en ' + r.elapsedSec + ' seg' +
    (r.errores ? '\n' + r.errores + ' con error (se reintentan en el siguiente lote)' : '') +
    '\n\nCobertura: ' + r.cubiertos + ' de ' + r.total + '  (' + r.pct + '%)\n' +
    'Quedan ' + fetchRestantes_() + ' llamadas para hoy.');
}

/* ============================================================
   Estado
   ============================================================ */

function mnu_progreso() {
  try {
    const pr = progresoBarrido_();
    const total = pr.total, conDato = pr.conDato, masViejo = pr.masViejo;
    const pctCob = pr.pct;
    const faltan = pr.faltan;
    const lotes = Math.ceil(faltan / WM_CONFIG.MAX_SKUS_POR_CHUNK);
    const horas = (lotes * WM_CONFIG.CHUNK_INTERVAL_MIN / 60).toFixed(1);

    dialogo_('📊 Avance del barrido',
      'SKUs con dato:  ' + conDato + ' de ' + total + '  (' + pctCob + '%)\n' +
      'Pendientes:     ' + faltan + '\n\n' +
      (faltan > 0
        ? 'Faltan ≈ ' + lotes + ' lotes ≈ ' + horas + ' horas.'
        : 'Cobertura completa. Los lotes ahora solo refrescan los datos más viejos.') +
      (masViejo ? '\n\nDato más viejo: ' + masViejo.toLocaleString('es-MX') : '') +
      '\n\nEndpoint WFS: ' +
      (PropertiesService.getScriptProperties().getProperty(WM_CONFIG.PROP_WFS_ENDPOINT) || 'sin detectar'));
  } catch (e) {
    dialogo_('❌ Error', String(e.message));
  }
}

/** Agrega una fila a la hoja Estado con las cuentas de este momento. */
function mnu_registrarEstado() {
  const v = registrarEstado_('menu', '');
  if (!v) { dialogo_('❌ Estado', 'No se pudo registrar. Revisa Sync_Log o intenta de nuevo.'); return; }
  dialogo_('📸 Estado registrado',
    'Inventario: ' + v.inventario + '   (publicados ' + v.publicados +
    ', sin publicar ' + v.noPublicados + ', problema ' + v.systemProblem + ')\n' +
    'Bloqueados: ' + v.bloqueadosHoja + '   WFS: ' + v.esWFS + '\n' +
    'CVA: ' + v.cvaSkus + ' SKUs, ' + v.cvaBases + ' sin el -MSI\n' +
    'Errores en las ultimas 24 h: ' + v.erroresLog24h + '\n\n' +
    'Quedo arriba en la hoja ' + ESTADO_HOJA + '.');
}

/** Menu: Diagnostico > Avanzado > Probar taxonomia de Walmart */
function mnu_taxonomia() {
  var r = bajarTaxonomia_();
  try { logRun_('TAXONOMIA', r.filas, 0, (r.ok ? 'OK' : 'ERROR') + ' · ' + r.resumen.join(' | ')); } catch (e) {}
  dialogo_(r.ok ? '🗂️ Taxonomía de Walmart bajada' : '🗂️ Taxonomía de Walmart: no se pudo',
    (r.ok ? r.filas + ' tipos de producto guardados en la hoja ' + TAXONOMIA_HOJA + '.\n\n'
          : 'Walmart no la entregó. Esto contestó:\n\n') + r.resumen.join('\n'));
}

function mnu_consumo() {
  const restan = fetchRestantes_();
  const usadas = WM_CONFIG.DAILY_FETCH_BUDGET - restan;
  const pct = Math.round(usadas / WM_CONFIG.DAILY_FETCH_BUDGET * 100);
  const bloqueado = cuotaGoogleAgotada_();

  dialogo_('📞 Llamadas de hoy',
    (bloqueado
      ? '🛑 GOOGLE YA CERRÓ POR HOY\n\n' +
        'La cuota diaria del script se agotó y el sistema dejó de\n' +
        'intentar. Se reinicia en la madrugada (1-3 am hora de México)\n' +
        'y todo vuelve solo.\n\n' +
        '────────────────────────────────\n\n'
      : '') +
    'Nuestro contador\n' +
    '  Usadas:      ' + usadas + '  (' + pct + '%)\n' +
    '  Restantes:   ' + restan + '\n' +
    '  Presupuesto: ' + WM_CONFIG.DAILY_FETCH_BUDGET + '\n\n' +
    (bloqueado
      ? 'Ojo: el contador puede decir que sobra presupuesto, pero solo\n' +
        'sabe de las llamadas que hizo él. Si el script gastó cuota antes\n' +
        'de que existiera, no se entera. Manda el error de Google.'
      : (restan < 2000
          ? '⚠️ Queda poco. Los triggers van a empezar a saltarse corridas.'
          : 'La cuota real de Google es 20,000/día. Nuestro tope es más\n' +
            'bajo a propósito, para dejar margen al dashboard.')));
}

function mnu_triggers() {
  const ts = ScriptApp.getProjectTriggers();
  const lastMain = Number(PropertiesService.getScriptProperties().getProperty(WM_CONFIG.PROP_LAST_MAIN) || 0);
  const mins = lastMain ? Math.round((Date.now() - lastMain) / 60000) : null;
  if (!ts.length) {
    dialogo_('⏱ Triggers activos (mi cuenta)',
      'Esta cuenta de Google no tiene triggers.\n\n' +
      (mins !== null && mins <= WM_CONFIG.REFRESH_INTERVAL_MIN * 3
        ? '✅ Aun así el sync corrió hace ' + mins + ' min: los triggers están instalados en OTRA cuenta (los triggers son por cuenta). Es normal.\n\nNO los instales aquí: todo correría doble.'
        : '❌ Y el sync no ha corrido recién' + (mins !== null ? ' (hace ' + mins + ' min)' : '') + '.\nUsa: Corridas automáticas → Instalar / reinstalar triggers.'));
    return;
  }

  const lineas = ts.map(function(t){
    return '  · ' + t.getHandlerFunction();
  }).join('\n');

  dialogo_('⏱ Triggers activos (mi cuenta)',
    lineas + '\n\n' +
    'Intervalos configurados:\n' +
    '  syncMain          cada ' + WM_CONFIG.REFRESH_INTERVAL_MIN + ' min\n' +
    '  syncRegularChunk  cada ' + WM_CONFIG.CHUNK_INTERVAL_MIN + ' min\n\n' +
    'Ojo: solo salen los de esta cuenta de Google.');
}

/* ============================================================
   Diagnóstico
   ============================================================ */

function mnu_porQueNoCorre() {
  aviso_('Revisando qué está frenando…', 10);
  try {
    mostrarTexto_('¿Por qué no está corriendo?', porQueNoCorre());
  } catch (e) {
    dialogo_('❌ Error', String(e.message));
  }
}

function mnu_sinDato() {
  aviso_('Revisando cuáles no tienen dato…', 10);
  try {
    mostrarTexto_('SKUs sin dato de inventario', verSkusSinDato());
  } catch (e) {
    dialogo_('❌ Error', String(e.message));
  }
}

function mnu_testSheet() {
  try {
    const ss = getSpreadsheet_();
    dialogo_('✅ Sheet accesible',
      'Nombre: ' + ss.getName() + '\n\n' +
      'Pestañas:\n  ' + ss.getSheets().map(function(s){ return s.getName(); }).join('\n  '));
  } catch (e) {
    dialogo_('❌ No se pudo abrir', String(e.message));
  }
}

function mnu_testAuth() {
  try {
    const t = getAccessToken();
    dialogo_('✅ Login correcto',
      'Token: ' + t.substring(0, 28) + '…\n\n' +
      'Mercado: ' + WM_CONFIG.MARKET + '\n' +
      'URL: ' + getBaseUrl());
  } catch (e) {
    dialogo_('❌ Falló el login', String(e.message) +
      '\n\nRevisa las credenciales en el menú 🔑 Credenciales.');
  }
}

function mnu_diagEndpoints() {
  aviso_('Probando endpoints… puede tardar un minuto', 10);
  try {
    const out = runDiagnostics();
    mostrarTexto_('Diagnóstico de endpoints', out);
  } catch (e) {
    dialogo_('❌ Error', String(e.message));
  }
}

function mnu_diagPaginacion() {
  aviso_('Probando paginación…', 10);
  try {
    diagnosticarPaginacion();
    dialogo_('Diagnóstico de paginación',
      'Listo. El detalle quedó en el registro de ejecuciones.\n\n' +
      'Para verlo: en el editor de Apps Script, panel izquierdo →\n' +
      'Ejecuciones → la más reciente.');
  } catch (e) {
    dialogo_('❌ Error', String(e.message));
  }
}

function mnu_estadoPassword() {
  try {
    mostrarTexto_('Seguridad del dashboard', verEstadoPassword());
  } catch (e) {
    dialogo_('❌ Error', String(e.message));
  }
}

function mnu_forzarCatalogo() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.alert('¿Bajar el catálogo completo ahora?',
    'Normalmente el catálogo se baja una vez por hora y el resto de\n' +
    'las corridas lo relee de la hoja (gratis).\n\n' +
    'Esto lo fuerza ahora mismo. Úsalo si acabas de publicar o\n' +
    'despublicar productos y no quieres esperar.\n\n' +
    'Cuesta ~20 llamadas.',
    ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;

  PropertiesService.getScriptProperties()
    .deleteProperty(WM_CONFIG.PROP_LAST_CATALOG);

  const res = correr_('Catálogo completo + WFS', syncMain);
  if (!res) return;
  if (res.skipped) {
    dialogo_('Se saltó la corrida', 'Motivo: ' + (res.reason || 'desconocido'));
    return;
  }
  dialogo_('✅ Catálogo actualizado',
    res.count + ' SKUs (' + res.wfs + ' en WFS) en ' + res.elapsedSec + ' seg.');
}

/* ============================================================
   Publicación — triaje de SKUs sin publicar
   ============================================================ */

/**
 * Regenera "No_Publicados". No cuesta llamadas a la API: lee la hoja
 * "Inventario" que ya está escrita.
 */
function mnu_refrescarNoPub() {
  try {
    mostrarTexto_('📋 No publicados', refrescarNoPublicados());
  } catch (e) {
    dialogo_('Error', String(e && e.message || e));
  }
}

/** Resumen de motivos y dinero parado. Tampoco gasta llamadas. */
function mnu_resumenPub() {
  try {
    mostrarTexto_('💰 Dinero parado', resumenPublicacion());
  } catch (e) {
    dialogo_('Error', String(e && e.message || e));
  }
}

/** Muestra texto largo en una ventana con scroll */
function mostrarTexto_(titulo, texto) {
  const html = HtmlService.createHtmlOutput(
    '<div style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;' +
    'white-space:pre-wrap;padding:12px;line-height:1.45">' +
    String(texto).replace(/[&<>]/g, function(c){
      return { '&':'&amp;', '<':'&lt;', '>':'&gt;' }[c];
    }) + '</div>'
  ).setWidth(720).setHeight(560);
  SpreadsheetApp.getUi().showModalDialog(html, titulo);
}

/* ============================================================
   Configuración
   ============================================================ */

function mnu_instalarTriggers() {
  try {
    // Los triggers son por cuenta: si esta cuenta no tiene y el sync ya corre
    // (otra cuenta lo instaló), instalar aquí lo haría correr DOBLE.
    const lastMain = Number(PropertiesService.getScriptProperties().getProperty(WM_CONFIG.PROP_LAST_MAIN) || 0);
    const mins = lastMain ? Math.round((Date.now() - lastMain) / 60000) : null;
    if (!ScriptApp.getProjectTriggers().length && mins !== null && mins <= WM_CONFIG.REFRESH_INTERVAL_MIN * 3) {
      const ui = SpreadsheetApp.getUi();
      const r = ui.alert('⚠️ El sync ya está corriendo',
        'El sync corrió hace ' + mins + ' min, pero esta cuenta no tiene triggers: los instaló OTRA cuenta.\n\n' +
        'Si instalas aquí, todo correrá DOBLE y gastará el doble de llamadas.\n\n¿Instalar de todos modos?',
        ui.ButtonSet.YES_NO);
      if (r !== ui.Button.YES) return;
    }
    instalarTriggers();

    // Corridas por día
    const cm  = Math.floor(1440 / WM_CONFIG.REFRESH_INTERVAL_MIN);   // syncMain
    const cc  = Math.floor(1440 / WM_CONFIG.CHUNK_INTERVAL_MIN);     // barrido
    const cat = Math.floor(1440 / WM_CONFIG.CATALOG_REFRESH_MIN);    // catálogo completo

    // Tamaño de página aprendido para /v3/items (si ya se probó)
    const lim = Number(PropertiesService.getScriptProperties()
                  .getProperty(WM_CONFIG.PROP_ITEMS_LIMIT) || WM_CONFIG.ITEMS_PAGE_LIMIT);
    const pagsCatalogo = Math.ceil(3400 / lim) + 2;

    const costoWfs   = 4;                          // 3 páginas de 200 + token
    const gastoMain  = (cm - cat) * costoWfs + cat * (costoWfs + pagsCatalogo);
    const gastoChunk = cc * WM_CONFIG.MAX_SKUS_POR_CHUNK;
    const total      = gastoMain + gastoChunk;

    const skusDia  = gastoChunk;
    const horasCiclo = (3400 / (skusDia / 24)).toFixed(1);

    dialogo_('✅ Triggers instalados',
      'syncMain          cada ' + WM_CONFIG.REFRESH_INTERVAL_MIN + ' min  (solo WFS)\n' +
      'catálogo completo cada ' + WM_CONFIG.CATALOG_REFRESH_MIN + ' min\n' +
      'syncRegularChunk  cada ' + WM_CONFIG.CHUNK_INTERVAL_MIN + ' min  (' +
        WM_CONFIG.MAX_SKUS_POR_CHUNK + ' SKUs)\n\n' +
      'Consumo estimado al día:\n' +
      '  syncMain   ' + gastoMain + '\n' +
      '  barrido    ' + gastoChunk + '\n' +
      '  TOTAL      ' + total + '  de ' + WM_CONFIG.DAILY_FETCH_BUDGET + ' presupuestadas\n\n' +
      'Ciclo completo de inventario: ~' + horasCiclo + ' horas.\n\n' +
      '⚠️ Los 20,000 de Google son POR CUENTA, no por proyecto.\n' +
      'Si esta cuenta corre otros Apps Script, comparten la bolsa.');
  } catch (e) {
    dialogo_('❌ Error', String(e.message));
  }
}

function mnu_quitarTriggers() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.alert('¿Quitar los triggers?',
    'La sincronización automática se detiene. El dashboard va a seguir\n' +
    'mostrando los últimos datos, pero ya no se actualizan solos.\n\n' +
    'El menú y el trigger de apertura no se tocan.',
    ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  quitarTriggers();
  aviso_('Triggers removidos.', 5);
}

function mnu_resetWfs() {
  resetWfsEndpointMode();
  dialogo_('Detección reiniciada',
    'En la próxima sincronización se vuelve a probar el endpoint WFS avanzado.\n\n' +
    'Si Walmart ya te habilitó el programa, se llenan solas las columnas de\n' +
    'antigüedad, proyección de ventas, sell-through y días de supply.\n\n' +
    'Si sigue bloqueado, cae al endpoint básico como hasta ahora — no se\n' +
    'rompe nada.');
}

function mnu_reiniciarBarrido() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.alert('¿Reiniciar el barrido?',
    'Se BORRAN las cantidades de inventario propio y todos los SKUs\n' +
    'quedan marcados como pendientes.\n\n' +
    'Los SKUs no se pierden, pero el dashboard va a mostrar "—" en esa\n' +
    'columna hasta que el barrido los vuelva a consultar (varias horas).\n\n' +
    'Úsalo solo si sospechas que los datos están mal.',
    ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  reiniciarBarrido();
  aviso_('Todos los SKUs quedaron pendientes de consultar.', 6);
}

function mnu_reiniciarContador() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.alert('¿Reiniciar el contador de llamadas?',
    'Esto pone nuestro contador en cero, pero NO reinicia la cuota real\n' +
    'de Google — esa se reinicia sola a medianoche.\n\n' +
    'Si la de Google sigue agotada, las llamadas van a fallar igual.\n' +
    'Úsalo solo si sabes que ya se reinició del lado de Google.',
    ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  reiniciarContadorFetch();
  aviso_('Contador en cero.', 5);
}

function mnu_limpiarCuota() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.alert('¿Quitar la marca de cuota agotada?',
    'Cuando Google reporta que la cuota diaria se acabó, el script deja\n' +
    'de intentar para no empeorarlo. Esa marca se limpia sola al día\n' +
    'siguiente.\n\n' +
    'Quítala a mano solo si sabes que Google ya reinició la cuota.\n' +
    'Si todavía no, las llamadas van a fallar igual.',
    ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return;
  limpiarMarcaDeCuota();
  reiniciarContadorFetch();
  aviso_('Marca quitada y contador en cero.', 5);
}

/** Revisa que cada hoja traiga los encabezados que el sync necesita (Columnas.gs). */
function mnu_revisarColumnas() {
  try { revisarColumnas(); } catch (e) { dialogo_('Error', String(e && e.message || e)); }
}

/** Colores, orden, indice, guia y formato del libro (Organizar.gs). */
function mnu_ordenarLibro() {
  try { orgOrdenar(); } catch (e) { dialogo_('Error', String(e && e.message || e)); }
}

function mnu_abrirDashboard() {
  const url = 'https://v-w04.github.io/WM_Inv/';
  const html = HtmlService.createHtmlOutput(
    '<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;padding:20px;text-align:center">' +
    '<p style="font-size:13px;color:#333;margin:0 0 18px">Tu dashboard de inventario</p>' +
    '<a href="' + url + '" target="_blank" style="display:inline-block;background:#1a73e8;' +
    'color:#fff;padding:11px 22px;border-radius:5px;text-decoration:none;font-size:13px;' +
    'font-weight:500">Abrir en una pestaña nueva</a>' +
    '<p style="font-size:11px;color:#888;margin:18px 0 0;font-family:monospace">' + url + '</p>' +
    '</div>'
  ).setWidth(360).setHeight(190);
  SpreadsheetApp.getUi().showModalDialog(html, 'Dashboard');
}
