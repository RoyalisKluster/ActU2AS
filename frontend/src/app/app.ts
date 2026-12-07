import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, HostListener, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthUser, Factura, Cliente, ClienteInput, DetalleFactura, Producto, ProductoInput } from './models';
import { ApiService } from './services/api.service';
import { AuthService } from './services/auth.service';

type Section = 'inicio' | 'clientes' | 'productos' | 'facturas';
type ListOrForm = 'list' | 'form';
type InvoiceScreen = 'list' | 'form' | 'detail';
type NoticeKind = 'success' | 'error';
type SearchAction =
  | 'home'
  | 'clients'
  | 'new-client'
  | 'products'
  | 'new-product'
  | 'invoices'
  | 'new-invoice';

interface InvoiceItemDraft {
  producto: Producto;
  cantidad: number;
}

interface ServiceActionOption {
  label: string;
  description: string;
  action: SearchAction;
}

@Component({
  imports: [CurrencyPipe, DatePipe, FormsModule],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App implements OnInit {
  protected authUser: AuthUser | null = null;
  protected loginUsername = '';
  protected loginPassword = '';
  protected loginLoading = false;
  protected section: Section = 'inicio';
  protected clientScreen: ListOrForm = 'list';
  protected productScreen: ListOrForm = 'list';
  protected invoiceScreen: InvoiceScreen = 'list';
  protected clients: Cliente[] = [];
  protected products: Producto[] = [];
  protected invoices: Factura[] = [];
  protected selectedInvoice: Factura | null = null;
  protected notice: { kind: NoticeKind; text: string } | null = null;
  protected searchQuery = '';
  protected searchOpen = false;
  protected clientSearch = '';
  protected productSearch = '';
  protected editingClientCode: number | null = null;
  protected editingProductCode: number | null = null;
  protected clientDraft: ClienteInput = this.emptyClient();
  protected productDraft: ProductoInput = this.emptyProduct();
  protected invoiceCode = '';
  protected invoiceDate = new Date().toISOString().slice(0, 10);
  protected invoiceClientCode = 0;
  protected invoiceDiscount = 0;
  protected invoiceTax = 0;
  protected selectedProductCode = 0;
  protected selectedQuantity = 1;
  protected invoiceItems: InvoiceItemDraft[] = [];
  protected readonly serviceActions: ServiceActionOption[] = [
    { label: 'Inicio', description: 'Ver el resumen general', action: 'home' },
    { label: 'Consultar clientes', description: 'Buscar y editar clientes registrados', action: 'clients' },
    { label: 'Registrar cliente', description: 'Crear un nuevo cliente', action: 'new-client' },
    { label: 'Consultar productos', description: 'Buscar, editar o eliminar productos', action: 'products' },
    { label: 'Registrar producto', description: 'Agregar un producto al catálogo', action: 'new-product' },
    { label: 'Consultar facturas', description: 'Revisar facturas y sus detalles', action: 'invoices' },
    { label: 'Crear factura', description: 'Seleccionar cliente y agregar productos', action: 'new-invoice' },
  ];

  constructor(
    private readonly api: ApiService,
    private readonly auth: AuthService,
  ) {}

  ngOnInit(): void {
    this.authUser = this.auth.getUser();
    if (this.auth.isAuthenticated()) {
      this.loadAllData();
    }
  }

  protected login(): void {
    const username = this.loginUsername.trim();
    const password = this.loginPassword;
    if (!username || !password) {
      this.showNotice('Ingresa tu usuario y contraseña.', 'error');
      return;
    }
    this.loginLoading = true;
    this.notice = null;
    this.auth.login(username, password).subscribe({
      next: (res) => {
        this.loginLoading = false;
        this.loginPassword = '';
        this.authUser = res.user;
        this.section = 'inicio';
        this.showNotice(`Sesión iniciada como ${res.user.username} (${res.user.role}).`, 'success');
        this.loadAllData();
      },
      error: (error: unknown) => {
        this.loginLoading = false;
        this.showNotice(this.getErrorMessage(error), 'error');
      },
    });
  }

  protected logout(reason?: string): void {
    this.auth.logout();
    this.authUser = null;
    this.clients = [];
    this.products = [];
    this.invoices = [];
    this.selectedInvoice = null;
    this.section = 'inicio';
    this.showNotice(reason ?? 'Sesión cerrada correctamente.', reason ? 'error' : 'success');
  }

  private loadAllData(): void {
    this.loadClients();
    this.loadProducts();
    this.loadInvoices();
  }

  protected get isAdmin(): boolean {
    return this.authUser?.role === 'ADMINISTRADOR';
  }

  protected get filteredClients(): Cliente[] {
    const query = this.clientSearch.trim().toLocaleLowerCase();
    return this.clients.filter((client) =>
      [client.nombre, client.direccion, client.telefono, String(client.codigo)]
        .join(' ')
        .toLocaleLowerCase()
        .includes(query),
    );
  }

  protected get filteredProducts(): Producto[] {
    const query = this.productSearch.trim().toLocaleLowerCase();
    return this.products.filter((product) =>
      [product.nombre, product.descripcion, String(product.codigo)]
        .join(' ')
        .toLocaleLowerCase()
        .includes(query),
    );
  }

  protected get filteredServiceActions(): ServiceActionOption[] {
    const query = this.searchQuery.trim().toLocaleLowerCase();
    if (!query) return [];
    return this.serviceActions.filter((option) => {
      if (!this.isAdmin && (option.action === 'new-client' || option.action === 'new-product')) {
        return false;
      }
      return `${option.label} ${option.description}`.toLocaleLowerCase().includes(query);
    });
  }

  protected get invoiceSubtotal(): number {
    return this.roundMoney(
      this.invoiceItems.reduce((sum, item) => sum + item.producto.precio * item.cantidad, 0),
    );
  }

  protected get invoiceTotal(): number {
    return this.roundMoney(this.invoiceSubtotal - this.invoiceDiscount + this.invoiceTax);
  }

  protected navigate(section: Section): void {
    this.section = section;
    this.clientScreen = 'list';
    this.productScreen = 'list';
    this.invoiceScreen = 'list';
    this.editingClientCode = null;
    this.editingProductCode = null;
    this.clientDraft = this.emptyClient();
    this.productDraft = this.emptyProduct();
    this.selectedInvoice = null;
    this.notice = null;
  }

  protected runSearchAction(action: SearchAction): void {
    this.searchOpen = false;
    this.searchQuery = '';
    switch (action) {
      case 'home':
        this.navigate('inicio');
        break;
      case 'clients':
        this.navigate('clientes');
        break;
      case 'new-client':
        this.openNewClient();
        break;
      case 'products':
        this.navigate('productos');
        break;
      case 'new-product':
        this.openNewProduct();
        break;
      case 'invoices':
        this.navigate('facturas');
        break;
      case 'new-invoice':
        this.openNewInvoice();
        break;
    }
  }

  @HostListener('document:click', ['$event'])
  protected closeSearchOnOutsideClick(event: MouseEvent): void {
    if (event.target instanceof Element && !event.target.closest('.service-search')) {
      this.searchOpen = false;
    }
  }

  protected openNewClient(): void {
    if (!this.isAdmin) {
      this.showNotice('Solo el rol ADMINISTRADOR puede registrar clientes.', 'error');
      return;
    }
    this.navigate('clientes');
    this.clientScreen = 'form';
  }

  protected saveClient(): void {
    const payload: ClienteInput = {
      nombre: this.clientDraft.nombre.trim(),
      direccion: this.clientDraft.direccion.trim(),
      telefono: this.clientDraft.telefono.trim(),
    };
    if (!payload.nombre || !payload.direccion || !payload.telefono) {
      this.showNotice('Completa todos los campos del cliente.', 'error');
      return;
    }
    if (/[<>]/.test(`${payload.nombre}${payload.direccion}${payload.telefono}`)) {
      this.showNotice('Los campos del cliente no admiten etiquetas HTML.', 'error');
      return;
    }
    if (!/^[0-9+\-\s()]{7,20}$/.test(payload.telefono)) {
      this.showNotice('Ingresa un teléfono válido (7 a 20 caracteres numéricos).', 'error');
      return;
    }

    const isEditing = this.editingClientCode !== null;
    const request = this.editingClientCode === null
      ? this.api.createClient(payload)
      : this.api.updateClient(this.editingClientCode, payload);
    request.subscribe({
      next: () => {
        this.showNotice(isEditing ? 'Cliente actualizado.' : 'Cliente registrado.', 'success');
        this.cancelClientEdit();
        this.loadClients();
      },
      error: (error: unknown) => this.showNotice(this.getErrorMessage(error), 'error'),
    });
  }

  protected editClient(client: Cliente): void {
    if (!this.isAdmin) {
      this.showNotice('Solo el rol ADMINISTRADOR puede editar clientes.', 'error');
      return;
    }
    this.section = 'clientes';
    this.clientScreen = 'form';
    this.notice = null;
    this.editingClientCode = client.codigo;
    this.clientDraft = {
      nombre: client.nombre,
      direccion: client.direccion,
      telefono: client.telefono,
    };
  }

  protected deleteClient(client: Cliente): void {
    if (!this.isAdmin) {
      this.showNotice('Solo el rol ADMINISTRADOR puede eliminar clientes.', 'error');
      return;
    }
    if (!window.confirm(`¿Eliminar al cliente "${client.nombre}"?`)) return;
    this.api.deleteClient(client.codigo).subscribe({
      next: () => {
        this.showNotice('Cliente eliminado.', 'success');
        this.loadClients();
      },
      error: (error: unknown) => this.showNotice(this.getErrorMessage(error), 'error'),
    });
  }

  protected cancelClientEdit(): void {
    this.editingClientCode = null;
    this.clientDraft = this.emptyClient();
    this.clientScreen = 'list';
  }

  protected openNewProduct(): void {
    if (!this.isAdmin) {
      this.showNotice('Solo el rol ADMINISTRADOR puede registrar productos.', 'error');
      return;
    }
    this.navigate('productos');
    this.productScreen = 'form';
  }

  protected saveProduct(): void {
    const payload: ProductoInput = {
      nombre: this.productDraft.nombre.trim(),
      descripcion: this.productDraft.descripcion.trim(),
      precio: Number(this.productDraft.precio),
      stock: Number(this.productDraft.stock),
    };
    if (!payload.nombre || !payload.descripcion || payload.nombre.length < 2 || payload.nombre.length > 20) {
      this.showNotice('Ingresa un nombre (2 a 20 caracteres) y una descripción válida.', 'error');
      return;
    }
    if (/[<>]/.test(`${payload.nombre}${payload.descripcion}`)) {
      this.showNotice('Los campos del producto no admiten etiquetas HTML.', 'error');
      return;
    }
    if (!Number.isFinite(payload.precio) || payload.precio < 0 ||
      !Number.isInteger(payload.stock) || payload.stock < 0) {
      this.showNotice('El precio debe ser positivo y el stock un entero igual o mayor a cero.', 'error');
      return;
    }

    const isEditing = this.editingProductCode !== null;
    const request = this.editingProductCode === null
      ? this.api.createProduct(payload)
      : this.api.updateProduct(this.editingProductCode, payload);
    request.subscribe({
      next: () => {
        this.showNotice(isEditing ? 'Producto actualizado.' : 'Producto registrado.', 'success');
        this.cancelProductEdit();
        this.loadProducts();
      },
      error: (error: unknown) => this.showNotice(this.getErrorMessage(error), 'error'),
    });
  }

  protected editProduct(product: Producto): void {
    if (!this.isAdmin) {
      this.showNotice('Solo el rol ADMINISTRADOR puede editar productos.', 'error');
      return;
    }
    this.section = 'productos';
    this.productScreen = 'form';
    this.notice = null;
    this.editingProductCode = product.codigo;
    this.productDraft = {
      nombre: product.nombre,
      descripcion: product.descripcion,
      precio: product.precio,
      stock: product.stock,
    };
  }

  protected deleteProduct(product: Producto): void {
    if (!this.isAdmin) {
      this.showNotice('Solo el rol ADMINISTRADOR puede eliminar productos.', 'error');
      return;
    }
    if (!window.confirm(`¿Eliminar el producto "${product.nombre}"?`)) return;
    this.api.deleteProduct(product.codigo).subscribe({
      next: () => {
        this.showNotice('Producto eliminado.', 'success');
        this.loadProducts();
      },
      error: (error: unknown) => this.showNotice(this.getErrorMessage(error), 'error'),
    });
  }

  protected cancelProductEdit(): void {
    this.editingProductCode = null;
    this.productDraft = this.emptyProduct();
    this.productScreen = 'list';
  }

  protected openNewInvoice(): void {
    this.navigate('facturas');
    this.invoiceScreen = 'form';
    this.invoiceCode = '';
    this.invoiceDate = new Date().toISOString().slice(0, 10);
    this.invoiceClientCode = 0;
    this.invoiceDiscount = 0;
    this.invoiceTax = 0;
    this.invoiceItems = [];
  }

  protected backToInvoices(): void {
    this.invoiceScreen = 'list';
    this.selectedInvoice = null;
  }

  protected addInvoiceItem(): void {
    const product = this.products.find((item) => item.codigo === Number(this.selectedProductCode));
    if (!product) {
      this.showNotice('Selecciona un producto válido.', 'error');
      return;
    }
    if (!Number.isInteger(this.selectedQuantity) || this.selectedQuantity < 1) {
      this.showNotice('La cantidad debe ser un entero mayor a cero.', 'error');
      return;
    }
    if (this.selectedQuantity > product.stock) {
      this.showNotice(`Stock insuficiente para ${product.nombre}. Disponible: ${product.stock}.`, 'error');
      return;
    }
    if (this.invoiceItems.some((item) => item.producto.codigo === product.codigo)) {
      this.showNotice('Ese producto ya está en la factura; ajusta su cantidad en el detalle.', 'error');
      return;
    }

    this.invoiceItems = [...this.invoiceItems, { producto: product, cantidad: this.selectedQuantity }];
    this.selectedProductCode = 0;
    this.selectedQuantity = 1;
  }

  protected removeInvoiceItem(code: number): void {
    this.invoiceItems = this.invoiceItems.filter((item) => item.producto.codigo !== code);
  }

  protected createInvoice(): void {
    const code = this.invoiceCode.trim();
    if (!code || !Number.isInteger(Number(code)) || Number(code) < 1) {
      this.showNotice('El código de factura debe ser un número entero positivo.', 'error');
      return;
    }
    if (!this.invoiceDate || !this.invoiceClientCode || !this.invoiceItems.length) {
      this.showNotice('Selecciona cliente, fecha y al menos un producto.', 'error');
      return;
    }
    if (!Number.isFinite(this.invoiceDiscount) || this.invoiceDiscount < 0 ||
      !Number.isFinite(this.invoiceTax) || this.invoiceTax < 0 ||
      this.invoiceTotal < 0) {
      this.showNotice('Descuento e IVA deben ser valores válidos y el total no puede ser negativo.', 'error');
      return;
    }

    const invoice: Omit<Factura, 'detalles_factura'> & { detalles_factura: DetalleFactura[] } = {
      codigo: code,
      fecha: this.invoiceDate,
      cod_cliente: Number(this.invoiceClientCode),
      total: 0,
      descuento: Number(this.invoiceDiscount),
      iva: Number(this.invoiceTax),
      total_a_pagar: 0,
      detalles_factura: [],
    };
    const items = [...this.invoiceItems];

    this.api.createInvoice(invoice).subscribe({
      next: () => this.addInvoiceDetails(code, items, 0),
      error: (error: unknown) => this.showNotice(this.getErrorMessage(error), 'error'),
    });
  }

  protected viewInvoice(code: string): void {
    this.api.getInvoice(code).subscribe({
      next: (invoice) => {
        this.selectedInvoice = invoice;
        this.section = 'facturas';
        this.invoiceScreen = 'detail';
      },
      error: (error: unknown) => this.showNotice(this.getErrorMessage(error), 'error'),
    });
  }

  protected deleteInvoice(invoice: Factura): void {
    if (!this.isAdmin) {
      this.showNotice('Solo el rol ADMINISTRADOR puede eliminar facturas.', 'error');
      return;
    }
    if (!window.confirm(`¿Eliminar la factura #${invoice.codigo}?`)) return;
    this.api.deleteInvoice(invoice.codigo).subscribe({
      next: () => {
        this.showNotice('Factura eliminada.', 'success');
        if (this.selectedInvoice?.codigo === invoice.codigo) {
          this.selectedInvoice = null;
          this.invoiceScreen = 'list';
        }
        this.loadInvoices();
      },
      error: (error: unknown) => this.showNotice(this.getErrorMessage(error), 'error'),
    });
  }

  protected clientName(code: number): string {
    return this.clients.find((client) => client.codigo === code)?.nombre ?? `Cliente #${code}`;
  }

  protected productName(code: number): string {
    return this.products.find((product) => product.codigo === code)?.nombre ?? `Producto #${code}`;
  }

  protected detailSubtotal(detail: DetalleFactura): number {
    return detail.subtotal;
  }

  private addInvoiceDetails(code: string, items: InvoiceItemDraft[], index: number): void {
    if (index >= items.length) {
      this.showNotice('Factura creada correctamente.', 'success');
      this.invoiceCode = '';
      this.invoiceItems = [];
      this.invoiceDiscount = 0;
      this.invoiceTax = 0;
      this.invoiceDate = new Date().toISOString().slice(0, 10);
      this.invoiceScreen = 'list';
      this.loadInvoices();
      return;
    }

    const item = items[index];
    this.api.addInvoiceDetail(code, {
      cod_producto: item.producto.codigo,
      cantidad: item.cantidad,
    }).subscribe({
      next: () => this.addInvoiceDetails(code, items, index + 1),
      error: (error: unknown) => this.showNotice(
        `La factura ${code} se creó, pero no se pudo agregar ${item.producto.nombre}: ${this.getErrorMessage(error)}`,
        'error',
      ),
    });
  }

  private loadClients(): void {
    this.api.getClients().subscribe({
      next: (clients) => this.clients = clients,
      error: (error: unknown) => this.showNotice(this.getErrorMessage(error), 'error'),
    });
  }

  private loadProducts(): void {
    this.api.getProducts().subscribe({
      next: (products) => this.products = products,
      error: (error: unknown) => this.showNotice(this.getErrorMessage(error), 'error'),
    });
  }

  private loadInvoices(): void {
    this.api.getInvoices().subscribe({
      next: (invoices) => this.invoices = invoices,
      error: (error: unknown) => this.showNotice(this.getErrorMessage(error), 'error'),
    });
  }

  private showNotice(text: string, kind: NoticeKind): void {
    this.notice = { text, kind };
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401 && this.authUser) {
        this.authUser = null;
      }
      const body = error.error as { mensaje?: unknown; message?: unknown; detail?: unknown } | string | null;
      if (typeof body === 'string' && body.trim()) return body;
      if (body && typeof body === 'object') {
        const message = body.mensaje ?? body.message ?? body.detail;
        if (typeof message === 'string') return message;
        if (Array.isArray(message)) return message.join(', ');
      }
      return error.status === 0
        ? 'No fue posible conectar con el API Gateway. Verifica que esté disponible.'
        : `Error HTTP ${error.status}: ${error.statusText || 'la solicitud no pudo completarse'}.`;
    }
    return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
  }

  private emptyClient(): ClienteInput {
    return { nombre: '', direccion: '', telefono: '' };
  }

  private emptyProduct(): ProductoInput {
    return { nombre: '', descripcion: '', precio: 0, stock: 0 };
  }

  private roundMoney(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
  }
}
