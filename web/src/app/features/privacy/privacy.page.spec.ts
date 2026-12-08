import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PrivacyPage } from './privacy.page';

describe('PrivacyPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PrivacyPage],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('explains data use, retention and account deletion', () => {
    const fixture = TestBed.createComponent(PrivacyPage);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const text = compiled.textContent ?? '';

    expect(compiled.querySelector('h1')?.textContent).toContain('Privacidad');
    expect(text).toContain('siete días después');
    expect(text).toContain('Eliminar cuenta');
    expect(text).toContain('No vendemos datos personales');
  });

  it('links to the account deletion page and marks the support placeholder', () => {
    const fixture = TestBed.createComponent(PrivacyPage);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;

    const deleteLink = Array.from(compiled.querySelectorAll('a')).find((link) =>
      link.textContent?.includes('página de eliminación de cuenta'),
    );
    expect(deleteLink?.getAttribute('href')).toBe('/delete-account');

    expect(compiled.textContent).toContain('marcador de posición');
    expect(compiled.textContent).toContain('juandavidtapia123@gmail.com');
  });
});
