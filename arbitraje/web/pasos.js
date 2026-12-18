// Visor paso a paso: replica en JS la logica del motor C++ para mostrar su estado interno.
import { crearNodo } from './monedas.js?v=12';
let grafo3d, firma = '';
function preparar() {
  if (grafo3d) return;
  const THREE = window.THREE, ForceGraph3D = window.ForceGraph3D, SpriteText = window.SpriteText;
  if (!THREE || !ForceGraph3D || !SpriteText) throw new Error('No se cargaron las librerías 3D (revisa conexión/CDN).');
  grafo3d = { THREE, SpriteText, g: ForceGraph3D()($('lienzo')).backgroundColor('rgba(0,0,0,0)').enableNodeDrag(false) };
}

const $ = id => document.getElementById(id);
const limpio = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
const f = x => {
  if (x === Infinity) return '∞';
  if (x === -Infinity) return '-∞';
  if (x === undefined || x === null || Number.isNaN(x)) return '-';
  if (Math.abs(x) >= 100000) return Number(x).toExponential(3);
  if (Math.abs(x) !== 0 && Math.abs(x) < 0.0001) return Number(x).toExponential(3);
  return Number(Number(x).toFixed(6)).toString();
};
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

document.body.insertAdjacentHTML('beforeend', `<dialog id="visor" aria-label="Algoritmos paso a paso">
  <div class="visor-top">
    <div>
      <p class="eyebrow">Visualizacion</p>
      <h2>Paso a paso del algoritmo</h2>
    </div>
    <button id="cerrar" type="button" class="btn-ghost">Cerrar</button>
  </div>
  <div class="visor-controles">
    <button data-algo="bf" type="button">Bellman-Ford</button>
    <button data-algo="ek" type="button">Edmonds-Karp</button>
    <button data-algo="mc" type="button">Monte Carlo</button>
  </div>
  <div class="cuerpo">
    <div id="lienzo"></div>
    <div class="visor-estado">
      <div class="estado-head">
        <span class="subtitulo">Estado actual</span>
        <span id="contador" class="muted"></span>
      </div>
      <div id="tablaEstado" class="pasos-wrap pasos-wrap-full"></div>
      <div class="paso-actual">
        <span id="punto" class="punto neutro" aria-hidden="true"></span>
        <span id="explicacion"></span>
      </div>
      <div id="estado" class="muted estado-detalle"></div>
      <div class="visor-nav">
        <button id="previo" type="button">Anterior</button>
        <button id="siguiente" type="button">Siguiente</button>
        <button id="reproducir" type="button" class="principal">Reproducir</button>
      </div>
    </div>
  </div>
</dialog>`);
// botón 'Ver paso a paso' está en el HTML

let cuadros = [], actual = 0, reloj = null, algoritmo = 'bf';

function leer() {
  const datos = window.__arbitraje?.obtenerDatos?.();
  const comisiones = !!datos?.comisiones;
  const aristas = (datos?.pares || []).map(p => {
    const [a, b, t, c, l] = p;
    const tasa = Number(t) * (comisiones ? 1 - Number(c) : 1);
    return { u: limpio(a), v: limpio(b), tasa, w: -Math.log(tasa), liq: Number(l), com: Number(c) };
  }).filter(e => e.u && e.v && e.u !== e.v && e.tasa > 0 && Number.isFinite(e.liq) && e.liq >= 0);
  return { aristas, nodos: [...new Set(aristas.flatMap(e => [e.u, e.v]))], datos };
}

function tablaBF(nodos, dist, prev, actualNodo, mejora) {
  return `<table class="tabla-pasos"><thead><tr><th class="sticky">Moneda</th><th>Distancia</th><th>Predecesor</th></tr></thead><tbody>${
    nodos.map(n => {
      const esActual = actualNodo === n;
      const clase = esActual ? (mejora === true ? 'celda-mejor' : mejora === false ? 'celda-peor' : 'celda-activa') : '';
      return `<tr class="${esActual ? 'actual' : ''}"><td class="sticky">${esc(n)}</td><td class="${clase}">${esc(f(dist[n]))}</td><td class="${clase}">${esc(prev[n]?.u ?? '-')}</td></tr>`;
    }).join('')
  }</tbody></table>`;
}

