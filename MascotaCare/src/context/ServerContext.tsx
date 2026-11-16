import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { API_URL_PREDETERMINADA, configurarServidorApi, normalizarServidor } from '@/services/api';
import { configurarServidorCache } from '@/services/storage';

export const SERVIDOR_KEY = 'petcore.servidor';
const Context = createContext({ direccion: API_URL_PREDETERMINADA, errorLectura: false,
  guardar: async (_direccion: string) => {} });

export function ServerProvider({ children }: { children: ReactNode }) {
  const [direccion, setDireccion] = useState(API_URL_PREDETERMINADA);
  const [ready, setReady] = useState(false);
  const [errorLectura, setErrorLectura] = useState(false);
  const guardando = useRef(false);
  useEffect(() => {
    let activo = true;
    const cargar = async () => {
      let elegida = API_URL_PREDETERMINADA;
      try {
        const guardada = await AsyncStorage.getItem(SERVIDOR_KEY);
        if (guardada) elegida = normalizarServidor(guardada);
      } catch { if (activo) setErrorLectura(true); }
      if (!activo) return;
      configurarServidorApi(elegida);
      configurarServidorCache(elegida);
      setDireccion(elegida);
      setReady(true);
    };
    void cargar();
    return () => { activo = false; };
  }, []);
  const guardar = async (valor: string) => {
    if (guardando.current) throw new Error('Espera a que termine el guardado.');
    const nueva = normalizarServidor(valor);
    guardando.current = true;
    try {
      await AsyncStorage.setItem(SERVIDOR_KEY, nueva);
      configurarServidorApi(nueva);
      configurarServidorCache(nueva);
      setDireccion(nueva);
      setErrorLectura(false);
    } finally { guardando.current = false; }
  };
  if (!ready) return null;
  return <Context.Provider value={{ direccion, guardar, errorLectura }}>{children}</Context.Provider>;
}

export const useServer = () => useContext(Context);
