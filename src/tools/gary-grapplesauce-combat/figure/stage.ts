import { Mesh } from "./mesh";
import type { Pose } from "../rules/poses";
import { rasterize } from "./raster";
import { createGpu } from "./gpu";

export function readPainting(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  // A browser can decode a smaller image under memory pressure. UVs are
  // authored in the original painting's pixel coordinates on both paths.
  canvas.width = 896;
  canvas.height = 1200;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function surface(width: number, portrait = false) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = portrait ? width : Math.round((width * 1200) / 896);
  canvas.className = "block size-full";
  return canvas;
}

export function stage(
  host: HTMLElement,
  texture: ImageData,
  portrait: boolean,
  large: boolean,
  still: boolean,
) {
  const mesh = new Mesh();
  const abort = new AbortController();
  const canvas = surface(portrait ? 160 : large ? (still ? 688 : 448) : 240, portrait);
  const { width, height } = canvas;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const image = ctx.createImageData(width, height);
  const depth = new Float32Array(width * height);
  const software = () => {
    rasterize(mesh, texture.data, width, height, image.data, depth);
    ctx.putImageData(image, 0, 0);
  };
  let draw = software;
  let mounted = false;
  function show(target: HTMLCanvasElement, renderer: string) {
    target.dataset["renderer"] = renderer;
    host.replaceChildren(target);
  }
  function fallback() {
    if (abort.signal.aborted) return;
    abort.abort();
    draw = software;
    software();
    show(canvas, "cpu");
  }
  function start() {
    show(canvas, "cpu");
    if (!large || still || !navigator.gpu) return;
    const accelerated = surface(768);
    createGpu(accelerated, texture, mesh, fallback, abort.signal)
      .then((gpu) => {
        if (!gpu || abort.signal.aborted) return;
        gpu();
        draw = gpu;
        show(accelerated, "webgpu");
      })
      .catch(fallback);
  }
  return {
    render(pose: Pose) {
      mesh.update(pose, portrait);
      if (draw === software) software();
      else
        try {
          draw();
        } catch {
          fallback();
        }
      if (!mounted) {
        mounted = true;
        start();
      }
    },
    dispose() {
      abort.abort();
      host.replaceChildren();
    },
  };
}
