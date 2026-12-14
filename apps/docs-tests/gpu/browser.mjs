// Install a probe on the benchmark page only. The canvas texture identifies
// the output pass even when Bloom draws other passes inside the same frame.
// Both timestamp capture and replay use that boundary.
export function installProbe(mode) {
  const gpu = (window.gpu = { outputs: new WeakSet(), errors: [], count: 0 });
  const configure = GPUCanvasContext.prototype.configure;
  const current = GPUCanvasContext.prototype.getCurrentTexture;
  const createView = GPUTexture.prototype.createView;

  GPUCanvasContext.prototype.configure = function (options) {
    const { device } = options;
    gpu.device = device;
    const { vendor, architecture, isFallbackAdapter } = device.adapterInfo;
    gpu.adapter = { vendor, architecture, isFallbackAdapter };
    device.addEventListener('uncapturederror', (event) => gpu.errors.push(event.error.message));
    if (mode === 'stress') {
      const usage = (options.usage ?? GPUTextureUsage.RENDER_ATTACHMENT) | GPUTextureUsage.COPY_SRC;
      return configure.call(this, { ...options, usage });
    }
    return configure.call(this, options);
  };
  GPUCanvasContext.prototype.getCurrentTexture = function () {
    gpu.canvas = current.call(this);
    gpu.count++;
    return gpu.canvas;
  };
  GPUTexture.prototype.createView = function (...args) {
    const view = createView.apply(this, args);
    if (this === gpu.canvas) gpu.outputs.add(view);
    return view;
  };
}
