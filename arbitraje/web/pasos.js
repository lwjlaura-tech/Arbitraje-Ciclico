// Visor paso a paso: replica en JS la logica del motor C++ para mostrar su estado interno.
const $ = id => document.getElementById(id);
const limpio = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
const f = x => x === Infinity ? '∞' : +x.toFixed(6);

document.head.insertAdjacentHTML('beforeend', `<style>
#visor{width:min(1000px,96vw);max-height:94vh;background:#111827;color:#dbe4f3;border:1px solid #26334d;border-radius:8px}
#visor::backdrop{background:#000a}#visor svg{width:100%;height:48vh}#visor text{fill:#dbe4f3;font:12px monospace;text-anchor:middle}
#explicacion{min-height:56px;font-size:14px}#estado{font:12px monospace;white-space:pre-wrap}</style>`);
document.body.insertAdjacentHTML('beforeend', `<dialog id="visor" aria-label="Algoritmos paso a paso">
<button data-algo="bf">Bellman-Ford</button> <button data-algo="ek">Edmonds-Karp</button> <button data-algo="mc">Monte Carlo</button> <button id="cerrar">Cerrar</button>
<svg viewBox="0 0 800 440"></svg><p id="explicacion" aria-live="polite"></p>
<button id="previo">Anterior</button> <button id="siguiente">Siguiente</button> <button id="reproducir">Reproducir</button> <span id="contador"></span>
<div id="estado"></div></dialog>`);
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
  const foto = (texto, marcadas = [], color) => anotar({ texto, marcadas, color, nodos, aristas, etiquetas: { ...d },
    estado: nodos.map(n => `${n}: d=${f(d[n])}  predecesor=${previo[n]?.u ?? '-'}`).join('\n') });
  foto('Inicio: todas las distancias en 0 (fuente virtual). Cada arista pesa w = -ln(tasa neta); un ciclo de peso negativo es ganancia.');
  let ultimo = null;
  for (let i = 1; i <= nodos.length; i++) {
    ultimo = null;
    for (const e of aristas) {
      const candidata = d[e.u] + e.w, mejora = candidata < d[e.v] - 1e-10, anterior = d[e.v];
      if (mejora) { d[e.v] = candidata; previo[e.v] = e; ultimo = e.v; }
      foto(`Iteración ${i}: ${e.u}→${e.v}. ¿${f(d[e.u])} + (${f(e.w)}) = ${f(candidata)} < ${f(anterior)}? ${mejora ? 'Sí, se relaja.' : 'No, sin cambios.'}`, [e], mejora ? '#10e58a' : '#ffb020');
    }
    if (!ultimo) { foto(`La iteración ${i} no cambió nada: convergió y no hay arbitraje.`); return null; }
  }
  let n = ultimo;
  foto(`La iteración V=${nodos.length} aún relajó ${n}: existe un ciclo negativo.`);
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
    estado: `Flujo total: ${f(total)} ${origen}\nCapacidades residuales (en ${origen}):\n` + residual.filter(r => r.cap > 1e-9).map(r => `${r.u}→${r.v}: ${f(r.cap)}${r.retorno ? ' (retorno)' : ''}`).join('\n') });
  const visibles = camino => camino.map(r => r.retorno ? aristas.find(a => a.u === r.v && a.v === r.u) : aristas.find(a => a.u === r.u && a.v === r.v));
  foto(`Flujo de ${origen} a ${destino}. Las liquidez se convierten a ${origen}.`);
  while (true) {
    const previo = {}, cola = [origen];
    while (cola.length && !previo[destino]) {
      const u = cola.shift();
      for (const r of residual) if (r.u === u && r.cap > 1e-9 && r.v !== origen && !previo[r.v]) { previo[r.v] = r; cola.push(r.v); }
      foto(`BFS: se explora ${u}. Cola: [${cola.join(', ')}]`, visibles(Object.values(previo)), '#ffb020');
    }
    if (!previo[destino]) break;
    const camino = [];
    for (let n = destino; n !== origen; n = previo[n].u) camino.unshift(previo[n]);
    const delta = Math.min(...camino.map(r => r.cap));
    foto(`Camino aumentante: ${origen}→${camino.map(r => r.v).join('→')}. Cuello de botella: ${f(delta)}.`, visibles(camino), '#10e58a');
    for (const r of camino) { r.cap -= delta; r.par.cap += delta; }
    total += delta;
    foto(`Se envían ${f(delta)} y se actualiza el grafo residual.`, visibles(camino), '#10e58a');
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
      if (s <= 3) anotar({ ...red, marcadas: [e], color: '#ffb020', texto: `Simulación ${s}, ${e.u}→${e.v}: z=${f(z)}, tasa ${f(e.tasa)} pasa a ${f(tasa)}.`, estado: `Factor acumulado: ${f(factor)}` });
    }
    exitos += factor > 1; suma += factor - 1;
    if (s <= 3 || s === 10 || s === 100 || s === k) anotar({ ...red, marcadas: ciclo, color: factor > 1 ? '#10e58a' : '#ef4d5a',
      texto: `Tras ${s} simulaciones: esta vuelta ${factor > 1 ? 'ganó' : 'perdió'}.`, estado: `Éxito: ${f(100 * exitos / s)} %\nRendimiento promedio: ${f(100 * suma / s)} %` });
  }
}

