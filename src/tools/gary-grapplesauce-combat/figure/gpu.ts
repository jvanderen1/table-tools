import { type Mesh, stride } from "./mesh";

// The project's DOM library types the usage flags but omits their global constants.
declare const GPUBufferUsage: Record<
  "VERTEX" | "INDEX" | "COPY_DST",
  GPUBufferUsageFlags
>;
declare const GPUTextureUsage: Record<
  "TEXTURE_BINDING" | "COPY_DST" | "RENDER_ATTACHMENT",
  GPUTextureUsageFlags
>;

const shader = /* wgsl */ `
struct Surface {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) light: f32,
}

@group(0) @binding(0) var paint: texture_2d<f32>;
@group(0) @binding(1) var brush: sampler;

@vertex fn project(@location(0) point:vec3f,@location(1) uv:vec2f,@location(2) light:f32) -> Surface {
  let clip=vec4f(2*point.x-1,1-2*point.y,0.5-point.z/1800,1);
  return Surface(clip,(uv+vec2f(.5))/vec2f(textureDimensions(paint)),light);
}

@fragment fn paintSurface(in:Surface) -> @location(0) vec4f {
  return vec4f(textureSample(paint,brush,in.uv).rgb*in.light,1);
}
`;

// Only the viewer and wide Table display request a device. Small figures
// and reduced motion use the CPU, which also handles unavailable GPUs.
export async function createGpu(
  canvas: HTMLCanvasElement,
  texture: ImageData,
  mesh: Mesh,
  lost: () => void,
  signal: AbortSignal,
) {
  if (!navigator.gpu) return;
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: "low-power" });
  if (!adapter || signal.aborted) return;
  const context = canvas.getContext("webgpu");
  if (!context || !("configure" in context)) return;
  const device = await adapter.requestDevice();
  if (signal.aborted) {
    device.destroy();
    return;
  }
  signal.addEventListener("abort", () => device.destroy(), { once: true });
  const format = navigator.gpu.getPreferredCanvasFormat();
  const module = device.createShaderModule({ code: shader });
  const pipeline = await device.createRenderPipelineAsync({
    layout: "auto",
    primitive: { cullMode: "back" },
    vertex: {
      module,
      entryPoint: "project",
      buffers: [
        {
          arrayStride: stride * 4,
          attributes: [
            { shaderLocation: 0, format: "float32x3", offset: 0 },
            { shaderLocation: 1, format: "float32x2", offset: 12 },
            { shaderLocation: 2, format: "float32", offset: 20 },
          ],
        },
      ],
    },
    fragment: { module, entryPoint: "paintSurface", targets: [{ format }] },
    depthStencil: {
      format: "depth24plus",
      depthWriteEnabled: true,
      depthCompare: "less",
    },
  });
  if (signal.aborted) return;
  const vertices = device.createBuffer({
    size: mesh.vertices.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  const indices = device.createBuffer({
    size: mesh.indices.byteLength,
    usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
  });
  // Joint motion only changes vertex positions. Topology and paint stay resident.
  device.queue.writeBuffer(indices, 0, mesh.indices, 0, mesh.count);
  const size = { width: texture.width, height: texture.height };
  const paint = device.createTexture({
    size,
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture(
    { texture: paint },
    texture.data,
    { bytesPerRow: texture.width * 4 },
    size,
  );
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: paint.createView() },
      {
        binding: 1,
        resource: device.createSampler({ minFilter: "linear", magFilter: "linear" }),
      },
    ],
  });
  const depth = device
    .createTexture({
      size: { width: canvas.width, height: canvas.height },
      format: "depth24plus",
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    })
    .createView();
  context.configure({ device, format, alphaMode: "premultiplied" });
  const fallback = () => {
    if (!signal.aborted) lost();
  };
  device.lost.then(fallback);
  device.addEventListener("uncapturederror", fallback);
  return () => {
    device.queue.writeBuffer(vertices, 0, mesh.vertices, 0, mesh.used * stride);
    const commands = device.createCommandEncoder();
    const pass = commands.beginRenderPass({
      colorAttachments: [
        {
          view: context.getCurrentTexture().createView(),
          loadOp: "clear",
          clearValue: [0, 0, 0, 0],
          storeOp: "store",
        },
      ],
      depthStencilAttachment: {
        view: depth,
        depthLoadOp: "clear",
        depthStoreOp: "discard",
        depthClearValue: 1,
      },
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.setVertexBuffer(0, vertices);
    pass.setIndexBuffer(indices, "uint16");
    pass.drawIndexed(mesh.count);
    pass.end();
    device.queue.submit([commands.finish()]);
  };
}
