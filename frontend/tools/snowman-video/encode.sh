#!/bin/bash
# encode.sh <โฟลเดอร์ที่ได้จาก render.mjs> [คำนำหน้าชื่อไฟล์ เช่น gift-] [โฟลเดอร์ใน public] [จุดวน] : บีบเป็นวิดีโอที่หน้าเล่นใช้
#   ม้าหมุนวาเลนไทน์: encode.sh <โฟลเดอร์> "" valentine 3.4,7.4   (ใส่ CRF=33 ข้างหน้า: ผ้าไหมกินพื้นที่ไฟล์มาก)
cd "$(dirname "$0")" && O=../../public/${3:-newyear} && K=${4:-0.9,4.9}
# คีย์เฟรมตรงจุดวน เพื่อให้กลับไปเล่นซ้ำได้ทันที
V="-c:v libvpx-vp9 -row-mt 1 -threads 6 -deadline good -cpu-used 2 -b:v 0 -g 60 -force_key_frames 0,$K -an"
R="scale=in_range=full:out_range=tv,format=yuv420p"
ffmpeg -y -loglevel error -i "$1/night.mkv" -vf "$R" $V -crf ${CRF:-29} $O/$2night.webm
ffmpeg -y -loglevel error -i "$1/clear.mkv" -vf "$R" $V -crf 31 $O/$2clear.webm
# สำรองสำหรับเปิดไฟล์ตรง ๆ (file://) หรือเครื่องที่ไม่มี WebGL: วิดีโอที่มีช่องใสในตัว
ffmpeg -y -loglevel error -i "$1/clear.mkv" -filter_complex "split[a][b];[a]crop=iw:ih/2:0:0,$R[c];[b]crop=iw:ih/2:0:ih/2,format=gray[m];[c][m]alphamerge,format=yuva420p" $V -auto-alt-ref 0 -crf 34 $O/$2clear-alpha.webm
for f in "$1"/*.png; do [ -e "$f" ] && cp "$f" $O/; done
ls -la $O
