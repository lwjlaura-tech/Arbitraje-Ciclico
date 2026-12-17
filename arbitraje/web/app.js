import { catalogo, icono, crearNodo } from './monedas.js?v=9';

let errorGrafo;
const THREE = window.THREE;
const ForceGraph3D = window.ForceGraph3D;
const SpriteText = window.SpriteText;
if (!THREE || !ForceGraph3D || !SpriteText) errorGrafo = new Error('No se cargaron las librerías 3D (revisa conexión/CDN).');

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
  .backgroundColor('rgba(0,0,0,0)')
  .nodeThreeObject(n => crearNodo(n.id, n.activo, THREE, SpriteText))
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
  console.error(error);
}

const opciones = Object.entries(catalogo).map(([id, c]) => `<option value="${id}">${id} · ${c[0]}</option>`).join('');
$('agregar').insertAdjacentHTML('beforebegin', `<div class="nuevo"><label>De <select id="nuevoDe">${opciones}</select></label><label>A <select id="nuevoA">${opciones}</select></label></div>`);
$('nuevoA').value = 'GBP';
$('benchmark').insertAdjacentHTML('afterend', ' <button id="restaurar">Restaurar escenario</button>');
const clave = () => `pares2:${$('escenario').value}`;
function guardados() { try { return JSON.parse(localStorage.getItem(clave())); } catch { return null; } }

function pintarPares() {
  $('pares').innerHTML = pares.map((p, i) => `<tr>${p.map((v, j) =>
    `<td>${j < 2 ? `<img src="${icono(v)}" alt="">` : ''}<input aria-label="campo ${j}" data-i="${i}" data-j="${j}" value="${j === 3 ? +(v * 100).toFixed(4) : v}"></td>`).join('')}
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
$('agregar').onclick = () => {
  const de = $('nuevoDe').value, a = $('nuevoA').value;
  if (de === a || pares.some(p => p[0] === de && p[1] === a)) { $('resultado').textContent = 'Elige dos monedas distintas y un par que aún no exista.'; return; }
  const tasa = +(catalogo[de][1] / catalogo[a][1]).toPrecision(8);
  pares.push([de, a, tasa, 0.001, Math.round(100000 / catalogo[de][1])]); pintarPares(); analizar();
};
$('escenario').onchange = () => { pares = guardados() || structuredClone(escenarios[$('escenario').value].aristas); pintarPares(); analizar(); };

async function pedir(url, opciones) {
  const r = await fetch(url, opciones), d = await r.json();
  if (!r.ok) throw new Error(d.detail);
  return d;
}

async function analizar() {
  try { localStorage.setItem(clave(), JSON.stringify(pares)); } catch {}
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
$('restaurar').onclick = () => { try { localStorage.removeItem(clave()); } catch {} $('escenario').onchange(); };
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

// --- Mercado en vivo y capturas ---
$('escenario').closest('label').insertAdjacentHTML('afterend', `<button id="vigilar">Vigilar mercado</button> <p id="vivo" aria-live="polite"></p>`);
function opcion(valor, texto) {
  let o = [...$('escenario').options].find(x => x.value === String(valor));
  if (!o) { o = new Option(texto, valor); $('escenario').add(o); }
  return o;
}
async function cargarCapturas() {
  for (const c of await pedir('/api/capturas')) {
    if (escenarios.some(e => e.nombre === c.nombre)) continue;
    escenarios.push(c); opcion(escenarios.length - 1, c.nombre);
  }
}
let vigilando = false, espera;
function detener() { vigilando = false; clearTimeout(espera); $('vigilar').textContent = 'Vigilar mercado'; }
async function consultar() {
  const cuerpo = { incluirComisiones: $('incluirComisiones').checked, monedaInicial: limpio($('monedaInicial').value) };
  for (const c of ['capitalInicial', 'simulaciones', 'volatilidadPct']) cuerpo[c] = Number($(c).value);
  try {
    const d = await pedir('/api/envivo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    if (!vigilando) return;
    opcion('vivo', 'Mercado en vivo'); $('escenario').value = 'vivo';
    pares = d.aristas; pintarPares(); await analizar(); await cargarCapturas();
    $('vivo').textContent = `${d.hora}: ${d.capturado ? 'arbitraje capturado' : d.hayArbitraje ? 'arbitraje ya guardado' : 'sin arbitraje'}`;
  } catch (error) { $('vivo').textContent = error.message; }
  if (vigilando) espera = setTimeout(consultar, 10000);
}
$('vigilar').onclick = () => {
  if (vigilando) return detener();
  vigilando = true; $('vigilar').textContent = 'Detener vigilancia'; $('vivo').textContent = 'Consultando…'; consultar();
};
$('escenario').addEventListener('change', detener);
cargarCapturas().catch(error => { $('vivo').textContent = error.message; });

