import os

import uvicorn

if __name__ == "__main__":
    # Render (y otros PaaS) inyectan el puerto en la variable PORT.
    port = int(os.environ.get("PORT", "8000"))
    # Detrás del proxy de Render hay que leer X-Forwarded-*: así se conoce la IP real
    # del cliente (límite de intentos) y que la conexión es https (cookie "Secure").
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=port,
        proxy_headers=True,
        forwarded_allow_ips=os.environ.get("FORWARDED_ALLOW_IPS", "*"),
    )
