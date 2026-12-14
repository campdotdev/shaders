// Playwright installs this before three loads. Copy each pair of GPU timestamps
// before three reuses the query set. One readback after the last frame avoids
// waiting for the GPU between draws. Never install this in a power run.
export function installTiming(frameCount) {
  const begin = GPUCommandEncoder.prototype.beginRenderPass;
  const end = GPURenderPassEncoder.prototype.end;
  const passes = new WeakMap();
  const ids = new Map();
  const frames = [];
  let current = [];
  let passCount = 0;
  let batch;

  // A WebGPU query resolve starts on a 256-byte boundary. The first two
  // 64-bit words in each slot hold the start and end in nanoseconds.
  const stride = 256;

  function allocate(device) {
    const size = stride * passCount * frameCount;
    return {
      size,
      resolved: device.createBuffer({
        size,
        usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
      }),
      read: device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }),
    };
  }

  // Three writes each pair at indices 0 and 1 in its own query set.
  // Resolving those two slots after a backend change could read stale data.
  function passQuery(writes) {
    if (!writes) return undefined;
    if (writes.beginningOfPassWriteIndex !== 0 || writes.endOfPassWriteIndex !== 1) {
      throw Error('Unexpected WebGPU timestamp layout');
    }
    return writes.querySet;
  }

  GPUCommandEncoder.prototype.beginRenderPass = function (descriptor) {
    const pass = begin.call(this, descriptor);
    const query = passQuery(descriptor.timestampWrites);
    const output = descriptor.colorAttachments.some((attachment) =>
      window.gpu.outputs.has(attachment?.view),
    );
    if (batch && output && !query) throw Error('Missing output timestamps');
    passes.set(pass, { encoder: this, query, output });
    return pass;
  };

  // ---- Capture in pass completion order

  function capturePass(encoder, query) {
    if (!ids.has(query)) ids.set(query, ids.size);
    if (batch) {
      if (current.length >= passCount) throw Error('Unexpected extra pass');
      const offset = (frames.length * passCount + current.length) * stride;
      encoder.resolveQuerySet(query, 0, 2, batch.resolved, offset);
    }
    current.push(ids.get(query));
  }

  function completeFrame(encoder) {
    if (!batch) {
      passCount = current.length;
      return;
    }
    if (current.length !== passCount) throw Error('Incomplete GPU frame');
    frames.push(current);
    if (frames.length === frameCount) {
      encoder.copyBufferToBuffer(batch.resolved, 0, batch.read, 0, batch.size);
      window.gpu.finished = true;
    }
  }

  GPURenderPassEncoder.prototype.end = function () {
    end.call(this);
    if (window.gpu.finished) return;
    const { encoder, query, output } = passes.get(this);
    if (query) capturePass(encoder, query);
    if (!output) return;
    completeFrame(encoder);
    current = [];
  };

  // ---- Arm the next frame and read back the completed batch

  window.startTiming = () => {
    if (!passCount) throw Error('WebGPU did not supply timestamps. Check timestamp-query support.');
    batch = allocate(window.gpu.device);
  };
  window.readTiming = async () => {
    await batch.read.mapAsync(GPUMapMode.READ);
    const data = new BigUint64Array(batch.read.getMappedRange());
    const result = frames.map((frame, i) =>
      frame.map((id, j) => {
        const offset = ((i * passCount + j) * stride) / 8;
        return [id, Number(data[offset]) / 1e6, Number(data[offset + 1]) / 1e6];
      }),
    );
    batch.read.unmap();
    batch.read.destroy();
    batch.resolved.destroy();
    return result;
  };
}
