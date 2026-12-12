export function bootstrap(root: HTMLElement | null): void {
  if (!root) {
    return;
  }
  root.textContent = "Nine Men's Morris";
}

if (typeof document !== 'undefined') {
  bootstrap(document.getElementById('app'));
}
