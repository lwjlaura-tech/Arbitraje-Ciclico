// Visor paso a paso: replica en JS la logica del motor C++ para mostrar su estado interno.
import { crearNodo } from './monedas.js?v=9';
let grafo3d, firma = '';
function preparar() {
  if (grafo3d) return;
  const THREE = window.THREE, ForceGraph3D = window.ForceGraph3D, SpriteText = window.SpriteText;
  if (!THREE || !ForceGraph3D || !SpriteText) throw new Error('No se cargaron las librerías 3D (revisa conexión/CDN).');
  grafo3d = { THREE, SpriteText, g: ForceGraph3D()($('lienzo')).backgroundColor('rgba(0,0,0,0)').enableNodeDrag(false) };
}
const INFO = {
 bf: 'Bellman-Ford detecta arbitraje. Nodo = moneda, arista = cambio con peso w = -ln(tasa neta). Sumar pesos equivale a multiplicar tasas, así que un ciclo de suma negativa devuelve más dinero del que entra. Operación: relajar aristas. Costo O(V·E).',
 ek: 'Edmonds-Karp mide cuánto dinero soporta la red. Nodo = punto de paso, arista = capacidad (liquidez convertida a una misma moneda). Operación: buscar con BFS un camino con capacidad libre, enviar el mínimo y actualizar el residual. Costo O(V·E²).',
 mc: 'Monte Carlo mide el riesgo. Nodo = moneda del ciclo, arista = tasa que puede variar antes de ejecutar. Operación: perturbar cada tasa al azar, multiplicar y contar cuántas vueltas ganan. Costo O(K·|C|).'
};
const $ = id => document.getElementById(id);
const limpio = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
const f = x => x === Infinity ? '∞' : +x.toFixed(6);

document.body.insertAdjacentHTML('beforeend', `<dialog id="visor" aria-label="Algoritmos paso a paso">
<button data-algo="bf">Bellman-Ford</button> <button data-algo="ek">Edmonds-Karp</button> <button data-algo="mc">Monte Carlo</button> <button id="cerrar">Cerrar</button>
<div class="cuerpo"><div id="lienzo"></div><div><div class="tarjeta"><b>Qué hace este algoritmo</b><br><span id="funcion"></span></div><div class="tarjeta" aria-live="polite"><b>Qué pasa en este paso</b><br><span id="explicacion"></span></div><div class="tarjeta" id="estado"></div></div></div>
<button id="previo">Anterior</button> <button id="siguiente">Siguiente</button> <button id="reproducir">Reproducir</button> <span id="contador"></span></dialog>`);
document.querySelector('.izq').insertAdjacentHTML('beforeend', ' <button id="abrirVisor">Ver paso a paso</button>');

let cuadros = [], actual = 0, reloj = null, algoritmo = 'bf';

function leer() {
  const comisiones = $('incluirComisiones').checked;
  const aristas = [...$('pares').querySelectorAll('tr')].map(tr => {
    const [a, b, t, c, l] = [...tr.querySelectorAll('input')].map(x => x.value);
    const tasa = t * (comisiones ? 1 - c / 100 : 1);
    return { u: limpio(a), v: limpio(b), tasa, w: -Math.log(tasa), liq: Number(l) };
  }).filter(e => e.u && e.v && e.u !== e.v && e.tasa > 0 && e.liq >= 0);
  return { aristas, nodos: [...new Set(aristas.flatMap(e => [e.u, e.v]))] };
}

