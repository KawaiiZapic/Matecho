import { initComments } from "./comment";
import { handlePasswordForm } from "./locked";
import { initCodeBlockAction, initPrism, initShiki } from "./code-block";
import "@mdui/icons/link";

import "@/style/post.less";
import "virtual:components/post";

import "mdui/components/button-icon";
import "@mdui/icons/copy-all";
import { handleImageLoading } from "@/utils/image-loading";

function initFancybox(container: HTMLElement) {
  return Promise.all([
    import("@fancyapps/ui/dist/fancybox/fancybox.css"),
    Promise.all([
      import("@fancyapps/ui"),
      import("@fancyapps/ui/dist/fancybox/l10n/zh_CN")
    ]).then(([{ Fancybox: fb }, { zh_CN }]) => {
      container.querySelectorAll<HTMLImageElement>("img").forEach(v => {
        v.setAttribute("data-fancybox", "article");
        if (v.alt ?? v.title) {
          v.setAttribute("data-caption", v.alt ?? v.title);
        }
      });
      fb.bind("[data-fancybox]", {
        l10n: zh_CN
      });
    })
  ]);
}

export function initKaTeX(container: HTMLElement, heavyOpDelay: Promise<void>) {
  return Promise.all([
    import("katex/dist/katex.css"),
    import("katex/contrib/auto-render").then(
      ({ default: renderMathInElement }) => {
        void heavyOpDelay.then(() => {
          renderMathInElement(container, {
            delimiters: [
              { left: "$$", right: "$$", display: true },
              { left: "$", right: "$", display: false }
            ],
            throwOnError: false
          });
        });
      }
    )
  ]);
}

const mermaidSources = new WeakMap<
  HTMLElement,
  { code: string; dark?: boolean }
>();
let mermaidModule: ReturnType<typeof loadMermaid> | undefined;
let mermaidColorScheme: MediaQueryList | undefined;
let mermaidQueue = Promise.resolve();
let mermaidId = 0;

async function loadMermaid() {
  const [{ default: mermaid }, { default: ZenUML }] = await Promise.all([
    import("mermaid"),
    import("@mermaid-js/mermaid-zenuml")
  ]);
  await mermaid.registerExternalDiagrams([ZenUML], {
    lazyLoad: true
  });
  return mermaid;
}

function renderMermaid(
  wrappers: Iterable<HTMLElement>,
  colorScheme: MediaQueryList,
  isThemeChange = false
) {
  // Mermaid uses shared configuration. Keep initialize and each batch together.
  const job = mermaidQueue.then(async () => {
    const mermaid = await (mermaidModule ??= loadMermaid());
    const dark = colorScheme.matches;
    mermaid.initialize({
      startOnLoad: false,
      layout: "dagre",
      theme: dark ? "dark" : undefined
    });
    for (const wrapper of wrappers) {
      const source = mermaidSources.get(wrapper);
      if (!wrapper.isConnected || !source || source.dark === dark) continue;
      const firstRender = source.dark === undefined;
      if (isThemeChange && firstRender) continue;

      // Keep the previous SVG visible while Mermaid uses a temporary DOM node.
      const staging = document.createElement("div");
      staging.style.position = "absolute";
      staging.style.visibility = "hidden";
      wrapper.appendChild(staging);
      try {
        const result = await mermaid.render(
          "m-mermaid-" + ++mermaidId,
          source.code,
          staging
        );
        if (!wrapper.isConnected || mermaidSources.get(wrapper) !== source)
          continue;
        wrapper.innerHTML = result.svg;
        source.dark = dark;
        if (firstRender) {
          const rect = wrapper.firstElementChild!.getBoundingClientRect();
          const isVisible =
            !document.hidden &&
            rect.bottom > 0 &&
            rect.top < window.innerHeight;

          if (isVisible) {
            setTimeout(() => {
              if (mermaidSources.get(wrapper) !== source) return;
              wrapper.style.height = "";
              wrapper.classList.remove("matecho-image-loading");
            }, 300);
            wrapper.style.height = `${rect.height}px`;
          } else {
            wrapper.classList.remove("matecho-image-loading");
          }
          wrapper.classList.remove("animating");
        }
      } catch (error) {
        if (firstRender && mermaidSources.get(wrapper) === source) {
          wrapper.textContent = source.code;
          wrapper.classList.remove("matecho-image-loading", "animating");
        }
        console.error(error);
      } finally {
        staging.remove();
      }
    }
  });
  mermaidQueue = job.catch(error => console.error(error));
  return job;
}