function bellmanFord({ aristas, nodos }) {
  const d = Object.fromEntries(nodos.map(n => [n, 0]));
  const previo = {};
  const pasos = [];
  const registrar = (texto, cambio, marcadas = [], color, extra = {}) => {
    pasos.push({
      tipo: 'bf', texto, cambio, marcadas, color, nodos, aristas,
      estadoTabla: tablaBF(nodos, d, previo, extra.nodo, cambio),
      etiquetas: Object.fromEntries(nodos.map(n => [n, `d=${f(d[n])}`])),
      textos: aristas.map(e => `w=${f(e.w)}`),
      estado: extra.estado || '',
      logFila: extra.logFila
    });
  };

  registrar('Inicio: todas las distancias en 0. Se relajan las aristas buscando un ciclo de peso negativo.', null, [], '#7d8fb0', {
    estado: `Nodos: ${nodos.length} | Aristas: ${aristas.length}`,
    logFila: ['Inicio', '-', '-', '-', '-', 'Distancias en 0']
  });

  let ultimo = null;
  for (let i = 1; i <= nodos.length; i++) {
    ultimo = null;
    let huboCambio = false;
    for (const e of aristas) {
      const candidata = d[e.u] + e.w;
      const anterior = d[e.v];
      const mejora = candidata < d[e.v] - 1e-10;
      if (mejora) { d[e.v] = candidata; previo[e.v] = e; ultimo = e.v; huboCambio = true; }
      registrar(
        `Iteración ${i}, arista ${e.u} → ${e.v}: ${mejora ? `se actualiza distancia de ${e.v}.` : `no mejora la distancia de ${e.v}.`}`,
        mejora,
        [e],
        mejora ? '#10e58a' : '#ef4d5a',
        {
          nodo: e.v,
          estado: `d(${e.u}) + w = ${f(d[e.u])} + (${f(e.w)}) = ${f(candidata)} ${mejora ? '<' : '≥'} ${f(anterior)}`,
          logFila: [i, `${e.u}→${e.v}`, f(e.w), f(candidata), f(anterior), mejora ? `Actualiza ${e.v}` : 'Sin cambio']
        }
      );
    }
    if (!ultimo) {
      registrar(`La iteración ${i} no produjo mejoras. No existe ciclo negativo.`, null, [], '#7d8fb0', {
        estado: 'Convergencia alcanzada.',
        logFila: [i, '-', '-', '-', '-', 'Sin mejoras: termina']
      });
      return { pasos, ciclo: null };
    }
  }

  let n = ultimo;
  registrar(`La iteración ${nodos.length} aún mejoró ${n}: existe un ciclo negativo.`, true, [], '#ffb020', {
    nodo: n,
    logFila: [nodos.length, '-', '-', '-', '-', `Aún mejora ${n}: hay ciclo`]
  });

  for (let i = 0; i < nodos.length; i++) {
    const e = previo[n];
    if (!e) break;
    registrar(`Retroceso ${i + 1}: se sigue el predecesor de ${n} hasta entrar al ciclo.`, null, [e], '#ffb020', {
      nodo: n,
      logFila: ['Retroceso', `${e.u}→${e.v}`, f(e.w), '-', '-', `Ir a ${e.u}`]
    });
    n = e.u;
  }

  const ciclo = [];
  const inicio = n;
  let guard = 0;
  do {
    const e = previo[n];
    if (!e || guard++ > nodos.length + 2) break;
    ciclo.unshift(e);
    n = e.u;
    registrar(`Se agrega ${e.u} → ${e.v} al ciclo detectado.`, true, [...ciclo], '#10e58a', {
      nodo: e.v,
      logFila: ['Ciclo', `${e.u}→${e.v}`, f(e.w), '-', '-', 'Arista del ciclo']
    });
  } while (n !== inicio);

  if (ciclo.length) {
    const factor = ciclo.reduce((p, e) => p * e.tasa, 1);
    registrar(`Ciclo encontrado: ${ciclo.map(e => e.u).join(' → ')} → ${ciclo[0].u}. Factor ${f(factor)}.`, true, ciclo, '#10e58a', {
      estado: `Ganancia: ${f((factor - 1) * 100)} %`,
      logFila: ['Resultado', ciclo.map(e => e.u).join('→'), '-', '-', '-', `Factor ${f(factor)}`]
    });
  }
  return { pasos, ciclo: ciclo.length ? ciclo : null };
}

