import { catalogo, crearNodo } from './monedas.js?v=12';

let errorGrafo;
const THREE = window.THREE;
const ForceGraph3D = window.ForceGraph3D;
const SpriteText = window.SpriteText;
if (!THREE || !ForceGraph3D || !SpriteText) errorGrafo = new Error('No se cargaron las librerías 3D (revisa conexión/CDN).');

const $ = id => document.getElementById(id);
const num = x => Number(x).toLocaleString('es-PE', { maximumFractionDigits: 4 });
const limpio = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
let escenarios = [], pares = [], enCiclo = new Set(), botella = -1, nodos = new Map(), editando = false;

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
$('nuevoDe').innerHTML = opciones;
$('nuevoA').innerHTML = opciones;
$('nuevoA').value = 'GBP';

const clave = () => `pares2:${$('escenario').value}`;
function guardados() { try { return JSON.parse(localStorage.getItem(clave())); } catch { return null; } }

function nombreEscenario() {
  const i = $('escenario').value;
  if (i === 'vivo') return 'Mercado en vivo';
  return escenarios[i]?.nombre || '';
}

function tipoEscenario() {
  const nombre = nombreEscenario().toLowerCase();
  if (nombre.includes('mercado en vivo')) return 'vivo';
  if (nombre.includes('captura')) return 'captura';
  if (nombre.includes('mercado eficiente')) return 'eficiente';
  if (nombre.includes('cuello de botella')) return 'cuello';
  if (nombre.includes('cripto')) return 'cripto';
  return 'completo';
}

function configurarCampos() {
  const tipo = tipoEscenario();
  const mostrarMonedas = tipo === 'cuello' || tipo === 'vivo' || tipo === 'eficiente';
  const mostrarDestino = tipo === 'cuello' || tipo === 'eficiente';
  const bloqueMonedas = $('paramsMonedas');
  bloqueMonedas.hidden = !mostrarMonedas;
  document.querySelector('[data-campo="monedaInicial"]').hidden = !mostrarMonedas;
  document.querySelector('[data-campo="monedaDestino"]').hidden = !mostrarDestino;
  if (!mostrarDestino) $('monedaDestino').value = '';
  $('editarPares').disabled = tipo === 'vivo';
  if (tipo === 'vivo' && editando) { editando = false; pintarPares(); }
}

function valorCelda(j, v) {
  if (j === 2) return Number(v).toLocaleString('es-PE', { maximumSignificantDigits: 8 });
  if (j === 3) return `${(v * 100).toLocaleString('es-PE', { maximumFractionDigits: 4 })}%`;
  if (j === 4) return num(v);
  return String(v);
}

function pintarPares() {
  $('pares').innerHTML = pares.map((p, i) => `<tr>${p.map((v, j) => {
    if (!editando) return `<td class="${j > 1 ? 'num' : 'moneda'}">${valorCelda(j, v)}</td>`;
    const valor = j === 3 ? +(v * 100).toFixed(4) : v;
    const attrs = j < 2 ? 'maxlength="8"' : 'type="number" step="any"';
    return `<td class="celda-edit"><input aria-label="campo ${j}" data-i="${i}" data-j="${j}" value="${valor}" ${attrs}></td>`;
  }).join('')}${editando ? `<td class="accion"><button class="btn-borrar" data-borrar="${i}" aria-label="Eliminar par" title="Eliminar">×</button></td>` : '<td class="accion"></td>'}</tr>`).join('');
  $('editorPares').hidden = !editando;
  $('editarPares').innerHTML = editando ? '&#10003;' : '&#9998;';
  $('editarPares').title = editando ? 'Listo' : 'Editar pares';
  $('editarPares').setAttribute('aria-label', editando ? 'Listo' : 'Editar pares');
  $('editarPares').classList.toggle('activo-suave', editando);
}

$('editarPares').onclick = () => { if ($('editarPares').disabled) return; editando = !editando; pintarPares(); };

