import os
from fastapi import FastAPI

from config.database import engine, Base
from router.producto_router import router as producto_router

enviroment = os.getenv("ENVIRONMENT", os.getenv("ENVIROMENT", "production")).strip().lower()
enable_docs = enviroment == "development"

app = FastAPI(
    title="Servicio Producto",
    description="Servicio desarrollado en Clases de Arquitectura de Software",
    version="1.0",
    redirect_slashes=False,
    docs_url="/docs" if enable_docs else None,
    redoc_url="/redoc" if enable_docs else None,
    openapi_url="/openapi.json" if enable_docs else None,
    swagger_ui_parameters={"url": "/openapi/producto.json"},
)

Base.metadata.create_all(bind=engine)

app.include_router(producto_router, prefix="/api")

@app.get("/")
def inicio():
    return {"message": "Servicio Producto ejecutandose con exito"}
