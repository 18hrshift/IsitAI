export function haptic(type: 'tap' | 'success' | 'error' | 'lock') {
  if (typeof navigator === 'undefined' || !navigator.vibrate) return;
  switch (type) {
    case 'tap':     navigator.vibrate(8); break;
    case 'success': navigator.vibrate([15, 40, 80]); break;
    case 'error':   navigator.vibrate([50, 20, 50]); break;
    case 'lock':    navigator.vibrate([8, 15, 8]); break;
  }
}
