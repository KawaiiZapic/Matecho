import "virtual:components/index";
import "@/style/index.less";
import { handleImageLoading } from "@/utils/image-loading";

async function fadeOutElement(el: HTMLElement): Promise<void> {
  return new Promise(resolve => {
    el.style.opacity = "1";
    el.style.transition = "opacity .3s";
    el.addEventListener("transitionend", () => {
      resolve();
    });
    requestAnimationFrame(() => {
      el.style.opacity = "0";
    });
  });
}

export function init() {
  document
    .querySelectorAll("mdui-card.matecho-article-card")
    .forEach(parent => {
      if (!(parent instanceof HTMLElement)) return;
      if (parent.getAttribute("data-article-hidden") !== null) {
        return;
      }
      parent.addEventListener(
        "click",
        e => {
          let isLinkClick = false;
          let currentEl = e.target;
          while (
            currentEl != null &&
            currentEl != parent &&
            currentEl != window
          ) {
            if (currentEl instanceof HTMLAnchorElement && currentEl.href) {
              isLinkClick = true;
              break;
            } else if (currentEl instanceof HTMLElement) {
              currentEl = currentEl.parentElement;
            }
          }
          if (!isLinkClick) return;
          let pSize = parent.getBoundingClientRect();
          const placeholder = document.createElement("div");
          const abort = new AbortController();
          Object.assign(placeholder.style, {
            display: "block",
            height: pSize.height + "px",
            width: pSize.width + "px"
          });
          document.addEventListener(
            "scroll",
            () => {
              pSize = parent.getBoundingClientRect();
            },
            {
              signal: abort.signal
            }
          );
          document.addEventListener(
            "resize",
            () => {
              pSize = parent.getBoundingClientRect();
            },
            {
              signal: abort.signal
            }
          );
          document.addEventListener(
            "pjax:success",
            () => {
              abort.abort();
              parent.after(placeholder);
              Object.assign(parent.style, {
                height: pSize.height + "px",
                width: pSize.width + "px",
                left: pSize.left + "px",
                top: pSize.top + "px"
              });
              parent.style.setProperty("--fixed-size", pSize.width + "px");
              parent.classList.add("matecho-article-card__animating");
              if (pSize.top < 220) {
                parent.classList.add("matecho-article-card__reverse");
              }
              document.body.appendChild(parent);
              document.body.classList.add("matecho-article-animation__running");
              let newTop = 0;
              requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                  Object.assign(parent.style, {
                    height: "",
                    width: "",
                    left: "",
                    top: newTop.toString() + "px"
                  });
                });
              });
              parent.style.position = "absolute";
              const articleMain = document.querySelector("#matecho-pjax-main");
              if (
                !articleMain ||
                !articleMain.parentElement ||
                !articleMain.querySelector(".matecho-article-cover")
              ) {
                parent.remove();
                return;
              }
              const targetCover = articleMain.querySelector(
                ".matecho-article-cover"
              )!;
              newTop =
                targetCover.getBoundingClientRect().y +
                document.scrollingElement!.scrollTop;
              const ob = new MutationObserver(() => {
                if (!articleMain.parentElement) {
                  ob.disconnect();
                  parent.remove();
                  return;
                }
              });
              ob.observe(articleMain.parentElement, {
                childList: true
              });
              document.querySelector("#matecho-pjax-main")?.addEventListener(
                "animationend",
                () => {
                  void fadeOutElement(parent).then(() => {
                    parent.remove();
                  });
                  ob.disconnect();
                  document.body.classList.remove(
                    "matecho-article-animation__running"
                  );
                },
                {
                  once: true
                }
              );
            },
            { once: true }
          );
        },
        { passive: true }
      );
      handleImageLoading(parent.querySelector(".matecho-image-loading"));
    });
}
