import Phaser from 'phaser';

export type SkillIconId =
  | 'qx_basic'
  | 'qx_skill1_base'
  | 'qx_skill1_judgement'
  | 'qx_tune_strings'
  | 'qx_forte_immortal'
  | 'qx_heavy2_eruption'
  | 'qx_ult_swords'
  | 'qx_dash'
  | 'qx_jump'
  | 'hh_basic'
  | 'hh_dash'
  | 'hh_jump'
  | 'hh_skill1_live'
  | 'hh_skill2_overload'
  | 'hh_ult_giftbox'
  | 'cs_basic_scissor'
  | 'cs_basic_saw'
  | 'cs_dash_thread'
  | 'cs_jump_glide'
  | 'cs_skill1_eye'
  | 'cs_skill2_gear'
  | 'cs_ult_sever';

function drawFourPointStar(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number
): void {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI / 4) * i - Math.PI / 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
  c.fill();
}

function drawTinySword(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  len: number,
  angleRad: number
): void {
  c.save();
  c.translate(cx, cy);
  c.rotate(angleRad);
  c.beginPath();
  c.moveTo(0, -len * 0.62);
  c.lineTo(len * 0.12, len * 0.16);
  c.lineTo(len * 0.28, len * 0.22);
  c.lineTo(len * 0.08, len * 0.28);
  c.lineTo(len * 0.07, len * 0.52);
  c.lineTo(-len * 0.07, len * 0.52);
  c.lineTo(-len * 0.08, len * 0.28);
  c.lineTo(-len * 0.28, len * 0.22);
  c.lineTo(-len * 0.12, len * 0.16);
  c.closePath();
  c.fill();
  c.restore();
}

