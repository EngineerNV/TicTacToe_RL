import { memo } from "react";

// The scene is drawn in low-resolution pixels, scaled without smoothing.
function landscape() {
  let seed = 71;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const canvas = document.createElement("canvas");
  canvas.width = 600;
  canvas.height = 360;
  const ctx = canvas.getContext("2d")!;
  function rect(x: number, y: number, w: number, h: number, fill: string) {
    ctx.fillStyle = fill;
    ctx.fillRect(Math.floor(x), Math.floor(y), w, h);
  }
  for (let i = 0; i < 340; i++) {
    const x = rnd() * 600,
      y = rnd() * 296;
    rect(x, y, 1, 1, ["#293256", "#394067", "#63649b", "#33365c"][i % 4]);
    if (i % 23 === 0) {
      rect(x - 1, y, 3, 1, "#979ede");
      rect(x, y - 1, 1, 3, "#979ede");
      rect(x, y, 1, 1, "#fff");
    }
  }
  // A waxing moon above the ridgeline.
  for (let y = -12; y <= 12; y++)
    for (let x = -12; x <= 12; x++) {
      if (x * x + y * y <= 144 && (x - 6) ** 2 + (y + 4) ** 2 >= 130)
        rect(55 + x, 90 + y, 1, 1, y > 8 ? "#abafff" : "#e2e5ff");
    }
  for (let i = 0; i < 75; i++) {
    const x = rnd() * 600,
      y = 185 + rnd() * 100;
    const c = y < 215 ? "#37316b" : "#55408a";
    rect(x, y, 6 + Math.floor(rnd() * 18), 1, c);
    if (i % 4 === 0) rect(x + 5, y - 2, 7, 2, c);
  }
  function ridge(
    heights: number[],
    base: number,
    shade: string,
    light: string,
  ) {
    let noise = 0;
    for (let x = 0; x < 600; x++) {
      let f = (x * (heights.length - 1)) / 600,
        k = Math.floor(f);
      noise = noise * 0.85 + (rnd() - 0.5) * 3.6;
      let y = Math.floor(
        heights[k] + (heights[k + 1] - heights[k]) * (f - k) + noise,
      );
      const sun = heights[k] < heights[k + 1] === x < 300;
      if (y < base) {
        rect(x, y, 1, base - y, shade);
        if (sun)
          rect(
            x,
            y,
            1,
            Math.min(
              base - y,
              Math.floor(1 + rnd() * 5 + 4 * (1 + Math.sin(x * 0.4))),
            ),
            light,
          );
      }
    }
  }
  ridge(
    [
      233, 206, 240, 217, 241, 245, 268, 242, 260, 236, 250, 220, 243, 201, 226,
      211,
    ],
    286,
    "#352e69",
    "#634a99",
  );
  ridge(
    [219, 246, 229, 262, 245, 256, 270, 261, 255, 219, 254, 238, 224],
    286,
    "#222554",
    "#403574",
  );
  function pine(x: number, y: number, h: number, color: string) {
    rect(x, y - h, 1, h, color);
    for (let i = 2; i < h * 0.9; i++) {
      const w = Math.floor(i * 0.21 * (0.6 + (0.5 * (i % 6)) / 6) + rnd());
      rect(x - w, y - h + i, 2 * w + 1, 1, color);
    }
  }
  for (let i = 0; i < 305; i++) {
    let x = i * 2,
      y =
        285 - 36 * Math.pow(Math.abs(x - 300) / 300, 3) + 4 * Math.sin(x / 17);
    rect(x, y, 2, 290 - Math.floor(y), "#131935");
    pine(x, y + 1, Math.floor(4 + rnd() * 14), "#131935");
  }
  for (let y = 290; y < 360; y++)
    for (let i = 0; i < 16; i++)
      rect(
        rnd() * 600,
        y,
        Math.floor(rnd() * 16 + 2),
        1,
        ["#282755", "#35316c", "#161d43"][i % 3],
      );
  for (const side of [1, -1]) {
    for (let x = 0; x < 202; x += 2) {
      const y = Math.floor(264 + x * 0.51 + Math.sin(x / 13) * 6),
        xx = side === 1 ? x : 599 - x;
      rect(xx, y, 2, Math.max(0, 360 - y), "#090f24");
      if (x % 4 === 0)
        pine(xx, y + 3, Math.floor(9 + (1 - x / 210) * rnd() * 51), "#090f24");
    }
    for (let i = 0; i < 12; i++)
      pine(
        side === 1 ? i * 7 : 600 - i * 7,
        344,
        Math.floor((125 + rnd() * 25) * (1 - i / 14)),
        "#080d1e",
      );
  }
  return canvas.toDataURL();
}
const terrain = landscape();
export const Sky = memo(() => (
  <div className="sky" aria-hidden="true">
    <img alt="" src={terrain} />
  </div>
));

export function Bot() {
  return (
    <svg
      className="bot"
      viewBox="0 0 52 46"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <g fill="#291b41">
        <path d="M24 0h5v2h2v5h-2v2h-1v4h13v3h3v4h4v2h2v10h-3v2h-4v3h-4v3h-6v4H20v-4h-7v-3H9v-3H5v-2H2V22h2v-2h4v-4h3v-3h13z" />
        <path fill="#ff6f78" d="M25 2h3v1h1v3h-1v1h-4V3h1zM25 9h2v4h-2z" />
        <path fill="#ffc6ae" d="M25 3h2v2h-2z" />
        <path
          fill="#b23d61"
          d="M5 23h4v9H5zM43 23h4v9h-4zM11 19h30v16h-4v3H15v-3h-4z"
        />
        <path
          fill="#ff716f"
          d="M13 15h26v2h3v15h-3v3H13v-3h-3V18h3zM4 23h3v6H4zM45 23h3v6h-3z"
        />
        <path
          fill="#ffb293"
          d="M13 15h25v2H13zM11 18h4v2h-4zM4 23h3v2H4zM45 23h3v2h-3z"
        />
        <path fill="#461d43" d="M15 20h22v2h3v9h-2v3H14v-2h-2V22h3z" />
        <path fill="#0f1734" d="M16 21h20v2h2v8h-2v1H16v-1h-2v-8h2z" />
        <g className="eyes" fill="#70fffc">
          <path d="M18 24h3v5h-3zM31 24h3v5h-3z" />
        </g>
        <path fill="#ff8b8d" d="M16 30h4v1h-4zM32 30h4v1h-4z" />
        <path fill="#78feff" d="M23 28h1v1h4v-1h1v2h-1v1h-4v-1h-1z" />
        <path fill="#ff7975" d="M20 40h12v3H20zM11 39h5v3h-5zM36 39h5v3h-5z" />
        <path fill="#ffe1c8" d="M24 40h4v2h-4z" />
      </g>
    </svg>
  );
}
