export {};
declare global {
  interface Window {
    finanzasos?: {
      platform: 'desktop' | 'web';
      invoke: (channel: string, ...args: unknown[]) => Promise<unknown>;
    };
  }
  const __APP_VERSION__: string;
  /** Fecha y hora de compilación, y commit si se compiló en GitHub (para saber qué versión tienes). */
  const __BUILD_ID__: string;
  const __PLATFORM__: 'desktop' | 'web';
}