export function ensureSkillIconTexture(scene: Phaser.Scene, iconId: SkillIconId): string {
  const key = `skill_icon_${iconId}`;
  if (scene.textures.exists(key)) return key;

  const canvasTex = scene.textures.createCanvas(key, 128, 128);
  if (!canvasTex) return key;

  const c = canvasTex.getContext();
  c.clearRect(0, 0, 128, 128);
  c.save();
  c.fillStyle = '#ffffff';
  c.strokeStyle = '#ffffff';
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.shadowColor = 'rgba(4, 10, 22, 0.78)';
  c.shadowBlur = 4;

  switch (iconId) {
    case 'qx_basic': {
      // image_2 #3: diagonal Chinese longsword + crossguard + flanking mini swords + 4-pt sparkles
      c.save();
      c.translate(64, 64);
      c.rotate(Math.PI * 0.25);
      // Longsword blade
      c.beginPath();
      c.moveTo(0, -52);
      c.lineTo(6.5, -36);
      c.lineTo(5, 18);
      c.lineTo(-5, 18);
      c.lineTo(-6.5, -36);
      c.closePath();
      c.fill();
      // Jade wing crossguard
      c.beginPath();
      c.moveTo(-17, 15);
      c.quadraticCurveTo(0, 22, 17, 15);
      c.lineTo(13, 24);
      c.quadraticCurveTo(0, 28, -13, 24);
      c.closePath();
      c.fill();
      // Grip + pommel
      c.fillRect(-2.8, 24, 5.6, 17);
      c.beginPath();
      c.arc(0, 44, 4.8, 0, Math.PI * 2);
      c.fill();
      c.restore();

      // Flanking miniature flying swords & 4-pt star glints
      drawTinySword(c, 34, 72, 24, -Math.PI * 0.75);
      drawFourPointStar(c, 34, 34, 9, 2.4);
      drawFourPointStar(c, 92, 56, 7.5, 2.0);
      drawFourPointStar(c, 96, 86, 5.5, 1.5);
      break;
    }

    case 'qx_skill1_base': {
      // image_2 #4: flowing hair cultivator silhouette encircled by twin sweeping cloud rings
      // Head + twin hair sweep + torso
      c.beginPath();
      c.arc(54, 31, 9.5, 0, Math.PI * 2);
      c.fill();
      // Long swept hair flowing left-downward
      c.beginPath();
      c.moveTo(47, 25);
      c.quadraticCurveTo(28, 34, 24, 56);
      c.quadraticCurveTo(36, 49, 46, 40);
      c.closePath();
      c.fill();
      // Torso + flowing sleeves/skirt
      c.beginPath();
      c.moveTo(50, 42);
      c.lineTo(60, 42);
      c.lineTo(69, 64);
      c.lineTo(60, 86);
      c.lineTo(44, 86);
      c.lineTo(39, 66);
      c.closePath();
      c.fill();
      // Legs step silhouette
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(49, 84);
      c.lineTo(42, 108);
      c.moveTo(57, 84);
      c.lineTo(66, 106);
      c.stroke();

      // Twin sweeping elliptical cloud/wind rings around waist
      c.lineWidth = 6.5;
      c.beginPath();
      c.ellipse(64, 67, 41, 14, -0.24, -0.45, Math.PI * 1.15);
      c.stroke();
      c.lineWidth = 4;
      c.beginPath();
      c.ellipse(62, 60, 34, 11, -0.18, Math.PI * 0.9, Math.PI * 1.95);
      c.stroke();
      break;
    }

    case 'qx_tune_strings': {
      // 《調律・易弦》：雙向共鳴音環＋三道斜向古琴弦＋星芒撥點，與行罰清楚區隔
      // Outer twin equilibrium arcs with arrowheads
      c.lineWidth = 5.5;
      c.beginPath();
      c.arc(64, 64, 42, -Math.PI * 0.78, Math.PI * 0.08);
      c.stroke();
      c.beginPath();
      c.arc(64, 64, 42, Math.PI * 0.22, Math.PI * 1.08);
      c.stroke();
      // Arrow tips for balance/swap cue
      c.beginPath();
      c.moveTo(106, 68);
      c.lineTo(95, 57);
      c.lineTo(108, 53);
      c.closePath();
      c.fill();
      c.beginPath();
      c.moveTo(22, 60);
      c.lineTo(33, 71);
      c.lineTo(20, 75);
      c.closePath();
      c.fill();
      // 3 diagonal guqin strings across center
      c.lineWidth = 3.2;
      for (const off of [-12, 0, 12]) {
        c.beginPath();
        c.moveTo(32 + off * 0.65, 88 + off * 0.5);
        c.lineTo(96 + off * 0.65, 40 + off * 0.5);
        c.stroke();
      }
      // Central plucked note star glint
      drawFourPointStar(c, 64, 64, 15, 4.2);
      drawFourPointStar(c, 45, 43, 6.5, 1.8);
      drawFourPointStar(c, 84, 85, 6.5, 1.8);
      break;
    }

    case 'qx_skill1_judgement': {
      // image.png left #1: vertical downward sword + symmetric upward shockwave crescents
      // Vertical descending blade
      c.beginPath();
      c.moveTo(64, 96);
      c.lineTo(71, 76);
      c.lineTo(69, 32);
      c.lineTo(59, 32);
      c.lineTo(57, 76);
      c.closePath();
      c.fill();
      // Crossguard & hilt on top
      c.beginPath();
      c.moveTo(49, 32);
      c.quadraticCurveTo(64, 37, 79, 32);
      c.lineTo(76, 27);
      c.quadraticCurveTo(64, 31, 52, 27);
      c.closePath();
      c.fill();
      c.fillRect(61.5, 16, 5, 13);
      c.beginPath();
      c.arc(64, 14, 3.8, 0, Math.PI * 2);
      c.fill();

      // Twin symmetric upward-curving impact arcs at bottom
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(22, 84);
      c.quadraticCurveTo(38, 108, 60, 102);
      c.stroke();
      c.beginPath();
      c.moveTo(106, 84);
      c.quadraticCurveTo(90, 108, 68, 102);
      c.stroke();

      // Ground flash lines & sparkles
      c.lineWidth = 3.5;
      c.beginPath();
      c.moveTo(32, 110);
      c.quadraticCurveTo(64, 98, 96, 110);
      c.stroke();
      drawFourPointStar(c, 34, 58, 7, 2);
      drawFourPointStar(c, 94, 58, 7, 2);
      break;
    }

    case 'qx_forte_immortal': {
      // image.png #2 & image_2 #1: symmetric front Qingxiao bust silhouette with twin dragon horns & flowing hair
      // Curved twin cloud-dragon horns
      c.beginPath();
      c.moveTo(52, 30);
      c.quadraticCurveTo(34, 24, 37, 11);
      c.quadraticCurveTo(45, 18, 56, 25);
      c.closePath();
      c.fill();

      c.beginPath();
      c.moveTo(76, 30);
      c.quadraticCurveTo(94, 24, 91, 11);
      c.quadraticCurveTo(83, 18, 72, 25);
      c.closePath();
      c.fill();

      // Sweeping flowing side hair locks framing face
      c.beginPath();
      c.moveTo(64, 24);
      c.quadraticCurveTo(41, 28, 35, 58);
      c.quadraticCurveTo(28, 80, 21, 96);
      c.quadraticCurveTo(35, 88, 44, 72);
      c.lineTo(49, 54);
      c.closePath();
      c.fill();

      c.beginPath();
      c.moveTo(64, 24);
      c.quadraticCurveTo(87, 28, 93, 58);
      c.quadraticCurveTo(100, 80, 107, 96);
      c.quadraticCurveTo(93, 88, 84, 72);
      c.lineTo(79, 54);
      c.closePath();
      c.fill();

      // Head silhouette (with clear eye-level negative cutout band feel)
      c.beginPath();
      c.arc(64, 46, 15.5, 0, Math.PI * 2);
      c.fill();

      // High collar & flared immortal dress shoulders
      c.beginPath();
      c.moveTo(54, 63);
      c.lineTo(74, 63);
      c.lineTo(88, 96);
      c.quadraticCurveTo(64, 107, 40, 96);
      c.closePath();
      c.fill();

      // Overhead halo ribbon arc
      c.lineWidth = 4;
      c.beginPath();
      c.arc(64, 68, 44, Math.PI * 1.15, Math.PI * 1.85);
      c.stroke();
      break;
    }

    case 'qx_heavy2_eruption': {
      // image.png left #3: upright vertical giant sword wrapped by bold S-curved ascending spiral ribbon
      // Upright colossal sword pointing UP (tip at y=14)
      c.beginPath();
      c.moveTo(64, 14);
      c.lineTo(72, 30);
      c.lineTo(70, 92);
      c.lineTo(58, 92);
      c.lineTo(56, 30);
      c.closePath();
      c.fill();
      // Crossguard + handle
      c.beginPath();
      c.moveTo(46, 91);
      c.quadraticCurveTo(64, 86, 82, 91);
      c.lineTo(79, 97);
      c.quadraticCurveTo(64, 93, 49, 97);
      c.closePath();
      c.fill();
      c.fillRect(61, 96, 6, 18);

      // Bold S-curve spiral ribbon coiling upward around the blade
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(32, 96);
      c.bezierCurveTo(22, 74, 96, 78, 96, 58);
      c.bezierCurveTo(96, 40, 34, 44, 42, 26);
      c.stroke();

      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(94, 102);
      c.quadraticCurveTo(64, 114, 34, 102);
      c.stroke();
      drawFourPointStar(c, 84, 32, 9, 2.4);
      break;
    }

    case 'qx_ult_swords': {
      // image_2 #2: twin parallel broad faceted spirit blades + smaller flying swords diagonally upward-right
      const drawBroadSword = (cx: number, cy: number, len: number, thick: number, ang: number) => {
        c.save();
        c.translate(cx, cy);
        c.rotate(ang);
        c.beginPath();
        c.moveTo(0, -len * 0.54);
        c.lineTo(thick, -len * 0.25);
        c.lineTo(thick * 0.78, len * 0.28);
        c.lineTo(thick * 1.4, len * 0.34);
        c.lineTo(thick * 0.45, len * 0.4);
        c.lineTo(thick * 0.42, len * 0.56);
        c.lineTo(-thick * 0.42, len * 0.56);
        c.lineTo(-thick * 0.45, len * 0.4);
        c.lineTo(-thick * 1.4, len * 0.34);
        c.lineTo(-thick * 0.78, len * 0.28);
        c.lineTo(-thick, -len * 0.25);
        c.closePath();
        c.fill();
        c.restore();
      };
      drawBroadSword(54, 62, 86, 10, 0.58);
      drawBroadSword(78, 72, 72, 8.5, 0.58);
      drawTinySword(c, 34, 42, 32, 0.58);
      drawTinySword(c, 92, 42, 28, 0.58);
      drawFourPointStar(c, 28, 88, 7, 2);
      drawFourPointStar(c, 98, 92, 7.5, 2.2);
      break;
    }

    case 'qx_dash': {
      // Swift sword-flight / leaning sprint silhouette + 3 horizontal speed streaks
      c.beginPath();
      c.arc(76, 36, 9, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.moveTo(70, 46);
      c.lineTo(54, 72);
      c.lineTo(72, 76);
      c.lineTo(86, 52);
      c.closePath();
      c.fill();
      c.lineWidth = 6.5;
      c.beginPath();
      c.moveTo(56, 70);
      c.lineTo(36, 96);
      c.moveTo(68, 73);
      c.lineTo(88, 94);
      c.stroke();

      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(20, 44);
      c.lineTo(52, 44);
      c.moveTo(14, 60);
      c.lineTo(44, 60);
      c.moveTo(22, 76);
      c.lineTo(42, 76);
      c.stroke();
      break;
    }

    case 'qx_jump': {
      // Soaring feathered wing / ascending twin chevrons
      c.lineWidth = 7.5;
      c.beginPath();
      c.moveTo(28, 62);
      c.lineTo(64, 28);
      c.lineTo(100, 62);
      c.stroke();

      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(38, 86);
      c.lineTo(64, 60);
      c.lineTo(90, 86);
      c.stroke();

      drawFourPointStar(c, 64, 96, 8, 2.2);
      break;
    }

    case 'hh_basic': {
      // Pop-art giant clapper handprint + sparkles
      c.beginPath();
      c.ellipse(64, 78, 22, 18, 0, 0, Math.PI * 2);
      c.fill();
      // 5 rounded splayed fingers
      const fingers = [
        { x: 37, y: 63, a: -0.75, l: 22 },
        { x: 47, y: 42, a: -0.35, l: 28 },
        { x: 63, y: 36, a: 0, l: 31 },
        { x: 79, y: 42, a: 0.34, l: 28 },
        { x: 92, y: 61, a: 0.85, l: 21 },
      ];
      c.lineWidth = 10;
      for (const f of fingers) {
        c.beginPath();
        c.moveTo(64 + (f.x - 64) * 0.45, 72);
        c.lineTo(f.x, f.y);
        c.stroke();
      }
      drawFourPointStar(c, 26, 36, 8, 2.2);
      drawFourPointStar(c, 102, 34, 8, 2.2);
      break;
    }

    case 'hh_dash': {
      // Tilted playing card + speed trails
      c.save();
      c.translate(70, 66);
      c.rotate(0.24);
      c.beginPath();
      c.roundRect(-20, -28, 40, 56, 6);
      c.fill();
      c.restore();
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(18, 48);
      c.lineTo(42, 48);
      c.moveTo(14, 66);
      c.lineTo(40, 66);
      c.moveTo(20, 84);
      c.lineTo(42, 84);
      c.stroke();
      break;
    }

    case 'hh_jump': {
      // Spring bounce upward arrow + comic stars
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(32, 66);
      c.lineTo(64, 30);
      c.lineTo(96, 66);
      c.stroke();
      c.beginPath();
      c.moveTo(46, 84);
      c.quadraticCurveTo(64, 72, 82, 84);
      c.moveTo(42, 98);
      c.quadraticCurveTo(64, 86, 86, 98);
      c.stroke();
      drawFourPointStar(c, 30, 34, 7, 2);
      drawFourPointStar(c, 98, 34, 7, 2);
      break;
    }

    case 'hh_skill1_live': {
      // Viewfinder corner brackets + heart center + signal waves
      c.lineWidth = 6;
      const b = 34;
      const len = 18;
      // TL, TR, BL, BR brackets
      c.beginPath();
      c.moveTo(b, b + len); c.lineTo(b, b); c.lineTo(b + len, b);
      c.moveTo(128 - b - len, b); c.lineTo(128 - b, b); c.lineTo(128 - b, b + len);
      c.moveTo(b, 128 - b - len); c.lineTo(b, 128 - b); c.lineTo(b + len, 128 - b);
      c.moveTo(128 - b - len, 128 - b); c.lineTo(128 - b, 128 - b); c.lineTo(128 - b, 128 - b - len);
      c.stroke();

      // Heart center
      c.beginPath();
      c.moveTo(64, 80);
      c.bezierCurveTo(42, 66, 44, 48, 56, 48);
      c.bezierCurveTo(61, 48, 64, 54, 64, 54);
      c.bezierCurveTo(64, 54, 67, 48, 72, 48);
      c.bezierCurveTo(84, 48, 86, 66, 64, 80);
      c.closePath();
      c.fill();
      break;
    }

    case 'hh_skill2_overload': {
      // Sharp pop lightning bolt + star sparks
      c.beginPath();
      c.moveTo(72, 18);
      c.lineTo(38, 68);
      c.lineTo(62, 68);
      c.lineTo(52, 110);
      c.lineTo(92, 56);
      c.lineTo(67, 56);
      c.closePath();
      c.fill();
      drawFourPointStar(c, 32, 34, 8, 2.2);
      drawFourPointStar(c, 96, 92, 8, 2.2);
      break;
    }

    case 'hh_ult_giftbox': {
      // Bunny-eared surprise gift box + bursting stars
      // Bunny ears
      c.beginPath();
      c.ellipse(50, 32, 7.5, 19, -0.26, 0, Math.PI * 2);
      c.ellipse(78, 32, 7.5, 19, 0.26, 0, Math.PI * 2);
      c.fill();
      // Box lid & base
      c.fillRect(30, 48, 68, 13);
      c.fillRect(35, 65, 25, 36);
      c.fillRect(68, 65, 25, 36);
      drawFourPointStar(c, 26, 30, 7, 2);
      drawFourPointStar(c, 102, 30, 7, 2);
      break;
    }

    case 'cs_basic_scissor': {
      // Open V-shaped gothic mechanical tailor scissors + central gear ring
      c.lineWidth = 6.5;
      c.beginPath();
      c.moveTo(28, 92); c.lineTo(98, 32);
      c.moveTo(28, 36); c.lineTo(98, 96);
      c.stroke();
      c.lineWidth = 4.5;
      c.beginPath();
      c.arc(26, 88, 11, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(26, 40, 11, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(58, 64, 8, 0, Math.PI * 2);
      c.fill();
      drawFourPointStar(c, 98, 64, 9, 2.5);
      break;
    }

    case 'cs_basic_saw': {
      // High-speed 10-tooth circular buzzsaw disc + central star core
      c.beginPath();
      for (let i = 0; i < 20; i++) {
        const a = (i * Math.PI) / 10;
        const r = i % 2 === 0 ? 44 : 31;
        const x = 64 + Math.cos(a) * r;
        const y = 64 + Math.sin(a) * r;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.fill();
      c.save();
      c.globalCompositeOperation = 'destination-out';
      c.beginPath();
      c.arc(64, 64, 15, 0, Math.PI * 2);
      c.fill();
      c.restore();
      drawFourPointStar(c, 64, 64, 13, 3.5);
      break;
    }

    case 'cs_dash_thread': {
      // Swift thread needle shuttle + taut fate lines
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(16, 46); c.lineTo(92, 46);
      c.moveTo(12, 64); c.lineTo(110, 64);
      c.moveTo(20, 82); c.lineTo(92, 82);
      c.stroke();
      c.beginPath();
      c.moveTo(114, 64); c.lineTo(80, 48); c.lineTo(88, 64); c.lineTo(80, 80);
      c.closePath();
      c.fill();
      break;
    }

    case 'cs_jump_glide': {
      // Scissor-board aerial glide silhouette + upward wind arcs
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(22, 76); c.lineTo(106, 56);
      c.moveTo(30, 88); c.lineTo(102, 68);
      c.stroke();
      c.beginPath();
      c.moveTo(46, 48); c.lineTo(64, 24); c.lineTo(82, 48);
      c.stroke();
      drawFourPointStar(c, 34, 38, 7, 2);
      break;
    }

    case 'cs_skill1_eye': {
      // Eye of Unraveling: diamond iris + cross threads + 4-point star pupil
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(18, 64);
      c.quadraticCurveTo(64, 24, 110, 64);
      c.quadraticCurveTo(64, 104, 18, 64);
      c.closePath();
      c.stroke();
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(22, 26); c.lineTo(106, 102);
      c.moveTo(106, 26); c.lineTo(22, 102);
      c.stroke();
      drawFourPointStar(c, 64, 64, 19, 5);
      break;
    }

    case 'cs_skill2_gear': {
      // Interlocking mechanical gear wheel + crescent guard arc
      c.lineWidth = 7;
      c.beginPath();
      c.arc(64, 64, 26, 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        c.lineWidth = 8;
        c.beginPath();
        c.moveTo(64 + Math.cos(a) * 26, 64 + Math.sin(a) * 26);
        c.lineTo(64 + Math.cos(a) * 38, 64 + Math.sin(a) * 38);
        c.stroke();
      }
      c.lineWidth = 4;
      c.beginPath();
      c.arc(64, 64, 47, -Math.PI * 0.65, Math.PI * 0.65);
      c.stroke();
      break;
    }

    case 'cs_ult_sever': {
      // Colossal crossing shears slicing a horizontal dimensional rift
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(24, 104); c.lineTo(96, 22);
      c.moveTo(104, 104); c.lineTo(32, 22);
      c.stroke();
      c.lineWidth = 4.5;
      c.beginPath();
      c.moveTo(10, 64); c.lineTo(118, 64);
      c.stroke();
      drawFourPointStar(c, 64, 64, 18, 4.5);
      drawFourPointStar(c, 26, 36, 7, 2);
      drawFourPointStar(c, 102, 36, 7, 2);
      break;
    }
  }

  c.restore();
  canvasTex.refresh();
  return key;
}
