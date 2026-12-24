// จังหวะของอนิเมชั่นม้าหมุนวาเลนไทน์ ใช้ร่วมกันระหว่างตัวอัดวิดีโอ (tools/valentine-video/scene.html) กับหน้าเล่น (valentine-animation.html)
// หน่วยเป็นวินาที พิกัด 540x960 ; แก้แล้วต้องอัดวิดีโอใหม่
const TRACK = (() => {
  // หมุนช้า ๆ ตั้งแต่เฟรมแรก, LOOP ช่วงวนรอรูป (ครบ 1 รอบพอดี), ALMOST เร่งขึ้นเล็กน้อยพร้อมข้อความ Almost Ready, COAST เริ่มชะลอ, STOP หยุด
  const FPS = 30, LEN = 17, LOOP = [3.4, 7.4], ALMOST = 7.7, FAST = 8.6, STOP = 12.7, HEART = 11.7, TEXT = 12.1, PHOTO = 13.2, TAU = Math.PI*2;
  const W0 = 22, W1 = 90, W2 = 130;   // องศาต่อวินาที: เริ่ม, ช่วงวน, ช่วงเร่ง
  const cl = v => Math.min(1, Math.max(0, v)), sm = (a, b, v) => { const t = cl((v - a)/(b - a)); return t*t*(3 - 2*t); };
  // เหมือน cubic-bezier() ของ CSS
  const bez = (x1, y1, x2, y2) => p => { if (p <= 0) return 0; if (p >= 1) return 1; let a = 0, b = 1, u = p; for (let i = 0; i < 18; i++){ const x = 3*(1 - u)*(1 - u)*u*x1 + 3*(1 - u)*u*u*x2 + u*u*u; if (x < p) a = u; else b = u; u = (a + b)/2; } return 3*(1 - u)*(1 - u)*u*y1 + 3*(1 - u)*u*u*y2 + u*u*u; };
  const kick = bez(.34, 1.56, .64, 1), soft = bez(.45, 0, .25, 1);
  // ความเร็วเปลี่ยนนุ่ม ๆ จาก a ไป b ใน d วินาที: คืนองศาที่หมุนไปเมื่อผ่านไป s วินาที
  const ramp = (a, b, d, s) => { const x = cl(s/d); return a*d*x + (b - a)*d*(x*x*x - x*x*x*x/2); };
  const A0 = ramp(W0, W1, LOOP[0], 9), A1 = A0 + W1*(LOOP[1] - LOOP[0]), A2 = A1 + ramp(W1, W2, FAST - LOOP[1], 9);
  // เลือกจุดเริ่มชะลอให้หยุดแล้วม้าอยู่สองข้างหมีพอดี (ทุก 90 องศา)
  const END = Math.ceil((A2 + W2*(STOP - FAST)/2 + 12)/90)*90, HOLD = (END - A2)/(W2/2) - (STOP - FAST), COAST = FAST + HOLD;
  const turn = t => t < LOOP[0] ? ramp(W0, W1, LOOP[0], t) : t < LOOP[1] ? A0 + W1*(t - LOOP[0]) : t < FAST ? A1 + ramp(W1, W2, FAST - LOOP[1], t - LOOP[1]) : t < COAST ? A2 + W2*(t - FAST) : A2 + W2*HOLD + ramp(W2, 0, STOP - COAST, t - COAST);
  // ม้าขึ้นลง: 0 ตอนหยุด, 1 ตอนหมุน
  const sway = t => (.45 + .55*sm(0, LOOP[0], t))*(1 - sm(COAST + 1, STOP, t));
  // ไฟดวงที่ i จาก n: ติดทีละดวงเรียงรอบหลังคา แล้วเป็นไฟวิ่ง (หัวสว่าง หางค่อย ๆ จาง) ตอนจบวิ่งช้าลงและนุ่มลง
  function bulb(i, n, t, lead = 10){
    const on = sm(.1 + i/n*2.7, .28 + i/n*2.7, t), e = sm(STOP - 1.2, STOP + .3, t), x = ((i/lead - (t - LOOP[0])/2) % 1 + 1) % 1, run = .06 + .94*Math.pow(x, 1.8);   // x = 1 คือหัวแถว
    const calm = .74 + .26*Math.sin(TAU*(t/2 + i/lead));
    return on*(run*(1 - e) + calm*e)*(1 - .25*sm(0, .06, 1 - x)*(1 - e));
  }
  // หัวใจยอดหลังคาเต้น 1 -> 1.1 -> 1 ทุก 1 วินาที
  const beat = t => { const x = ((t % 1) + 1) % 1; return 1 + .1*(sm(0, .16, x)*(1 - sm(.16, .5, x))) + .06*sm(HEART, STOP, t); };
  // หมี: กะพริบตา (1 = ลืม), เอียงหัว, พยักหน้า, กอด (1 = แน่น), ยื่นหัวใจ (1 = สุดแขน)
  const blink = t => [.9, 1.2, 4.3, 6.4, 8.2, 10.6, 13.5, 15.4, 15.7].reduce((v, b) => Math.min(v, 1 - Math.max(0, 1 - Math.abs(t - b)/.13)), 1)*(1 - sm(11.25, 11.4, t)*(1 - sm(12.2, 12.35, t)));   // ช่วง 11.3-12.3 หลับตายิ้มตอนกอดแน่น
  const give = t => sm(8, 8.9, t)*(1 - sm(10.3, 11.1, t));
  const tilt = t => .11*Math.sin(TAU*t/4)*sm(.1, 1, t) + .06*sm(11, 11.6, t)*(1 - sm(12.4, 13.2, t));
  const nod = t => .05*Math.sin(TAU*t/2)*sm(.1, 1, t) - .1*give(t) + .12*sm(11, 11.5, t)*(1 - sm(12.4, 13, t));
  const hug = t => Math.max((.35 + .35*Math.sin(TAU*(t - LOOP[0])/2 - 1.2))*sm(.2, 1.2, t)*(1 - sm(7.6, 8, t)), sm(10.7, 11.4, t)*(.85 + .15*Math.sin(TAU*t/2)));
  // แสงชมพูที่ฐาน: สว่างขึ้นตอนใกล้เสร็จ
  const pink = t => .25*sm(0, 2, t) + .75*sm(LOOP[1], FAST + .6, t);
  // กล้อง: ถอยออกตอนท้าย เหลือที่ด้านบนให้รูปแขกโดยไม่บังหลังคา ; [x, y ของพื้น, หน่วยเวทีต่อเมตร]
  const view = t => { const z = soft(cl((t - COAST - .6)/(STOP - COAST - .6))); return [270, 796 + 22*z, 85 - 13*z]; };
  return { FPS, LEN, LOOP, ALMOST, COAST, STOP, HEART, TEXT, PHOTO, TAU, cl, sm, bez, kick, soft, turn, sway, bulb, beat, blink, give, tilt, nod, hug, pink, view };
})();
