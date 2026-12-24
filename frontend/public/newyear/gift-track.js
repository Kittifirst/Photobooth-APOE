// จังหวะของอนิเมชั่นกล่องของขวัญ ใช้ร่วมกันระหว่างตัวอัดวิดีโอ (tools/gift-video/scene.html) กับหน้าเล่น (gift-animation.html)
// หน่วยเป็นวินาที พิกัด 540x960 ; แก้แล้วต้องอัดวิดีโอใหม่
const TRACK = (() => {
  const FPS = 30, LEN = 17, LOOP = [0.9, 4.9], GO = 5.2, JOLT = [GO, GO + 1.1, GO + 2.2], OPEN = GO + 3.3, CARD = OPEN + .3, PHOTO = OPEN + 4;
  const BASE = { x: 270, y: 900 }, MOUTH = { x: 270, y: 690 };
  const cl = v => Math.min(1, Math.max(0, v)), sm = (a, b, v) => { const t = cl((v - a)/(b - a)); return t*t*(3 - 2*t); };
  // เหมือน cubic-bezier() ของ CSS
  const bez = (x1, y1, x2, y2) => p => { if (p <= 0) return 0; if (p >= 1) return 1; let a = 0, b = 1, u = p; for (let i = 0; i < 18; i++){ const x = 3*(1 - u)*(1 - u)*u*x1 + 3*(1 - u)*u*u*x2 + u*u*u; if (x < p) a = u; else b = u; u = (a + b)/2; } return 3*(1 - u)*(1 - u)*u*y1 + 3*(1 - u)*u*u*y2 + u*u*u; };
  const kick = bez(.34, 1.56, .64, 1), soft = bez(.45, 0, .25, 1), PEAK = [11, 15, 20], REST = [3, 6, 10], TILT = 25;
  // กล่อง: นิ่งสนิทจนถึง GO แล้วกระตุก 3 ครั้ง แรงขึ้นเรื่อย ๆ ย่อตัว แล้วดีดเปิด ; r = องศา
  function box(t){
    let r = 0, y = 0, q = 0;
    JOLT.forEach((j, i) => { const e = t - j; if (e < 0 || e > 1.1 || t > OPEN) return; r += [2, 3.1, 4.2][i]*Math.sin(e*46)*Math.exp(-e*5); y -= [9, 15, 22][i]*Math.abs(Math.sin(e*11))*Math.exp(-e*5); });
    if (t > JOLT[2] + .3 && t < OPEN) r += Math.sin(t*70)*.9*sm(JOLT[2] + .3, OPEN - .1, t);
    q += .085*sm(OPEN - .32, OPEN - .04, t)*(1 - sm(OPEN - .04, OPEN + .05, t)); const e = t - OPEN; if (e > 0) q -= .07*Math.exp(-e*5)*Math.cos(e*15)*sm(0, .06, e);
    return { r, y, sx: 1 + q*.7, sy: 1 - q };
  }
  // ฝา: บานพับอยู่ขอบหลัง หงายไปข้างหลัง ; แง้มทุกครั้งที่กระตุก แล้วดีดเปิดค้างที่ 25 องศา
  // มองจากด้านหน้า ขอบหน้าของฝาจะยกขึ้นเท่ากับ ความลึกกล่อง x sin(องศา)
  function lid(t){
    let a = 0; JOLT.forEach((j, i) => { const e = t - j; if (e >= 0) a = (i ? REST[i - 1] : 0) + (PEAK[i] - (i ? REST[i - 1] : 0))*sm(0, .12, e) - (PEAK[i] - REST[i])*sm(.2, .6, e); });
    a *= 1 - sm(OPEN - .34, OPEN - .08, t); if (t >= OPEN) a = TILT*kick((t - OPEN)/.6);
    return { a, rise: 230*Math.sin(a*Math.PI/180), open: t >= OPEN && a > 12 };
  }
  // แสงทองจากในกล่อง 0..1
  function light(t){
    if (t < GO) return 0; let v = 0; JOLT.forEach((j, i) => { const e = t - j; if (e >= 0) v = [.16, .32, .5][i] + [.22, .28, .34][i]*Math.exp(-e*3.2)*sm(0, .1, e) - (1 - sm(0, .1, e))*[.16, .16, .18][i]; });
    if (t < OPEN) return v*(1 - .5*sm(OPEN - .34, OPEN - .08, t)); const e = t - OPEN; return (.5*v + sm(0, .12, e)*(1 - .5*v))*(.62 + .38*Math.exp(-e*1.1)) ;
  }
  return { FPS, LEN, LOOP, GO, JOLT, OPEN, CARD, PHOTO, BASE, MOUTH, cl, sm, bez, kick, soft, box, lid, light };
})();
