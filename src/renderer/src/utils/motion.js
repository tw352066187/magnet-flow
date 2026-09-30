import { gsap } from "gsap";
import { CustomEase } from "gsap/CustomEase";
import { Flip } from "gsap/Flip";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";

export { gsap, Flip, ScrollTrigger };

/** 1930s 橡皮管弹性卡通物理节奏 (Rubber Hose Animation Durations) */
export const DUR = {
  flash: 0.08,
  fast: 0.15,
  normal: 0.28,
  pop: 0.42,
  bounce: 0.58,
  page: 0.55,
  scroll: 0.65,
};

const FIRST_TICKET_COUNT = 8;

let registered = false;
let reducedQuery = null;

export function prefersReducedMotion() {
  if (typeof window === "undefined") {
    return false;
  }
  if (!reducedQuery) {
    reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  }
  return reducedQuery.matches;
}

export function registerMotion() {
  if (registered) {
    return;
  }
  gsap.registerPlugin(CustomEase, Flip, ScrollTrigger, ScrollToPlugin);

  // 1930s 橡皮管弹性卡通特调曲线 (Squash, Stretch, & Jelly Overshoot)
  try {
    // rubberJelly: 强力果冻回弹过冲
    CustomEase.create(
      "rubberJelly",
      "M0,0 C0.15,0.7 0.28,1.45 0.5,0.88 0.72,1.08 0.88,0.98 1,1",
    );
    // squashBounce: 落地挤压-反弹
    CustomEase.create(
      "squashBounce",
      "M0,0 C0.1,0.85 0.2,1.3 0.42,0.92 0.65,1.05 0.85,0.99 1,1",
    );
    // stampSlam: 沉重印章砸下震动
    CustomEase.create(
      "stampSlam",
      "M0,0 C0.2,1.38 0.35,1.12 0.48,0.94 0.66,1.06 0.85,0.98 1,1",
    );
    // mechanical: 机械顺滑
    CustomEase.create("mechanical", "M0,0 C0.2,0.8 0.2,1 1,1");
    // softJelly: 浅回弹，给列表补位用，过冲明显小于 rubberJelly
    CustomEase.create(
      "softJelly",
      "M0,0 C0.18,0.7 0.32,1.16 0.55,0.96 0.74,1.04 0.88,0.99 1,1",
    );
  } catch (err) {
    console.warn("[motion] CustomEase registration fallback", err);
  }

  gsap.defaults({
    ease: "rubberJelly",
    duration: DUR.normal,
  });
  gsap.config({ nullTargetWarn: false });
  registered = true;
}

// 模块加载时预先注册，确保第一时间就绪
try {
  registerMotion();
} catch {
  // 静默兜底
}

function toArray(targets) {
  if (!targets) {
    return [];
  }
  return gsap.utils.toArray(targets).filter(Boolean);
}

function fadeOnly(targets, vars = {}) {
  return gsap.from(targets, {
    opacity: 0,
    duration: DUR.fast,
    ease: "none",
    ...vars,
  });
}

/**
 * 经典橡皮管【落地挤压拉伸】(Squash & Stretch Drop)
 * 动作过程：空中拉长下落 -> 落地瞬间拍扁拉宽 -> 弹簧反弹微拉长 -> 稳重落回
 */
export function squashDrop(targets, vars = {}) {
  const els = toArray(targets);
  if (!els.length) {
    return null;
  }
  if (prefersReducedMotion()) {
    return fadeOnly(els, vars);
  }

  const { delay = 0, stagger = 0.08, onComplete } = vars;
  const tl = gsap.timeline({ delay, onComplete });

  els.forEach((el, i) => {
    const elDelay = i * stagger;
    // 初始状态：高空下落、竖向拉长、微侧倾斜
    gsap.set(el, {
      opacity: 0,
      y: -48,
      scaleX: 0.86,
      scaleY: 1.22,
      rotate: i % 2 === 0 ? -3.5 : 3.5,
      transformOrigin: "50% 100%",
      willChange: "transform,opacity",
    });

    tl.to(
      el,
      {
        opacity: 1,
        y: 6,
        scaleX: 1.18,
        scaleY: 0.82,
        rotate: 0,
        duration: 0.28,
        ease: "power2.in",
      },
      elDelay,
    )
      // 落地猛烈反弹拉伸
      .to(
        el,
        {
          y: -5,
          scaleX: 0.94,
          scaleY: 1.08,
          duration: 0.16,
          ease: "power1.out",
        },
        elDelay + 0.28,
      )
      // 弹性最终定型
      .to(
        el,
        {
          y: 0,
          scaleX: 1,
          scaleY: 1,
          duration: 0.22,
          ease: "rubberJelly",
          clearProps: "transform,will-change",
        },
        elDelay + 0.44,
      );
  });

  return tl;
}

