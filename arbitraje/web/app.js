let ForceGraph3D, SpriteText, errorGrafo;
try {
  ForceGraph3D = (await import('https://esm.sh/3d-force-graph@1.73.4?deps=three@0.179.0')).default;
  SpriteText = (await import('https://esm.sh/three-spritetext@1.8.2?deps=three@0.179.0')).default;
} catch (error) { errorGrafo = error; console.error(error); }

const $ = id => document.getElementById(id);
const num = x => x.toLocaleString('es-PE', { maximumFractionDigits: 4 });
const limpio = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
let escenarios = [], pares = [], enCiclo = new Set(), botella = -1, nodos = new Map();

const contenedor = $('grafo');
const color = e => e.indice === botella ? '#ffb020' : enCiclo.has(e.indice) ? '#10e58a' : '#46587d';
let grafo;
try {
  if (errorGrafo) throw errorGrafo;
grafo = ForceGraph3D()(contenedor)
  .backgroundColor('#0B0F19')
  .nodeThreeObject(n => {
    const t = new SpriteText(n.id, 7, n.activo ? '#10e58a' : '#dbe4f3');
    t.backgroundColor = '#141c2d'; t.padding = 2; return t;
  })
  .linkColor(color).linkOpacity(0.8)
  .linkWidth(e => enCiclo.has(e.indice) ? 1.5 : 0.4)
  .linkCurvature(0.15).linkDirectionalArrowLength(4).linkDirectionalArrowRelPos(0.9)
  .linkDirectionalParticles(e => enCiclo.has(e.indice) ? 6 : 1)
  .linkDirectionalParticleWidth(e => enCiclo.has(e.indice) ? 2.5 : 0.8)
  .linkDirectionalParticleColor(color)
  .linkLabel(e => `${e.origen} → ${e.destino}<br>Tasa neta: ${e.tasaNeta.toPrecision(6)}<br>Liquidez: ${num(e.liquidez)} ${e.origen}`);
const ajustar = () => grafo.width(contenedor.clientWidth).height(contenedor.clientHeight);
addEventListener('resize', ajustar); ajustar();
} catch (error) {
  grafo = null;
  contenedor.innerHTML = '<p style="margin:45vh auto;width:320px;text-align:center"></p>';
  contenedor.firstChild.textContent = `No se pudo cargar el grafo 3D: ${error.message}`;
}

function pintarPares() {
  $('pares').innerHTML = pares.map((p, i) => `<tr>${p.map((v, j) =>
    `<td><input aria-label="campo ${j}" data-i="${i}" data-j="${j}" value="${j === 3 ? +(v * 100).toFixed(4) : v}"></td>`).join('')}
    <td><button data-borrar="${i}" aria-label="Eliminar par">×</button></td></tr>`).join('');
}
$('pares').onchange = ev => {
  const { i, j } = ev.target.dataset, v = ev.target.value;
  pares[i][j] = j < 2 ? limpio(v) : j == 3 ? Number(v) / 100 : Number(v);
  analizar();
};
$('pares').onclick = ev => {
  const i = ev.target.dataset.borrar;
  if (i !== undefined) { pares.splice(i, 1); pintarPares(); analizar(); }
};
$('agregar').onclick = () => { pares.push(['USD', 'NUEVA', 1, 0.001, 10000]); pintarPares(); analizar(); };
$('escenario').onchange = () => { pares = structuredClone(escenarios[$('escenario').value].aristas); pintarPares(); analizar(); };

async function pedir(url, opciones) {
  const r = await fetch(url, opciones), d = await r.json();
  if (!r.ok) throw new Error(d.detail);
  return d;
}

