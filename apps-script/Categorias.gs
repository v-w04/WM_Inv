/**
 * ============================================================
 *  Categorias -- el shelf (departamento) corregido por FAMILIA de SKU
 * ============================================================
 *
 * Walmart asigna el "shelf" (donde se muestra el producto en el sitio) a
 * cada publicacion por separado, y no siempre coincide entre las versiones
 * del mismo producto: el EPS-C11CJ80201-BLA-3351 sale en Computadoras, su
 * -MSI en Fotografia y su -OPENBOX en Computadoras. Ademas hay SKUs con
 * "shelf" de campana (UNNAV, Campanas, Landing Pages, Bodega Aurrera...),
 * que no es un departamento.
 *
 * Regla (en cada corrida que escribe Inventario):
 *   1. Lo que dice Walmart se guarda tal cual en la columna shelfWalmart
 *      (y la ruta completa sigue en shelfCompleto). Nada se pierde.
 *   2. La columna shelf queda con el departamento que gana en la FAMILIA:
 *      los SKUs con la misma base (sin -MSI, -CVA, -OB/-OPENBOX ni el
 *      consecutivo -2, -3...). Gana el departamento que mas se repite;
 *      si empatan, el del SKU mas corto (el original).
 *   3. Un shelf de campana no vota. Si toda la familia es de campana, se
 *      usa el departamento que mas se repite para ese productType.
 *
 * Es solo un calculo en memoria sobre las filas que ya se van a escribir:
 * no gasta llamadas.
 */

var CATEGORIAS_VOTO_FAMILIA_ = false;

var SHELF_NO_DEPTO_ = {
  'UNNAV': 1, 'CAMPANAS': 1, 'LANDING PAGES': 1, 'BODEGA AURRERA': 1,
  'TRADE-OD': 1, 'JUGUETILANDIA': 1, 'POR DEFECTO': 1
};

function shelfNoDepto_(s) {
  var k = normEnc_(s);
  return !k || SHELF_NO_DEPTO_[k] === 1;
}

/** Base de la familia: el SKU sin sufijos de variante. */
function familiaSku_(sku) {
  var t = String(sku === null || sku === undefined ? '' : sku).toUpperCase().split('-')
    .filter(function (x) { return ['MSI', 'CVA', 'OB', 'OPENBOX'].indexOf(x) < 0; });
  while (t.length > 1 && /^\d{1,2}$/.test(t[t.length - 1])) t.pop();   // consecutivo -2, -3...
  return t.join('-');
}

/**
 * Corrige it.shelf de cada fila (objetos con sku, shelf, productType y,
 * si ya existe, shelfWalmart). Devuelve cuantos SKUs cambiaron.
 */
function corregirShelf_(items) {
  items.forEach(function (it) {
    if (!it.shelfWalmart) it.shelfWalmart = it.shelf || '';   // lo de Walmart, intacto
  });

  /* DESACTIVADO 4-nov: el voto por familia solo repartia el error entre
     hermanos y no asigna bien el departamento. Mientras se define la tabla
     productType -> departamento (hoja editable), shelf queda EXACTO como lo
     manda Walmart y solo se guarda la copia en shelfWalmart.            */
  if (!CATEGORIAS_VOTO_FAMILIA_) return 0;

  var fam = {}, porTipo = {};
  items.forEach(function (it) {
    var raw = String(it.shelfWalmart || '').trim();
    if (shelfNoDepto_(raw)) return;
    var f = familiaSku_(it.sku);
    var g = fam[f] || (fam[f] = {});
    var e = g[raw] || (g[raw] = { n: 0, corto: 1e9 });
    e.n++;
    e.corto = Math.min(e.corto, String(it.sku).length);
    var p = String(it.productType || '').trim();
    if (p) {
      var t = porTipo[p] || (porTipo[p] = {});
      t[raw] = (t[raw] || 0) + 1;
    }
  });

  var ganadorFam = {};
  Object.keys(fam).forEach(function (f) {
    var mejor = null;
    Object.keys(fam[f]).forEach(function (s) {
      var e = fam[f][s];
      if (!mejor || e.n > mejor.n || (e.n === mejor.n && (e.corto < mejor.corto ||
          (e.corto === mejor.corto && s < mejor.s)))) mejor = { s: s, n: e.n, corto: e.corto };
    });
    ganadorFam[f] = mejor.s;
  });

  var ganadorTipo = {};
  Object.keys(porTipo).forEach(function (p) {
    var mejor = null;
    Object.keys(porTipo[p]).forEach(function (s) {
      var n = porTipo[p][s];
      if (!mejor || n > mejor.n || (n === mejor.n && s < mejor.s)) mejor = { s: s, n: n };
    });
    ganadorTipo[p] = mejor.s;
  });

  var cambiados = 0;
  items.forEach(function (it) {
    var raw = String(it.shelfWalmart || '').trim();
    var nuevo = ganadorFam[familiaSku_(it.sku)];
    if (!nuevo) nuevo = ganadorTipo[String(it.productType || '').trim()];
    if (!nuevo) nuevo = raw;                  // no hay con que corregirlo: se queda lo de Walmart
    if (String(it.shelf || '') !== nuevo) cambiados++;
    it.shelf = nuevo;
  });
  return cambiados;
}
