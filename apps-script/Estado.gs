/**
 * ============================================================
 *  Estado -- foto del dashboard que se puede LEER sin abrir nada
 * ============================================================
 *
 * Cada vez que corre el sync (y cuando lo pides desde el menu) se agrega
 * UNA fila ARRIBA de la hoja "Estado" con las cuentas clave: totales por
 * estatus, WFS, bloqueados, cobertura del barrido, SKUs de CVA, llamadas
 * restantes y errores del Sync_Log de las ultimas 24 h.
 *
 *   - La fila mas nueva siempre es la 2. El historial queda debajo.
 *   - Todo se escribe por ENCABEZADO: puedes mover o agregar columnas;
 *     la que falte se crea al final, nunca en medio.
 *   - No gasta llamadas a Walmart: solo lee las hojas del propio libro.
 *   - Si algo falla aqui, el sync no se entera (todo va en try/catch).
 *
 * "CVA": SKU que lleva el pedazo CVA entre guiones (X-CVA, X-MSI-CVA,
 * X-CVA-MSI). "cvaBases" quita el -MSI donde este y cuenta SKUs distintos.
 */

var ESTADO_HOJA = 'Estado';
var ESTADO_MAX_FILAS = 400;

var ESTADO_COLS = [
  'fecha', 'origen',
  'inventario', 'publicados', 'noPublicados', 'systemProblem', 'otrosEstados',
  'publicadosSinStock', 'esWFS', 'conInvRevisado', 'bloqueadosInv',
  'bloqueadosHoja', 'noPublicadosHoja', 'wfsLlegadas',
  'cvaSkus', 'cvaBases', 'cvaPublicados', 'cvaBasesPublicadas',
  'llamadasRestantes', 'minDesdeSync', 'minDesdeCatalogo',
  'erroresLog24h', 'saltadasLog24h', 'syncLogFilas', 'ultimoLog',
  'taxonomia', 'ultimoAviso', 'nota'
];

