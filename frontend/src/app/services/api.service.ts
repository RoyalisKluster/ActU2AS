import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Cliente, ClienteInput, Factura, Producto, ProductoInput } from '../models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly baseUrl = '/api';

  constructor(private readonly http: HttpClient) {}

  getClients(): Observable<Cliente[]> {
    return this.http.get<Cliente[]>(`${this.baseUrl}/clientes`);
  }

  createClient(client: ClienteInput): Observable<Cliente> {
    return this.http.post<Cliente>(`${this.baseUrl}/clientes`, client);
  }

  updateClient(code: number, client: ClienteInput): Observable<Cliente> {
    return this.http.put<Cliente>(`${this.baseUrl}/clientes/${code}`, client);
  }

  deleteClient(code: number): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/clientes/${code}`);
  }

  getProducts(): Observable<Producto[]> {
    return this.http.get<Producto[]>(`${this.baseUrl}/productos`);
  }

  createProduct(product: ProductoInput): Observable<Producto> {
    return this.http.post<Producto>(`${this.baseUrl}/productos`, product);
  }

  updateProduct(code: number, product: ProductoInput): Observable<Producto> {
    return this.http.put<Producto>(`${this.baseUrl}/productos/${code}`, product);
  }

  deleteProduct(code: number): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/productos/${code}`);
  }

  getInvoices(): Observable<Factura[]> {
    return this.http.get<Factura[]>(`${this.baseUrl}/facturas`);
  }

  getInvoice(code: string): Observable<Factura> {
    return this.http.get<Factura>(`${this.baseUrl}/facturas/${code}`);
  }

  createInvoice(invoice: Factura): Observable<Factura> {
    return this.http.post<Factura>(`${this.baseUrl}/facturas`, invoice);
  }

  deleteInvoice(code: string): Observable<unknown> {
    return this.http.delete(`${this.baseUrl}/facturas/${code}`);
  }

  addInvoiceDetail(code: string, detail: Pick<Factura['detalles_factura'][number], 'cod_producto' | 'cantidad'>): Observable<Factura> {
    return this.http.post<Factura>(`${this.baseUrl}/facturas/${code}/detalles`, detail);
  }
}
