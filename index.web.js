import '@expo/metro-runtime';
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { App } from 'expo-router/build/qualified-entry';
import { renderRootComponent } from 'expo-router/build/renderRootComponent';

// Skia asks for a Display P3 buffer on the web whatever the canvas is told,
// which makes live parcels brighter than the same paper in an image.
for (const gl of [globalThis.WebGLRenderingContext, globalThis.WebGL2RenderingContext]) {
  if (gl) Object.defineProperty(gl.prototype, 'drawingBufferColorSpace', { get: () => 'srgb', set: () => {}, configurable: true });
}

// Skia draws the ribbon. In a browser it arrives as a WebAssembly file that has
// to be in place before any screen is evaluated.
LoadSkiaWeb({ locateFile: (file) => `/${file}` })
  .then(() => renderRootComponent(App))
  .catch(() => {
    document.documentElement.dataset.failed = 'true';
  });