function bellmanFord({ aristas, nodos }, anotar) {
  const d = Object.fromEntries(nodos.map(n => [n, 0])), previo = {};
  const foto = (texto, marcadas = [], color) => anotar({ texto, marcadas, color, nodos, aristas, etiquetas: Object.fromEntries(nodos.map(n => [n, `d=${f(d[n])} ← ${previo[n]?.u ?? '-'}`])), textos: aristas.map(e => `w=${f(e.w)}`),
    estado: nodos.map(n => `${n}: d=${f(d[n])}  predecesor=${previo[n]?.u ?? '-'}`).join('\n') });
  foto('Inicio: todas las distancias en 0 (fuente virtual). Cada arista pesa w = -ln(tasa neta); un ciclo de peso negativo es ganancia.');
  let ultimo = null;
  for (let i = 1; i <= nodos.length; i++) {
    ultimo = null;
    for (const e of aristas) {
      const candidata = d[e.u] + e.w, mejora = candidata < d[e.v] - 1e-10, anterior = d[e.v];
      if (mejora) { d[e.v] = candidata; previo[e.v] = e; ultimo = e.v; }
      foto(`Iteración ${i}: ${e.u}→${e.v}. ¿${f(d[e.u])} + (${f(e.w)}) = ${f(candidata)} < ${f(anterior)}? ${mejora ? `Sí: llegar a ${e.v} pasando por ${e.u} es mejor, se actualiza su distancia y su predecesor (tasa neta ${f(e.tasa)}).` : `No: el camino actual hacia ${e.v} ya es igual o mejor, no se cambia nada.`}`, [e], mejora ? '#10e58a' : '#ffb020');
    }
    if (!ultimo) { foto(`La iteración ${i} recorrió las ${aristas.length} aristas sin mejorar ninguna distancia. Los valores son definitivos: no existe ciclo negativo, por lo que ningún recorrido circular deja ganancia.`); return null; }
  }
  let n = ultimo;
  foto(`La iteración V=${nodos.length} aún relajó ${n}: existe un ciclo negativo. Sin ciclo, V-1 iteraciones habrían bastado, porque un camino simple usa como máximo V-1 aristas.`);
  for (let i = 0; i < nodos.length; i++) { const e = previo[n]; foto(`Retroceso ${i + 1} de ${nodos.length}: de ${n} a ${e.u}, para caer dentro del ciclo.`, [e], '#ffb020'); n = e.u; }
  const ciclo = [], inicio = n;
  do { const e = previo[n]; ciclo.unshift(e); n = e.u; foto(`Se agrega ${e.u}→${e.v} al ciclo.`, [...ciclo], '#10e58a'); } while (n !== inicio);
  const k = ciclo.findIndex(e => e.u === limpio($('monedaInicial').value));
  if (k > 0) ciclo.push(...ciclo.splice(0, k));
  const factor = ciclo.reduce((p, e) => p * e.tasa, 1);
  foto(`Ciclo: ${ciclo.map(e => e.u).join('→')}→${ciclo[0].u}. Factor ${f(factor)}, ganancia ${f((factor - 1) * 100)} % por vuelta.`, ciclo, '#10e58a');
  return ciclo;
}

function edmondsKarp(red, ciclo, anotar) {
  let origen = limpio($('monedaInicial').value), destino = limpio($('monedaDestino').value), nodos, aristas;
  if (red.nodos.includes(origen) && red.nodos.includes(destino) && origen !== destino) {
    const valor = { [origen]: 1 }, cola = [origen];
    while (cola.length) { const u = cola.shift(); for (const e of red.aristas) if (e.u === u && !valor[e.v]) { valor[e.v] = valor[u] * e.tasa; cola.push(e.v); } }
    nodos = red.nodos; aristas = red.aristas.filter(e => valor[e.u]).map(e => ({ u: e.u, v: e.v, cap: e.liq / valor[e.u] }));
  } else if (ciclo) {
    let acumulado = 1;
    origen = ciclo[0].u; destino = origen + ' fin';
    aristas = ciclo.map((e, i) => { const a = { u: e.u, v: i === ciclo.length - 1 ? destino : e.v, cap: e.liq / acumulado }; acumulado *= e.tasa; return a; });
    nodos = [...new Set(aristas.flatMap(e => [e.u, e.v]))];
  } else return anotar({ texto: 'No hay ciclo. Escribe una moneda destino para ver el flujo en la red.', nodos: red.nodos, aristas: red.aristas });
  const residual = aristas.flatMap(a => { const ida = { ...a }, vuelta = { u: a.v, v: a.u, cap: 0, retorno: true }; ida.par = vuelta; vuelta.par = ida; return [ida, vuelta]; });
  let total = 0;
  const foto = (texto, marcadas = [], color) => anotar({ texto, marcadas, color, nodos, aristas,
    textos: aristas.map((a, i) => `libre ${f(residual[2 * i].cap)} / ${f(a.cap)}`), etiquetas: { [origen]: 'FUENTE', [destino]: 'SUMIDERO' },
    estado: `Flujo total: ${f(total)} ${origen}\nCapacidades residuales (en ${origen}):\n` + residual.filter(r => r.cap > 1e-9).map(r => `${r.u}→${r.v}: ${f(r.cap)}${r.retorno ? ' (retorno)' : ''}`).join('\n') });
  const visibles = camino => camino.map(r => r.retorno ? aristas.find(a => a.u === r.v && a.v === r.u) : aristas.find(a => a.u === r.u && a.v === r.v));
  foto(`Flujo de ${origen} a ${destino}. Las liquidez se convierten a ${origen}.`);
  while (true) {
    const previo = {}, cola = [origen];
    while (cola.length && !previo[destino]) {
      const u = cola.shift();
      for (const r of residual) if (r.u === u && r.cap > 1e-9 && r.v !== origen && !previo[r.v]) { previo[r.v] = r; cola.push(r.v); }
      foto(`BFS saca ${u} de la cola y revisa sus aristas con capacidad libre; los vecinos no visitados se anotan y encolan. Cola: [${cola.join(', ')}]. BFS garantiza el camino con menos saltos.`, visibles(Object.values(previo)), '#ffb020');
    }
    if (!previo[destino]) break;
    const camino = [];
    for (let n = destino; n !== origen; n = previo[n].u) camino.unshift(previo[n]);
    const delta = Math.min(...camino.map(r => r.cap));
    foto(`Camino aumentante: ${origen}→${camino.map(r => r.v).join('→')}. La arista más estrecha deja pasar ${f(delta)} ${origen}; no se puede enviar más por este camino.`, visibles(camino), '#10e58a');
    for (const r of camino) { r.cap -= delta; r.par.cap += delta; }
    total += delta;
    foto(`Se envían ${f(delta)} ${origen}: se resta de la capacidad libre y se suma a la arista de retorno, que permite deshacer esa decisión si luego conviene.`, visibles(camino), '#10e58a');
  }
  foto(`No quedan caminos aumentantes. Flujo máximo: ${f(total)} ${origen}.`);
}

