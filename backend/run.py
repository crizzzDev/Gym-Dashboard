import os

import uvicorn

if __name__ == "__main__":
    # Render (y otros PaaS) inyectan el puerto en la variable PORT.
    port = int(os.environ.get("PORT", "8000"))
    uvicorn.run("app.main:app", host="0.0.0.0", port=port)
