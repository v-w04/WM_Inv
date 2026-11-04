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
  var intentos = [
    { nombre: 'sin version', qs: {} },
    { nombre: 'version ' + TAXONOMIA_VERSION_DOC, qs: { version: TAXONOMIA_VERSION_DOC } }
  ];
  var resumen = [];
  for (var i = 0; i < intentos.length; i++) {
    if (!gastarFetch_()) { resumen.push('sin presupuesto de llamadas'); break; }
    var url = getBaseUrl() + '/v3/items/taxonomy' + toQs_(intentos[i].qs);
    try {
      var resp = UrlFetchApp.fetch(url, { method: 'get', headers: wmHeaders_(), muteHttpExceptions: true });
      var code = resp.getResponseCode();
      var txt = resp.getContentText() || '';
      resumen.push(intentos[i].nombre + ': HTTP ' + code + ' ' + txt.slice(0, 160).replace(/\s+/g, ' '));
      if (code >= 200 && code < 300) {
        var filas = aplanarTaxonomia_(JSON.parse(txt));
        if (filas.length) {
          escribirTaxonomia_(filas);
          return { ok: true, filas: filas.length, resumen: resumen };
        }
        resumen.push('  respuesta sin tipos de producto reconocibles');
      }
    } catch (e) {
      resumen.push(intentos[i].nombre + ': ERROR ' + e.message);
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