$('pares').onchange = ev => {
  const { i, j } = ev.target.dataset;
  if (i === undefined) return;
  const v = ev.target.value;
  pares[i][j] = j < 2 ? limpio(v) : j == 3 ? Number(v) / 100 : Number(v);
  analizar();
};
$('pares').onclick = ev => {
  const boton = ev.target.closest('[data-borrar]');
  if (!boton) return;
  pares.splice(Number(boton.dataset.borrar), 1); pintarPares(); analizar();
};
$('agregar').onclick = () => {
  const de = $('nuevoDe').value, a = $('nuevoA').value;
  if (de === a || pares.some(p => p[0] === de && p[1] === a)) { $('resultado').textContent = 'Elige dos monedas distintas y un par que aún no exista.'; return; }
  const tasa = +(catalogo[de][1] / catalogo[a][1]).toPrecision(8);
  pares.push([de, a, tasa, 0.001, Math.round(100000 / catalogo[de][1])]); pintarPares(); analizar();
};

$('escenario').onchange = () => {
  configurarCampos();
  if ($('escenario').value === 'vivo') return;
  pares = guardados() || structuredClone(escenarios[$('escenario').value].aristas);
  pintarPares(); analizar();
};

async function pedir(url, opciones) {
  const r = await fetch(url, opciones), d = await r.json();
  if (!r.ok) throw new Error(d.detail || 'Error en la solicitud.');
  return d;
}

async function analizar() {
  try { localStorage.setItem(clave(), JSON.stringify(pares)); } catch {}
  const tipo = tipoEscenario();
  const cuerpo = { aristas: pares, incluirComisiones: $('incluirComisiones').checked };
  if (['cuello', 'vivo', 'eficiente'].includes(tipo)) cuerpo.monedaInicial = limpio($('monedaInicial').value);
  if (['cuello', 'eficiente'].includes(tipo)) cuerpo.monedaDestino = limpio($('monedaDestino').value);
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
  const tiempos = Object.entries(d.tiempos).map(([k, v]) => `${k}: ${v.toFixed(4)} ms`).join('<br>');
  if (!d.pasos) { $('resultado').innerHTML = `<p class="eyebrow">Resultado</p><h2>Sin arbitraje</h2><p class="muted">No hay ciclo de peso negativo ni ruta solicitada.</p><div class="meta">${tiempos}</div>`; return; }
  const metricas = [
    ['Factor', d.factor.toPrecision(7)],
    ['Capital máximo', `${num(d.capitalMaximo)} ${d.monedaBase}`],
    ['Capital ejecutado', `${num(d.capitalEjecutado)} ${d.monedaBase}`]
  ];
  if (d.flujoRed !== undefined) metricas.push(['Flujo máximo de red', `${num(d.flujoRed)}`]);
  let html = `<p class="eyebrow">Resultado</p><h2 class="${d.hayArbitraje ? 'verde' : ''}">${d.hayArbitraje ? 'Arbitraje detectado' : 'Ruta óptima'}</h2>
    <p class="ruta">${d.pasos.map(p => p.origen).join(' → ')} → ${d.pasos.at(-1).destino}</p>
    <div class="metricas">
      ${metricas.map(([k, v]) => `<div class="metrica"><span>${k}</span><strong>${v}</strong></div>`).join('')}
    </div>
    ${d.hayArbitraje ? `<p class="verde nota-res">Ganancia estimada: ${d.gananciaPct.toFixed(4)} % por vuelta.</p>` : ''}
    <p class="aviso-linea"><span class="ambar">Enlace más estrecho:</span> ${d.aristas[d.cuelloBotella].origen} → ${d.aristas[d.cuelloBotella].destino}${d.limitaCapital ? ' · <span class="ambar">la liquidez limita tu capital</span>' : ''}</p>
    <table class="tabla-res"><tr><th>Salto</th><th>Entra</th><th>Sale</th></tr>${d.pasos.map(p => `<tr><td>${p.origen}→${p.destino}</td><td>${num(p.entra)}</td><td>${num(p.sale)}</td></tr>`).join('')}</table>`;
  const m = d.monteCarlo;
  if (m) {
    const max = Math.max(...m.distribucion.frecuencias, 1);
    html += `<div class="bloque-res"><p class="subtitulo">Monte Carlo</p>
      <p class="muted">Éxito: ${m.probabilidadExitoPct.toFixed(1)} % · Ganancia promedio: ${num(m.gananciaPromedio)} · Percentil 5: ${num(m.peorEscenarioPercentil5)} · Mejor: ${num(m.mejorEscenario)}</p>
      <div class="barras">${m.distribucion.frecuencias.map((f, i) => `<i class="${m.distribucion.centros[i] < 0 ? 'neg' : ''}" style="height:${100 * f / max}%" title="${num(m.distribucion.centros[i])}: ${f}"></i>`).join('')}</div></div>`;
  }
  $('resultado').innerHTML = html + `<div class="meta">${tiempos}</div>`;
}