/**
 * 【重力印章砸落】(Stamp Slam)
 * 类似橡皮大印章从空中猛砸向纸面，伴随弹性震颤定格
 */
export function stampIn(targets, vars = {}) {
  const els = toArray(targets);
  if (!els.length) {
    return null;
  }
  if (prefersReducedMotion()) {
    return fadeOnly(els, vars);
  }

  const { delay = 0, stagger = 0.06, onComplete } = vars;
  const tl = gsap.timeline({ delay, onComplete });

  els.forEach((el, i) => {
    const elDelay = i * stagger;
    gsap.set(el, {
      opacity: 0,
      scale: 1.55,
      rotate: -15,
      y: -35,
      transformOrigin: "50% 50%",
      willChange: "transform,opacity",
    });

    tl.to(
      el,
      {
        opacity: 1,
        scale: 0.88,
        rotate: 2.5,
        y: 3,
        duration: 0.24,
        ease: "power3.in",
      },
      elDelay,
    )
      .to(
        el,
        {
          scale: 1.08,
          rotate: -1.2,
          y: -2,
          duration: 0.14,
          ease: "power1.out",
        },
        elDelay + 0.24,
      )
      .to(
        el,
        {
          scale: 1,
          rotate: 0,
          y: 0,
          duration: 0.18,
          ease: "rubberJelly",
          clearProps: "transform,will-change",
        },
        elDelay + 0.38,
      );
  });

  return tl;
}

/** 画纸落台：复用 squashDrop 的轻量版，带更温润但清晰的弹跳 */
export function paperDrop(targets, vars = {}) {
  return squashDrop(targets, { stagger: 0.07, ...vars });
}

/**
 * 【放映机票根弹射翻飞】(Ticket Fling)
 * 票根仿佛从老式放映机齿轮中啪啪弹出，错落翻飞落地立正
 */
export function ticketPunch(targets, vars = {}) {
  const els = toArray(targets);
  if (!els.length) {
    return null;
  }
  if (prefersReducedMotion()) {
    return fadeOnly(els, vars);
  }

  const { delay = 0, stagger = 0.05, onComplete } = vars;
  const tl = gsap.timeline({ delay, onComplete });

  els.forEach((el, i) => {
    const elDelay = i * stagger;
    const randomRot = ((i % 5) - 2) * 3.5; // -7deg 到 +7deg 的错落角度

    gsap.set(el, {
      opacity: 0,
      y: 60,
      scale: 0.76,
      rotate: randomRot,
      transformOrigin: "50% 90%",
      willChange: "transform,opacity",
    });

    tl.to(
      el,
      {
        opacity: 1,
        y: -8,
        scale: 1.05,
        rotate: -randomRot * 0.4,
        duration: 0.26,
        ease: "power2.out",
      },
      elDelay,
    )
      .to(
        el,
        {
          y: 2,
          scale: 0.98,
          rotate: randomRot * 0.15,
          duration: 0.14,
          ease: "power1.inOut",
        },
        elDelay + 0.26,
      )
      .to(
        el,
        {
          y: 0,
          scale: 1,
          rotate: 0,
          duration: 0.18,
          ease: "rubberJelly",
          clearProps: "transform,will-change",
        },
        elDelay + 0.4,
      );
  });

  return tl;
}

