/**
 * ============================================================
 *  Taxonomia -- la categoria OFICIAL de Walmart por tipo de producto
 * ============================================================
 *
 * El "shelf" que trae /v3/items es donde Walmart muestra cada publicacion
 * en el sitio, y no es confiable. La categoria oficial sale de la taxonomia
 * de Walmart (/v3/items/taxonomy): categoria > grupo > tipo de producto.
 * Cada productType que trae tu catalogo cae en UNA categoria, sin votos ni
 * correcciones a mano.
 *
 * Esta funcion BAJA esa taxonomia y la deja en la hoja "Categorias_Walmart"
 * (categoria, grupo, productType, departamento). Prueba varias formas de
 * pedirla porque no esta confirmado cual acepta Walmart Mexico, y deja el
 * resultado de cada intento en Sync_Log. No cambia ninguna otra hoja.
 */

var TAXONOMIA_HOJA = 'Categorias_Walmart';
var TAXONOMIA_VERSION_DOC = '5.0.20260829-12_49_39';   // la mas nueva que documenta Walmart

function bajarTaxonomia_() {
  var V1 = TAXONOMIA_VERSION_DOC, V2 = '5.0.20260803-17_50_56';
  var intentos = [];
  [V1, V2].forEach(function (v) {
    ['MP_ITEM', 'item', 'MP_WFS_ITEM'].forEach(function (f) {
      intentos.push({ nombre: 'items/' + f + ' ' + v, ruta: '/v3/items/taxonomy', qs: { feedType: f, version: v } });
    });
    intentos.push({ nombre: 'utilities/MP_ITEM ' + v, ruta: '/v3/utilities/taxonomy', qs: { feedType: 'MP_ITEM', version: v } });
  });
  var resumen = [];
  for (var i = 0; i < intentos.length; i++) {
    if (!gastarFetch_()) { resumen.push('sin presupuesto de llamadas'); break; }
    var url = getBaseUrl() + intentos[i].ruta + toQs_(intentos[i].qs);
    try {
      var resp = UrlFetchApp.fetch(url, { method: 'get', headers: wmHeaders_(), muteHttpExceptions: true });
      var code = resp.getResponseCode();
      var txt = resp.getContentText() || '';
      resumen.push(intentos[i].nombre + ': HTTP ' + code + ' ' + txt.slice(0, 90).replace(/\s+/g, ' '));
      if (code >= 200 && code < 300) {
        var filas = aplanarTaxonomia_(JSON.parse(txt));
        if (filas.length) {
          escribirTaxonomia_(filas);
          return { ok: true, filas: filas.length, resumen: resumen };
        }
        resumen.push('  respuesta sin tipos de producto reconocibles');
      }
    } catch (e) {
      resumen.push(intentos[i].nombre + ': FALLO ' + e.message);
    }
  }
  return { ok: false, filas: 0, resumen: resumen };
}

/** Convierte la respuesta en filas [categoria, grupo, productType, departamento]. */
function aplanarTaxonomia_(data) {
  var out = [];
  var cats = [];
  var raiz = data && (data.itemTaxonomy || data.taxonomy || data);
  if (Array.isArray(raiz)) cats = raiz; else if (raiz) cats = [raiz];
  cats.forEach(function (c) {
    var cat = c.category || c.categoryName || '';
    (c.productTypeGroup || c.productTypeGroups || []).forEach(function (g) {
      var grupo = g.productTypeGroupName || g.name || '';
      var deps = (g.department || []).map(function (d) { return d.departmentName; }).join('; ');
      (g.productType || g.productTypes || []).forEach(function (p) {
        out.push([cat, grupo, p.productTypeName || p.name || '', deps]);
      });
    });
  });
  return out;
}

function escribirTaxonomia_(filas) {
  var sh = getSheet_(TAXONOMIA_HOJA);
  var enc = ['categoria', 'grupo', 'productType', 'departamento'];
  var vals = [enc].concat(filas);
  var antes = sh.getLastRow();
  if (sh.getMaxRows() < vals.length) sh.insertRowsAfter(sh.getMaxRows(), vals.length - sh.getMaxRows());
  sh.getRange(1, 1, vals.length, enc.length).setValues(vals);
  if (antes > vals.length) sh.getRange(vals.length + 1, 1, antes - vals.length, enc.length).clearContent();
}

/**
 * Corre sola dentro del sync de catalogo (no hay que tocar ningun menu).
 * Reintenta cada 6 h hasta que Walmart la entregue; ya entregada, se
 * refresca cada 7 dias. El resultado queda en Sync_Log (TAXONOMIA) y en la
 * columna taxonomia de la hoja Estado.
 */
function taxonomiaAuto_() {
  var p = PropertiesService.getScriptProperties();
  var ult = Number(p.getProperty('TAX2_ULTIMO') || 0);
  var yaOk = p.getProperty('TAX2_OK') === '1';
  var esperaMin = yaOk ? 7 * 24 * 60 : 6 * 60;
  if (ult && (Date.now() - ult) / 60000 < esperaMin) return null;
  p.setProperty('TAX2_ULTIMO', String(Date.now()));
  var r = bajarTaxonomia_();
  p.setProperty('TAX2_OK', r.ok ? '1' : '0');
  var txt = (r.ok ? 'OK ' + r.filas + ' tipos' : 'SIN DATOS') + ' \u00b7 ' + r.resumen.join(' | ');
  p.setProperty('TAX_ESTADO', txt.slice(0, 400));
  logRun_('TAXONOMIA', r.filas, 0, txt.slice(0, 900));
  return r;
}