window.__arbitraje = {
  obtenerDatos: () => ({
    pares: structuredClone(pares),
    comisiones: $('incluirComisiones').checked,
    monedaInicial: limpio($('monedaInicial').value),
    monedaDestino: limpio($('monedaDestino').value),
    simulaciones: Number($('simulaciones').value),
    volatilidadPct: Number($('volatilidadPct').value),
    tipo: tipoEscenario()
  })
};

$('analizar').onclick = analizar;
$('restaurar').onclick = () => { try { localStorage.removeItem(clave()); } catch {} if ($('escenario').value !== 'vivo') { pares = structuredClone(escenarios[$('escenario').value].aristas); pintarPares(); analizar(); } };
$('incluirComisiones').onchange = analizar;
$('benchmark').onclick = async () => {
  $('tabla').textContent = 'Midiendo…';
  try {
    const { resultados } = await pedir('/api/benchmark');
    $('tabla').innerHTML = `<p class="eyebrow">Rendimiento</p><h2>Benchmark</h2><table class="tabla-res"><tr><th>V / E</th><th>Bellman-Ford</th><th>Edmonds-Karp</th><th>Monte Carlo</th></tr>${resultados.map(r =>
      `<tr><td>${r.V} / ${r.E}</td>${['bf', 'ek', 'mc'].map(a => `<td>${r[a + 'Ms'].toFixed(3)} ms<br><span class="muted">${num(r[a + 'Ops'])} ops</span></td>`).join('')}</tr>`).join('')}</table>`;
    $('tabla').scrollIntoView();
  } catch (error) { $('tabla').textContent = error.message; }
};

try {
  escenarios = await pedir('/api/escenarios');
  $('escenario').innerHTML = escenarios.map((e, i) => `<option value="${i}">${e.nombre}</option>`).join('');
  $('escenario').value = 0;
  pares = guardados() || structuredClone(escenarios[0].aristas);
  configurarCampos();
  pintarPares();
  await analizar();
} catch (error) { $('resultado').textContent = `No se cargaron los escenarios: ${error.message}`; }

// --- Mercado en vivo y capturas ---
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
function detener() { vigilando = false; clearTimeout(espera); const b = $('vigilar'); if (b) b.textContent = 'Vigilar mercado'; }
async function consultar() {
  const cuerpo = { incluirComisiones: $('incluirComisiones').checked, monedaInicial: limpio($('monedaInicial').value) };
  for (const c of ['capitalInicial', 'simulaciones', 'volatilidadPct']) cuerpo[c] = Number($(c).value);
  try {
    const d = await pedir('/api/envivo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    if (!vigilando) return;
    opcion('vivo', 'Mercado en vivo'); $('escenario').value = 'vivo';
    configurarCampos();
    pares = d.aristas; pintarPares(); await analizar(); await cargarCapturas();
    $('vivo').textContent = `${d.hora}: ${d.capturado ? 'arbitraje capturado' : d.hayArbitraje ? 'arbitraje ya guardado' : 'sin arbitraje'}`;
  } catch (error) { $('vivo').textContent = error.message; }
  if (vigilando) espera = setTimeout(consultar, 10000);
}
$('vigilar').onclick = () => {
  if (vigilando) return detener();
  vigilando = true; $('vigilar').textContent = 'Detener vigilancia'; $('vivo').textContent = 'Consultando…'; consultar();
};
$('escenario').addEventListener('change', () => { if ($('escenario').value !== 'vivo') detener(); });
cargarCapturas().catch(error => { $('vivo').textContent = error.message; });
