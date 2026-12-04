#!/usr/bin/env python3
"""Demostración de concurrencia RN-01.

Lanza 30 solicitudes simultáneas para la misma cancha, fecha y hora.
El resultado esperado es 1 respuesta 201 y 29 respuestas 409.
"""
import datetime as dt
import os
import sys
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

import requests

BASE_URL = os.getenv("BASE_URL", "http://localhost:8089").rstrip("/")
CORREO = os.getenv("DEMO_CORREO", "cliente.dev@canchadirecta.pe")
CLAVE = os.getenv("DEMO_CLAVE", "12345678")
TOTAL = int(os.getenv("DEMO_SOLICITUDES", "30"))


def iniciar_sesion() -> str:
    respuesta = requests.post(
        f"{BASE_URL}/api/v1/auth/login",
        json={"correo": CORREO, "password": CLAVE},
        timeout=10,
    )
    respuesta.raise_for_status()
    return respuesta.json()["accessToken"]


def buscar_franja_libre(token: str):
    encabezados = {"Authorization": f"Bearer {token}"}
    hoy = dt.date.today()
    for dias in range(1, 16):
        fecha = (hoy + dt.timedelta(days=dias)).isoformat()
        for cancha_id in (5, 6, 7, 8, 1, 2, 3, 4):
            respuesta = requests.get(
                f"{BASE_URL}/api/v1/canchas/{cancha_id}/disponibilidad",
                params={"fecha": fecha, "duracionMinutos": 60},
                headers=encabezados,
                timeout=10,
            )
            if respuesta.status_code != 200:
                continue
            for franja in respuesta.json().get("franjas", []):
                return cancha_id, fecha, franja["inicio"], franja["fin"]
    raise SystemExit("No se encontró una franja libre en los próximos 15 días.")


def main() -> int:
    token = iniciar_sesion()
    cancha_id, fecha, inicio, fin = buscar_franja_libre(token)
    print(f"Cancha {cancha_id} | {fecha} | {inicio} -> {fin}")
    print(f"Lanzando {TOTAL} solicitudes simultáneas...")

    barrera = threading.Barrier(TOTAL)

    def enviar(_):
        barrera.wait()
        try:
            respuesta = requests.post(
                f"{BASE_URL}/api/v1/reservas",
                json={"canchaId": cancha_id, "inicio": inicio, "fin": fin},
                headers={"Authorization": f"Bearer {token}"},
                timeout=30,
            )
            return respuesta.status_code, respuesta.text
        except requests.RequestException as error:
            return 0, str(error)

    inicio_tiempo = time.time()
    with ThreadPoolExecutor(max_workers=TOTAL) as ejecutor:
        resultados = list(ejecutor.map(enviar, range(TOTAL)))
    duracion = time.time() - inicio_tiempo

    conteo = Counter(codigo for codigo, _ in resultados)
    print("\nResultado:")
    etiquetas = {201: "201 Created", 409: "409 Conflict", 0: "Error de conexión"}
    for codigo in sorted(conteo):
        print(f"  {etiquetas.get(codigo, str(codigo))}: {conteo[codigo]}")
    print(f"Tiempo total: {duracion:.2f}s")

    if conteo.get(201) == 1 and conteo.get(409) == TOTAL - 1:
        print("OK: exactamente una reserva creada; el resto recibió 409.")
        return 0

    print("REVISAR: el resultado no coincide con 1x201 y 29x409.")
    for codigo, cuerpo in resultados:
        if codigo not in (201, 409):
            print(f"  {codigo}: {cuerpo[:200]}")
            break
    return 1


if __name__ == "__main__":
    sys.exit(main())
