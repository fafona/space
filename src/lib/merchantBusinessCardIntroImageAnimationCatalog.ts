/** One-shot motion presets. Only literal catalog entries are used to generate CSS. */
function entrance<const Id extends string, const Label extends string>(
  id: Id,
  label: Label,
  easing: string,
  frames: string,
) {
  const animationName = `faolla-card-intro-${id}` as const;
  return { id, label, animationName, easing, keyframes: `@keyframes ${animationName} { ${frames} }` } as const;
}

export const MERCHANT_BUSINESS_CARD_INTRO_ANIMATION_GROUPS = [
  {
    id: "classic",
    label: "经典入场",
    effects: [
      // Keep the five original identifiers, keyframes and easings for existing cards.
      entrance("fade", "淡入", "ease-out",
        "from { opacity: 0; } to { opacity: 1; }"),
      entrance("rise", "向上浮入", "cubic-bezier(.18,.72,.23,1)",
        "from { opacity: 0; transform: translateY(min(8%, 56px)); } to { opacity: 1; transform: none; }"),
      entrance("zoom", "轻微推近", "ease-out",
        "from { opacity: .32; transform: scale(.9); } to { opacity: 1; transform: none; }"),
      entrance("slide", "横向滑入", "cubic-bezier(.18,.72,.23,1)",
        "from { opacity: 0; transform: translateX(min(14%, 100px)); } to { opacity: 1; transform: none; }"),
      entrance("wipe", "幕布揭开", "cubic-bezier(.25,.7,.25,1)",
        "from { clip-path: inset(0 100% 0 0); opacity: .7; } to { clip-path: inset(0); opacity: 1; }"),
    ],
  },
  {
    id: "camera",
    label: "镜头质感",
    effects: [
      entrance("lens-focus", "由虚到实", "cubic-bezier(.22,.68,.26,1)",
        "0% { opacity: .12; filter: blur(12px); } 48% { opacity: .78; filter: blur(5px); } 100% { opacity: 1; filter: blur(0); }"),
      entrance("soft-bloom", "雾光绽放", "ease-out",
        "0% { opacity: .28; filter: blur(6px) brightness(1.12) contrast(.78); transform: scale(1.04); } 48% { opacity: .87; filter: blur(3px) brightness(1.24) contrast(.88); transform: scale(1.02); } 100% { opacity: 1; filter: blur(0) brightness(1) contrast(1); transform: scale(1); }"),
      entrance("exposure-recover", "曝光回落", "cubic-bezier(.23,.66,.29,1)",
        "0% { opacity: .82; filter: brightness(1.48) contrast(.82); } 52% { opacity: 1; filter: brightness(1.13) contrast(.96); } 100% { opacity: 1; filter: brightness(1) contrast(1); }"),
      entrance("dolly-out", "特写拉远", "cubic-bezier(.16,.71,.24,1)",
        "from { opacity: .66; transform-origin: 72% 45%; transform: translateX(4%) scale(1.2); } to { opacity: 1; transform-origin: 72% 45%; transform: translateX(0) scale(1); }"),
      entrance("tracking-shot", "横移运镜", "ease-in-out",
        "0% { opacity: .38; transform: translate(-7%, 1%) scale(1.16); } 55% { opacity: .94; transform: translate(3%, -2%) scale(1.08); } 100% { opacity: 1; transform: translate(0, 0) scale(1); }"),
      entrance("cinema-scope", "宽银幕展开", "cubic-bezier(.24,.62,.22,1)",
        "0% { opacity: .46; clip-path: inset(36% 0); transform: scale(1.06); } 48% { opacity: .92; clip-path: inset(21% 0); transform: scale(1.035); } 100% { opacity: 1; clip-path: inset(0); transform: scale(1); }"),
      entrance("low-angle", "仰拍抬镜", "cubic-bezier(.24,.68,.27,1)",
        "0% { opacity: .14; transform-origin: 50% 87%; transform: perspective(820px) rotateX(27deg) translateY(9%) scale(1.08); } 58% { opacity: .85; transform-origin: 50% 87%; transform: perspective(820px) rotateX(6deg) translateY(2%) scale(1.02); } 100% { opacity: 1; transform-origin: 50% 87%; transform: perspective(820px) rotateX(0) translateY(0) scale(1); }"),
    ],
  },
  {
    id: "travel",
    label: "位移节奏",
    effects: [
      entrance("fall-settle", "落下回稳", "cubic-bezier(.22,.64,.26,1)",
        "0% { opacity: 0; transform: translateY(-14%) scaleY(1.05); } 57% { opacity: .96; transform: translateY(3%) scaleY(.95); } 80% { opacity: 1; transform: translateY(-1.5%) scaleY(1.01); } 100% { opacity: 1; transform: translateY(0) scaleY(1); }"),
      entrance("diagonal-arc", "斜向弧入", "cubic-bezier(.21,.57,.23,1)",
        "0% { opacity: 0; transform: translate(18%, 11%) rotate(9deg) scale(.93); } 48% { opacity: .71; transform: translate(7%, -4%) rotate(-2deg) scale(.98); } 100% { opacity: 1; transform: translate(0, 0) rotate(0) scale(1); }"),
      entrance("circular-drift", "绕弧归位", "ease-in-out",
        "0% { opacity: .16; transform: translate(-11%, 7%) scale(.91); } 34% { opacity: .58; transform: translate(-9%, -8%) scale(.96); } 69% { opacity: .89; transform: translate(4%, -5%) scale(1.01); } 100% { opacity: 1; transform: translate(0, 0) scale(1); }"),
      entrance("lateral-rebound", "侧滑回弹", "cubic-bezier(.18,.59,.22,1)",
        "0% { opacity: 0; transform: translateX(-22%) skewX(8deg); } 60% { opacity: 1; transform: translateX(4%) skewX(-4deg); } 80% { opacity: 1; transform: translateX(-1.5%) skewX(1deg); } 100% { opacity: 1; transform: translateX(0) skewX(0); }"),
      entrance("step-slide", "阶梯滑入", "steps(3, end)",
        "0% { opacity: .05; transform: translate(-11%, 13%); } 36% { opacity: .56; transform: translate(-11%, 4%); } 69% { opacity: .86; transform: translate(-3%, 4%); } 100% { opacity: 1; transform: translate(0, 0); }"),
      entrance("corner-snap", "折线切入", "cubic-bezier(.28,.65,.25,1)",
        "0% { opacity: .12; transform: translate(15%, -12%) scale(.94); } 45% { opacity: .78; transform: translate(0, -12%) scale(.94); } 75% { opacity: .97; transform: translate(0, 1%) scale(1.015); } 100% { opacity: 1; transform: translate(0, 0) scale(1); }"),
      entrance("air-glide", "轻盈漂入", "cubic-bezier(.21,.52,.33,1)",
        "0% { opacity: 0; transform: translate(-5%, 10%) rotate(-5deg) scale(.98); } 38% { opacity: .71; transform: translate(2%, 3%) rotate(3deg) scale(1); } 72% { opacity: .96; transform: translate(-1%, -2%) rotate(-1deg) scale(1); } 100% { opacity: 1; transform: translate(0, 0) rotate(0) scale(1); }"),
    ],
  },
  {
    id: "spring",
    label: "弹性与变形",
    effects: [
      entrance("spring-pop", "弹出回稳", "cubic-bezier(.24,.69,.32,1)",
        "0% { opacity: 0; transform: scale(.7); } 52% { opacity: .98; transform: scale(1.07); } 80% { opacity: 1; transform: scale(.98); } 100% { opacity: 1; transform: scale(1); }"),
      entrance("squash-rise", "压扁起身", "cubic-bezier(.26,.65,.28,1)",
        "0% { opacity: .2; transform-origin: center bottom; transform: scale(1.08, .55); } 62% { opacity: .96; transform-origin: center bottom; transform: scale(.98, 1.07); } 100% { opacity: 1; transform-origin: center bottom; transform: scale(1, 1); }"),
      entrance("vertical-unfold", "竖向舒展", "cubic-bezier(.25,.52,.29,1)",
        "0% { opacity: .34; transform: scale(.79, .2); } 46% { opacity: .77; transform: scale(.83, .91); } 74% { opacity: .97; transform: scale(.97, 1.02); } 100% { opacity: 1; transform: scale(1, 1); }"),
      entrance("rubber-pull", "橡皮拉伸", "cubic-bezier(.23,.65,.27,1)",
        "0% { opacity: .22; transform-origin: left center; transform: scaleX(.48) skewY(-5deg); } 55% { opacity: .91; transform-origin: left center; transform: scaleX(1.08) skewY(2deg); } 77% { opacity: 1; transform-origin: left center; transform: scaleX(.965) skewY(-1deg); } 100% { opacity: 1; transform-origin: left center; transform: scaleX(1) skewY(0); }"),
      entrance("jelly-settle", "果冻晃动", "ease-out",
        "0% { opacity: .26; transform: scale(.91, .78) skewX(-6deg); } 37% { opacity: .81; transform: scale(1.06, .94) skewX(5deg); } 64% { opacity: .96; transform: scale(.96, 1.05) skewX(-3deg); } 83% { opacity: 1; transform: scale(1.025, .98) skewX(1deg); } 100% { opacity: 1; transform: scale(1, 1) skewX(0); }"),
      entrance("double-beat", "双拍亮相", "ease-in-out",
        "0% { opacity: .06; transform: scale(.86); } 32% { opacity: .81; transform: scale(1.025); } 48% { opacity: .91; transform: scale(.96); } 72% { opacity: 1; transform: scale(1.045); } 100% { opacity: 1; transform: scale(1); }"),
    ],
  },
  {
    id: "rotation",
    label: "翻转与立体",
    effects: [
      entrance("book-flip", "书页翻开", "cubic-bezier(.2,.65,.22,1)",
        "0% { opacity: .18; transform-origin: left center; transform: perspective(900px) rotateY(-77deg); } 66% { opacity: .91; transform-origin: left center; transform: perspective(900px) rotateY(5deg); } 100% { opacity: 1; transform-origin: left center; transform: perspective(900px) rotateY(0); }"),
      entrance("side-roll", "侧滚亮相", "cubic-bezier(.26,.48,.22,1)",
        "0% { opacity: .06; transform-origin: 30% 65%; transform: translateX(-16%) rotate(-62deg) scale(.77); } 59% { opacity: .94; transform-origin: 30% 65%; transform: translateX(2%) rotate(5deg) scale(1.015); } 100% { opacity: 1; transform-origin: 30% 65%; transform: translateX(0) rotate(0) scale(1); }"),
      entrance("paper-curl", "纸角卷展", "cubic-bezier(.25,.59,.27,1)",
        "0% { opacity: .26; clip-path: polygon(0 0, 52% 0, 33% 100%, 0 100%); transform-origin: left center; transform: perspective(850px) rotateY(28deg) skewY(-5deg); } 62% { opacity: .91; clip-path: polygon(0 0, 95% 0, 83% 100%, 0 100%); transform-origin: left center; transform: perspective(850px) rotateY(-6deg) skewY(2deg); } 100% { opacity: 1; clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%); transform-origin: left center; transform: perspective(850px) rotateY(0) skewY(0); }"),
      entrance("dual-axis", "双轴转正", "ease-out",
        "0% { opacity: .1; transform: perspective(720px) rotateX(-36deg) rotateY(39deg) scale(.88); } 52% { opacity: .81; transform: perspective(720px) rotateX(6deg) rotateY(12deg) scale(.98); } 100% { opacity: 1; transform: perspective(720px) rotateX(0) rotateY(0) scale(1); }"),
      entrance("top-hinge", "顶部翻板", "cubic-bezier(.2,.55,.31,1)",
        "0% { opacity: .25; transform-origin: center top; transform: perspective(700px) rotateX(-82deg); } 58% { opacity: .9; transform-origin: center top; transform: perspective(700px) rotateX(11deg); } 84% { opacity: 1; transform-origin: center top; transform: perspective(700px) rotateX(-3deg); } 100% { opacity: 1; transform-origin: center top; transform: perspective(700px) rotateX(0); }"),
      entrance("origami-open", "折纸打开", "ease-in-out",
        "0% { opacity: .24; clip-path: polygon(12% 22%, 58% 10%, 87% 68%, 29% 92%); transform: perspective(760px) rotate3d(1, 1, 0, 53deg) scale(.83); } 58% { opacity: .86; clip-path: polygon(0 8%, 90% 0, 100% 91%, 9% 100%); transform: perspective(760px) rotate3d(1, 1, 0, -7deg) scale(.97); } 100% { opacity: 1; clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%); transform: perspective(760px) rotate3d(1, 1, 0, 0deg) scale(1); }"),
    ],
  },
  {
    id: "mask",
    label: "遮罩揭幕",
    effects: [
      entrance("round-aperture", "圆形开场", "cubic-bezier(.27,.62,.25,1)",
        "0% { opacity: .67; clip-path: circle(0 at 50% 50%); } 100% { opacity: 1; clip-path: circle(71% at 50% 50%); }"),
      entrance("split-curtain", "双帘向两侧打开", "cubic-bezier(.22,.64,.24,1)",
        "0% { opacity: .56; clip-path: inset(0 50%); } 100% { opacity: 1; clip-path: inset(0 0); }"),
      entrance("diagonal-mask", "斜幕扫开", "cubic-bezier(.24,.58,.21,1)",
        "0% { opacity: .75; clip-path: polygon(0 0, 1% 0, 0 1%, 0 100%); } 62% { opacity: .95; clip-path: polygon(0 0, 100% 0, 55% 100%, 0 100%); } 100% { opacity: 1; clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%); }"),
      entrance("diamond-reveal", "菱形展开", "cubic-bezier(.24,.59,.28,1)",
        "0% { opacity: .72; clip-path: polygon(50% 49%, 51% 50%, 50% 51%, 49% 50%); } 100% { opacity: 1; clip-path: polygon(50% -52%, 152% 50%, 50% 152%, -52% 50%); }"),
      entrance("zigzag-reveal", "锯齿揭幕", "ease-in-out",
        "0% { opacity: .7; clip-path: polygon(0 0, 100% 0, 100% 0, 77% 9%, 58% 0, 38% 9%, 19% 0, 0 9%); } 65% { opacity: .94; clip-path: polygon(0 0, 100% 0, 100% 68%, 77% 82%, 58% 68%, 38% 82%, 19% 68%, 0 82%); } 100% { opacity: 1; clip-path: polygon(0 0, 100% 0, 100% 100%, 77% 100%, 58% 100%, 38% 100%, 19% 100%, 0 100%); }"),
      entrance("corner-fan", "扇面展开", "cubic-bezier(.23,.61,.28,1)",
        "0% { opacity: .52; clip-path: polygon(0 100%, 0 98%, 2% 100%, 2% 100%, 1% 100%); } 56% { opacity: .89; clip-path: polygon(0 100%, 0 0, 48% 0, 85% 43%, 100% 100%); } 100% { opacity: 1; clip-path: polygon(0 100%, 0 0, 100% 0, 100% 50%, 100% 100%); }"),
      entrance("rounded-frame", "圆角窗推开", "cubic-bezier(.24,.61,.24,1)",
        "0% { opacity: .45; clip-path: inset(36% 35% 45% 28% round 18%); transform: scale(1.04); } 62% { opacity: .91; clip-path: inset(10% 12% 13% 6% round 8%); transform: scale(1.01); } 100% { opacity: 1; clip-path: inset(0 round 0); transform: scale(1); }"),
    ],
  },
  {
    id: "color",
    label: "光影与色彩",
    effects: [
      entrance("black-to-color", "黑白转彩", "ease-in",
        "0% { opacity: .72; filter: grayscale(1); } 42% { opacity: .91; filter: grayscale(.86); } 100% { opacity: 1; filter: grayscale(0); }"),
      entrance("sepia-recover", "胶片还原", "cubic-bezier(.25,.58,.25,1)",
        "0% { opacity: .58; filter: sepia(1) contrast(1.18) brightness(.87); } 48% { opacity: .92; filter: sepia(.61) contrast(1.08) brightness(1.02); } 100% { opacity: 1; filter: sepia(0) contrast(1) brightness(1); }"),
      entrance("chilled-light", "冷光回温", "ease-in-out",
        "0% { opacity: .7; filter: sepia(.28) hue-rotate(164deg) saturate(.72); } 55% { opacity: .95; filter: sepia(.15) hue-rotate(115deg) saturate(1.04); } 100% { opacity: 1; filter: sepia(0) hue-rotate(0) saturate(1); }"),
      entrance("prism-shift", "棱镜归位", "cubic-bezier(.26,.59,.25,1)",
        "0% { opacity: .23; filter: saturate(1.8) hue-rotate(-48deg); transform: skewX(10deg) scale(1.03); } 52% { opacity: .9; filter: saturate(1.32) hue-rotate(14deg); transform: skewX(-3deg) scale(1.01); } 100% { opacity: 1; filter: saturate(1) hue-rotate(0); transform: skewX(0) scale(1); }"),
      entrance("stepped-detail", "像素感显影", "steps(4, end)",
        "0% { opacity: .3; filter: blur(8px) contrast(1.45) saturate(.64); transform: scale(1.08); } 45% { opacity: .76; filter: blur(3px) contrast(1.25) saturate(.84); transform: scale(1.03); } 100% { opacity: 1; filter: blur(0) contrast(1) saturate(1); transform: scale(1); }"),
      entrance("matte-lift", "哑光层散开", "ease-out",
        "0% { opacity: .43; filter: brightness(.94) contrast(.44) saturate(.86); } 60% { opacity: .91; filter: brightness(.98) contrast(.84) saturate(.96); } 100% { opacity: 1; filter: brightness(1) contrast(1) saturate(1); }"),
    ],
  },
  {
    id: "stage",
    label: "舞台动感",
    effects: [
      entrance("hanging-sign", "招牌摇摆", "ease-out",
        "0% { opacity: .18; transform-origin: center top; transform: rotate(12deg); } 40% { opacity: .93; transform-origin: center top; transform: rotate(-7deg); } 72% { opacity: 1; transform-origin: center top; transform: rotate(3deg); } 100% { opacity: 1; transform-origin: center top; transform: rotate(0); }"),
      entrance("crt-open", "荧屏开机", "cubic-bezier(.24,.59,.24,1)",
        "0% { opacity: .28; clip-path: inset(49.5% 47%); filter: brightness(1.3); } 34% { opacity: .86; clip-path: inset(48% 0); filter: brightness(1.26); } 73% { opacity: 1; clip-path: inset(4% 0); filter: brightness(1.06); } 100% { opacity: 1; clip-path: inset(0); filter: brightness(1); }"),
      entrance("light-sweep", "侧光扫亮", "ease-in-out",
        "from { opacity: .23; mask-image: linear-gradient(90deg, transparent 38%, #000 57%); mask-size: 300% 100%; mask-position: left center; mask-repeat: no-repeat; } to { opacity: 1; mask-image: linear-gradient(90deg, transparent 38%, #000 57%); mask-size: 300% 100%; mask-position: right center; mask-repeat: no-repeat; }"),
      entrance("glitch-align", "信号校准", "steps(2, end)",
        "0% { opacity: .36; clip-path: inset(29% 0 43% 0); transform: translateX(-6%) skewX(8deg); } 35% { opacity: .75; clip-path: inset(8% 0 14% 0); transform: translateX(4%) skewX(-4deg); } 68% { opacity: .91; clip-path: inset(3% 0); transform: translateX(-1%) skewX(1deg); } 100% { opacity: 1; clip-path: inset(0); transform: translateX(0) skewX(0); }"),
      entrance("fan-spin", "旋盘展开", "cubic-bezier(.23,.69,.27,1)",
        "0% { opacity: 0; transform: rotate(164deg) scale(.4); } 54% { opacity: .8; transform: rotate(39deg) scale(.79); } 100% { opacity: 1; transform: rotate(0) scale(1); }"),
      entrance("card-land", "卡片着陆", "cubic-bezier(.21,.55,.25,1)",
        "0% { opacity: .16; clip-path: inset(3% round 4%); transform: perspective(740px) translate(12%, -6%) rotateZ(9deg) rotateX(32deg) scale(.78); } 53% { opacity: .9; clip-path: inset(1% round 2%); transform: perspective(740px) translate(-1%, 1%) rotateZ(-3deg) rotateX(13deg) scale(.97); } 78% { opacity: 1; clip-path: inset(0 round 0); transform: perspective(740px) translate(0, 0) rotateZ(1deg) rotateX(-4deg) scale(1.012); } 100% { opacity: 1; clip-path: inset(0 round 0); transform: perspective(740px) translate(0, 0) rotateZ(0) rotateX(0) scale(1); }"),
    ],
  },
] as const;

export type MerchantBusinessCardIntroImageAnimation =
  (typeof MERCHANT_BUSINESS_CARD_INTRO_ANIMATION_GROUPS)[number]["effects"][number];

export type MerchantBusinessCardIntroImageAnimatedEffect = MerchantBusinessCardIntroImageAnimation["id"];

export const MERCHANT_BUSINESS_CARD_INTRO_ANIMATIONS: readonly MerchantBusinessCardIntroImageAnimation[] =
  MERCHANT_BUSINESS_CARD_INTRO_ANIMATION_GROUPS.flatMap<MerchantBusinessCardIntroImageAnimation>((group) => group.effects);
