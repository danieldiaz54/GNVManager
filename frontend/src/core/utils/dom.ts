/**
 * Desplaza el contenedor principal de scroll de SaaSLayout hacia la parte superior.
 */
export function scrollMainTop(): void {
  document.getElementById('app-main-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
}
