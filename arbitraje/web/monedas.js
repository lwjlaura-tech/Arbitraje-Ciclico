export const catalogo = {
  USD: ['Dólar EE.UU.', 1, './icons/us.png', '#2f6f5e'],
  EUR: ['Euro', 1.16, './icons/eu.png', '#2b5ea7'],
  GBP: ['Libra esterlina', 1.33, './icons/gb.png', '#7a3f5c'],
  PEN: ['Sol peruano', 0.285, './icons/pe.png', '#a24a43'],
  USDT: ['Tether', 1, './icons/usdt.png', '#26a17b'],
  BTC: ['Bitcoin', 104000, './icons/btc.png', '#f7931a'],
  ETH: ['Ethereum', 2460, './icons/eth.png', '#627eea']
};

const texturas = new Map();
export const icono = id => catalogo[id]?.[2] || `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='128' height='128'><circle cx='64' cy='64' r='60' fill='#46587d'/><text x='64' y='72' font-size='30' text-anchor='middle' fill='white' font-family='Arial'>${id}</text></svg>`)}`;

function texturaMoneda(id, THREE) {
  if (texturas.has(id)) return texturas.get(id);
  const lienzo = document.createElement('canvas');
  lienzo.width = 128; lienzo.height = 128;
  const c = lienzo.getContext('2d');
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  const color = catalogo[id]?.[3] || '#46587d';
  const dibujar = (img) => {
    c.clearRect(0, 0, 128, 128);
    c.save();
    c.beginPath(); c.arc(64, 64, 60, 0, Math.PI * 2); c.clip();
    if (img) {
      c.drawImage(img, 0, 0, 128, 128);
    } else {
      c.fillStyle = color; c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 34px Arial';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(id).slice(0, 5), 64, 66);
    }
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 5;
    c.beginPath(); c.arc(64, 64, 60, 0, Math.PI * 2); c.stroke();
    textura.needsUpdate = true;
  };
  dibujar(null);
  const src = catalogo[id]?.[2];
  if (src) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => dibujar(img);
    img.src = src;
  }
  texturas.set(id, textura);
  return textura;
}

export function crearNodo(id, activo, THREE, SpriteText) {
  const grupo = new THREE.Group();
  const logo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaMoneda(id, THREE), transparent: true }));
  logo.scale.set(22, 22, 1);
  grupo.add(logo);
  const nombre = new SpriteText(id, 4, activo ? '#7dffbf' : '#c9d7f0');
  nombre.position.y = -15;
  grupo.add(nombre);
  return grupo;
}
