// Motor de arbitraje: lee JSON (ruta o stdin) y escribe JSON por stdout.
#include <algorithm>
#include <chrono>
#include <cmath>
#include <fstream>
#include <iostream>
#include <map>
#include <queue>
#include <random>
#include <string>
#include <vector>
#include "json.hpp"
using Json = nlohmann::json;
using namespace std;

struct AristaCambio {
    int origen, destino;
    double tasaBruta, comisionPorcentual, tasaNeta, pesoLogaritmico, liquidezMaxima;
};
struct ResultadoArbitraje {
    bool hayArbitraje = false;
    vector<int> ciclo, ruta;  // indices de aristas
    long long operaciones = 0;
};
struct ResultadoFlujo {
    double capitalMaximo = 0;
    long long operaciones = 0;
};
struct ResultadoMonteCarlo {
    double probabilidadExitoPct = 0, gananciaPromedio = 0, percentil5 = 0, mejorEscenario = 0;
    vector<double> extremos;
    vector<int> frecuencias;
    long long operaciones = 0;
};

class GrafoFinanciero {
public:
    vector<string> nombres;
    map<string, int> indices;
    vector<AristaCambio> aristas;
    vector<vector<int>> listaAdyacencia;

    int agregarNodo(const string& nombre) {
        auto encontrado = indices.find(nombre);
        if (encontrado != indices.end()) return encontrado->second;
        indices[nombre] = nombres.size();
        nombres.push_back(nombre);
        listaAdyacencia.emplace_back();
        return nombres.size() - 1;
    }
    void agregarArista(int origen, int destino, double tasaBruta, double comision, double liquidez) {
        if (origen == destino || !(tasaBruta > 0) || comision < 0 || comision >= 1 || liquidez < 0)
            throw runtime_error("Arista con tasa, comision o liquidez invalida");
        double tasaNeta = tasaBruta * (1 - comision);
        listaAdyacencia[origen].push_back(aristas.size());
        aristas.push_back({origen, destino, tasaBruta, comision, tasaNeta, -log(tasaNeta), liquidez});
    }
};

class MotorAlgoritmos {
public:
    static constexpr double TOLERANCIA = 1e-10;

    // origen = -1 equivale a una fuente virtual conectada a todos los nodos
    static ResultadoArbitraje detectarArbitrajeBellmanFord(const GrafoFinanciero& grafo, int origen, int destino = -1) {
        ResultadoArbitraje resultado;
        int totalNodos = grafo.nombres.size();
        vector<double> distancias(totalNodos, origen < 0 ? 0 : INFINITY);
        vector<int> arregloPredecesores(totalNodos, -1);
        if (origen >= 0) distancias[origen] = 0;
        int ultimoRelajado = -1;
        for (int iteracion = 0; iteracion < totalNodos; ++iteracion) {
            ultimoRelajado = -1;
            for (size_t i = 0; i < grafo.aristas.size(); ++i) {
                const AristaCambio& arista = grafo.aristas[i];
                resultado.operaciones++;
                double candidata = distancias[arista.origen] + arista.pesoLogaritmico;
                if (candidata < distancias[arista.destino] - TOLERANCIA) {
                    distancias[arista.destino] = candidata;
                    arregloPredecesores[arista.destino] = i;
                    ultimoRelajado = arista.destino;
                }
            }
            if (ultimoRelajado < 0) break;  // convergio: no hay ciclo negativo
        }
        if (ultimoRelajado >= 0) {
            resultado.hayArbitraje = true;
            resultado.ciclo = reconstruirCicloNegativo(grafo, arregloPredecesores, ultimoRelajado);
        } else if (origen >= 0 && destino >= 0 && arregloPredecesores[destino] >= 0) {
            for (int nodo = destino; nodo != origen; nodo = grafo.aristas[arregloPredecesores[nodo]].origen)
                resultado.ruta.push_back(arregloPredecesores[nodo]);
            reverse(resultado.ruta.begin(), resultado.ruta.end());
        }
        return resultado;
    }

    static vector<int> reconstruirCicloNegativo(const GrafoFinanciero& grafo, const vector<int>& arregloPredecesores, int nodo) {
        // Retroceder V pasos garantiza quedar dentro del ciclo
        for (size_t paso = 0; paso < grafo.nombres.size(); ++paso)
            nodo = grafo.aristas[arregloPredecesores[nodo]].origen;
        vector<int> ciclo;
        int actual = nodo;
        do {
            ciclo.push_back(arregloPredecesores[actual]);
            actual = grafo.aristas[arregloPredecesores[actual]].origen;
        } while (actual != nodo);
        reverse(ciclo.begin(), ciclo.end());
        return ciclo;
    }

