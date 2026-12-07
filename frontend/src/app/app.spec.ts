import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { App } from './app';
import { ApiService } from './services/api.service';
import { AuthService } from './services/auth.service';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        {
          provide: ApiService,
          useValue: {
            getClients: () => of([]),
            getProducts: () => of([]),
            getInvoices: () => of([]),
          },
        },
        {
          provide: AuthService,
          useValue: {
            getUser: () => ({ username: 'admin', role: 'ADMINISTRADOR' }),
            getToken: () => 'fake.jwt.token',
            isAuthenticated: () => true,
            isAdmin: () => true,
            login: () => of({ accessToken: 'fake.jwt.token', tokenType: 'Bearer', expiresIn: 3600, user: { username: 'admin', role: 'ADMINISTRADOR' } }),
            logout: () => {},
          },
        },
      ],
    })
      .compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the service name', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Servicio de facturación');
  });

  it('keeps client registration separate from the list and exposes product actions in search', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelectorAll('.navigation button')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.list-card')).not.toBeNull();
    expect(compiled.querySelector('form')).toBeNull();

    (compiled.querySelector('.section-intro .button-primary') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.form-page-card')).not.toBeNull();
    expect(compiled.querySelector('.list-card')).toBeNull();

    const search = compiled.querySelector('input[name="serviceSearch"]') as HTMLInputElement;
    search.value = 'registrar producto';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelector('.search-result')?.textContent).toContain('Registrar producto');
  });
});
