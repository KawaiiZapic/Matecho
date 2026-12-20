export function handleImageLoading(_cover: Element | null) {
  if (!_cover) return;
  const cover = _cover;
  const coverImg = _cover.querySelector("img");
  if (!(coverImg instanceof HTMLImageElement)) return;
  setTimeout(() => {
    if (coverImg.complete && coverImg.naturalWidth > 0) return;
    cover.classList.add("animating");
    coverImg.remove();
    coverImg.addEventListener("load", () => {
      coverImg.classList.add("fade-in");
      cover.appendChild(coverImg);
      cover.classList.remove("animating");
    });
  }, 0);
}