async function analizar() {
  const cuerpo = { aristas: pares, incluirComisiones: $('incluirComisiones').checked };
  for (const c of ['monedaInicial', 'monedaDestino']) cuerpo[c] = limpio($(c).value);
  for (const c of ['capitalInicial', 'simulaciones', 'volatilidadPct']) cuerpo[c] = Number($(c).value);
  try {
    const d = await pedir('/api/analizar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    dibujar(d); informar(d);
  } catch (error) { $('resultado').textContent = `Error: ${error.message}. Revisa los datos del grafo.`; }
}

function dibujar(d) {
  if (!grafo) return;
  const pasos = d.pasos || [];
  enCiclo = new Set(pasos.map(p => p.indice));
  botella = d.pasos ? d.cuelloBotella : -1;
  const activos = new Set(pasos.map(p => p.origen));
  const lista = [...new Set(d.aristas.flatMap(a => [a.origen, a.destino]))].map(id => {
    const n = nodos.get(id) || { id }; n.activo = activos.has(id); nodos.set(id, n); return n;
  });
  grafo.graphData({ nodes: lista, links: d.aristas.map((a, indice) => ({ ...a, indice, source: a.origen, target: a.destino })) });
  grafo.nodeThreeObject(grafo.nodeThreeObject());
}

function informar(d) {
  const tiempos = Object.entries(d.tiempos).map(([k, v]) => `${k}: ${v.toFixed(4)}`).join('<br>');
  if (!d.pasos) { $('resultado').innerHTML = `<h1>Sin arbitraje</h1><p>No hay ciclo de peso negativo ni ruta solicitada.</p><p>${tiempos}</p>`; return; }
  let html = `<h1 class="${d.hayArbitraje ? 'verde' : ''}">${d.hayArbitraje ? 'Arbitraje detectado' : 'Ruta óptima'}</h1>
    <p>${d.pasos.map(p => p.origen).join(' → ')} → ${d.pasos.at(-1).destino}</p>
    <p>Factor: ${d.factor.toPrecision(7)}${d.hayArbitraje ? ` (${d.gananciaPct.toFixed(4)} % por vuelta)` : ''}<br>
    Capital máximo: ${num(d.capitalMaximo)} ${d.monedaBase}<br>Capital ejecutado: ${num(d.capitalEjecutado)} ${d.monedaBase}
    ${d.flujoRed !== undefined ? `<br>Flujo máximo de la red: ${num(d.flujoRed)}` : ''}</p>
    <p class="ambar">${d.limitaCapital ? 'La liquidez limita tu capital. ' : ''}Enlace más estrecho: ${d.aristas[d.cuelloBotella].origen} → ${d.aristas[d.cuelloBotella].destino}</p>
    <table><tr><th>Salto</th><th>Entra</th><th>Sale</th></tr>${d.pasos.map(p => `<tr><td>${p.origen}→${p.destino}</td><td>${num(p.entra)}</td><td>${num(p.sale)}</td></tr>`).join('')}</table>`;
  const m = d.monteCarlo;
  if (m) {
    const max = Math.max(...m.distribucion.frecuencias);
    html += `<p>Éxito: ${m.probabilidadExitoPct.toFixed(1)} %<br>Ganancia promedio: ${num(m.gananciaPromedio)}<br>Percentil 5: ${num(m.peorEscenarioPercentil5)}<br>Mejor: ${num(m.mejorEscenario)}</p>
      <div class="barras">${m.distribucion.frecuencias.map((f, i) => `<i class="${m.distribucion.centros[i] < 0 ? 'neg' : ''}" style="height:${100 * f / max}%" title="${num(m.distribucion.centros[i])}: ${f}"></i>`).join('')}</div>`;
  }
  $('resultado').innerHTML = html + `<p>${tiempos}</p>`;
}

$('analizar').onclick = analizar;
$('incluirComisiones').onchange = analizar;
$('benchmark').onclick = async () => {
  $('tabla').textContent = 'Midiendo…';
  try {
    const { resultados } = await pedir('/api/benchmark');
    $('tabla').innerHTML = `<h1>Benchmark</h1><table><tr><th>V / E</th><th>Bellman-Ford</th><th>Edmonds-Karp</th><th>Monte Carlo</th></tr>${resultados.map(r =>
      `<tr><td>${r.V} / ${r.E}</td>${['bf', 'ek', 'mc'].map(a => `<td>${r[a + 'Ms'].toFixed(3)} ms<br>${num(r[a + 'Ops'])} ops</td>`).join('')}</tr>`).join('')}</table>`;
    $('tabla').scrollIntoView();
  } catch (error) { $('tabla').textContent = error.message; }
};

try {
  escenarios = await pedir('/api/escenarios');
  $('escenario').innerHTML = escenarios.map((e, i) => `<option value="${i}">${e.nombre}</option>`).join('');
  $('escenario').value = 1; $('escenario').onchange();
} catch (error) { $('resultado').textContent = `No se cargaron los escenarios: ${error.message}`; }
