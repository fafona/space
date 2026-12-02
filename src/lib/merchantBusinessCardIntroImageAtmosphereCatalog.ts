import type { MerchantBusinessCardIntroImageDecorationLayer } from "./merchantBusinessCardIntroImageDecoration";

/** Original, one-shot effects; decorative layers finish transparent with no media downloads. */
function entrance<const Id extends string, const Label extends string>(
  id: Id,
  label: Label,
  easing: string,
  frames: string,
  ...decoration: readonly [MerchantBusinessCardIntroImageDecorationLayer, MerchantBusinessCardIntroImageDecorationLayer?]
) {
  const animationName = `faolla-card-intro-${id}` as const;
  return {
    id, label, animationName, easing,
    keyframes: `@keyframes ${animationName} { ${frames} }`,
    decoration: decoration.flatMap((layer) => layer ? [{ blendMode: "normal" as const, ...layer }] : []),
  } as const;
}

type Dot = readonly [x: number, y: number, radius: string, color: string];
function dots(...points: Dot[]) {
  return points.map(([x, y, radius, color]) =>
    `radial-gradient(circle at ${x}% ${y}%, ${color} 0 ${radius}, transparent calc(${radius} + 1px))`).join(", ");
}

export const MERCHANT_BUSINESS_CARD_INTRO_ATMOSPHERE_GROUPS = [
  {
    id: "particle-art",
    label: "粒子与碎片",
    effects: [
      entrance("ember-lift", "余烬升腾", "cubic-bezier(.27,.56,.31,1)",
        "0% { opacity: .14; filter: brightness(.64) saturate(.72); transform: translateY(8%) scale(1.04); } 64% { opacity: .96; filter: brightness(1.09) saturate(1.16); transform: translateY(-1%) scale(1.01); } 100% { opacity: 1; filter: none; transform: none; }",
        {
          background: dots([9, 81, "1px", "#ffcb81"], [21, 86, "2px", "#ff9c55"], [37, 70, "1px", "#ffefaf"], [43, 94, "3px", "#fe6c43"], [57, 82, "2px", "#ffb25d"], [67, 96, "1px", "#fff3c8"], [83, 87, "2px", "#ffac80"], [92, 75, "1px", "#ffd9b2"]),
          blendMode: "screen",
          frames: "0% { opacity: 0; transform: translate(-2%, 17%) scale(.91); } 21% { opacity: .91; } 67% { opacity: .65; transform: translate(4%, -28%) scale(1.11); } 100% { opacity: 0; transform: translate(-6%, -56%) scale(1.2); }",
        },
        {
          background: "radial-gradient(ellipse at 48% 114%, #fd721d9e 0%, #6226096b 20%, transparent 58%)",
          blendMode: "screen",
          frames: "0% { opacity: .32; transform: scaleY(.55); } 34% { opacity: .86; transform: scaleY(1.25); } 100% { opacity: 0; transform: scaleY(1.62); }",
        }),
      entrance("confetti-cascade", "彩纸庆典", "cubic-bezier(.18,.65,.27,1)",
        "0% { opacity: 0; transform: translateY(7%) scale(.8) rotate(-5deg); } 51% { opacity: .97; transform: translateY(-2%) scale(1.045) rotate(2deg); } 77% { opacity: 1; transform: scale(.99) rotate(-1deg); } 100% { opacity: 1; transform: none; }",
        {
          background: "radial-gradient(ellipse 4px 2px at 21% 30%, #ff699e 96%, transparent), radial-gradient(ellipse 3px 6px at 44% 66%, #78ebd4 96%, transparent), radial-gradient(ellipse 5px 3px at 73% 21%, #ffda59 96%, transparent), radial-gradient(ellipse 2px 6px at 84% 73%, #b992ff 96%, transparent)",
          size: "109px 87px, 123px 104px, 127px 117px, 147px 109px",
          frames: "0% { opacity: 0; transform: translateY(-57%) rotate(-12deg) scale(1.26); } 26% { opacity: .93; } 63% { opacity: .78; transform: translate(3%, 14%) rotate(9deg) scale(1.22); } 100% { opacity: 0; transform: translate(9%, 79%) rotate(19deg) scale(1.27); }",
        },
        {
          background: dots([5, 23, "2px", "#ffe4bc"], [24, 43, "3px", "#fa68ab"], [48, 16, "2px", "#66eeff"], [68, 34, "3px", "#ffc651"], [91, 9, "2px", "#eff0ff"]),
          blendMode: "screen",
          frames: "0% { opacity: 0; transform: translate(14%, -39%) scale(.74); } 31% { opacity: .86; } 100% { opacity: 0; transform: translate(-5%, 68%) scale(1.63) rotate(-17deg); }",
        }),
      entrance("starfield-fold", "星海穿梭", "cubic-bezier(.16,.66,.28,1)",
        "0% { opacity: .08; filter: brightness(.51) saturate(.8); clip-path: ellipse(9% 12% at 50% 50%); transform: scale(.53); } 57% { opacity: .9; filter: brightness(1.21) saturate(1.21); clip-path: ellipse(63% 70% at 50% 50%); transform: scale(1.05); } 100% { opacity: 1; filter: none; clip-path: ellipse(90% 90% at 50% 50%); transform: none; }",
        {
          background: dots([8, 19, "1px", "#a9c5ff"], [12, 72, "1px", "#ece6ff"], [27, 38, "2px", "#edf3ff"], [40, 82, "1px", "#b3c2ff"], [54, 51, "1px", "#edf7ff"], [65, 24, "1px", "#e7bbff"], [77, 89, "2px", "#c5e1ff"], [86, 54, "2px", "#f0e2ff"], [98, 16, "1px", "#c2eeff"]),
          size: "171px 139px, 163px 167px, 155px 141px, 181px 169px, 197px 177px, 157px 137px, 211px 183px, 141px 137px, 179px 159px",
          blendMode: "screen",
          frames: "0% { opacity: 0; transform: scale(.25) rotate(-27deg); } 32% { opacity: .94; transform: scale(.66) rotate(-17deg); } 65% { opacity: .7; transform: scale(1.5) rotate(0deg); } 100% { opacity: 0; transform: scale(3.1) rotate(17deg); }",
        },
        {
          background: "radial-gradient(ellipse at 50% 48%, #b7cfff61, #3858d942 27%, transparent 68%)",
          blendMode: "screen",
          frames: "0% { opacity: .16; transform: scale(.52); } 38% { opacity: .74; transform: scale(1.14); } 100% { opacity: 0; transform: scale(2.4); }",
        }),
      entrance("crystal-dust", "碎晶扬散", "cubic-bezier(.23,.64,.28,1)",
        "0% { opacity: .17; filter: contrast(1.2) saturate(.38); transform: skewY(10deg) scale(.93); } 61% { opacity: .92; filter: contrast(1.17) saturate(1.22); transform: skewY(-2deg) scale(1.02); } 100% { opacity: 1; filter: none; transform: none; }",
        {
          background: "conic-gradient(from 25deg at 18% 83%, transparent 0 8deg, #c0ecffb8 8deg 12deg, transparent 12deg 26deg, #bba8ff9c 26deg 28deg, transparent 28deg 42deg, #9df9f9b5 42deg 45deg, transparent 45deg), conic-gradient(from 210deg at 82% 22%, transparent 0 11deg, #c1e8f69c 11deg 15deg, transparent 15deg 33deg, #eac2ffb5 33deg 35deg, transparent 35deg)",
          blendMode: "screen",
          frames: "0% { opacity: 0; transform: scale(.43) rotate(-13deg); } 26% { opacity: .82; } 52% { opacity: .61; transform: scale(1.03) rotate(3deg); } 100% { opacity: 0; transform: scale(1.41) rotate(19deg); }",
        },
        {
          background: dots([16, 74, "2px", "#f1ffff"], [24, 84, "3px", "#b1faff"], [34, 64, "1px", "#b5d5ff"], [54, 47, "2px", "#e6ceff"], [68, 31, "1px", "#e4fdff"], [76, 33, "3px", "#d0dcff"], [90, 17, "1px", "#e7fafe"]),
          blendMode: "screen",
          frames: "0% { opacity: .12; transform: translate(-11%, 18%) scale(.7); } 35% { opacity: .94; } 100% { opacity: 0; transform: translate(8%, -20%) scale(1.35); }",
        }),
      entrance("bubble-bloom", "气泡涌起", "cubic-bezier(.31,.59,.22,1)",
        "0% { opacity: .44; clip-path: circle(0% at 22% 93%); transform: translateY(4%) scale(1.1); } 69% { opacity: .94; clip-path: circle(91% at 22% 93%); transform: translateY(-1%) scale(1.02); } 100% { opacity: 1; clip-path: circle(137% at 22% 93%); transform: none; }",
        {
          background: "radial-gradient(circle at 23% 69%, transparent 13px, #b5ffffbd 14px, #ceecff4d 15px, transparent 18px), radial-gradient(circle at 62% 74%, transparent 20px, #bde8ffc4 22px, #dcf4ff43 24px, transparent 27px), radial-gradient(circle at 43% 30%, transparent 8px, #fcf0ffc1 10px, #e7d8ff75 11px, transparent 13px), radial-gradient(circle at 79% 15%, transparent 24px, #e6deffc1 27px, #b8c5ff75 30px, transparent 32px)",
          size: "142px 174px, 193px 191px, 137px 121px, 231px 205px",
          blendMode: "screen",
          frames: "0% { opacity: 0; transform: translateY(42%) scale(.78); } 39% { opacity: .82; transform: translate(2%, 0) scale(1.02); } 71% { opacity: .64; transform: translate(-3%, -31%) scale(1.15); } 100% { opacity: 0; transform: translate(3%, -58%) scale(1.33); }",
        }),
      entrance("petal-swirl", "花瓣回旋", "cubic-bezier(.26,.65,.28,1)",
        "0% { opacity: .19; clip-path: ellipse(32% 26% at 87% 45%); transform: translate(11%, 1%) rotate(12deg) scale(.91); } 59% { opacity: .97; clip-path: ellipse(81% 75% at 54% 46%); transform: translate(-1%, 0) rotate(-2deg) scale(1.025); } 100% { opacity: 1; clip-path: ellipse(92% 91% at 50% 50%); transform: none; }",
        {
          background: "radial-gradient(ellipse 4px 9px at 28% 22%, #ffd1e6 8%, #ed8db692 75%, transparent 100%), radial-gradient(ellipse 8px 4px at 86% 77%, #f9bae0 8%, #e080b793 75%, transparent 100%), radial-gradient(ellipse 5px 8px at 41% 56%, #f3defd 8%, #ac74cb80 80%, transparent 100%), radial-gradient(ellipse 3px 7px at 16% 85%, #ffe0ad 8%, #ffaeb494 84%, transparent 100%)",
          size: "146px 187px, 139px 178px, 127px 146px, 163px 137px",
          frames: "0% { opacity: 0; transform: translate(18%, -28%) rotate(-27deg) scale(.86); } 30% { opacity: .88; transform: translate(-4%, 0) rotate(-7deg) scale(1.03); } 67% { opacity: .68; transform: translate(-13%, 13%) rotate(22deg) scale(1.15); } 100% { opacity: 0; transform: translate(-1%, 46%) rotate(52deg) scale(1.25); }",
        }),
      entrance("firefly-drift", "林间萤光", "ease-in-out",
        "0% { opacity: .14; filter: brightness(.58) sepia(.35) saturate(1.35); transform: scale(1.10); } 62% { opacity: .88; filter: brightness(.94) sepia(.07) saturate(1.13); transform: scale(1.025); } 100% { opacity: 1; filter: none; transform: none; }",
        {
          background: "radial-gradient(circle at 16% 33%, #deff739e 0 3px, #a5e64153 4px, transparent 13px), radial-gradient(circle at 28% 78%, #fff8ac 0 2px, #ffdb5357 3px, transparent 9px), radial-gradient(circle at 62% 44%, #edffb7cc 0 2px, #b2f36b57 4px, transparent 12px), radial-gradient(circle at 79% 71%, #ffffcf 0 3px, #c8ff7755 4px, transparent 15px), radial-gradient(circle at 92% 22%, #f4ffb2b8 0 3px, #d2e96840 4px, transparent 18px)",
          blendMode: "screen",
          frames: "0% { opacity: 0; transform: translate(3%, 13%) scale(.84); } 22% { opacity: .55; } 47% { opacity: .86; transform: translate(-4%, -4%) scale(1.06); } 76% { opacity: .39; transform: translate(4%, -17%) scale(1.1); } 100% { opacity: 0; transform: translate(8%, -25%) scale(1.19); }",
        }),
      entrance("meteor-sketch", "流星掠写", "cubic-bezier(.16,.67,.29,1)",
        "0% { opacity: 0; transform: translate(13%, -9%) scale(1.11); clip-path: polygon(0 100%, 0 100%, 0 100%, 0 100%, 0 100%); } 47% { opacity: .89; transform: translate(0, 0) scale(1.02); clip-path: polygon(0 12%, 55% 0, 100% 41%, 100% 100%, 0 100%); } 100% { opacity: 1; transform: none; clip-path: polygon(0 0, 55% 0, 100% 0, 100% 100%, 0 100%); }",
        {
          background: "linear-gradient(146deg, transparent 24%, #113a7600 28%, #70d7ffaf 29%, transparent 30%, transparent 49%, #b3edffd6 50%, #759cff5c 50.55%, transparent 51%, transparent 70%, #a4bef491 71%, transparent 72%)",
          blendMode: "screen",
          frames: "0% { opacity: 0; transform: translate(49%, -37%) scale(.94); } 23% { opacity: .85; } 51% { opacity: .71; transform: translate(0, 0) scale(1.13); } 100% { opacity: 0; transform: translate(-59%, 50%) scale(1.49); }",
        }),
    ],
  },
  {
    id: "atmospheric",
    label: "自然与胶片",
    effects: [
      entrance("rain-on-glass", "雨幕透窗", "cubic-bezier(.28,.65,.28,1)",
        "0% { opacity: .31; filter: blur(7px) brightness(.74) saturate(.72); transform: scale(1.025); } 49% { opacity: .78; filter: blur(3px) brightness(.96) saturate(.9); transform: scale(1.012); } 100% { opacity: 1; filter: none; transform: none; }",
        {
          background: "repeating-linear-gradient(99deg, transparent 0 27px, #a9d8fc77 28px, transparent 30px 61px), radial-gradient(ellipse 2px 9px at 17% 48%, #d2f3ffb5, transparent), radial-gradient(ellipse 3px 14px at 63% 67%, #e6f4ffb7, transparent), radial-gradient(ellipse 2px 8px at 42% 34%, #a7d2ffc5, transparent)",
          size: "100% 100%, 91px 135px, 107px 172px, 133px 151px",
          blendMode: "screen",
          frames: "0% { opacity: .14; transform: translate(-4%, -19%) scale(1.09); } 34% { opacity: .73; } 69% { opacity: .47; transform: translate(3%, 23%) scale(1.13); } 100% { opacity: 0; transform: translate(5%, 50%) scale(1.17); }",
        },
        {
          background: "linear-gradient(135deg, #203b51ab, #7d9bb448 34%, transparent 68%, #385e71ad)",
          frames: "0% { opacity: .81; } 59% { opacity: .36; } 100% { opacity: 0; }",
        }),
      entrance("ink-in-paper", "宣纸墨晕", "cubic-bezier(.29,.62,.27,1)",
        "0% { opacity: .36; filter: sepia(.42) saturate(.34); clip-path: ellipse(4% 2% at 33% 60%); } 57% { opacity: .87; filter: sepia(.15) saturate(.7); clip-path: ellipse(53% 62% at 35% 58%); } 100% { opacity: 1; filter: none; clip-path: ellipse(105% 108% at 42% 55%); }",
        {
          background: "radial-gradient(ellipse at 22% 58%, #081927df 0 11%, #1b3856a9 16%, #1d405b67 24%, transparent 46%), radial-gradient(ellipse at 79% 29%, #604328bc 0 7%, #44264a80 13%, #6f516955 20%, transparent 39%), radial-gradient(ellipse at 71% 71%, #193c4fa8 0 5%, #32465950 15%, transparent 32%)",
          blendMode: "multiply",
          frames: "0% { opacity: .88; transform: scale(.3) rotate(-3deg); } 39% { opacity: .77; transform: scale(.87) rotate(2deg); } 75% { opacity: .31; transform: scale(1.29) rotate(6deg); } 100% { opacity: 0; transform: scale(1.59) rotate(8deg); }",
        },
        {
          background: "repeating-linear-gradient(103deg, #92754824 0 1px, transparent 2px 5px), radial-gradient(ellipse at 50% 48%, #f0dfc7a6, #ddbd9075 74%, transparent)",
          frames: "0% { opacity: .79; } 67% { opacity: .21; } 100% { opacity: 0; }",
        }),
      entrance("silk-ripple", "丝绸回波", "cubic-bezier(.25,.68,.26,1)",
        "0% { opacity: .26; transform: skewY(13deg) scaleY(.57); } 40% { opacity: .83; transform: skewY(-5deg) scaleY(.95); } 68% { opacity: .98; transform: skewY(2deg) scaleY(1.025); } 100% { opacity: 1; transform: none; }",
        {
          background: "linear-gradient(136deg, #826da45d 2%, transparent 24%, #efcbf375 37%, #fff2ecac 44%, #99b4d894 52%, #8d78a64f 56%, transparent 75%), radial-gradient(ellipse at 45% 45%, transparent 21%, #d8c6f65c 35%, transparent 62%)",
          blendMode: "screen",
          frames: "0% { opacity: .15; transform: translate(-22%, -15%) skewY(-24deg) scale(1.1); } 37% { opacity: .89; transform: translate(-8%, -3%) skewY(19deg) scale(1.27); } 63% { opacity: .56; transform: translate(8%, 4%) skewY(-11deg) scale(1.12); } 100% { opacity: 0; transform: translate(26%, 23%) skewY(6deg) scale(1.3); }",
        }),
      entrance("chalk-wipe", "粉笔擦显", "steps(5, end)",
        "0% { opacity: .27; filter: contrast(1.39) saturate(.27); clip-path: polygon(0 0, 100% 0, 100% 3%, 84% 6%, 29% 0, 0 6%); } 50% { opacity: .84; filter: contrast(1.2) saturate(.86); clip-path: polygon(0 0, 100% 0, 100% 63%, 84% 51%, 29% 63%, 0 51%); } 100% { opacity: 1; filter: none; clip-path: polygon(0 0, 100% 0, 100% 100%, 84% 100%, 29% 100%, 0 100%); }",
        {
          background: "radial-gradient(circle at 30% 47%, #f2ffe2be 0 1px, transparent 1.8px), radial-gradient(circle at 71% 54%, #f2fdf6ac 0 1px, transparent 1.7px), linear-gradient(180deg, transparent 19%, #bfdfcb80 37%, #405f4d94 53%, transparent 79%)",
          size: "12px 19px, 21px 13px, 100% 100%",
          frames: "0% { opacity: .04; transform: translateY(-57%) scaleX(1.08); } 26% { opacity: .78; } 61% { opacity: .48; transform: translateY(24%) scaleX(1.17); } 100% { opacity: 0; transform: translateY(64%) scaleX(1.3); }",
        }),
      entrance("film-burn", "胶片灼边", "cubic-bezier(.31,.62,.26,1)",
        "0% { opacity: .57; filter: sepia(.64) contrast(1.45) brightness(.79); } 48% { opacity: .96; filter: sepia(.17) contrast(1.24) brightness(1.07); } 100% { opacity: 1; filter: none; }",
        {
          background: "radial-gradient(ellipse at 9% 28%, #ffdb776b 3%, #fc8a47a0 22%, #dd5b543b 37%, transparent 66%), linear-gradient(105deg, #ff9a57b2 0%, #ffa94341 22%, transparent 50%, #ed714482 97%)",
          blendMode: "screen",
          frames: "0% { opacity: .03; transform: translateX(-27%) scale(1.08); } 27% { opacity: .92; transform: translateX(-2%) scale(1.14); } 55% { opacity: .48; transform: translateX(26%) scale(1.34); } 100% { opacity: 0; transform: translateX(48%) scale(1.41); }",
        },
        {
          background: "repeating-linear-gradient(92deg, transparent 0 43px, #ffe2aa68 44px, transparent 45px 129px), radial-gradient(circle at 37% 86%, #fbd4b2a1 0 1px, transparent 2px)",
          size: "100% 100%, 23px 17px",
          blendMode: "screen",
          frames: "0% { opacity: .24; transform: translateX(-4%); } 33% { opacity: .65; } 100% { opacity: 0; transform: translateX(6%); }",
        }),
      entrance("frost-thaw", "霜花融解", "cubic-bezier(.23,.58,.21,1)",
        "0% { opacity: .24; filter: brightness(1.13) blur(4px) saturate(.36); clip-path: inset(35% round 8%); } 57% { opacity: .9; filter: brightness(1.11) blur(1px) saturate(.86); clip-path: inset(8% round 4%); } 100% { opacity: 1; filter: none; clip-path: inset(0); }",
        {
          background: "repeating-conic-gradient(from -36deg at 4% 7%, #c1edff9f 0 2deg, transparent 3deg 17deg), repeating-conic-gradient(from 18deg at 100% 100%, #def7ff9f 0 2deg, transparent 3deg 21deg), radial-gradient(ellipse at center, transparent 31%, #96d9f250 44%, #d7ecffad 81%)",
          blendMode: "screen",
          frames: "0% { opacity: .88; clip-path: inset(0); transform: scale(.92); } 38% { opacity: .69; clip-path: inset(0); transform: scale(1.08); } 72% { opacity: .24; clip-path: inset(0); transform: scale(1.28); } 100% { opacity: 0; transform: scale(1.53); }",
        }),
      entrance("sea-foam-tide", "海沫漫入", "cubic-bezier(.22,.63,.24,1)",
        "0% { opacity: .35; filter: hue-rotate(15deg) saturate(.64); clip-path: ellipse(20% 5% at 62% 100%); } 54% { opacity: .93; filter: hue-rotate(7deg) saturate(1.2); clip-path: ellipse(78% 64% at 58% 90%); } 100% { opacity: 1; filter: none; clip-path: ellipse(106% 115% at 55% 55%); }",
        {
          background: "radial-gradient(ellipse at 63% 107%, #1d9189e0 19%, #56c5afad 49%, #b9f4ddb3 52%, #e5faf692 54%, transparent 58%), radial-gradient(circle at 17% 69%, transparent 3px, #e7fff5ba 5px, transparent 6px), radial-gradient(circle at 83% 86%, transparent 2px, #beffddbb 4px, transparent 5px)",
          size: "100% 100%, 37px 43px, 47px 31px",
          frames: "0% { opacity: .28; transform: translateY(69%) rotate(-9deg) scale(1.1); } 36% { opacity: .83; transform: translateY(20%) rotate(-4deg) scale(1.22); } 66% { opacity: .54; transform: translateY(-17%) rotate(6deg) scale(1.27); } 100% { opacity: 0; transform: translateY(-41%) rotate(10deg) scale(1.42); }",
        }),
      entrance("vellum-peel", "描图纸揭页", "cubic-bezier(.24,.57,.23,1)",
        "0% { opacity: .62; filter: contrast(.72) sepia(.48); transform: translateX(-3%) scale(.96); } 55% { opacity: .96; filter: contrast(.96) sepia(.15); transform: translateX(1%) scale(1.01); } 100% { opacity: 1; filter: none; transform: none; }",
        {
          background: "repeating-linear-gradient(103deg, #61402130 0 1px, transparent 2px 5px), linear-gradient(127deg, #e8dfd3e6 0 43%, #a67d67e8 53%, #fcf5e1e9 59%, transparent 62%)",
          frames: "0% { opacity: .96; transform: translate(-15%, -24%) rotate(-15deg) scale(1.89); } 55% { opacity: .81; transform: translate(-26%, -42%) rotate(-28deg) scale(1.14); } 100% { opacity: 0; transform: translate(-64%, -56%) rotate(-40deg) scale(.65); }",
        }),
    ],
  },
  {
    id: "panel-play",
    label: "拼接与分屏",
    effects: [
      entrance("three-panel-shutter", "三联闸幕", "cubic-bezier(.16,.65,.25,1)",
        "0% { opacity: .48; clip-path: inset(22% 9%); transform: scale(.97) translateY(1%); } 54% { opacity: .94; clip-path: inset(5% 2%); transform: scale(1.014); } 100% { opacity: 1; clip-path: inset(0); transform: none; }",
        {
          background: "linear-gradient(90deg, #101c34ed 0 33.25%, transparent 33.4% 66.6%, #0c1932ed 66.75% 100%)",
          frames: "0% { opacity: .9; transform: translateY(0); } 46% { opacity: .85; transform: translateY(-36%); } 100% { opacity: 0; transform: translateY(-113%); }",
        },
        {
          background: "linear-gradient(90deg, transparent 33.25%, #1b2e4bf2 33.4% 66.6%, transparent 66.75%)",
          frames: "0% { opacity: .94; transform: translateY(0); } 35% { opacity: .91; transform: translateY(7%); } 100% { opacity: 0; transform: translateY(112%); }",
        }),
      entrance("tile-assembly", "拼砖成像", "steps(6, end)",
        "0% { opacity: .2; clip-path: inset(18% 72% 54% 0); transform: scale(1.06); } 44% { opacity: .79; clip-path: inset(10% 27% 29% 0); transform: scale(1.035); } 100% { opacity: 1; clip-path: inset(0); transform: none; }",
        {
          background: "repeating-conic-gradient(from 90deg, #364f79e3 0 25%, #10172de9 25% 50%)",
          size: "88px 66px",
          frames: "0% { opacity: .94; transform: translateX(0) scale(1.15); clip-path: inset(0); } 47% { opacity: .91; transform: translateX(4%) scale(1.1); clip-path: inset(0 0 0 48%); } 76% { opacity: .56; transform: translateX(8%) scale(1.01); clip-path: inset(0 0 0 79%); } 100% { opacity: 0; transform: translateX(13%) scale(.93); clip-path: inset(0 0 0 98%); }",
        }),
      entrance("paper-ribbons", "纸带交错", "cubic-bezier(.2,.61,.23,1)",
        "0% { opacity: .31; filter: saturate(.7); transform: translateX(12%) skewX(-5deg) scale(.99); } 54% { opacity: .94; filter: saturate(1.13); transform: translateX(-2%) skewX(2deg) scale(1.015); } 100% { opacity: 1; filter: none; transform: none; }",
        {
          background: "repeating-linear-gradient(0deg, #f8cc88ec 0 14%, transparent 14.3% 29%)",
          frames: "0% { opacity: .82; transform: translateX(-1%) skewY(-13deg) scaleX(.95); } 41% { opacity: .82; transform: translateX(-35%) skewY(-10deg) scaleX(1.02); } 100% { opacity: 0; transform: translateX(-106%) skewY(-6deg) scaleX(1.12); }",
        },
        {
          background: "repeating-linear-gradient(0deg, transparent 0 14%, #b95e72e8 14.3% 28.7%, transparent 29%)",
          frames: "0% { opacity: .8; transform: translateX(1%) skewY(-13deg) scaleX(.95); } 57% { opacity: .76; transform: translateX(35%) skewY(-10deg) scaleX(1.04); } 100% { opacity: 0; transform: translateX(109%) skewY(-6deg) scaleX(1.12); }",
        }),
      entrance("four-corner-mosaic", "四角归格", "cubic-bezier(.23,.62,.25,1)",
        "0% { opacity: .29; clip-path: inset(43% round 3%); transform: scale(.92); } 49% { opacity: .93; clip-path: inset(12% round 1%); transform: scale(1.028); } 100% { opacity: 1; clip-path: inset(0); transform: none; }",
        {
          background: "conic-gradient(from 90deg, #6459a3df 0 25%, transparent 25% 50%, #284469ec 50% 75%, transparent 75%)",
          frames: "0% { opacity: .84; transform: scale(1.02) rotate(-5deg); clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%); } 47% { opacity: .78; transform: scale(1.25) rotate(-13deg); clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%); } 100% { opacity: 0; transform: scale(1.83) rotate(-28deg); }",
        },
        {
          background: "conic-gradient(from 90deg, transparent 0 25%, #a55e6fdf 25% 50%, transparent 50% 75%, #76a3b8df 75%)",
          frames: "0% { opacity: .83; transform: scale(1.02) rotate(5deg); } 47% { opacity: .66; transform: scale(1.3) rotate(15deg); } 100% { opacity: 0; transform: scale(2.07) rotate(30deg); }",
        }),
      entrance("vertical-blinds", "百叶翻窗", "cubic-bezier(.21,.56,.28,1)",
        "0% { opacity: .27; filter: brightness(.71); transform: perspective(860px) rotateY(-27deg) scale(.94); } 56% { opacity: .89; filter: brightness(1.06); transform: perspective(860px) rotateY(8deg) scale(1.01); } 100% { opacity: 1; filter: none; transform: none; }",
        {
          background: "repeating-linear-gradient(90deg, #182936eb 0 5px, #56788ccc 5px 7px, transparent 7px 28px)",
          frames: "0% { opacity: .88; transform: scaleX(1.3) skewY(-5deg); } 42% { opacity: .82; transform: scaleX(.84) skewY(3deg); } 100% { opacity: 0; transform: scaleX(.33) skewY(9deg); }",
        },
        {
          background: "linear-gradient(101deg, #142431a3 0 15%, #75accb57 22%, transparent 57%, #17324d7f 87%)",
          blendMode: "screen",
          frames: "0% { opacity: .2; transform: translateX(-29%); } 31% { opacity: .78; } 100% { opacity: 0; transform: translateX(54%); }",
        }),
      entrance("accordion-fold", "手风琴折幕", "cubic-bezier(.28,.65,.21,1)",
        "0% { opacity: .29; transform: perspective(770px) rotateY(-62deg) scaleX(.43); clip-path: inset(2% 25%); } 49% { opacity: .86; transform: perspective(770px) rotateY(16deg) scaleX(.88); clip-path: inset(1% 7%); } 77% { opacity: .98; transform: perspective(770px) rotateY(-5deg) scaleX(1.03); clip-path: inset(0); } 100% { opacity: 1; transform: none; clip-path: inset(0); }",
        {
          background: "repeating-linear-gradient(114deg, transparent 0 43px, #a27a94cc 44px, #6c4a66e9 46px, #bb94a9c8 61px, transparent 67px 89px)",
          frames: "0% { opacity: .82; transform: translateX(-13%) perspective(740px) rotateY(34deg) scaleX(.75); } 47% { opacity: .79; transform: translateX(14%) perspective(740px) rotateY(-19deg) scaleX(1.12); } 100% { opacity: 0; transform: translateX(77%) perspective(740px) rotateY(-38deg) scaleX(.48); }",
        }),
      entrance("split-postcard", "拼合明信片", "cubic-bezier(.27,.63,.33,1)",
        "0% { opacity: .46; transform: translateY(6%) rotateZ(-8deg) scale(.79); clip-path: inset(14% 21% round 2%); } 56% { opacity: .96; transform: translateY(-1%) rotateZ(2deg) scale(1.02); clip-path: inset(2% 3% round 1%); } 100% { opacity: 1; transform: none; clip-path: inset(0); }",
        {
          background: "linear-gradient(180deg, #f1e2cadb 13%, #fff9f0e8 14% 24%, #d6ba99dc 25% 48%, transparent 49%)",
          frames: "0% { opacity: .81; transform: translate(-13%, -4%) rotate(-7deg) scale(1.18); } 44% { opacity: .79; transform: translate(-16%, -25%) rotate(-13deg) scale(1.16); } 100% { opacity: 0; transform: translate(-30%, -55%) rotate(-24deg) scale(1.16); }",
        },
        {
          background: "linear-gradient(180deg, transparent 51%, #c28f72eb 52% 70%, #e1c4a5e8 71% 86%, #f2e7d9e8 87%)",
          frames: "0% { opacity: .82; transform: translate(13%, 4%) rotate(7deg) scale(1.18); } 44% { opacity: .8; transform: translate(19%, 23%) rotate(15deg) scale(1.15); } 100% { opacity: 0; transform: translate(36%, 63%) rotate(23deg) scale(1.11); }",
        }),
      entrance("frame-within-frame", "镜框叠映", "cubic-bezier(.16,.61,.23,1)",
        "0% { opacity: .45; clip-path: inset(29% 19%); transform: scale(1.37) rotate(-2deg); filter: contrast(1.17); } 62% { opacity: .95; clip-path: inset(5% 3%); transform: scale(1.06) rotate(1deg); filter: contrast(1.09); } 100% { opacity: 1; clip-path: inset(0); transform: none; filter: none; }",
        {
          background: "linear-gradient(0deg, #f9ead9a6 0 2.5%, transparent 2.6% 97.4%, #f9ead9a6 97.5%), linear-gradient(90deg, #f9ead9a6 0 2.5%, transparent 2.6% 97.4%, #f9ead9a6 97.5%), linear-gradient(0deg, transparent 0 12%, #f9ead99c 12.2% 13%, transparent 13.2% 86.8%, #f9ead99c 87% 87.8%, transparent 88%), linear-gradient(90deg, transparent 0 12%, #f9ead99c 12.2% 13%, transparent 13.2% 86.8%, #f9ead99c 87% 87.8%, transparent 88%)",
          frames: "0% { opacity: .88; transform: scale(.53) rotate(10deg); } 40% { opacity: .79; transform: scale(.81) rotate(-4deg); } 73% { opacity: .45; transform: scale(1.32) rotate(0); } 100% { opacity: 0; transform: scale(1.82); }",
        }),
    ],
  },
] as const;