/**
 * 【胶卷横向滑入】(Film Strip Slide In)
 * 给横向滚动行用：卡片从右侧连珠滑入，轻微旋转后橡皮筋定住。
 * 纵向位移为 0，不会被横向滚动容器的 overflow-y 裁剪。
 */
export function slideRowIn(targets, vars = {}) {
  const els = toArray(targets);
  if (!els.length) {
    return null;
  }
  if (prefersReducedMotion()) {
    return fadeOnly(els, vars);
  }

  const { delay = 0, stagger = 0.06, onComplete } = vars;
  const tl = gsap.timeline({ delay, onComplete });

  els.forEach((el, i) => {
    const pos = i * stagger;
    gsap.set(el, {
      opacity: 0,
      x: 64,
      rotate: 4,
      scale: 0.9,
      transformOrigin: "50% 50%",
      willChange: "transform,opacity",
    });

    tl.to(
      el,
      {
        opacity: 1,
        x: -8,
        rotate: -1.5,
        scale: 1.02,
        duration: 0.26,
        ease: "power2.out",
      },
      pos,
    )
      .to(
        el,
        {
          x: 3,
          rotate: 0.6,
          scale: 0.99,
          duration: 0.12,
          ease: "power1.inOut",
        },
        pos + 0.26,
      )
      .to(
        el,
        {
          x: 0,
          rotate: 0,
          scale: 1,
          duration: 0.18,
          ease: "rubberJelly",
          clearProps: "transform,will-change",
        },
        pos + 0.38,
      );
  });

  return tl;
}

/**
 * 【档案抽屉拉出】(File Drawer Pull)
 * 给纵向宽行列表用：卡片从左侧像抽屉一样被拉出来，拉过头再顶回去定住。
 */
export function drawerPull(targets, vars = {}) {
  const els = toArray(targets);
  if (!els.length) {
    return null;
  }
  if (prefersReducedMotion()) {
    return fadeOnly(els, vars);
  }

  const { delay = 0, stagger = 0.06, onComplete } = vars;
  const tl = gsap.timeline({ delay, onComplete });

  els.forEach((el, i) => {
    const pos = i * stagger;
    gsap.set(el, {
      opacity: 0,
      x: -120,
      scale: 0.97,
      transformOrigin: "0% 50%",
      willChange: "transform,opacity",
    });

    tl.to(
      el,
      {
        opacity: 1,
        x: 8,
        scale: 1,
        duration: 0.28,
        ease: "power3.out",
      },
      pos,
    )
      .to(
        el,
        {
          x: -3,
          duration: 0.12,
          ease: "power1.inOut",
        },
        pos + 0.28,
      )
      .to(
        el,
        {
          x: 0,
          duration: 0.2,
          ease: "rubberJelly",
          clearProps: "transform,will-change",
        },
        pos + 0.4,
      );
  });

  return tl;
}

/**
 * 【多米诺翻牌】(Domino Flip)
 * 给纵向宽行列表用：卡片绕上沿从 -75° 翻下来立住，像台历翻页依次翻倒。
 * 透视写在卡片自身的 transformPerspective 上，不挂到父列表，
 * 避免和旁边还在 Flip 的卡片抢坐标系。
 */
export function dominoFlip(targets, vars = {}) {
  const els = toArray(targets);
  if (!els.length) {
    return null;
  }
  if (prefersReducedMotion()) {
    return fadeOnly(els, vars);
  }

  const { delay = 0, stagger = 0.08, onComplete } = vars;
  const tl = gsap.timeline({ delay, onComplete });

  els.forEach((el, i) => {
    const pos = i * stagger;
    gsap.set(el, {
      opacity: 0,
      rotateX: -75,
      y: -18,
      transformOrigin: "50% 0%",
      transformPerspective: 900,
      willChange: "transform,opacity",
    });

    tl.to(
      el,
      {
        opacity: 1,
        rotateX: 8,
        y: 4,
        duration: 0.3,
        ease: "power2.out",
      },
      pos,
    )
      .to(
        el,
        {
          rotateX: -4,
          y: -2,
          duration: 0.12,
          ease: "power1.inOut",
        },
        pos + 0.3,
      )
      .to(
        el,
        {
          rotateX: 0,
          y: 0,
          duration: 0.2,
          ease: "rubberJelly",
          clearProps: "transform,will-change",
        },
        pos + 0.42,
      );
  });

  return tl;
}

