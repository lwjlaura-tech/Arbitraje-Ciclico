import json, subprocess, sys, urllib.request
from datetime import datetime
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

BASE = Path(__file__).parent
MOTOR = BASE / ("motor_arbitraje.exe" if sys.platform == "win32" else "motor_arbitraje")
app = FastAPI()

@app.get("/health")
def health():
    return {"status": "ok"}

def ejecutar_motor(datos: dict) -> dict:
    try:
        proceso = subprocess.run([str(MOTOR)], input=json.dumps(datos), capture_output=True, text=True, timeout=60)
        salida = json.loads(proceso.stdout)
    except Exception as error:
        raise HTTPException(500, f"No se pudo ejecutar el motor: {error}")
    if "error" in salida:
        raise HTTPException(400, salida["error"])
    return salida

@app.post("/api/analizar")
def analizar(datos: dict):
    return ejecutar_motor({**datos, "accion": "analizar"})

@app.get("/api/benchmark")
def benchmark():
    return ejecutar_motor({"accion": "benchmark"})

@app.get("/api/escenarios")
def escenarios():
    return json.loads((BASE / "escenarios.json").read_text(encoding="utf-8"))

CAPTURAS = BASE / "capturas.json"

def pedir_json(url):
    peticion = urllib.request.Request(url, headers={"User-Agent": "arbitraje-demo"})
    with urllib.request.urlopen(peticion, timeout=8) as respuesta:
        return json.load(respuesta)

def tasas_en_vivo():
    pares, comision = [], 0.001
    # Fiat y USDT: tasa referencial de Coinbase. La liquidez (100000 USD) es un supuesto.
    r = pedir_json("https://api.coinbase.com/v2/exchange-rates?currency=USD")["data"]["rates"]
    for a, b in [("USD","EUR"),("EUR","PEN"),("PEN","USD"),("EUR","GBP"),("GBP","USD"),("USD","USDT"),("USDT","USD")]:
        pares.append([a, b, float(r[b]) / float(r[a]), comision, round(100000 * float(r[a]))])
    # Cripto: mejor compra/venta de Binance, con la cantidad disponible en ese precio
    for base, cotizada in [("BTC","USDT"),("ETH","USDT"),("ETH","BTC")]:
        t = pedir_json(f"https://data-api.binance.vision/api/v3/ticker/bookTicker?symbol={base}{cotizada}")
        compra, venta = float(t["bidPrice"]), float(t["askPrice"])
        pares.append([base, cotizada, compra, comision, float(t["bidQty"])])
        pares.append([cotizada, base, 1 / venta, comision, float(t["askQty"]) * venta])
    return pares

def leer_capturas():
    try:
        return json.loads(CAPTURAS.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []

@app.post("/api/envivo")
def en_vivo(datos: dict):
    try:
        pares = tasas_en_vivo()
    except Exception as error:
        raise HTTPException(502, f"No se pudieron obtener las tasas: {error}")
    salida = ejecutar_motor({**datos, "aristas": pares, "accion": "analizar"})
    hora, capturado = datetime.now().strftime("%d/%m %H:%M:%S"), False
    if salida["hayArbitraje"]:
        capturas = leer_capturas()
        ciclo = [p["origen"] for p in salida["pasos"]]
        if not capturas or capturas[-1]["ciclo"] != ciclo:
            tipo = "neta" if datos.get("incluirComisiones", True) else "BRUTA"
            capturas.append({"nombre": f"Captura {hora} ({tipo} {salida['gananciaPct']:.3f} %)", "ciclo": ciclo, "aristas": pares})
            CAPTURAS.write_text(json.dumps(capturas[-20:], ensure_ascii=False), encoding="utf-8")
            capturado = True
    return {"hora": hora, "aristas": pares, "capturado": capturado, "hayArbitraje": salida["hayArbitraje"]}

@app.get("/api/capturas")
def capturas():
    return leer_capturas()

app.mount("/", StaticFiles(directory=BASE / "web", html=True))