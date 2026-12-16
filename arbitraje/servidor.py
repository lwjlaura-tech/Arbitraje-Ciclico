import json, subprocess, sys
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

BASE = Path(__file__).parent
MOTOR = BASE / ("motor_arbitraje.exe" if sys.platform == "win32" else "motor_arbitraje")
app = FastAPI()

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

app.mount("/", StaticFiles(directory=BASE / "web", html=True))
