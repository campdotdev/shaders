// Replay complete render passes on the same WebGPU queue. Three can start
// the output pass before drawing Bloom, so collect passes in submission order.
// Reuse the live bindings and intermediate textures. Each replay has its own
// final texture. The page goes away at the end of the run.
export function installReplay() {
  const encoder = GPUCommandEncoder.prototype;
  const begin = encoder.beginRenderPass;
  const finish = encoder.finish;
  const submit = GPUQueue.prototype.submit;
  const entries = new WeakMap();
  const passes = new WeakMap();
  const batch = [];
  const replay = (window.replay = { targets: [], frames: [] });

  // Three 0.170 records one render pass per command buffer. Keep the
  // original methods so replaying the commands cannot record them again.
  encoder.beginRenderPass = function (descriptor) {
    if (entries.has(this)) throw Error('Multiple passes in one encoder');
    const pass = begin.call(this, descriptor);
    const attachments = descriptor.colorAttachments.map((a) => ({ ...a }));
    const entry = {
      descriptor: { ...descriptor, colorAttachments: attachments },
      output: window.gpu.outputs.has(attachments[0].view),
      commands: [],
    };
    entries.set(this, entry);
    passes.set(pass, entry);
    return pass;
  };
  encoder.finish = function (...args) {
    const buffer = finish.apply(this, args);
    if (entries.has(this)) entries.set(buffer, entries.get(this));
    return buffer;
  };
  const methods = [
    'setPipeline',
    'setBindGroup',
    'setIndexBuffer',
    'setVertexBuffer',
    'setViewport',
    'setScissorRect',
    'setBlendConstant',
    'setStencilReference',
    'draw',
    'drawIndexed',
    'drawIndirect',
    'drawIndexedIndirect',
    'executeBundles',
  ];
  for (const method of methods) {
    const original = GPURenderPassEncoder.prototype[method];
    GPURenderPassEncoder.prototype[method] = function (...args) {
      passes.get(this)?.commands.push((pass) => original.apply(pass, args));
      return original.apply(this, args);
    };
  }

  // ---- Rebuild the stack in submission order

  function drawStack(extra, target) {
    for (const { descriptor, output, commands } of batch) {
      if (output) descriptor.colorAttachments[0].view = target.createView();
      const pass = begin.call(extra, descriptor);
      for (const command of commands) command(pass);
      pass.end();
    }
  }

  function drawCopies(queue) {
    if (!replay.targets.length) return;
    const extra = window.gpu.device.createCommandEncoder();
    for (const target of replay.targets) drawStack(extra, target);
    submit.call(queue, [finish.call(extra)]);
  }

  GPUQueue.prototype.submit = function (buffers) {
    submit.call(this, buffers);
    for (const buffer of buffers) {
      const entry = entries.get(buffer);
      if (!entry) continue;
      batch.push(entry);
      if (!entry.output) continue;
      completeFrame(this);
    }
  };

  function completeFrame(queue) {
    const start = performance.now();
    replay.passCount = batch.length;
    drawCopies(queue);
    batch.length = 0;
    if (replay.check) {
      replay.check();
      replay.check = null;
    }
    if (replay.record) {
      const frame = { start, passes: replay.passCount };
      replay.frames.push(frame);
      queue.onSubmittedWorkDone().then(() => {
        frame.done = performance.now();
      });
    }
  }
}

// Before measuring, compare four 64 by 8 pixel strips in each output. A
// 64-pixel row at four bytes per pixel meets WebGPU's 256-byte alignment.
export async function verifyCopies(copies) {
  const { device, canvas } = window.gpu;
  const { width, height, format } = canvas;
  const { targets } = window.replay;
  for (let i = 1; i < copies; i++) {
    targets.push(
      device.createTexture({
        size: [width, height],
        format,
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
      }),
    );
  }
  const bytes = 256 * 8 * 4;
  const read = device.createBuffer({
    size: copies * bytes,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error('No output pass to replay')), 5000);
    window.replay.check = () => {
      const encoder = device.createCommandEncoder();
      [window.gpu.canvas, ...targets].forEach((texture, index) => {
        for (let i = 0; i < 4; i++) {
          const origin = [Math.floor(((i + 1) * width) / 5), Math.floor(((i + 1) * height) / 5)];
          encoder.copyTextureToBuffer(
            { texture, origin },
            { buffer: read, bytesPerRow: 256, offset: index * bytes + i * 256 * 8 },
            [64, 8],
          );
        }
      });
      device.queue.submit([encoder.finish()]);
      clearTimeout(timeout);
      resolve();
    };
  });
  await read.mapAsync(GPUMapMode.READ);
  const pixels = new Uint8Array(read.getMappedRange());
  const uniform = pixels.subarray(0, bytes).every((value, i) => value === pixels[i % 4]);
  const match = pixels.every((value, i) => value === pixels[i % bytes]);
  read.unmap();
  read.destroy();
  if (uniform) throw Error('Cannot verify replay against a blank or uniform canvas');
  if (!match) throw Error('Replay pixels differ from the canvas');
  return window.replay.passCount;
}