function tablaEK(residual, total, origen, destino) {
  const filas = residual.filter(r => r.cap > 1e-9 || !r.retorno).slice(0, 40);
  return `<table class="tabla-pasos"><thead><tr><th class="sticky">Arista</th><th>Cap. residual</th><th>Tipo</th></tr></thead><tbody>${
    filas.map(r => `<tr><td class="sticky">${esc(r.u)}→${esc(r.v)}</td><td class="num">${esc(f(r.cap))}</td><td>${r.retorno ? 'Retorno' : 'Directa'}</td></tr>`).join('')
  }</tbody></table><div class="muted" style="margin-top:8px">Flujo total: ${esc(f(total))} ${esc(origen)}${destino ? ` → ${esc(destino)}` : ''}</div>`;
}

function edmondsKarp(red, ciclo) {
  let origen = limpio(window.__arbitraje?.obtenerDatos?.().monedaInicial);
  let destino = limpio(window.__arbitraje?.obtenerDatos?.().monedaDestino);
  let nodos, aristas;
  if (red.nodos.includes(origen) && red.nodos.includes(destino) && origen !== destino) {
    const valor = { [origen]: 1 }, cola = [origen];
    while (cola.length) { const u = cola.shift(); for (const e of red.aristas) if (e.u === u && !valor[e.v]) { valor[e.v] = valor[u] * e.tasa; cola.push(e.v); } }
    nodos = red.nodos; aristas = red.aristas.filter(e => valor[e.u]).map(e => ({ u: e.u, v: e.v, cap: e.liq / valor[e.u] }));
  } else if (ciclo) {
    let acumulado = 1;
    origen = ciclo[0].u; destino = origen + '_FIN';
    aristas = ciclo.map((e, i) => { const a = { u: e.u, v: i === ciclo.length - 1 ? destino : e.v, cap: e.liq / acumulado }; acumulado *= e.tasa; return a; });
    nodos = [...new Set(aristas.flatMap(e => [e.u, e.v]))];
  } else {
    return [{ tipo: 'ek', texto: 'No hay ciclo ni ruta origen/destino válida para Edmonds-Karp.', cambio: null, nodos: red.nodos, aristas: red.aristas, marcadas: [], color: '#7d8fb0', estadoTabla: '<p class="muted">Sin datos.</p>', etiquetas: {}, textos: [], estado: '', logFila: ['-', 'Sin ruta', '-', '-', '-'] }];
  }

  const residual = aristas.flatMap(a => {
    const ida = { ...a }, vuelta = { u: a.v, v: a.u, cap: 0, retorno: true };
    ida.par = vuelta; vuelta.par = ida; return [ida, vuelta];
  });
  let total = 0;
  const pasos = [];
  const foto = (texto, cambio, marcadas = [], color = '#7d8fb0', logFila = []) => pasos.push({
    tipo: 'ek', texto, cambio, marcadas, color, nodos, aristas,
    estadoTabla: tablaEK(residual, total, origen, destino),
    etiquetas: { [origen]: 'FUENTE', [destino]: 'SUMIDERO' },
    textos: aristas.map((a, i) => `libre ${f(residual[2 * i].cap)}`),
    estado: `Origen: ${origen} | Destino: ${destino}`,
    logFila
  });

  foto(`Inicio de Edmonds-Karp. Se busca flujo máximo de ${origen} a ${destino}.`, null, [], '#7d8fb0', ['Inicio', `${origen}→${destino}`, '-', '-', 'Capacidades iniciales']);

  while (true) {
    const previo = {}, cola = [origen];
    while (cola.length && !previo[destino]) {
      const u = cola.shift();
      for (const r of residual) if (r.u === u && r.cap > 1e-9 && r.v !== origen && !previo[r.v]) { previo[r.v] = r; cola.push(r.v); }
    }
    if (!previo[destino]) break;
    const camino = [];
    for (let n = destino; n !== origen; n = previo[n].u) camino.unshift(previo[n]);
    const delta = Math.min(...camino.map(r => r.cap));
    const visibles = camino.map(r => r.retorno ? aristas.find(a => a.u === r.v && a.v === r.u) : aristas.find(a => a.u === r.u && a.v === r.v)).filter(Boolean);
    foto(`Camino aumentante encontrado. Cuello del camino: ${f(delta)}.`, true, visibles, '#10e58a', ['BFS', camino.map(r => r.v).join('→'), f(delta), '+', 'Camino aumentante']);
    for (const r of camino) { r.cap -= delta; r.par.cap += delta; }
    total += delta;
    foto(`Se envían ${f(delta)} unidades. Flujo acumulado: ${f(total)}.`, true, visibles, '#10e58a', ['Aumento', `${origen}→${destino}`, f(delta), f(total), 'Residuales actualizados']);
  }
  foto(`No hay más caminos aumentantes. Flujo máximo: ${f(total)}.`, null, [], '#7d8fb0', ['Fin', `${origen}→${destino}`, '-', f(total), 'Óptimo']);
  return pasos;
}