    struct AristaResidual { int destino; double capacidad; size_t inversa; };

    // Edmonds-Karp: caminos aumentantes mas cortos (BFS) sobre el grafo residual
    static ResultadoFlujo calcularFlujoMaximoEdmondsKarp(vector<vector<AristaResidual>>& residual, int fuente, int sumidero) {
        ResultadoFlujo resultado;
        while (true) {
            vector<pair<int, int>> previo(residual.size(), {-1, -1});
            queue<int> cola;
            cola.push(fuente);
            while (!cola.empty() && previo[sumidero].first < 0) {
                int nodo = cola.front();
                cola.pop();
                for (size_t i = 0; i < residual[nodo].size(); ++i) {
                    const AristaResidual& arista = residual[nodo][i];
                    resultado.operaciones++;
                    if (arista.capacidad > 1e-9 && arista.destino != fuente && previo[arista.destino].first < 0) {
                        previo[arista.destino] = {nodo, (int)i};
                        cola.push(arista.destino);
                    }
                }
            }
            if (previo[sumidero].first < 0) return resultado;
            double incremento = INFINITY;
            for (int n = sumidero; n != fuente; n = previo[n].first)
                incremento = min(incremento, residual[previo[n].first][previo[n].second].capacidad);
            for (int n = sumidero; n != fuente; n = previo[n].first) {
                AristaResidual& arista = residual[previo[n].first][previo[n].second];
                arista.capacidad -= incremento;
                residual[n][arista.inversa].capacidad += incremento;
            }
            resultado.capitalMaximo += incremento;
        }
    }
    static void agregarResidual(vector<vector<AristaResidual>>& residual, int u, int v, double capacidad) {
        residual[u].push_back({v, capacidad, residual[v].size()});
        residual[v].push_back({u, 0, residual[u].size() - 1});
    }

    static ResultadoMonteCarlo simularRiesgoMonteCarlo(const GrafoFinanciero& grafo, const vector<int>& camino,
                                                       double capital, int simulaciones, double volatilidad) {
        ResultadoMonteCarlo resultado;
        mt19937 generador(random_device{}());
        normal_distribution<double> normal(0.0, 1.0);
        vector<double> ganancias;
        int exitos = 0;
        for (int k = 0; k < simulaciones; ++k) {
            double factor = 1;
            for (int i : camino) {
                factor *= grafo.aristas[i].tasaNeta * max(0.0, 1 + volatilidad * normal(generador));
                resultado.operaciones++;
            }
            ganancias.push_back(capital * (factor - 1));
            exitos += factor > 1;
            resultado.gananciaPromedio += ganancias.back() / simulaciones;
        }
        sort(ganancias.begin(), ganancias.end());
        resultado.probabilidadExitoPct = 100.0 * exitos / simulaciones;
        resultado.percentil5 = ganancias[(size_t)(0.05 * (simulaciones - 1))];
        resultado.mejorEscenario = ganancias.back();
        double minimo = ganancias.front(), ancho = (ganancias.back() - minimo) / 20;
        resultado.frecuencias.assign(20, 0);
        for (int i = 0; i < 20; ++i) resultado.extremos.push_back(minimo + ancho * (i + 0.5));
        for (double g : ganancias) resultado.frecuencias[ancho > 0 ? min(19, (int)((g - minimo) / ancho)) : 0]++;
        return resultado;
    }
};

template <class Funcion> double medirMilisegundos(Funcion funcion) {
    auto inicio = chrono::steady_clock::now();
    funcion();
    return chrono::duration<double, milli>(chrono::steady_clock::now() - inicio).count();
}