/**
 * 【多米诺收牌】(Domino Fold)
 * 源卡绕上沿折回去淡出，作为 dominoFlip 的退场。
 */
export function dominoFold(targets, vars = {}) {
  const els = toArray(targets);
  if (!els.length) {
    return null;
  }
  if (prefersReducedMotion()) {
    return gsap.to(els, {
      opacity: 0,
      duration: DUR.fast,
      ease: "none",
      ...vars,
    });
  }

  const { delay = 0, stagger = 0.03, onComplete } = vars;
  const tl = gsap.timeline({ delay, onComplete });

  els.forEach((el, i) => {
    gsap.set(el, {
      transformOrigin: "50% 0%",
      transformPerspective: 900,
      willChange: "transform,opacity",
    });
    tl.to(
      el,
      {
        opacity: 0,
        rotateX: 70,
        y: -12,
        duration: 0.26,
        ease: "power2.in",
      },
      i * stagger,
    );
  });

  return tl;
}

function splitListEls(elements) {
  const list = toArray(elements);
  return {
    cards: list.filter((el) => el.classList.contains("torrent_card")),
    boxes: list.filter((el) => el.classList.contains("quality_fieldset")),
  };
}

/** Flip / 翻牌写在元素上的内联样式。直接 kill 不会卸掉，必须显式清。 */
const SOURCE_MOTION_PROPS = [
  "transform",
  "transformOrigin",
  "translate",
  "rotate",
  "scale",
  "opacity",
  "willChange",
  "position",
  "top",
  "left",
  "right",
  "width",
  "height",
  "minWidth",
  "minHeight",
  "maxWidth",
  "maxHeight",
  "zIndex",
  "transition",
].join(",");

function clearSourceMotionStyles(targets) {
  const els = toArray(targets);
  if (!els.length) {
    return;
  }
  gsap.set(els, { clearProps: SOURCE_MOTION_PROPS });
  const parents = new Set();
  els.forEach((el) => {
    if (el.parentElement) {
      parents.add(el.parentElement);
    }
  });
  parents.forEach((parent) => {
    if (parent.dataset?.dominoPerspective) {
      delete parent.dataset.dominoPerspective;
    }
    gsap.set(parent, { clearProps: "perspective" });
  });
}

/**
 * 把进行中的源列表动画收到终点并卸掉半程样式。
 * 直接 kill 会留下 position / 宽高 / rotateX，下一次 Flip 会当成原始样式，
 * 播完再写回去，卡片就停在半路。
 */
export function settleSourceListMotion(timeline, targets) {
  const els = toArray(targets);
  if (timeline && timeline.progress() < 1) {
    timeline.progress(1);
  }
  if (els.length) {
    Flip.killFlipsOf(els);
    gsap.killTweensOf(els);
  }
  timeline?.kill();
  clearSourceMotionStyles(els);
}

function trackSourceListMotion(timeline, targets) {
  if (!timeline) {
    return null;
  }
  const prevComplete = timeline.eventCallback("onComplete");
  timeline.eventCallback("onComplete", () => {
    if (typeof prevComplete === "function") {
      prevComplete();
    }
    clearSourceMotionStyles(targets);
  });
  return timeline;
}

/** 拍下源列表当前位置，供筛选/排序后 Flip */
export function captureFlipState(targets) {
  const els = toArray(targets);
  if (!els.length || prefersReducedMotion()) {
    return null;
  }
  return Flip.getState(els);
}

/**
 * 【源列表：筛选折走 / 排序滑位】
 * 留下的卡从旧坐标滑到新坐标；筛掉的走 onLeave 折牌；新出现的走 onEnter 翻下。
 */
