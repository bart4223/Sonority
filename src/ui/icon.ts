// The app icon: a panel with a wave and a patch cable between two jacks.

const SIZE = 512;

export function drawIcon(): string {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext("2d")!;
  g.lineCap = "round";

  // the tile, with the margin that macOS icons have around them
  const tile = g.createLinearGradient(0, 50, 0, 462);
  tile.addColorStop(0, "#343a55");
  tile.addColorStop(1, "#11131c");
  g.fillStyle = tile;
  g.beginPath();
  g.roundRect(50, 50, 412, 412, 94);
  g.fill();
  g.strokeStyle = "rgb(255 255 255 / .14)";
  g.lineWidth = 3;
  g.stroke();

  // the wave, two periods, glowing like on the scope
  g.strokeStyle = "#6ee7a0";
  g.shadowColor = "#6ee7a0";
  g.shadowBlur = 22;
  g.lineWidth = 20;
  g.beginPath();
  for (let i = 0; i <= 120; i++) g.lineTo(108 + (i / 120) * 296, 162 - Math.sin((i / 120) * Math.PI * 4) * 46);
  g.stroke();
  g.shadowBlur = 0;

  type Spot = [x: number, y: number];
  const circle = ([x, y]: Spot, radius: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, radius, 0, 2 * Math.PI);
    g.fill();
  };
  const jack = (spot: Spot) => {
    circle(spot, 40, "#777d93");
    circle(spot, 26, "#08090d");
  };
  /** Hangs down from both ends, its plugs sit in the jacks. */
  const cable = (from: Spot, to: Spot, sag: number, color: string) => {
    g.shadowColor = "rgb(0 0 0 / .55)";
    g.shadowBlur = 18;
    g.shadowOffsetY = 10;
    g.strokeStyle = color;
    g.lineWidth = 26;
    g.beginPath();
    g.moveTo(...from);
    g.bezierCurveTo(from[0], from[1] + sag, to[0], to[1] + sag, ...to);
    g.stroke();
    g.shadowColor = "transparent";
    circle(from, 23, color);
    circle(to, 23, color);
  };

  // two cables that cross, as on the rack
  const spots: Spot[] = [[128, 262], [232, 332], [296, 252], [388, 318]];
  spots.forEach(jack);
  cable(spots[0], spots[2], 172, "#ff6b60");
  cable(spots[1], spots[3], 118, "#ffb02e");

  return canvas.toDataURL("image/png");
}