Json analizar(const Json& entrada) {
    GrafoFinanciero grafo;
    bool incluirComisiones = entrada.value("incluirComisiones", true);
    for (const Json& a : entrada.at("aristas")) {  // [origen, destino, tasa, comision, liquidez]
        int u = grafo.agregarNodo(a.at(0).get<string>()), v = grafo.agregarNodo(a.at(1).get<string>());
        grafo.agregarArista(u, v, a.at(2), incluirComisiones ? a.at(3).get<double>() : 0.0, a.at(4));
    }
    auto buscar = [&](const char* clave) {
        auto it = grafo.indices.find(entrada.value(clave, string()));
        return it == grafo.indices.end() ? -1 : it->second;
    };
    int monedaInicial = buscar("monedaInicial"), monedaDestino = buscar("monedaDestino");
    double capital = max(0.0, entrada.value("capitalInicial", 10000.0));
    int simulaciones = clamp(entrada.value("simulaciones", 1000), 1, 200000);
    double volatilidad = max(0.0, entrada.value("volatilidadPct", 0.2)) / 100;

    ResultadoArbitraje arbitraje;
    double tiempoBellman = medirMilisegundos([&] { arbitraje = MotorAlgoritmos::detectarArbitrajeBellmanFord(grafo, -1); });
    bool hayRuta = false;
    if (!arbitraje.hayArbitraje && monedaInicial >= 0 && monedaDestino >= 0 && monedaInicial != monedaDestino) {
        arbitraje.ruta = MotorAlgoritmos::detectarArbitrajeBellmanFord(grafo, monedaInicial, monedaDestino).ruta;
        hayRuta = !arbitraje.ruta.empty();
    }
    vector<int> camino = arbitraje.hayArbitraje ? arbitraje.ciclo : arbitraje.ruta;
    if (arbitraje.hayArbitraje)
        for (size_t i = 0; i < camino.size(); ++i)
            if (grafo.aristas[camino[i]].origen == monedaInicial) {
                rotate(camino.begin(), camino.begin() + i, camino.end());
                break;
            }
    Json salida = {{"hayArbitraje", arbitraje.hayArbitraje}, {"tiempos", {{"bellmanFordMs", tiempoBellman}}}, {"aristas", Json::array()}};
    for (const AristaCambio& a : grafo.aristas)
        salida["aristas"].push_back({{"origen", grafo.nombres[a.origen]}, {"destino", grafo.nombres[a.destino]},
                                     {"tasaNeta", a.tasaNeta}, {"peso", a.pesoLogaritmico}, {"liquidez", a.liquidezMaxima}});
    if (camino.empty()) return salida;

    // La liquidez de cada par esta en su moneda origen: se convierte a la moneda base
    ResultadoFlujo flujo;
    int saltos = camino.size(), cuelloBotella = camino[0];
    vector<vector<MotorAlgoritmos::AristaResidual>> residual(saltos + 1);
    double acumulado = 1, minimo = INFINITY;
    for (int i = 0; i < saltos; ++i) {
        const AristaCambio& a = grafo.aristas[camino[i]];
        double capacidadBase = a.liquidezMaxima / acumulado;
        MotorAlgoritmos::agregarResidual(residual, i, i + 1, capacidadBase);
        if (capacidadBase < minimo) minimo = capacidadBase, cuelloBotella = camino[i];
        acumulado *= a.tasaNeta;
    }
    salida["tiempos"]["edmondsKarpMs"] = medirMilisegundos([&] { flujo = MotorAlgoritmos::calcularFlujoMaximoEdmondsKarp(residual, 0, saltos); });
    double ejecutado = min(capital, flujo.capitalMaximo), monto = ejecutado;
    Json pasos = Json::array();
    for (int i : camino) {
        const AristaCambio& a = grafo.aristas[i];
        pasos.push_back({{"indice", i}, {"origen", grafo.nombres[a.origen]}, {"destino", grafo.nombres[a.destino]},
                         {"entra", monto}, {"sale", monto * a.tasaNeta}});
        monto *= a.tasaNeta;
    }
    salida.update({{"monedaBase", pasos[0]["origen"]}, {"pasos", pasos}, {"factor", acumulado},
                   {"gananciaPct", (acumulado - 1) * 100}, {"capitalMaximo", flujo.capitalMaximo},
                   {"capitalEjecutado", ejecutado}, {"cuelloBotella", cuelloBotella},
                   {"limitaCapital", capital > flujo.capitalMaximo}});

    // Flujo maximo en toda la red: unidades de la moneda origen segun tasas brutas (sin ganancia de ciclo)
    if (monedaInicial >= 0 && monedaDestino >= 0 && monedaInicial != monedaDestino) {
        vector<double> valor(grafo.nombres.size(), 0);
        valor[monedaInicial] = 1;  // unidades de cada moneda por 1 unidad inicial
        queue<int> cola;
        cola.push(monedaInicial);
        while (!cola.empty()) {
            int u = cola.front();
            cola.pop();
            for (int i : grafo.listaAdyacencia[u]) {
                const AristaCambio& a = grafo.aristas[i];
                if (valor[a.destino] == 0) valor[a.destino] = valor[u] * a.tasaBruta, cola.push(a.destino);
            }
        }
        vector<vector<MotorAlgoritmos::AristaResidual>> red(grafo.nombres.size());
        for (const AristaCambio& a : grafo.aristas)
            if (valor[a.origen] > 0) MotorAlgoritmos::agregarResidual(red, a.origen, a.destino, a.liquidezMaxima / valor[a.origen]);
        salida["flujoRed"] = MotorAlgoritmos::calcularFlujoMaximoEdmondsKarp(red, monedaInicial, monedaDestino).capitalMaximo;
    }
    if (arbitraje.hayArbitraje && !hayRuta) {
        ResultadoMonteCarlo mc;
        salida["tiempos"]["monteCarloMs"] = medirMilisegundos([&] {
            mc = MotorAlgoritmos::simularRiesgoMonteCarlo(grafo, camino, ejecutado, simulaciones, volatilidad);
        });
        salida["monteCarlo"] = {{"probabilidadExitoPct", mc.probabilidadExitoPct}, {"gananciaPromedio", mc.gananciaPromedio},
                                {"peorEscenarioPercentil5", mc.percentil5}, {"mejorEscenario", mc.mejorEscenario},
                                {"distribucion", {{"centros", mc.extremos}, {"frecuencias", mc.frecuencias}}}};
    }
    return salida;
}