export async function initMermaid(
  container: HTMLElement,
  heavyOpDelay: Promise<void>
) {
  const nodes = container.querySelectorAll<HTMLElement>(
    "pre > code.lang-mermaid"
  );
  if (!nodes.length) return;
  const wrappers = Array.from(nodes, node => {
    const wrapper = node.parentElement!;
    mermaidSources.set(wrapper, { code: node.innerText });
    wrapper.innerHTML = "";
    wrapper.classList.add("matecho-image-loading", "animating", "mermaid");
    return wrapper;
  });

  if (!mermaidColorScheme) {
    const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");
    const changeTheme = () => {
      void renderMermaid(
        document.querySelectorAll<HTMLElement>("pre.mermaid"),
        colorScheme,
        true
      );
    };
    if (typeof colorScheme.addEventListener === "function") {
      colorScheme.addEventListener("change", changeTheme);
    } else {
      colorScheme.addListener(changeTheme);
    }
    mermaidColorScheme = colorScheme;
  }
  // Start loading before the page transition finishes.
  mermaidModule ??= loadMermaid();
  await Promise.all([mermaidModule, heavyOpDelay]);
  await renderMermaid(wrappers, mermaidColorScheme);
}

function countMoney(str: string) {
  let count = -1;
  let index = -2;
  for (; index != -1; count++, index = str.indexOf("$", index + 1));
  return count;
}

function initAnchor(article: HTMLElement) {
  const anchors: HTMLElement[] = [];
  article.querySelectorAll("h1, h2, h3, h4").forEach(el => {
    const a = document.createElement("a");
    const slug = encodeURIComponent(
      el.textContent
        .toLowerCase()
        .replace(
          /[ `~!@#$%^&*()_=+[\]{}\\|:;"',./<>?，。《》？；：“‘【】、·]/g,
          "-"
        )
        .replace(/-{2,}/g, "-")
        .replace(/(^-|-$)/g, "")
    );
    a.id = "article-" + slug;
    a.addEventListener("click", e => {
      e.preventDefault();
      if (location.hash != "#" + slug) {
        location.hash = slug;
      } else {
        hashHandler();
      }
    });
    el.appendChild(a);
    anchors.push(a);
  });
  const hashHandler = (initialize?: unknown) => {
    const hash = location.hash;
    if (hash) {
      anchors
        .find(v => v.id == "article-" + hash.slice(1))
        ?.scrollIntoView({
          behavior: initialize === true ? "auto" : "smooth"
        });
    }
  };
  window.addEventListener("hashchange", hashHandler);
  hashHandler(true);
  return () => window.removeEventListener("hashchange", hashHandler);
}

function initArticle(article: HTMLElement, _heavyOpDelay?: Promise<void>) {
  const heavyOpDelay = _heavyOpDelay ?? Promise.resolve();
  const { Highlighter, FancyBox, KaTeX, Mermaid, ParseDownCompatibility } =
    window.__MATECHO_OPTIONS__;
  if (ParseDownCompatibility) {
    article.querySelectorAll("pre > code[class*=language-]").forEach(el => {
      const list = Array.from(el.classList.values());
      list.forEach(v => {
        if (v.startsWith("language-")) {
          el.classList.add(v.replace("language-", "lang-"));
        }
      });
    });
  }
  initAnchor(article);
  // enforce Mermaid processed before code block
  // this is required to prevent codeblock logic break Mermaid.
  // initMermaid will modify DOM struct make code block logic cannot process it as code block
  if (Mermaid && article.querySelector("pre > code.lang-mermaid")) {
    void initMermaid(article, heavyOpDelay);
  }
  initCodeBlockAction(article);
  if (article.querySelector("pre > code[class*=lang-]")) {
    if (Highlighter == "Prism") {
      void initPrism(article, heavyOpDelay);
    } else if (Highlighter == "Shiki") {
      void initShiki(article, heavyOpDelay);
    }
  }
  if (FancyBox && article.querySelector("img")) {
    void initFancybox(article);
  }
  if (KaTeX) {
    const count$ = countMoney(article.innerText);
    if (article.innerText.includes("$")) {
      const excludeText = Array.from(
        article.querySelectorAll<HTMLElement>(
          "script, noscript, style, textarea, pre, code, option"
        )
      )
        .map(v => v.innerText)
        .join("");
      const excluded$ = countMoney(excludeText);
      if (excluded$ < count$) {
        void initKaTeX(article, heavyOpDelay);
      }
    }
  }
}

export function init(el: HTMLElement) {
  initComments(el);
  handleImageLoading(el.querySelector(".matecho-image-loading"));
  const article = el.querySelector<HTMLElement>("article.mdui-prose");
  if (article) {
    if (el.classList.contains("slide-in")) {
      const waiting = new Promise<void>(res => {
        const cb = () => res();
        el.addEventListener("animationend", cb, { once: true });
        // Fallback timer based trigger for browser that not support animationend event
        setTimeout(() => {
          cb();
          el.removeEventListener("animationend", cb);
        }, 500);
      });
      initArticle(article, waiting);
    } else {
      initArticle(article);
    }
  }
  const password = document.querySelector<HTMLFormElement>(
    "form#matecho-password-form"
  );
  if (password) {
    handlePasswordForm(password);
  }
  return () => {
    document
      .querySelectorAll(
        "#zenuml-intersection-detector-container, #headlessui-portal-root, .mermaidTooltip, .textarea-hidden-div"
      )
      .forEach(el => el.remove());
  };
}

export { initPrism, initShiki };