export function playSourceListFlip(state, targets, vars = {}) {
  const els = toArray(targets);
  if (prefersReducedMotion()) {
    return null;
  }
  if (!state) {
    return trackSourceListMotion(
      dominoFlip(
        els.filter((el) => el.classList.contains("torrent_card")),
        {
          stagger: 0.05,
          ...vars,
        },
      ),
      els,
    );
  }

  return trackSourceListMotion(
    Flip.from(state, {
      targets: els,
      absolute: true,
      absoluteOnLeave: true,
      nested: true,
      duration: 0.5,
      ease: "softJelly",
      stagger: 0.01,
      onEnter: (elements) => {
        const { cards, boxes } = splitListEls(elements);
        const tl = gsap.timeline();
        if (boxes.length) {
          tl.from(
            boxes,
            {
              opacity: 0,
              duration: 0.22,
              ease: "power1.out",
            },
            0,
          );
        }
        if (cards.length) {
          const enter = dominoFlip(cards, { stagger: 0.04 });
          if (enter) {
            tl.add(enter, 0);
          }
        }
        return tl.duration() ? tl : null;
      },
      onLeave: (elements) => {
        const { cards, boxes } = splitListEls(elements);
        const tl = gsap.timeline();
        if (boxes.length) {
          tl.to(
            boxes,
            {
              opacity: 0,
              duration: 0.22,
              ease: "power2.in",
            },
            0,
          );
        }
        if (cards.length) {
          const fold = dominoFold(cards, { stagger: 0.03 });
          if (fold) {
            tl.add(fold, 0);
          }
        }
        return tl;
      },
      ...vars,
    }),
    els,
  );
}

/**
 * Vue `<Transition mode="out-in" :css="false">` 不能在 leave/enter 钩子里同步 done。
 * 同步结束时卸节点会读到 null.parentNode，列表和空状态都挂不上，后续点击也不再刷新。
 * 有动画时等 onComplete；没有动画时推到下一帧再结束。
 */
function settleJsTransition(done) {
  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    done?.();
  };
  return {
    finish,
    defer() {
      requestAnimationFrame(finish);
    },
  };
}

/** Transition @leave：整表卸下（筛空）时把还在的源卡折走 */
export function sourceListLeave(el, done) {
  const { finish, defer } = settleJsTransition(done);
  const cards = el?.querySelectorAll?.(".torrent_card");
  if (!cards?.length || prefersReducedMotion()) {
    defer();
    return null;
  }
  return dominoFold(cards, { stagger: 0.03, onComplete: finish });
}

/** Transition @enter：空态轻淡入；源列表入场交给组件内部 Flip */
export function sourceListEnter(el, done) {
  const { finish, defer } = settleJsTransition(done);
  if (
    !el ||
    el.classList.contains("quality_groups") ||
    prefersReducedMotion()
  ) {
    defer();
    return null;
  }
  return gsap.fromTo(
    el,
    { opacity: 0, y: 8 },
    {
      opacity: 1,
      y: 0,
      duration: 0.22,
      ease: "power1.out",
      onComplete: finish,
      clearProps: "transform",
    },
  );
}

/**
 * 【墨水晕开】(Ink Bloom)
 * 给纵向宽行列表用：卡片从虚影 + 模糊中晕开变清晰，像墨水滴进纸里。
 * 注意：blur 逐帧渲染比纯位移贵，20+ 张卡时低端机可能掉帧。
 */
export function inkBloom(targets, vars = {}) {
  const els = toArray(targets);
  if (!els.length) {
    return null;
  }
  if (prefersReducedMotion()) {
    return fadeOnly(els, vars);
  }

  const { delay = 0, stagger = 0.07, onComplete } = vars;
  const tl = gsap.timeline({ delay, onComplete });

  els.forEach((el, i) => {
    const pos = i * stagger;
    gsap.set(el, {
      opacity: 0,
      scale: 0.85,
      filter: "blur(6px)",
      transformOrigin: "50% 50%",
      willChange: "transform,opacity,filter",
    });

    tl.to(
      el,
      {
        opacity: 1,
        scale: 1.02,
        filter: "blur(0px)",
        duration: 0.3,
        ease: "power2.out",
      },
      pos,
    ).to(
      el,
      {
        scale: 1,
        duration: 0.15,
        ease: "rubberJelly",
        clearProps: "transform,will-change,filter",
      },
      pos + 0.3,
    );
  });

  return tl;
}