Json ejecutarBenchmark() {
    Json filas = Json::array();
    mt19937 generador(42);
    uniform_real_distribution<double> valorAleatorio(0.5, 100.0);
    for (int totalNodos : {10, 50, 100, 250}) {
        GrafoFinanciero grafo;
        vector<double> valor;
        for (int i = 0; i < totalNodos; ++i) grafo.agregarNodo("N" + to_string(i)), valor.push_back(valorAleatorio(generador));
        uniform_int_distribution<int> nodoAleatorio(0, totalNodos - 1);
        for (int u = 0; u < totalNodos; ++u) {
            grafo.agregarArista(u, (u + 1) % totalNodos, valor[u] / valor[(u + 1) % totalNodos], 0.001, 1000);
            for (int j = 0; j < 5; ++j) {
                int v = nodoAleatorio(generador);
                if (v != u) grafo.agregarArista(u, v, valor[u] / valor[v], 0.001, 1000);
            }
        }
        // Sin ineficiencias: Bellman-Ford recorre el grafo hasta converger
        ResultadoArbitraje bf;
        ResultadoFlujo ek;
        ResultadoMonteCarlo mc;
        double tBellman = medirMilisegundos([&] { bf = MotorAlgoritmos::detectarArbitrajeBellmanFord(grafo, 0); });
        vector<vector<MotorAlgoritmos::AristaResidual>> red(totalNodos);
        for (const AristaCambio& a : grafo.aristas)
            MotorAlgoritmos::agregarResidual(red, a.origen, a.destino, a.liquidezMaxima * valor[a.origen]);
        double tEdmonds = medirMilisegundos([&] { ek = MotorAlgoritmos::calcularFlujoMaximoEdmondsKarp(red, 0, totalNodos / 2); });
        vector<int> anillo;
        for (int u = 0; u < totalNodos; ++u) anillo.push_back(grafo.listaAdyacencia[u][0]);
        double tMonte = medirMilisegundos([&] { mc = MotorAlgoritmos::simularRiesgoMonteCarlo(grafo, anillo, 1000, 1000, 0.002); });
        filas.push_back({{"V", totalNodos}, {"E", grafo.aristas.size()}, {"bfMs", tBellman}, {"bfOps", bf.operaciones},
                         {"ekMs", tEdmonds}, {"ekOps", ek.operaciones}, {"mcMs", tMonte}, {"mcOps", mc.operaciones}});
    }
    return {{"resultados", filas}};
}

int main(int argc, char** argv) {
    try {
        Json entrada;
        if (argc > 1) {
            ifstream archivo(argv[1]);
            archivo >> entrada;
        } else
            cin >> entrada;
        cout << (entrada.value("accion", "analizar") == "benchmark" ? ejecutarBenchmark() : analizar(entrada)).dump();
    } catch (const exception& error) {
        cout << Json{{"error", error.what()}}.dump();
        return 1;
    }
}
