export type UserRole = 'ADMINISTRADOR' | 'USUARIO';

export interface AuthUser {
  username: string;
  role: UserRole;
}

export interface LoginResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  user: AuthUser;
}

export interface Cliente {
  codigo: number;
  nombre: string;
  direccion: string;
  telefono: string;
}

export type ClienteInput = Omit<Cliente, 'codigo'>;

export interface Producto {
  codigo: number;
  nombre: string;
  descripcion: string;
  precio: number;
  stock: number;
}

export type ProductoInput = Omit<Producto, 'codigo'>;

export interface DetalleFactura {
  codigo: number;
  cod_producto: number;
  cantidad: number;
  subtotal: number;
}

export interface Factura {
  codigo: string;
  fecha: string;
  cod_cliente: number;
  total: number;
  descuento: number;
  iva: number;
  total_a_pagar: number;
  detalles_factura: DetalleFactura[];
}
