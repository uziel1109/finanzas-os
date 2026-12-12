export {};
declare global {
  interface Window {
    finanzasos?: {
      platform: 'desktop' | 'web';
      invoke: (channel: string, ...args: unknown[]) => Promise<unknown>;
    };
  }
  const __APP_VERSION__: string;
  const __PLATFORM__: 'desktop' | 'web';
}