/** 钟摆左右晃动 (Pendulum Wobble) */
export function wobble(targets, vars = {}) {
  const els = toArray(targets);
  if (!els.length || prefersReducedMotion()) {
    return null;
  }
  const tl = gsap.timeline({ ...vars });
  tl.to(els, { rotate: -12, duration: 0.12, ease: "power1.out" })
    .to(els, { rotate: 9, duration: 0.14, ease: "power1.inOut" })
    .to(els, { rotate: -5, duration: 0.14, ease: "power1.inOut" })
    .to(els, { rotate: 2, duration: 0.12, ease: "power1.inOut" })
    .to(els, {
      rotate: 0,
      duration: 0.14,
      ease: "rubberJelly",
      clearProps: "transform",
    });
  return tl;
}

/**
 * 【整页手风琴弹跳入场】(Page Pop In)
 * 页头先探头下落，正文主要卡片带明显的落地挤压反弹，层次极分明！
 */
export function playPageEnter(root) {
  if (!root) {
    return;
  }
  if (prefersReducedMotion()) {
    fadeOnly(root);
    return;
  }

  const header = root.querySelector(".page_header");
  const enters = [...root.querySelectorAll(".motion_enter")].filter(
    (el) => !el.classList.contains("empty_state"),
  );

  const tl = gsap.timeline();

  if (header) {
    gsap.set(header, { willChange: "transform,opacity" });
    tl.from(
      header,
      {
        opacity: 0,
        y: -30,
        scaleY: 1.15,
        scaleX: 0.95,
        duration: 0.35,
        ease: "rubberJelly",
        clearProps: "transform,will-change",
      },
      0,
    );
  }

  if (enters.length) {
    squashDrop(enters, {
      stagger: 0.08,
      delay: 0.08,
    });
  }
}

/**
 * 【选源抽屉：票根翻飞】(Ticket Fling v2)
 * 顶部轻量淡入定场（顶栏 / Hero 整块 / 工具栏只做位移+透明度），
 * 合集包 / 空态仍走票根翻飞。分集卡、源列表数据后到，由各自列表自治，不在此列。
 * 与抽屉滑入同步播放，不再延迟等待。
 */