function tablaMC(hist) {
  const filas = hist.slice(-20).reverse();
  return `<table class="tabla-pasos"><thead><tr><th class="sticky">Simulación</th><th>Factor</th><th>Resultado</th></tr></thead><tbody>${
    filas.map(h => `<tr class="${h.ok ? 'actual' : ''}"><td class="sticky">${h.s}</td><td class="${h.ok ? 'celda-mejor' : 'celda-peor'}">${esc(f(h.factor))}</td><td>${h.ok ? 'Gana' : 'Pierde'}</td></tr>`).join('')
  }</tbody></table>`;
}

function monteCarlo(red, ciclo) {
  if (!ciclo) return [{ tipo: 'mc', texto: 'Monte Carlo necesita un ciclo de arbitraje detectado.', cambio: null, nodos: red.nodos, aristas: red.aristas, marcadas: [], color: '#7d8fb0', estadoTabla: '<p class="muted">Sin ciclo.</p>', etiquetas: {}, textos: [], estado: '', logFila: ['-', 'Sin ciclo', '-', '-', '-'] }];
  const datos = window.__arbitraje?.obtenerDatos?.() || {};
  const k = Math.min(200000, Math.max(1, Number(datos.simulaciones) || 1000));
  const sigma = Number(datos.volatilidadPct || 0) / 100;
  const normal = () => { const u = 1 - Math.random(), v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  let exitos = 0, suma = 0;
  const pasos = [];
  const hist = [];
  const registrar = (texto, cambio, marcadas, color, estado, logFila) => pasos.push({
    tipo: 'mc', texto, cambio, marcadas, color, nodos: red.nodos, aristas: red.aristas,
    estadoTabla: tablaMC(hist),
    etiquetas: {}, textos: red.aristas.map(a => ciclo.some(c => c.u === a.u && c.v === a.v) ? `w=${f(a.w)}` : ''),
    estado, logFila
  });

  registrar(`Monte Carlo: ${k} simulaciones, volatilidad ${datos.volatilidadPct || 0}%.`, null, ciclo, '#7d8fb0', `Ciclo de ${ciclo.length} aristas.`, ['Inicio', `${k}`, `${datos.volatilidadPct || 0}%`, '-', 'Listo']);

  for (let s = 1; s <= k; s++) {
    let factor = 1;
    for (const e of ciclo) factor *= e.tasa * Math.max(0, 1 + sigma * normal());
    const ok = factor > 1;
    exitos += ok; suma += (factor - 1);
    hist.push({ s, factor, ok });
    if (s <= 5 || s === 10 || s === 100 || s === 1000 || s === k) {
      registrar(`Simulación ${s}: factor ${f(factor)}. ${ok ? 'La vuelta gana.' : 'La vuelta pierde.'}`, ok, ciclo, ok ? '#10e58a' : '#ef4d5a',
        `Éxito acumulado: ${f(100 * exitos / s)}% | Rendimiento promedio: ${f(100 * suma / s)}%`,
        [s, f(factor), ok ? 'Gana' : 'Pierde', `${f(100 * exitos / s)}%`, `${f(100 * suma / s)}%`]);
    }
  }
  return pasos;
}

function renderTablaPasos(){}

function dibujar() {
  const c = cuadros[actual];
  if (!c) return;
  $('explicacion').textContent = c.texto;
  $('estado').textContent = c.estado || '';
  $('contador').textContent = `Paso ${actual + 1} de ${cuadros.length}`;
  $('punto').className = `punto ${c.cambio === true ? 'mejor' : c.cambio === false ? 'peor' : 'neutro'}`;
  $('tablaEstado').innerHTML = c.estadoTabla || '';

  if (!grafo3d) return;
  const { g, THREE, SpriteText } = grafo3d;
  const marcada = l => c.marcadas?.some(m => m && m.u === l.u && m.v === l.v);
  const color = l => marcada(l) ? c.color : '#5a6f99';
  const nueva = c.nodos.join() + '|' + c.aristas.map(e => e.u + e.v).join();
  if (nueva !== firma) {
    firma = nueva;
    g.graphData({
      nodes: c.nodos.map((id, i) => { const t = 2 * Math.PI * i / Math.max(1, c.nodos.length); return { id, fx: 90 * Math.cos(t), fy: 70 * Math.sin(t), fz: i % 2 ? 25 : -25 }; }),
      links: c.aristas.map((e, i) => ({ u: e.u, v: e.v, i, source: e.u, target: e.v }))
    }).cameraPosition({ x: 0, y: 0, z: 240 });
  }
  g.width($('lienzo').clientWidth).height($('lienzo').clientHeight)
    .nodeThreeObject(n => {
      const activo = c.marcadas?.some(m => m && (m.u === n.id || m.v === n.id));
      const grupo = crearNodo(n.id, activo, THREE, SpriteText);
      if (c.etiquetas?.[n.id]) { const t = new SpriteText(c.etiquetas[n.id], 4, '#ffd479'); t.position.y = 14; grupo.add(t); }
      return grupo;
    })
    .linkColor(color).linkOpacity(.85).linkWidth(l => marcada(l) ? 2 : .4).linkCurvature(.15)
    .linkDirectionalArrowLength(5).linkDirectionalArrowRelPos(.85)
    .linkDirectionalParticles(l => marcada(l) ? 6 : 0).linkDirectionalParticleWidth(2.5).linkDirectionalParticleColor(color)
    .linkThreeObjectExtend(true)
    .linkThreeObject(l => new SpriteText(c.textos?.[l.i] || '', 3.5, marcada(l) ? c.color : '#c3d0ea'))
    .linkPositionUpdate((texto, { start, end }, l) => {
      const p = l.__curve ? l.__curve.getPoint(.65) : { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2, z: (start.z + end.z) / 2 };
      texto.position.set(p.x, p.y, p.z);
      return true;
    });
}

const parar = () => { clearInterval(reloj); reloj = null; $('reproducir').textContent = 'Reproducir'; };
const mover = paso => { actual = Math.max(0, Math.min(cuadros.length - 1, actual + paso)); dibujar(); };

function cargar(nombre) {
  parar(); algoritmo = nombre; cuadros = []; actual = 0; firma = '';
  $('visor').querySelectorAll('[data-algo]').forEach(b => b.classList.toggle('activo', b.dataset.algo === nombre));
  const red = leer();
  if (!red.aristas.length) {
    cuadros = [{ tipo: nombre, texto: 'No hay pares cargados para analizar.', cambio: null, nodos: [], aristas: [], marcadas: [], color: '#7d8fb0', estadoTabla: '<p class="muted">Sin datos.</p>', etiquetas: {}, textos: [], estado: '', logFila: ['-', 'Sin datos', '-', '-', '-'] }];
  } else if (nombre === 'bf') {
    cuadros = bellmanFord(red).pasos;
  } else {
    const ciclo = bellmanFord(red).ciclo;
    cuadros = (nombre === 'ek' ? edmondsKarp(red, ciclo) : monteCarlo(red, ciclo));
  }
  dibujar();
}

$('abrirVisor').onclick = () => {
  $('visor').showModal();
  try { preparar(); } catch (error) { $('lienzo').textContent = `No se pudo cargar el 3D: ${error.message}`; }
  cargar('bf');
};
$('visor').querySelectorAll('[data-algo]').forEach(b => b.onclick = () => cargar(b.dataset.algo));
$('cerrar').onclick = () => $('visor').close();
$('visor').onclose = parar;
$('previo').onclick = () => { parar(); mover(-1); };
$('siguiente').onclick = () => { parar(); mover(1); };
$('reproducir').onclick = () => {
  if (reloj) return parar();
  $('reproducir').textContent = 'Pausar';
  reloj = setInterval(() => actual < cuadros.length - 1 ? mover(1) : parar(), 900);
};




