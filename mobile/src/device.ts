// Identificador anónimo del dispositivo: sin registro ni datos personales. Se usa para que un mismo teléfono
// no cuente dos veces el mismo reporte y para mostrar "tus aportes". Se guarda en el teléfono (o en el navegador).
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'cupo.deviceId';
let cached: string | null = null;

const newId = () => 'd-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export async function getDeviceId(): Promise<string> {
  if (cached) return cached;
  try {
    let id = await AsyncStorage.getItem(KEY);
    if (!id) { id = newId(); await AsyncStorage.setItem(KEY, id); }
    cached = id;
  } catch {
    cached = newId(); // sin almacenamiento: vale solo mientras la app esté abierta
  }
  return cached;
}