function dibujar() {
  const c = cuadros[actual], pos = {};
  c.nodos.forEach((n, i) => { const t = 2 * Math.PI * i / c.nodos.length; pos[n] = [400 + 280 * Math.cos(t), 220 + 170 * Math.sin(t)]; });
  const lineas = c.aristas.map(e => {
    const [x1, y1] = pos[e.u], [x2, y2] = pos[e.v], largo = Math.hypot(x2 - x1, y2 - y1);
    const mx = (x1 + x2) / 2 - (y2 - y1) / largo * 30, my = (y1 + y2) / 2 + (x2 - x1) / largo * 30;
    const activa = c.marcadas?.some(m => m && m.u === e.u && m.v === e.v), tono = activa ? c.color : '#46587d';
    const px = .04 * x1 + .32 * mx + .64 * x2, py = .04 * y1 + .32 * my + .64 * y2;
    return `<path d="M${x1} ${y1}Q${mx} ${my} ${x2} ${y2}" fill="none" stroke="${tono}" stroke-width="${activa ? 4 : 1.5}"/><circle cx="${px}" cy="${py}" r="${activa ? 7 : 4}" fill="${tono}"/>`;
  }).join('');
  const circulos = c.nodos.map(n => `<circle cx="${pos[n][0]}" cy="${pos[n][1]}" r="25" fill="#1b2540" stroke="#8aa0c8"/><text x="${pos[n][0]}" y="${pos[n][1] + 4}">${n}</text>${c.etiquetas ? `<text x="${pos[n][0]}" y="${pos[n][1] + 40}">${f(c.etiquetas[n])}</text>` : ''}`).join('');
  $('visor').querySelector('svg').innerHTML = lineas + circulos;
  $('explicacion').textContent = c.texto; $('estado').textContent = c.estado || '';
  $('contador').textContent = `Paso ${actual + 1} de ${cuadros.length}`;
}

const parar = () => { clearInterval(reloj); reloj = null; $('reproducir').textContent = 'Reproducir'; };
const mover = paso => { actual = Math.max(0, Math.min(cuadros.length - 1, actual + paso)); dibujar(); };
function cargar(nombre) {
  parar(); algoritmo = nombre; cuadros = []; actual = 0;
  const red = leer(), anotar = c => cuadros.push(c);
  if (!red.aristas.length) anotar({ texto: 'No hay pares cargados.', nodos: [], aristas: [] });
  else if (algoritmo === 'bf') bellmanFord(red, anotar);
  else { const ciclo = bellmanFord(red, () => {}); (algoritmo === 'ek' ? edmondsKarp : monteCarlo)(red, ciclo, anotar); }
  dibujar();
}

$('abrirVisor').onclick = () => { $('visor').showModal(); cargar('bf'); };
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
