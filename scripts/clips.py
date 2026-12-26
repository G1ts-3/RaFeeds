"""Render original city loops. Run from project root with Pillow + imageio-ffmpeg."""
from math import sin, cos, pi
from pathlib import Path
from random import Random
from subprocess import Popen, PIPE
from PIL import Image, ImageDraw, ImageColor
from imageio_ffmpeg import get_ffmpeg_exe

FPS = 24
clips = [
    ("demo_tt_1", 9, "#13264e", "#f79a70"),
    ("demo_story_2", 7, "#132235", "#79abbb"),
    ("demo_tt_2", 12, "#624388", "#ff805e"),
    ("demo_ig_5", 8, "#145264", "#e7a878"),
    ("demo_live_1", 48, "#854573", "#ffad78"),
]
out = Path("public/demo")


def draw_frame(bg, lights, k, t):
    im = bg.copy()
    w, h = im.size
    d = ImageDraw.Draw(im, "RGBA")
    rect = d.rectangle
    circle = d.circle
    dark = "#101b30"
    cream = "#ffe0a3"
    for x, y, delay in lights:
        if t >= delay:
            rect((x,y,x+4,y+7), cream if delay>2 else "#ef8c55")
    if k in (0, 1, 4):
        # Moving carriages and their reflections on the river.
        track = int(.60*h)
        rect((0,track,w,track+11),dark)
        for i in range(0,w+250,165):
            x = i-int(t*(165 if k==1 else 66))%165
            rect((x,track-47,x+161,track-1),"#d9875b" if k==1 else "#456078")
            rect((x,track-13,x+161,track-9),"#ffad79")
            for j in range(6):
                a=x+6+j*26
                rect((a,track-40,a+19,track-20),cream)
                rect((a,track-36,a+19,track-34),"#e1a977")
        for i in range(11):
            x=i*119
            rect((x,track+10,x+15,track+64),dark)
            d.line((x,track+10,x+39,track+48),dark,5)
        for i in range(135):
            y = track+66+i*2
            a = (i*94+int(15*sin(t*3+i*83)))%w
            rect((a,y,a+14+i%39,y+1),(255,187,120,114))
    if k == 0:
        for j in range(4):
            x = j*149+25
            y = 173+int(45*sin((x+17)/160))
            d.line((x,0,x,y),dark,3)
            d.rounded_rectangle((x-26,y,x+26,y+76),20,"#ff7343")
            for r in range(6):
                d.line((x-22,y+11+r*10,x+22,y+11+r*10),"#a24141",2)
            for r in range(8):
                circle((x,y+38),32+r*6,(255,154,68,16))
            rect((x-13,y-4,x+13,y+4),dark)
            rect((x-13,y+72,x+13,y+80),dark)
        for j in range(56):
            circle(((j*7+80*sin(t+j))%w,(j*91-22*t)%h),2,cream)
    if k == 1:
        rect((0,0,w,95),dark)
        rect((55,90,83,h),dark)
        rect((0,681,w,h),dark)
        rect((0,701,w,711),"#d79743")
        d.line((0,154,w,154),dark,3)
        for i in range(300):
            x=(i*109-t*48)%w
            y=(i*273-t*(-535+i%57))%h
            d.line((x,y,x-2,y+15),(224,249,255,90),1)
        rect((31,174,107,250),cream)
        d.polygon([(55,235),(90,210),(55,188)],dark)
    if k == 2:
        # A flock of birds turning above dark branches.
        for j in range(12):
            x=(j*67+65*t)%(w+100)-50
            y=130+j*26+10*sin(t*3+j)
            flap=10*sin(7*t+.3*j)
            d.line([(x-16,y-flap),(x-6,y-3),(x,y),(x+6,y-3),(x+16,y-flap)],dark,3)
        for i in range(75):
            circle((i*13%w,650+50*sin(i)+22*cos(i*2+t*.6)),29,dark)
    if k == 3:
        d.line((180,335,w,335),dark,18)
        rect((w-63,250,w-41,h),dark)
        d.rounded_rectangle((125,150,325,509),46,dark)
        for j,c in enumerate(["#ff5340","#ffc936","#6affe3"]):
            y=219+109*j
            on = j == (0 if t<3 else 2 if t<7 else 1)
            circle((225,y),44,c if on else "#344450")
            if on:
                for r in range(6):
                    circle((225,y),40+6*r,ImageColor.getrgb(c)+(14,))
        for j in range(3):
            x=(j*210+210*max(0,t-3))%630-154
            d.rounded_rectangle((x,633,x+145,679),11,["#be5245","#deb36b",dark][j])
            d.rounded_rectangle((x+20,608,x+99,657),13,dark)
            for a in (x+25,x+118):
                circle((a,679),16,dark)
    if k == 4:
        # Studio window, turntable, rotating record and steaming cup.
        for x in [28,300,570,788]:
            rect((x,0,x+13,h),dark)
        rect((0,335,w,h),"#75444a")
        rect((0,335,w,345),dark)
        d.rounded_rectangle((85,320,476,440),15,"#18223a")
        for r in range(16):
            d.ellipse((130+r*6,325+r*2,396-r*6,425-r*2),outline="#43516a",width=2)
        d.ellipse((226,361,300,389),fill="#e87258")
        circle((263+22*cos(3.49*t),375+8*sin(3.49*t)),4,cream)
        d.line([(434,344),(410,369),(330,391)],cream,7)
        d.ellipse((607,339,676,391),outline=cream,width=11)
        d.rounded_rectangle((536,317,635,412),16,cream)
        d.ellipse((536,307,635,333),fill="#402433",outline=cream,width=8)
        for i in range(3):
            d.line([(566+i*20+6*sin(y/10+2*t+i),300-y) for y in range(69)],(255,244,213,138),3)
        for j in range(4):
            x=690+j*32
            y=113+j*29
            rect((x,0,x+2,y),dark)
            circle((x,y),14,cream)
    return im