export function playDrawerEnter(viewport, options = {}) {
  if (!viewport) {
    return null;
  }
  if (prefersReducedMotion()) {
    return fadeOnly(viewport, { duration: DUR.fast });
  }

  const drawerRoot = viewport.closest?.(".arco-drawer");
  const topbar =
    drawerRoot?.querySelector(".tc_drawer_topbar") ||
    document.querySelector(".vintage_torrent_drawer .tc_drawer_topbar");
  const hero = viewport.querySelector(".tc_hero_section");
  const toolbar = viewport.querySelector(
    ".source_toolbar_wrap .source_toolbar",
  );
  const toolbarPills = [
    ...viewport.querySelectorAll(
      ".source_toolbar_wrap .pill_btn, .source_toolbar_wrap .remote_search_btn",
    ),
  ];
  const main = viewport.querySelector(".tc_main_section");
  const sectionHead = main?.querySelector(
    ".episodes_section_head, .movie_section_head",
  );
  // 合集包 / 空态仍跟抽屉入场走；季海报、分集卡、源列表各自自治
  const flingCards = [];
  const packCard = main?.querySelector(".season_pack_card");
  if (packCard) {
    flingCards.push(packCard);
  }
  const stateBox = viewport.querySelector(
    ".sources_loading_state, .sources_empty_box",
  );
  if (stateBox) {
    flingCards.push(stateBox);
  }

  gsap.killTweensOf(
    [topbar, hero, toolbar, sectionHead, ...toolbarPills, ...flingCards].filter(
      Boolean,
    ),
  );
  // 顶部淡入块提前分层（clearProps:"all" 会顺带清除 will-change）
  gsap.set(
    [topbar, hero, toolbar, sectionHead, ...toolbarPills].filter(Boolean),
    { willChange: "transform,opacity" },
  );

  const tl = gsap.timeline({
    defaults: { ease: "power2.out" },
    delay: options.delay ?? 0,
    onComplete: options.onComplete,
  });

  // 顶部三段：轻淡入定场，不抢票根风头
  if (topbar) {
    tl.from(topbar, { opacity: 0, y: -8, duration: 0.2, clearProps: "all" }, 0);
  }
  if (hero) {
    tl.from(hero, { opacity: 0, y: 12, duration: 0.24, clearProps: "all" }, 0);
  }
  // 工具栏动内层卡片，不动 sticky 包装层
  if (toolbar) {
    tl.from(
      toolbar,
      { opacity: 0, y: 12, duration: 0.22, clearProps: "all" },
      0.06,
    );
  }
  if (toolbarPills.length) {
    tl.from(
      toolbarPills,
      {
        opacity: 0,
        y: 8,
        scale: 0.9,
        duration: 0.2,
        stagger: 0.03,
        ease: "rubberJelly",
        clearProps: "all",
      },
      0.1,
    );
  }
  if (sectionHead) {
    tl.from(
      sectionHead,
      { opacity: 0, y: 10, duration: 0.2, clearProps: "all" },
      0.12,
    );
  }

  // 票根连珠翻飞：与 ticketPunch 同关键帧，并进主时间轴
  flingCards.forEach((el, i) => {
    const pos = 0.14 + i * 0.05;
    const randomRot = ((i % 5) - 2) * 3.5;
    gsap.set(el, {
      opacity: 0,
      y: 60,
      scale: 0.76,
      rotate: randomRot,
      transformOrigin: "50% 90%",
      willChange: "transform,opacity",
    });
    tl.to(
      el,
      {
        opacity: 1,
        y: -8,
        scale: 1.05,
        rotate: -randomRot * 0.4,
        duration: 0.26,
        ease: "power2.out",
      },
      pos,
    )
      .to(
        el,
        {
          y: 2,
          scale: 0.98,
          rotate: randomRot * 0.15,
          duration: 0.14,
          ease: "power1.inOut",
        },
        pos + 0.26,
      )
      .to(
        el,
        {
          y: 0,
          scale: 1,
          rotate: 0,
          duration: 0.18,
          ease: "rubberJelly",
          clearProps: "transform,will-change",
        },
        pos + 0.4,
      );
  });

  return tl;
}

/**
 * 【空状态：疯狂卡通弹簧表演】(Cartoon Spring Puppet)
 * 胶带啪地贴上 -> 图标像弹簧玩偶一样夸张弹射摇摆 -> 文案展开 -> 按钮像连珠炮一样冒出
 */
export function emptyStateIn(root) {
  if (!root) {
    return null;
  }
  if (prefersReducedMotion()) {
    return fadeOnly(root);
  }

  const tape = root.querySelector(".empty_tape");
  const icon = root.querySelector(".empty_icon_box");
  const title = root.querySelector(".empty_title");
  const desc = root.querySelector(".empty_desc");
  const actions = root.querySelectorAll(
    ".empty_actions .empty_btn, .empty_actions .arco-btn",
  );

  gsap.set([root, tape, icon, title, desc, ...actions].filter(Boolean), {
    willChange: "transform,opacity",
  });

  const tl = gsap.timeline();

  // 容器本身先从地面弹起
  tl.from(
    root,
    {
      opacity: 0,
      y: 28,
      scaleX: 0.92,
      scaleY: 1.08,
      duration: 0.35,
      ease: "rubberJelly",
      clearProps: "transform,will-change",
    },
    0,
  );

  // 胶带猛力斜向拍击贴合
  if (tape) {
    tl.fromTo(
      tape,
      {
        opacity: 0,
        y: -28,
        rotate: 24,
        scale: 1.45,
      },
      {
        opacity: 1,
        y: 0,
        rotate: 1.2,
        scale: 1,
        duration: 0.32,
        ease: "stampSlam",
        clearProps: "transform,will-change",
      },
      0.08,
    );
  }

  // 图标盒像弹簧人偶一样夸张三段弹跳 + 剧烈摇晃
  if (icon) {
    tl.fromTo(
      icon,
      {
        opacity: 0,
        scale: 0.2,
        rotate: -28,
        y: -20,
      },
      {
        opacity: 1,
        scale: 1.35,
        rotate: 12,
        y: 4,
        duration: 0.26,
        ease: "power2.out",
      },
      0.12,
    )
      .to(
        icon,
        {
          scale: 0.88,
          rotate: -6,
          y: -4,
          duration: 0.16,
          ease: "power1.inOut",
        },
        0.38,
      )
      .to(
        icon,
        {
          scale: 1,
          rotate: -3,
          y: 0,
          duration: 0.24,
          ease: "rubberJelly",
          clearProps: "transform,will-change",
        },
        0.54,
      );
  }

  if (title) {
    tl.from(
      title,
      {
        opacity: 0,
        y: 14,
        scale: 0.94,
        duration: 0.22,
        ease: "rubberJelly",
        clearProps: "will-change",
      },
      0.28,
    );
  }

  if (desc) {
    tl.from(
      desc,
      {
        opacity: 0,
        y: 10,
        duration: 0.24,
        ease: "power1.out",
        clearProps: "will-change",
      },
      0.34,
    );
  }

  if (actions.length) {
    tl.from(
      actions,
      {
        opacity: 0,
        scale: 0.6,
        y: 18,
        stagger: 0.08,
        duration: 0.38,
        ease: "rubberJelly",
        clearProps: "transform,will-change",
      },
      0.4,
    );
  }

  return tl;
}

