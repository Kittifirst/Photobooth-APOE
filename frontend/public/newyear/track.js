// จังหวะของอนิเมชั่นสโนว์แมน ใช้ร่วมกันระหว่างตัวอัดวิดีโอ (tools/snowman-video/scene.html) กับหน้าเล่น (snowman-animation.html)
// หน่วยเป็นวินาที พิกัด 540x960 ; แก้แล้วต้องอัดวิดีโอใหม่
const TRACK = (() => {
  const FPS = 30, LEN = 17, LOOP = [0.9, 4.9], COUNT = 5.2, STEP = 1.1, NY = COUNT + STEP*3, FLIP = NY + 2.5, FLIP_LEN = 1.2;
  const cl = v => Math.min(1, Math.max(0, v)), sm = (a, b, v) => { const t = cl((v - a)/(b - a)); return t*t*(3 - 2*t); }, W = Math.PI/2;   // ทุกอย่างแกว่งครบรอบใน 4 วิ = ช่วงวน
  const hop = t => t < NY ? 0 : sm(NY - .1, NY + .2, t)*Math.abs(Math.sin((t - NY)*5.2))*14*Math.exp(-(t - NY)*.45), breathe = t => Math.sin(t*W)*2.5;
  const sign = t => ({ y: 742 + 6*sm(FLIP, FLIP + FLIP_LEN, t) - 14*sm(COUNT - .3, COUNT + .05, t)*(1 - sm(FLIP, FLIP + .6, t)) - hop(t)*.8 + breathe(t), r: Math.sin(t*W + .8)*.014 - .012 });
  return { FPS, LEN, LOOP, COUNT, STEP, NY, FLIP, FLIP_LEN, W, hop, breathe, sign };
})();