for k,(name,length,top,bottom) in enumerate(clips):
    w,h=(448+2,800) if k!=4 else (832,468)
    rng=Random(k)
    bg=Image.new("RGB",(w,h))
    d=ImageDraw.Draw(bg)
    for y in range(h):
        f=min(1,y/(h*.52))
        color=tuple(int(a*(1-f)+b*f) for a,b in zip(ImageColor.getrgb(top),ImageColor.getrgb(bottom)))
        d.line((0,y,w,y),color)
    d.circle((w*.36,h*.32),min(w,h)*(.19 if k==2 else .097),"#ffe78e")
    light=[]
    for i,col in enumerate(["#846077","#523f62","#253354"]):
        x=0
        while x<w:
            width=rng.randint(43,90)
            y=int(h*rng.uniform(.29+i*.075,.48+i*.025))
            d.rectangle((x,y,x+width,h),col)
            d.rectangle((x+6,y-9,x+19,y),col)
            d.line((x+9,y-34,x+9,y),col,2)
            light=[l for l in light if not(x-4<=l[0]<=x+width and l[1]>=y-8)]
            for a in range(x+6,x+width-9,12):
                for b in range(y+9,int(.60*h),17):
                    if rng.random()<.45:
                        light.append((a,b,rng.uniform(-4,6)))
            x+=width
    cmd=[get_ffmpeg_exe(),"-y","-loglevel","error","-f","rawvideo","-pix_fmt","rgb24","-s",f"{w}x{h}","-r",str(FPS),"-i","-","-f","lavfi","-i",f"anoisesrc=color=pink:amplitude=0.035:seed=55:duration={length}","-pix_fmt","yuv420p","-c:v","libx264","-preset","fast","-crf","21","-g","48","-c:a","aac","-b:a","64k","-movflags","+faststart",str(out/(name+".mp4"))]
    with Popen(cmd,stdin=PIPE) as proc:
        for i in range(length*FPS):
            frame=draw_frame(bg,light,k,i/FPS)
            if i==FPS:
                frame.save(out/(name+".webp"),quality=90)
            proc.stdin.write(frame.tobytes())
    if proc.returncode:
        raise RuntimeError(name)
    print(name,length)
