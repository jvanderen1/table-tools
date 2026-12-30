import type { Swing } from "./swing";
import { separateTowel } from "./materials";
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
  // Pack a second, bruised face in unused background pixels of the UV
  // map. It follows the facial muscles on both renderers with no download.
  ctx.drawImage(canvas, 360, 40, 190, 225, 16, 40, 190, 225);
  ctx.translate(-344, 0);
  const bruise = ctx.createRadialGradient(423, 146, 4, 423, 146, 26);
  bruise.addColorStop(0, "rgba(65,18,35,.67)");
  bruise.addColorStop(0.6, "rgba(129,31,30,.41)");
  bruise.addColorStop(1, "rgba(119,22,18,0)");
  ctx.fillStyle = bruise;
  ctx.fillRect(396, 118, 55, 55);
  ctx.fillStyle = "#772220";
  ctx.fill(
    new Path2D(
      "M404 121l14 -6 7 3 -10 2 -4 10 -1 12 -3 11 1 -19Z M466 193l7 1 -1 10 3 9 -5 -4Z",
    ),
  );
  ctx.fillStyle = "#c45138";
  ctx.fill(new Path2D("M409 123l2 -2 -2 16Z M469 196l2 3 -1 5Z"));
  const paint = ctx.getImageData(0, 0, canvas.width, canvas.height);
  separateTowel(paint.data);
  return paint;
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
  const abort = new AbortController();
  // Sample the embedded figure at twice its display width. Avoid shading
  // a 240px surface for every breath of an 80px thumbnail.
  const limit = portrait ? 160 : large ? (still ? 688 : 448) : 240;
  const size =
    large || still ? limit : Math.min(limit, Math.max(96, host.clientWidth * 2));
  const mesh = new Mesh(!large);
  const canvas = surface(size, portrait);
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
    render(pose: Pose, bloodied: boolean, flight?: Swing) {
      mesh.update(pose, portrait, bloodied, flight);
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