/** Cuenta todo lo que va en la fila. Devuelve {columna: valor}. */
function estadoCalcular_() {
  var ss = getSpreadsheet_();
  var v = {};

  var inv = ss.getSheetByName(WM_CONFIG.SHEET_MASTER);
  if (inv && inv.getLastRow() > 1) {
    var datos = inv.getDataRange().getValues();
    var c = colsDe_(datos[0], ['sku', 'publishedStatus'], WM_CONFIG.SHEET_MASTER,
                    ['esWFS', 'stockTotal', 'invRevisado']);
    var tot = 0, pub = 0, unp = 0, sp = 0, otros = 0, sinStock = 0, wfs = 0,
        revisados = 0, bloq = 0, cva = 0, cvaPub = 0;
    var bases = {};
    for (var i = 1; i < datos.length; i++) {
      var fila = datos[i];
      var sku = String(fila[c.sku] === null || fila[c.sku] === undefined ? '' : fila[c.sku]).trim();
      if (!sku) continue;
      tot++;
      var st = String(fila[c.publishedStatus] || '').trim().toUpperCase();
      if (st === 'PUBLISHED') pub++;
      else if (st === 'UNPUBLISHED') unp++;
      else if (st === 'SYSTEM_PROBLEM') sp++;
      else otros++;
      if (st === 'PUBLISHED' && c.stockTotal >= 0 && !(Number(fila[c.stockTotal]) > 0)) sinStock++;
      if (c.esWFS >= 0 && normEnc_(fila[c.esWFS]) === 'SI') wfs++;
      if (c.invRevisado >= 0) {
        var ir = String(fila[c.invRevisado] === null || fila[c.invRevisado] === undefined ? '' : fila[c.invRevisado]).trim();
        if (ir.toLowerCase() === 'bloqueado') bloq++;
        else if (ir) revisados++;
      }
      var tok = sku.toUpperCase().split('-');
      if (tok.indexOf('CVA') >= 0) {
        cva++;
        if (st === 'PUBLISHED') cvaPub++;
        var base = tok.filter(function (t) { return t !== 'MSI'; }).join('-');
        if (!bases[base]) bases[base] = false;
        if (st === 'PUBLISHED') bases[base] = true;
      }
    }
    var nb = 0, nbp = 0;
    Object.keys(bases).forEach(function (k) { nb++; if (bases[k]) nbp++; });
    v.inventario = tot; v.publicados = pub; v.noPublicados = unp;
    v.systemProblem = sp; v.otrosEstados = otros; v.publicadosSinStock = sinStock;
    v.esWFS = wfs; v.conInvRevisado = revisados; v.bloqueadosInv = bloq;
    v.cvaSkus = cva; v.cvaBases = nb; v.cvaPublicados = cvaPub; v.cvaBasesPublicadas = nbp;
  }

  var filas = function (nombre) {
    var h = ss.getSheetByName(nombre);
    return h ? Math.max(0, h.getLastRow() - 1) : '';
  };
  v.bloqueadosHoja = filas(WM_CONFIG.SHEET_BLOQUEADOS);
  v.noPublicadosHoja = filas(WM_CONFIG.SHEET_NOPUB);
  v.wfsLlegadas = filas(WM_CONFIG.SHEET_LLEGADAS);

  try { v.llamadasRestantes = fetchRestantes_(); } catch (e) { v.llamadasRestantes = ''; }
  var pr = PropertiesService.getScriptProperties();
  v.taxonomia = pr.getProperty('TAX_ESTADO') || 'sin intentar';
  v.ultimoAviso = pr.getProperty('AVISO_ULTIMO') || '';

  var props = PropertiesService.getScriptProperties();
  var ahora = Date.now();
  var lm = Number(props.getProperty(WM_CONFIG.PROP_LAST_MAIN) || 0);
  var lc = Number(props.getProperty(WM_CONFIG.PROP_LAST_CATALOG) || 0);
  v.minDesdeSync = lm ? Math.round((ahora - lm) / 60000) : '';
  v.minDesdeCatalogo = lc ? Math.round((ahora - lc) / 60000) : '';

  var lg = ss.getSheetByName(WM_CONFIG.SHEET_LOG);
  if (lg && lg.getLastRow() > 1) {
    var ld = lg.getDataRange().getValues();
    var cl = colsDe_(ld[0], ['Timestamp'], WM_CONFIG.SHEET_LOG, ['Proceso', 'Nota']);
    var desde = ahora - 24 * 3600 * 1000, err = 0, salt = 0;
    for (var j = 1; j < ld.length; j++) {
      var t = ld[j][cl.Timestamp];
      var ms = (t instanceof Date) ? t.getTime() : 0;
      if (ms && ms < desde) continue;
      var txt = ((cl.Proceso >= 0 ? ld[j][cl.Proceso] : '') + ' ' +
                 (cl.Nota >= 0 ? ld[j][cl.Nota] : '')).toUpperCase();
      if (txt.indexOf('ERROR') >= 0) err++;
      else if (txt.indexOf('SALTADA') >= 0) salt++;
    }
    var u = ld[ld.length - 1];
    var ut = u[cl.Timestamp] instanceof Date
      ? Utilities.formatDate(u[cl.Timestamp], WM_CONFIG.ZONA, 'dd/MM HH:mm') : String(u[cl.Timestamp]);
    v.erroresLog24h = err; v.saltadasLog24h = salt;
    v.syncLogFilas = ld.length - 1;
    v.ultimoLog = ut + ' ' + (cl.Proceso >= 0 ? u[cl.Proceso] : '') + ' ' +
                  (cl.Nota >= 0 ? u[cl.Nota] : '');
  }
  return v;
}

/**
 * Agrega la fila nueva arriba (fila 2) de la hoja Estado.
 * Nunca lanza error: si algo falla lo deja en el Logger y regresa null.
 */
function registrarEstado_(origen, nota) {
  try {
    var v = estadoCalcular_();
    v.fecha = Utilities.formatDate(new Date(), WM_CONFIG.ZONA, 'yyyy-MM-dd HH:mm');
    v.origen = origen || '';
    v.nota = nota || '';

    var sh = getSheet_(ESTADO_HOJA);
    var head = [];
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, ESTADO_COLS.length).setValues([ESTADO_COLS]);
      head = ESTADO_COLS.slice();
    } else {
      head = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0]
               .map(function (h) { return String(h).trim(); });
      // Columna del script que falta: se agrega al FINAL, nunca en medio.
      ESTADO_COLS.forEach(function (n) {
        if (head.indexOf(n) < 0) {
          head.push(n);
          sh.getRange(1, head.length).setValue(n);
        }
      });
    }

    if (sh.getMaxRows() < 2) sh.insertRowsAfter(1, 1);
    else sh.insertRowBefore(2);
    var fila = head.map(function (h) { return v[h] === undefined ? '' : v[h]; });
    var rng = sh.getRange(2, 1, 1, head.length);
    rng.clearFormat();                       // la fila nueva no hereda el color del encabezado
    rng.setValues([fila]);

    var ult = sh.getLastRow();
    if (ult > ESTADO_MAX_FILAS + 1) sh.deleteRows(ESTADO_MAX_FILAS + 2, ult - ESTADO_MAX_FILAS - 1);
    return v;
  } catch (e) {
    Logger.log('Estado: no se pudo registrar: ' + e.message);
    try { logRun_('ESTADO', 0, 0, 'ERROR: no se pudo registrar el estado: ' + e.message); } catch (e2) {}
    return null;
  }
}