/** 切页短促胶片曝光（保留用于平滑主容器） */
export function playFilmFlash(el) {
  if (!el || prefersReducedMotion()) {
    return null;
  }
  return gsap.fromTo(
    el,
    { opacity: 0.45 },
    { opacity: 0, duration: DUR.flash * 2, ease: "none" },
  );
}

/**
 * 仅动画新出现的节点
 */
export function animateFresh(elements, seen, getKey, preset, vars) {
  const els = toArray(elements);
  const liveKeys = new Set();
  const fresh = [];
  for (const el of els) {
    const key = getKey(el);
    liveKeys.add(key);
    if (!seen.has(key)) {
      seen.add(key);
      fresh.push(el);
    }
  }
  for (const key of [...seen]) {
    if (!liveKeys.has(key)) {
      seen.delete(key);
    }
  }
  if (fresh.length) {
    preset(fresh, vars);
  }
  return fresh;
}

/** 票根网格入场 */
export function punchTicketGrid(cards, seen, getKey, scroller, ctx) {
  const els = toArray(cards);
  const liveKeys = new Set();
  const fresh = [];
  for (const el of els) {
    const key = getKey(el);
    liveKeys.add(key);
    if (!seen.has(key)) {
      seen.add(key);
      fresh.push(el);
    }
  }
  for (const key of [...seen]) {
    if (!liveKeys.has(key)) {
      seen.delete(key);
    }
  }

  const isAppend = fresh.length < els.length;
  if (!isAppend) {
    ctx?.revert();
  }
  if (!fresh.length) {
    return;
  }

  if (isAppend || prefersReducedMotion() || !scroller) {
    ticketPunch(fresh, { stagger: 0.045 });
    return;
  }

  const immediate = fresh.slice(0, FIRST_TICKET_COUNT);
  const rest = fresh.slice(FIRST_TICKET_COUNT);
  ticketPunch(immediate, { stagger: 0.045 });
  if (!rest.length || !ctx) {
    return;
  }
  ctx.add(() => {
    // 整组共用一个 batch 触发器，同屏进入的卡连珠翻飞，滚动回调只剩 1 个
    ScrollTrigger.batch(rest, {
      scroller,
      start: "top 92%",
      once: true,
      onEnter: (batch) => ticketPunch(batch, { stagger: 0.045 }),
    });
  });
}

/** 滚动视口到顶部 */
export function scrollElementToTop(scroller, duration = DUR.scroll) {
  if (!scroller) {
    return null;
  }
  if (prefersReducedMotion()) {
    scroller.scrollTop = 0;
    return null;
  }
  return gsap.to(scroller, {
    scrollTo: { y: 0 },
    duration,
    ease: "mechanical",
  });
}
