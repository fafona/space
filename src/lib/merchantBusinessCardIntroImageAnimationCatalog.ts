import { MERCHANT_BUSINESS_CARD_INTRO_ATMOSPHERE_GROUPS } from "./merchantBusinessCardIntroImageAtmosphereCatalog";
import type { MerchantBusinessCardIntroImageDecorationLayer } from "./merchantBusinessCardIntroImageDecoration";

/** One-shot motion presets. Only literal catalog entries are used to generate CSS. */
function entrance<const Id extends string, const Label extends string>(
  id: Id,
  label: Label,
  easing: string,
  frames: string,
  decoration?: readonly MerchantBusinessCardIntroImageDecorationLayer[],
) {
  const animationName = `faolla-card-intro-${id}` as const;
  return { id, label, animationName, easing, keyframes: `@keyframes ${animationName} { ${frames} }`, decoration } as const;
}

const ORIGINAL_ANIMATION_GROUPS = [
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

export const MERCHANT_BUSINESS_CARD_INTRO_RICH_ANIMATION_GROUPS = [
  {
    id: "neon-field",
    label: "霓虹与光场",
    effects: [
      entrance("spectrum-beam", "彩棱折光", "cubic-bezier(.2,.65,.25,1)",
        "0% { opacity: .14; filter: saturate(.35); transform: scale(1.13) skewY(-6deg); } 55% { opacity: .9; filter: saturate(1.23); transform: scale(1.03) skewY(1deg); } 100% { opacity: 1; filter: saturate(1); transform: scale(1) skewY(0); }", [{
          background: "linear-gradient(116deg, transparent 26%, #723bff 41%, #e240ff 46%, #ffbc66 50%, #56f1e8 55%, #5b7df8 61%, transparent 76%)",
          frames: "0% { opacity: 0; transform: translate(-78%, 23%) scale(1.4); } 24% { opacity: .56; } 60% { opacity: .49; } 100% { opacity: 0; transform: translate(82%, -21%) scale(1.28); }",
          blendMode: "screen",
        }]),
      entrance("neon-crossing", "双霓虹交汇", "cubic-bezier(.21,.56,.27,1)",
        "0% { opacity: .2; clip-path: polygon(0 28%, 42% 42%, 71% 71%, 0 62%); transform: scale(.99) rotate(5deg); } 55% { opacity: .94; clip-path: polygon(0 3%, 81% 0, 100% 100%, 0 96%); transform: scale(1.035) rotate(-1deg); } 100% { opacity: 1; clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%); transform: scale(1) rotate(0); }", [{
          background: "linear-gradient(36deg, transparent 44%, #10c9ff55 47%, #38e8ff 50%, #10c9ff55 53%, transparent 57%)",
          frames: "0% { opacity: 0; transform: translateY(60%); } 32% { opacity: .56; } 58% { opacity: .48; } 100% { opacity: 0; transform: translateY(-57%); }",
          blendMode: "screen",
        }, {
          background: "linear-gradient(-38deg, transparent 44%, #ff1ca855 47%, #ff84d6 50%, #ff1ca855 53%, transparent 57%)",
          frames: "0% { opacity: 0; transform: translateX(62%); } 38% { opacity: .5; } 62% { opacity: .42; } 100% { opacity: 0; transform: translateX(-58%); }",
          blendMode: "screen",
        }]),
      entrance("violet-portal", "紫光传送门", "cubic-bezier(.24,.58,.28,1)",
        "0% { opacity: .3; clip-path: ellipse(4% 19% at 51% 48%); transform: rotate(-17deg) scale(1.22); } 52% { opacity: .98; clip-path: ellipse(53% 61% at 51% 49%); transform: rotate(4deg) scale(1.06); } 100% { opacity: 1; clip-path: ellipse(80% 80% at 50% 50%); transform: rotate(0) scale(1); }", [{
          background: "radial-gradient(ellipse at center, transparent 12%, #32165f55 18%, #d2bcff 25%, #8a45ff99 28%, transparent 37%, #6f44ff66 45%, transparent 51%)",
          frames: "0% { opacity: 0; transform: scale(.24, .7) rotate(-22deg); } 24% { opacity: .63; } 55% { opacity: .56; } 100% { opacity: 0; transform: scale(2.35) rotate(18deg); }",
          blendMode: "screen",
        }]),
      entrance("light-rail", "光轨疾驰", "cubic-bezier(.14,.66,.23,1)",
        "0% { opacity: .39; filter: blur(7px) contrast(1.14); transform: translate(-15%, 6%) scale(1.37, .98); } 45% { opacity: .92; filter: blur(3px) contrast(1.05); transform: translate(3%, -1%) scale(1.07, 1.015); } 74% { opacity: 1; filter: blur(0) contrast(1); transform: translate(-.5%, 0) scale(1.016, 1); } 100% { opacity: 1; filter: blur(0) contrast(1); transform: translate(0, 0) scale(1, 1); }", [{
          background: "repeating-linear-gradient(169deg, transparent 0 12%, #5ee4ff72 12.6%, transparent 13.3% 18%, #d4fffc 18.4%, transparent 18.8% 29%)",
          frames: "0% { opacity: 0; transform: translate(-65%, 15%) scaleX(1.8); } 27% { opacity: .48; } 55% { opacity: .2; } 100% { opacity: 0; transform: translate(81%, -16%) scaleX(1.27); }",
          blendMode: "screen",
        }]),
      entrance("theatre-spot", "舞台追光", "ease-in-out",
        "0% { opacity: .2; filter: brightness(.57) sepia(.35); transform: scale(1.04); } 58% { opacity: .88; filter: brightness(.87) sepia(.14); transform: scale(1.02); } 100% { opacity: 1; filter: brightness(1) sepia(0); transform: scale(1); }", [{
          background: "radial-gradient(ellipse at center, #fff4bdab 0%, #ffc55b66 15%, transparent 58%)",
          frames: "0% { opacity: 0; transform: translate(-56%, -30%) scale(.67); } 24% { opacity: .62; transform: translate(18%, -17%) scale(.92); } 57% { opacity: .59; transform: translate(-5%, 12%) scale(1.02); } 100% { opacity: 0; transform: translate(31%, 28%) scale(1.23); }",
          blendMode: "screen",
        }]),
      entrance("sunset-leak", "日落漏光", "ease-out",
        "0% { opacity: .24; filter: brightness(.9) sepia(.6) blur(4px); } 43% { opacity: .82; filter: brightness(1.08) sepia(.22) blur(1.8px); } 100% { opacity: 1; filter: brightness(1) sepia(0) blur(0); }", [{
          background: "radial-gradient(ellipse at 16% 57%, #fff8cca8 2%, #ffa44b92 14%, #ff5f5077 22%, transparent 50%), linear-gradient(103deg, transparent 9%, #ffb26a66 28%, #ff5d6444 37%, transparent 52%)",
          frames: "0% { opacity: 0; transform: translateX(-24%) scale(1.3); } 27% { opacity: .67; transform: translateX(1%) scale(1.14); } 57% { opacity: .49; transform: translateX(8%) scale(1); } 100% { opacity: 0; transform: translateX(26%) scale(1.05); }",
          blendMode: "screen",
        }]),
      entrance("laser-matrix", "激光方阵", "cubic-bezier(.26,.65,.25,1)",
        "0% { opacity: .16; filter: contrast(1.35) saturate(.54); transform: perspective(570px) translateY(10%) rotateX(28deg) scale(.8); } 48% { opacity: .85; filter: contrast(1.12) saturate(1.14); transform: perspective(570px) translateY(-3%) rotateX(-7deg) scale(1.04); } 100% { opacity: 1; filter: contrast(1) saturate(1); transform: perspective(570px) translateY(0) rotateX(0) scale(1); }", [{
          background: "linear-gradient(#35ffbc60 1px, transparent 2px), linear-gradient(90deg, #35ffbc60 1px, transparent 2px), radial-gradient(ellipse at 50% 73%, #25fba254, transparent 72%)",
          size: "11% 11%, 11% 11%, 100% 100%",
          frames: "0% { opacity: 0; transform: perspective(460px) rotateX(58deg) translateY(30%) scale(1.6); } 34% { opacity: .65; } 65% { opacity: .42; } 100% { opacity: 0; transform: perspective(460px) rotateX(0) translateY(-14%) scale(1.05); }",
          blendMode: "screen",
        }]),
      entrance("aurora-ribbon", "极光丝带", "ease-in-out",
        "0% { opacity: .14; transform: translateY(5%) scale(1.025); filter: hue-rotate(-48deg) saturate(.58); } 54% { opacity: .86; transform: translateY(-1.5%) scale(1.012); filter: hue-rotate(19deg) saturate(1.29); } 100% { opacity: 1; transform: translateY(0) scale(1); filter: hue-rotate(0) saturate(1); }", [{
          background: "radial-gradient(ellipse at 21% 37%, #5effcbb5, transparent 42%), radial-gradient(ellipse at 52% 56%, #4ca9ffa8, transparent 48%), radial-gradient(ellipse at 82% 66%, #bd6cff9c, transparent 48%)",
          frames: "0% { opacity: 0; transform: translate(-26%, 54%) skewX(26deg) rotate(-13deg); } 27% { opacity: .54; transform: translate(4%, 9%) skewX(-14deg) rotate(2deg); } 57% { opacity: .49; transform: translate(-8%, -12%) skewX(9deg) rotate(-5deg); } 100% { opacity: 0; transform: translate(38%, -43%) skewX(-20deg) rotate(14deg); }",
          blendMode: "screen",
        }]),
    ],
  },
  {
    id: "digital-glitch",
    label: "数字故障",
    effects: [
      entrance("rgb-offset", "三色错位", "cubic-bezier(.21,.58,.25,1)",
        "0% { opacity: .55; filter: drop-shadow(-8px 0 #f05c95) drop-shadow(8px 0 #3bd7ff); transform: translateX(9%) skewX(-12deg) scale(.98); } 26% { opacity: .78; filter: drop-shadow(7px 0 #f05c95) drop-shadow(-6px 0 #3bd7ff); transform: translateX(-4%) skewX(6deg) scale(1.045); } 67% { opacity: .97; filter: drop-shadow(-2px 0 #f05c95a6) drop-shadow(2px 0 #3bd7ffa6); transform: translateX(1%) skewX(-1deg) scale(1.008); } 100% { opacity: 1; filter: drop-shadow(0 0 #f05c9500) drop-shadow(0 0 #3bd7ff00); transform: translateX(0) skewX(0) scale(1); }", [{
          background: "linear-gradient(90deg, #fe3f9111, #ff3f8888 19%, transparent 45%, #00b3e780 80%, #00d9f611)",
          frames: "0% { opacity: 0; transform: translateX(-14%); } 30% { opacity: .53; transform: translateX(11%); } 64% { opacity: .28; transform: translateX(-3%); } 100% { opacity: 0; transform: translateX(0); }",
          blendMode: "screen",
        }]),
      entrance("raster-scan", "栅格扫描", "cubic-bezier(.3,.57,.29,1)",
        "0% { opacity: .68; filter: saturate(.5); clip-path: inset(0 0 98% 0); } 49% { opacity: .9; filter: saturate(.84); clip-path: inset(0 0 47% 0); } 100% { opacity: 1; filter: saturate(1); clip-path: inset(0); }", [{
          background: "linear-gradient(to bottom, transparent 38%, #23ffbf31 44%, #64ffdebf 48%, #9dffec88 50%, transparent 65%), repeating-linear-gradient(to bottom, transparent 0 8px, #24ffb731 8px 9px)",
          frames: "0% { opacity: 0; transform: translateY(-63%); } 20% { opacity: .53; } 75% { opacity: .55; } 100% { opacity: 0; transform: translateY(68%); }",
          blendMode: "screen",
        }]),
      entrance("pixel-reassemble", "像素拼装", "steps(5, end)",
        "0% { opacity: .4; filter: blur(7px) contrast(1.35); clip-path: polygon(0 0, 20% 0, 20% 20%, 39% 20%, 39% 37%, 56% 37%, 56% 55%, 100% 55%, 100% 100%, 0 100%); } 46% { opacity: .75; filter: blur(3px) contrast(1.16); clip-path: polygon(0 0, 54% 0, 54% 11%, 65% 11%, 65% 18%, 79% 18%, 79% 26%, 100% 26%, 100% 100%, 0 100%); } 100% { opacity: 1; filter: blur(0) contrast(1); clip-path: polygon(0 0, 54% 0, 54% 0, 65% 0, 65% 0, 79% 0, 79% 0, 100% 0, 100% 100%, 0 100%); }", [{
          background: "conic-gradient(#2f56d368 25%, #dccbffb5 0 50%, #6253c39c 0 75%, transparent 0)",
          size: "17% 13%",
          frames: "0% { opacity: 0; transform: scale(1.38); } 19% { opacity: .43; } 59% { opacity: .31; transform: scale(1.07); } 100% { opacity: 0; transform: scale(1); }",
          blendMode: "screen",
        }]),
      entrance("packet-recovery", "数据丢帧", "linear",
        "0% { opacity: .54; clip-path: inset(13% 22% 47% 16%); transform: translate(-13%, 7%) scale(1.16); } 24% { opacity: .59; clip-path: inset(13% 22% 47% 16%); transform: translate(-13%, 7%) scale(1.16); } 26% { opacity: .7; clip-path: inset(40% 4% 15% 13%); transform: translate(10%, -5%) scale(1.09); } 47% { opacity: .77; clip-path: inset(40% 4% 15% 13%); transform: translate(10%, -5%) scale(1.09); } 50% { opacity: .86; clip-path: inset(6% 3% 9% 6%); transform: translate(-3%, 1%) scale(1.03); } 100% { opacity: 1; clip-path: inset(0); transform: translate(0, 0) scale(1); }", [{
          background: "linear-gradient(0deg, transparent 0 12%, #a693ed75 12% 15%, transparent 15% 32%, #48d8db66 32% 38%, transparent 38% 63%, #e88bff64 63% 65%, transparent 65% 88%, #9be0f360 88% 93%, transparent 93%)",
          frames: "0% { opacity: 0; transform: translateY(-6%); } 23% { opacity: .41; transform: translateY(4%); } 48% { opacity: .34; transform: translateY(-3%); } 100% { opacity: 0; transform: translateY(1%); }",
          blendMode: "screen",
        }]),
      entrance("binary-lock", "数字双门", "cubic-bezier(.28,.65,.27,1)",
        "0% { opacity: .32; filter: grayscale(.85) contrast(1.28); clip-path: inset(35% 46% round 8%); transform: scale(.85); } 31% { opacity: .69; filter: grayscale(.59) contrast(1.21); clip-path: inset(35% 6% round 3%); transform: scale(.93); } 69% { opacity: .93; filter: grayscale(.14) contrast(1.04); clip-path: inset(10% 2% round 1%); transform: scale(1.02); } 100% { opacity: 1; filter: grayscale(0) contrast(1); clip-path: inset(0 round 0); transform: scale(1); }", [{
          background: "conic-gradient(at 75% 73%, transparent 25%, #33fcb672 0 45%, transparent 0 80%, #5afef24f 0)",
          size: "7% 9%",
          frames: "0% { opacity: 0; clip-path: inset(38% 41%); } 25% { opacity: .5; clip-path: inset(27% 8%); } 65% { opacity: .29; clip-path: inset(7% 1%); } 100% { opacity: 0; clip-path: inset(0); }",
          blendMode: "screen",
        }]),
      entrance("compression-smear", "压缩拖影", "cubic-bezier(.14,.64,.27,1)",
        "0% { opacity: .26; filter: blur(8px) sepia(.23); transform-origin: 78% 49%; transform: translateX(-5%) scale(.22, 1.13) skewY(13deg); } 37% { opacity: .78; filter: blur(3px) sepia(.17); transform-origin: 78% 49%; transform: translateX(9%) scale(1.18, .93) skewY(-5deg); } 67% { opacity: .94; filter: blur(.5px) sepia(.04); transform-origin: 78% 49%; transform: translateX(-3%) scale(.93, 1.02) skewY(2deg); } 100% { opacity: 1; filter: blur(0) sepia(0); transform-origin: 78% 49%; transform: translateX(0) scale(1, 1) skewY(0); }", [{
          background: "repeating-linear-gradient(0deg, transparent 0 7%, #73e7ff60 7% 8.6%, transparent 9% 14%, #913fff35 14% 16%, transparent 17% 25%)",
          frames: "0% { opacity: 0; transform: translateX(-39%) scaleX(1.7); } 37% { opacity: .43; transform: translateX(24%) scaleX(1.33); } 66% { opacity: .22; transform: translateX(-8%) scaleX(1.08); } 100% { opacity: 0; transform: translateX(0) scaleX(1); }",
          blendMode: "screen",
        }]),
      entrance("frequency-wave", "频谱干扰", "ease-out",
        "0% { opacity: .31; filter: hue-rotate(100deg) saturate(1.35); transform: skewY(-12deg) scaleY(.85) translateX(-6%); } 36% { opacity: .85; filter: hue-rotate(-40deg) saturate(1.31); transform: skewY(6deg) scaleY(1.12) translateX(4%); } 67% { opacity: .98; filter: hue-rotate(12deg) saturate(1.12); transform: skewY(-2deg) scaleY(.98) translateX(-1%); } 100% { opacity: 1; filter: hue-rotate(0) saturate(1); transform: skewY(0) scaleY(1) translateX(0); }", [{
          background: "repeating-radial-gradient(ellipse at 70% 22%, transparent 0 7%, #d075ff69 8%, #53b9eb67 9%, transparent 11% 16%)",
          frames: "0% { opacity: 0; transform: translateX(-33%) scaleY(.7) rotate(-6deg); } 35% { opacity: .46; transform: translateX(6%) scaleY(1.08) rotate(4deg); } 71% { opacity: .22; } 100% { opacity: 0; transform: translateX(23%) scaleY(1.23) rotate(0); }",
          blendMode: "screen",
        }]),
      entrance("terminal-outline", "终端描边", "cubic-bezier(.28,.59,.22,1)",
        "0% { opacity: .19; filter: grayscale(1) contrast(1.52); clip-path: inset(18% 44% 17% 44%); } 43% { opacity: .70; filter: grayscale(.86) contrast(1.33); clip-path: inset(13% 9% 12% 9%); } 100% { opacity: 1; filter: grayscale(0) contrast(1); clip-path: inset(0); }", [{
          background: "linear-gradient(90deg, transparent 9%, #5dfebfba 9.5% 10.1%, transparent 10.6% 89.4%, #5dfebfba 89.9% 90.5%, transparent 91%), linear-gradient(0deg, transparent 13%, #4af8dec0 13.5% 14%, transparent 14.5% 85.5%, #4af8dec0 86% 86.5%, transparent 87%)",
          frames: "0% { opacity: 0; clip-path: inset(18% 44%); transform: scale(.9); } 37% { opacity: .59; clip-path: inset(8% 9%); transform: scale(.97); } 69% { opacity: .38; clip-path: inset(0); transform: scale(1.08); } 100% { opacity: 0; clip-path: inset(0); transform: scale(1.24); }",
          blendMode: "screen",
        }]),
    ],
  },
  {
    id: "spatial-scene",
    label: "空间转场",
    effects: [
      entrance("cube-corner", "立方体转角", "cubic-bezier(.23,.68,.22,1)",
        "0% { opacity: .24; transform-origin: 94% 74%; transform: perspective(620px) translateX(-12%) rotateY(-79deg) rotateX(18deg) scale(.85); } 55% { opacity: .95; transform-origin: 94% 74%; transform: perspective(620px) translateX(2%) rotateY(8deg) rotateX(-3deg) scale(1.02); } 100% { opacity: 1; transform-origin: 94% 74%; transform: perspective(620px) translateX(0) rotateY(0) rotateX(0) scale(1); }", [{
          background: "linear-gradient(111deg, transparent 37%, #6981d631 52%, #8babff9c 68%, transparent 77%)",
          frames: "0% { opacity: 0; transform: perspective(550px) rotateY(-61deg) translateX(-27%); } 43% { opacity: .38; } 100% { opacity: 0; transform: perspective(550px) rotateY(0) translateX(55%); }",
          blendMode: "screen",
        }]),
      entrance("perspective-louvers", "立体百叶", "cubic-bezier(.26,.65,.22,1)",
        "0% { opacity: .4; mask-image: repeating-linear-gradient(90deg, #000 0 .8%, transparent .8% 12.5%); transform: perspective(700px) rotateY(17deg) scaleX(.9); } 48% { opacity: .8; mask-image: repeating-linear-gradient(90deg, #000 0 8.6%, transparent 8.6% 12.5%); transform: perspective(700px) rotateY(-5deg) scaleX(1.02); } 100% { opacity: 1; mask-image: none; transform: perspective(700px) rotateY(0) scaleX(1); }", [{
          background: "repeating-linear-gradient(90deg, #0d1020ad 0 2%, #c3d8fb60 3%, transparent 4.5% 12.5%)",
          frames: "0% { opacity: 0; transform: perspective(680px) rotateY(26deg) translateX(-11%); } 33% { opacity: .58; } 65% { opacity: .36; } 100% { opacity: 0; transform: perspective(680px) rotateY(0) translateX(14%); }",
          blendMode: "normal",
        }]),
      entrance("gravity-dive", "重力下潜", "cubic-bezier(.15,.64,.26,1)",
        "0% { opacity: .16; clip-path: inset(40% 0 0 0); filter: blur(6px); transform-origin: 51% 13%; transform: perspective(740px) translateY(-32%) rotateX(-40deg) scale(1.22); } 50% { opacity: .95; clip-path: inset(0 0 3% 0); filter: blur(1px); transform-origin: 51% 13%; transform: perspective(740px) translateY(5%) rotateX(9deg) scale(.96); } 100% { opacity: 1; clip-path: inset(0); filter: blur(0); transform-origin: 51% 13%; transform: perspective(740px) translateY(0) rotateX(0) scale(1); }", [{
          background: "linear-gradient(0deg, transparent 23%, #6699f0a8 47%, transparent 64%)",
          frames: "0% { opacity: 0; transform: translateY(-66%) scale(1.15); } 29% { opacity: .5; } 53% { opacity: .33; } 100% { opacity: 0; transform: translateY(75%) scale(1.15); }",
          blendMode: "screen",
        }]),
      entrance("floor-lift", "地面升起", "cubic-bezier(.22,.58,.29,1)",
        "0% { opacity: .25; transform-origin: 50% 100%; transform: perspective(490px) translateY(19%) rotateX(78deg) scaleX(.8); } 49% { opacity: .9; transform-origin: 50% 100%; transform: perspective(490px) translateY(0) rotateX(23deg) scaleX(.96); } 76% { opacity: 1; transform-origin: 50% 100%; transform: perspective(490px) translateY(-1%) rotateX(-5deg) scaleX(1.025); } 100% { opacity: 1; transform-origin: 50% 100%; transform: perspective(490px) translateY(0) rotateX(0) scaleX(1); }", [{
          background: "linear-gradient(0deg, #6ea1ffb0 0, #637be34c 18%, transparent 36%), repeating-linear-gradient(86deg, transparent 0 9%, #778dc48a 9.2%, transparent 9.6% 13%)",
          frames: "0% { opacity: 0; transform-origin: center bottom; transform: perspective(420px) rotateX(73deg) scale(1.2); } 27% { opacity: .55; } 65% { opacity: .39; } 100% { opacity: 0; transform-origin: center bottom; transform: perspective(420px) rotateX(39deg) translateY(37%) scale(1.25); }",
          blendMode: "screen",
        }]),
      entrance("mirror-bridge", "镜面折返", "cubic-bezier(.29,.64,.25,1)",
        "0% { opacity: .21; filter: brightness(1.18) saturate(.4); transform: perspective(510px) rotate3d(1, .6, 0, 86deg) translateX(16%); } 45% { opacity: .9; filter: brightness(1.12) saturate(1.16); transform: perspective(510px) rotate3d(1, .6, 0, -22deg) translateX(-4%); } 72% { opacity: 1; filter: brightness(1.025) saturate(1.04); transform: perspective(510px) rotate3d(1, .6, 0, 4deg) translateX(.6%); } 100% { opacity: 1; filter: brightness(1) saturate(1); transform: perspective(510px) rotate3d(1, .6, 0, 0) translateX(0); }", [{
          background: "linear-gradient(128deg, transparent 37%, #a0b7df49 42%, #ebfcff84 48%, transparent 52% 56%, #83b4f263 59%, transparent 64%)",
          frames: "0% { opacity: 0; transform: translate(25%, -31%) rotate(9deg); } 42% { opacity: .47; } 100% { opacity: 0; transform: translate(-44%, 45%) rotate(-7deg); }",
          blendMode: "screen",
        }]),
      entrance("gateway-parallax", "纵深穿门", "cubic-bezier(.19,.62,.22,1)",
        "0% { opacity: .29; clip-path: polygon(35% 19%, 65% 24%, 65% 76%, 35% 89%); transform: perspective(805px) translateX(-15%) translateZ(-290px); } 57% { opacity: .93; clip-path: polygon(8% 0, 90% 4%, 97% 98%, 6% 100%); transform: perspective(805px) translateX(2%) translateZ(30px); } 100% { opacity: 1; clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%); transform: perspective(805px) translateX(0) translateZ(0); }", [{
          background: "repeating-radial-gradient(ellipse at 46% 52%, transparent 0 22%, #67b5fd44 23%, #94b5fb69 24%, transparent 25% 35%)",
          frames: "0% { opacity: 0; transform: translateX(-9%) scale(.58); } 34% { opacity: .48; } 69% { opacity: .33; } 100% { opacity: 0; transform: translateX(11%) scale(1.89); }",
          blendMode: "screen",
        }]),
      entrance("kaleido-window", "万花筒开窗", "cubic-bezier(.22,.57,.31,1)",
        "0% { opacity: .25; clip-path: polygon(50% 23%, 62% 39%, 71% 49%, 62% 59%, 50% 77%, 38% 61%, 28% 50%, 38% 37%); transform: rotate(46deg) scale(.98); filter: saturate(1.5); } 52% { opacity: .89; clip-path: polygon(50% -11%, 78% 8%, 100% 49%, 83% 92%, 50% 110%, 18% 91%, 0 50%, 19% 7%); transform: rotate(-8deg) scale(1.05); filter: saturate(1.2); } 100% { opacity: 1; clip-path: polygon(50% 0, 100% 0, 100% 50%, 100% 100%, 50% 100%, 0 100%, 0 50%, 0 0); transform: rotate(0) scale(1); filter: saturate(1); }", [{
          background: "conic-gradient(from 25deg, transparent 0 9%, #fd58ba76 10% 13%, transparent 14% 32%, #8bbeff91 33% 37%, transparent 38% 56%, #5af1df83 57% 62%, transparent 63% 79%, #c69bff86 80% 85%, transparent 86%)",
          frames: "0% { opacity: 0; transform: scale(.66) rotate(47deg); } 32% { opacity: .47; } 63% { opacity: .38; } 100% { opacity: 0; transform: scale(1.42) rotate(-8deg); }",
          blendMode: "screen",
        }]),
      entrance("wraparound-plane", "环幕展开", "ease-in-out",
        "0% { opacity: .18; transform-origin: 87% 68%; transform: perspective(800px) rotateY(61deg) rotateZ(-27deg) scaleX(.51) translateY(14%); } 39% { opacity: .68; transform-origin: 87% 68%; transform: perspective(800px) rotateY(-26deg) rotateZ(9deg) scaleX(.9) translateY(-3%); } 70% { opacity: .96; transform-origin: 87% 68%; transform: perspective(800px) rotateY(8deg) rotateZ(-2deg) scaleX(1.03) translateY(.5%); } 100% { opacity: 1; transform-origin: 87% 68%; transform: perspective(800px) rotateY(0) rotateZ(0) scaleX(1) translateY(0); }", [{
          background: "radial-gradient(ellipse at 78% 69%, transparent 18%, #8298ed45 39%, #8bd1f56b 52%, transparent 65%)",
          frames: "0% { opacity: 0; transform-origin: 88% 69%; transform: rotate(38deg) scaleX(.64); } 41% { opacity: .46; transform-origin: 88% 69%; transform: rotate(-17deg) scaleX(.88); } 73% { opacity: .28; } 100% { opacity: 0; transform-origin: 88% 69%; transform: rotate(0) scaleX(1.26); }",
          blendMode: "screen",
        }]),
    ],
  },
  ...MERCHANT_BUSINESS_CARD_INTRO_ATMOSPHERE_GROUPS,
] as const;

export const MERCHANT_BUSINESS_CARD_INTRO_ANIMATION_GROUPS = [
  ...ORIGINAL_ANIMATION_GROUPS,
  ...MERCHANT_BUSINESS_CARD_INTRO_RICH_ANIMATION_GROUPS,
] as const;

export type MerchantBusinessCardIntroImageAnimation =
  (typeof MERCHANT_BUSINESS_CARD_INTRO_ANIMATION_GROUPS)[number]["effects"][number];

export type MerchantBusinessCardIntroImageAnimatedEffect = MerchantBusinessCardIntroImageAnimation["id"];

export const MERCHANT_BUSINESS_CARD_INTRO_ANIMATIONS: readonly MerchantBusinessCardIntroImageAnimation[] =
  MERCHANT_BUSINESS_CARD_INTRO_ANIMATION_GROUPS.flatMap<MerchantBusinessCardIntroImageAnimation>((group) => group.effects);
