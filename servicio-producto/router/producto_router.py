from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy.orm import Session

from config.database import obtener_db
from schemas.producto import ProductoCreate, ProductoUpdate, Producto as ProductoResponse
from controllers import producto_controller
from security.jwt_auth import requerir_roles, verificar_jwt

router = APIRouter(
    prefix="/productos",
    tags=["productos"],
    dependencies=[Depends(verificar_jwt)],
)

solo_admin = Depends(requerir_roles("ADMINISTRADOR"))
lectura_permitida = Depends(requerir_roles("ADMINISTRADOR", "USUARIO"))

@router.get("", response_model=list[ProductoResponse], dependencies=[lectura_permitida])
def listar_productos(db:Session = Depends(obtener_db)):
    return producto_controller.obtener_productos(db)

@router.get("/{codigo}", response_model=ProductoResponse, dependencies=[lectura_permitida])
def buscar_productos(codigo: int = Path(..., gt=0), db:Session = Depends(obtener_db)):
    producto = producto_controller.obtener_productos_id(db,codigo)
    if not producto:
        raise HTTPException(404, "Producto no encontrado")
    return producto

@router.post("", response_model=ProductoResponse, dependencies=[solo_admin])
def registrar_producto(producto: ProductoCreate, db: Session = Depends(obtener_db)):
    return producto_controller.crear_producto(db, producto)
    
@router.put("/{codigo}", response_model=ProductoResponse, dependencies=[solo_admin])
def actualizar_producto(producto: ProductoCreate, codigo: int = Path(..., gt=0), db: Session = Depends(obtener_db)):
    producto_actualizado = producto_controller.actualizar_producto(db, codigo, producto)
    if not producto_actualizado:
        raise HTTPException(404,"Producto no encontrado")
    return producto_actualizado

@router.patch("/{codigo}", response_model=ProductoResponse, dependencies=[solo_admin])
def actualizar_producto_parcial(producto: ProductoUpdate, codigo: int = Path(..., gt=0), db: Session = Depends(obtener_db)):
    producto_actualizado = producto_controller.actualizar_producto(db, codigo, producto)
    if not producto_actualizado:
        raise HTTPException(404,"Producto no encontrado")
    return producto_actualizado

@router.delete("/{codigo}", dependencies=[solo_admin])
def borrar_producto(codigo: int = Path(..., gt=0), db: Session = Depends(obtener_db)):
    producto_eliminado = producto_controller.eliminar_producto(db, codigo)
    if not producto_eliminado:
        raise HTTPException(404,"Producto no encontrado")
    return producto_eliminado