function monteCarlo(red, ciclo, anotar) {
  if (!ciclo) return anotar({ texto: 'Monte Carlo necesita un ciclo de arbitraje. Elige otro escenario.', ...red });
  const k = Math.min(200000, Math.max(1, +$('simulaciones').value || 1000)), sigma = $('volatilidadPct').value / 100;
  const normal = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  let exitos = 0, suma = 0;
  for (let s = 1; s <= k; s++) {
    let factor = 1;
    for (const e of ciclo) {
      const z = normal(), tasa = e.tasa * Math.max(0, 1 + sigma * z);
      factor *= tasa;
      if (s <= 3) anotar({ ...red, marcadas: [e], color: '#ffb020', texto: `Simulación ${s}, ${e.u}→${e.v}: z=${f(z)}, el número aleatorio z mueve la tasa ${f(e.tasa)} a ${f(tasa)} (${z < 0 ? 'en contra' : 'a favor'}). Se multiplica al factor acumulado.`, textos: red.aristas.map(a => a === e ? `tasa ${f(tasa)}` : ''), estado: `Factor acumulado: ${f(factor)}` });
    }
    exitos += factor > 1; suma += factor - 1;
    if (s <= 3 || s === 10 || s === 100 || s === k) anotar({ ...red, marcadas: ciclo, color: factor > 1 ? '#10e58a' : '#ef4d5a',
      texto: `Tras ${s} simulaciones: esta vuelta ${factor > 1 ? 'ganó' : 'perdió'}.`, estado: `Éxito: ${f(100 * exitos / s)} %\nRendimiento promedio: ${f(100 * suma / s)} %` });
  }
}

function dibujar() {
  const c = cuadros[actual];
  $('explicacion').textContent = c.texto; $('estado').textContent = c.estado || '';
  $('contador').textContent = `Paso ${actual + 1} de ${cuadros.length}`;
  if (!grafo3d) return;
  const { g, THREE, SpriteText } = grafo3d;
  const marcada = l => c.marcadas?.some(m => m && m.u === l.u && m.v === l.v);
  const color = l => marcada(l) ? c.color : '#5a6f99';
  const nueva = c.nodos.join() + '|' + c.aristas.map(e => e.u + e.v).join();
  if (nueva !== firma) {
    firma = nueva;
    g.graphData({
      nodes: c.nodos.map((id, i) => { const t = 2 * Math.PI * i / c.nodos.length; return { id, fx: 90 * Math.cos(t), fy: 70 * Math.sin(t), fz: i % 2 ? 25 : -25 }; }),
      links: c.aristas.map((e, i) => ({ u: e.u, v: e.v, i, source: e.u, target: e.v }))
    }).cameraPosition({ x: 0, y: 0, z: 240 });
  }
  g.width($('lienzo').clientWidth).height($('lienzo').clientHeight)
    .nodeThreeObject(n => {
      const grupo = crearNodo(n.id, c.marcadas?.some(m => m && (m.u === n.id || m.v === n.id)), THREE, SpriteText);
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
  parar(); algoritmo = nombre; cuadros = []; actual = 0;
  $('funcion').textContent = INFO[nombre];
  $('visor').querySelectorAll('[data-algo]').forEach(b => b.classList.toggle('activo', b.dataset.algo === nombre));
  const red = leer(), anotar = c => cuadros.push(c);
  if (!red.aristas.length) anotar({ texto: 'No hay pares cargados.', nodos: [], aristas: [] });
  else if (algoritmo === 'bf') bellmanFord(red, anotar);
  else { const ciclo = bellmanFord(red, () => {}); (algoritmo === 'ek' ? edmondsKarp : monteCarlo)(red, ciclo, anotar); }
  dibujar();
}

$('abrirVisor').onclick = () => { $('visor').showModal();
  try { preparar(); } catch (error) { $('lienzo').textContent = `No se pudo cargar el 3D: ${error.message}`; }
  cargar('bf'); };
$('visor').querySelectorAll('[data-algo]').forEach(b => b.onclick = () => cargar(b.dataset.algo));
$('cerrar').onclick = () => $('visor').close();
$('visor').onclose = parar;
$('previo').onclick = () => { parar(); mover(-1); };
$('siguiente').onclick = () => { parar(); mover(1); };
$('reproducir').onclick = () => {
  if (reloj) return parar();
  $('reproducir').textContent = 'Pausar';
  reloj = setInterval(() => actual < cuadros.length - 1 ? mover(1) : parar(), 1500);
};

