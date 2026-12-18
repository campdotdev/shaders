export function coverShare(
  photoAspect: number,
  canvas: readonly [number, number],
  frame?: readonly [number, number],
): [number, number] {
  const [width, height] = canvas;
  const canvasCover = Math.max(width, height * photoAspect);
  const photoWidth = frame ? Math.max(canvasCover, frame[0], frame[1] * photoAspect) : canvasCover;
  const photoHeight = photoWidth / photoAspect;

  return [width / photoWidth, height / photoHeight];
}
