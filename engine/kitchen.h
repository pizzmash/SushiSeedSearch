#pragma once
// A deterministic score-attack kitchen. One tick represents one frame at 60 Hz.
#include "stream.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdlib>

namespace sushi {
constexpr int end = 10800, rice = 7, nori = 8;
constexpr int cap[] = {10,10,5,8,8,6,6,14,6};
constexpr double dt = double(float(1.0 / 60.0));
enum EventKind : uint8_t { Start, Arrive, Usable, Slice, Points, Close, Replace };
struct Event { uint16_t tick; EventKind kind; uint8_t value; };
enum Key : int8_t { Back, Left, Right, Up, Down, Confirm, None };
enum Station : int8_t { Case, Tray, Make };

// Unity accumulates the countdown in single precision. The scene clock is
// independent and only affects input delays on float-duration boundaries.
struct Tables {
    int wait[end+1], stage[end+1];
    Tables() {
        std::array<float,end+1> time;
        time[0]=180.f;
        for (int f=1; f<=end; ++f) time[f]=std::max(0.f, time[f-1]-float(dt));
        for (int f=0; f<=end; ++f) {
            int t=std::min(end, f+14);
            while (t<end && time[t]>time[f]-.25f) ++t;
            wait[f]=t;
            t=std::min(end, f+465);
            while (t<end && time[f]-time[t]<7.75f) ++t;
            stage[f]=t;
        }
    }
};
inline const Tables tables;

// A trace is only enabled for a selected match. Recording is separate from
// the beam state so simulating thousands of alternative moves stays cheap.
enum Action { NewTurn, Prep, Cut, Take, Form, Wrap, Serve, Order, Refill };
struct Record {
    int frame, action, fish, slot, detail, stock[12];
};
inline Record records[1024];
inline int recorded = -1;

struct Kitchen {
    Stream rng;
    int origin, frame=1, points=0, served=0, draws=15;
    int ready[9]{}, due[9]{};
    int riceEmpty=0, blocked=0, lastFrame=-2, boardReady=0, cutAt=0;
    unsigned tickets[4]{}, need[4]{};
    int8_t left[4]{}, stock[9]{}, fillets[10]{}, available[3]{}, space=10;
    bool refilling[9]{}, trimmed[2]{};
    int8_t raw=0, tray=0, plate=0, board=-1, target=-1, lastFish=-1;
    int8_t recovery=14, firstCut=0, visits=0;
    Station station=Case;
    Key last=None;
    int nevents=0;
    Event queue[24]{};  // at most nine refills, four plate replacements and pending cuts/credits

    void log(Action action, int fish=-1, int slot=-1, int detail=0) const {
        if (recorded<0) return;
        if (recorded>=1024) std::abort();
        auto& row = records[recorded++];
        row.frame=frame;
        row.action=action;
        row.fish=fish;
        row.slot=slot;
        row.detail=detail;
        std::copy_n(stock,9,row.stock);
        std::copy_n(available,3,row.stock+9);
    }

    Kitchen(unsigned seed, int scene) : rng(seed), origin(scene) {
        for (int f=0;f<9;++f) stock[f]=cap[f];
        for (auto& slot:fillets) slot=-1;
        for (int p=0;p<4;++p) open(p);
    }

    int extra(int input, int ticks) const {
        double start=double(origin)+input-1;
        return float((start+ticks)*dt)-float(start*dt)<float(ticks/60.0);
    }
    void open(int p, bool replacement=false) {
        int recipe=0;
        unsigned other=tickets[0]+tickets[1]+tickets[2]+tickets[3]-tickets[p];
        unsigned order=0;
        for (int n=0;n<3;) {
            int f=rng.fish();
            ++draws;
            if (forbidden(other+order,order,f)) continue;
            order+=piece(f);
            recipe=recipe*10+f;
            ++n;
        }
        tickets[p]=need[p]=order;
        left[p]=3;
        if (replacement) log(Order,-1,p,recipe);
    }

    // Events sorted in reverse order, oldest at the back. The low bit
    // encodes the after-input phase of a new order on its creation frame.
    void add(int t, EventKind kind, int value) {
        if (nevents>=24 || t<frame) std::abort(); // Event queue
        int tick=2*t+(kind==Replace);
        int i=nevents++;
        while (i && queue[i-1].tick<=tick) {queue[i]=queue[i-1]; --i;}
        queue[i]={uint16_t(tick),kind,uint8_t(value)};
    }
    int refillDuration() const {
        int ticks=884+std::max(0,blocked-frame);
        for (int f=0;f<7;++f) if (refilling[f] && due[f]) ticks+=18;
        return ticks;
    }
    int emptyTicks(int f) const {return recovery+(f==2 ? 0 : 23);}
    void consume(int f, bool wrapped=false) {
        if (stock[f]<=0) std::abort(); // Insufficient stock
        if (--stock[f]) return;
        if (f<2) trimmed[f]=false;
        int delay=f==rice ? (wrapped?110:76) : f==nori ? 38 :
                  f<3 ? emptyTicks(f) : (f==3 || f==4) ? 110 : 76;
        due[f]=frame+delay+(f==rice ? 450 : f==nori ? 570 : refillDuration());
        add(frame+delay,Start,f);
    }
    void cut(int f) {
        recovery=13+extra(frame-1,12);
        consume(f);
        if (!space) std::abort(); // Tray full
        for (auto& s:fillets) if (s<0) {s=f; break;}
        ++available[f];
        --space;
        boardReady=frame+recovery;
        log(Cut,f);
    }
    void advance(int to) {
        if (to<frame) std::abort(); // Clock moved backwards
        to=std::min(to,end);
        while (nevents && queue[nevents-1].tick<=2*to) {
            auto event=queue[--nevents];
            frame=event.tick/2;
            int f=event.value;
            switch (event.kind) {
            case Start: {
                int duration=f==rice ? 450 : f==nori ? 570 : refillDuration();
                refilling[f]=true;
                if (f==rice) riceEmpty=frame;
                due[f]=frame+duration;
                ready[f]=due[f]+(f>=rice?30:0);
                add(due[f],Arrive,f);
                break;
            }
            case Arrive:
                stock[f]=cap[f];
                if (f==rice) {
                    draws+=14;
                    for (int k=0;k<14;++k) rng.draw();
                }
                if (f<2) trimmed[f]=false;
                due[f]=0;
                add(ready[f],Usable,f);
                log(Refill,f,-1,ready[f]);
                if (f<7) blocked=std::max(blocked,frame+18);
                break;
            case Usable: refilling[f]=false; break;
            case Slice: cut(f); cutAt=0; ++visits; break;
            case Points: points+=f; break;
            case Close: tickets[f]=0; break;
            case Replace: open(f,true); break;
            }
        }
        frame=to;
    }
    int secured() const {
        int score=points;
        for (int i=0;i<nevents;++i)
            if (queue[i].kind==Points && queue[i].tick<=2*end) score+=queue[i].value;
        return score;
    }
    bool ticks(int n) {advance(frame+n); return frame<end;}
    int tap(int t, int first) const {
        t=std::max(t,blocked);
        return t+((t-first)&1);
    }
    bool awaitInput(int first=-1) {
        while (frame<end) {
            int t=first<0 ? std::max(frame,blocked) : tap(frame,first);
            if (t==frame) return true;
            advance(t);
        }
        return false;
    }
    bool press(Key key, int duration=1) {
        if (last==key && lastFrame==frame-1 && !ticks(1)) return false;
        if (!awaitInput(frame)) return false;
        last=key;
        lastFrame=frame;
        return ticks(duration) || duration==1;
    }
    bool waitFor(int f) {
        while (frame<end && (!stock[f] || refilling[f])) {
            if (!nevents) std::abort(); // No refill pending
            advance((queue[nevents-1].tick+1)/2);
        }
        return frame<end;
    }
    void stageRice() {
        if (refilling[rice]) advance(std::max(frame,std::min(ready[rice],tables.stage[riceEmpty])));
    }
    void toCase() {
        if (station==Make) press(Back,12);
        if (station==Tray) press(Back);
        station=Case;
    }
    bool selectRaw(int f, bool stage) {
        toCase();
        while (raw!=f) {
            if (!press(raw<f ? Right : Left)) return false;
            raw+=raw<f ? 1 : -1;
        }
        if (stage) stageRice();
        return press(Confirm);
    }
    void selectSlice(int f) {
        if (station!=Tray) {
            toCase();
            if (!press(Down)) return;
            tray=0;
        }
        int targetSlot=0;
        while (targetSlot<10 && fillets[targetSlot]!=f) ++targetSlot;
        if (targetSlot==10) std::abort(); // No slice
        while (fillets[tray]!=f) {
            int delta=(targetSlot>tray?1:-1)*(targetSlot/5!=tray/5?5:1);
            if (!press(delta==5?Right:delta==-5?Left:delta==1?Down:Up)) return;
            tray+=delta;
        }
        station=Tray;
    }
    void serve(int f,int p) {
        bool wrapped=f==3 || f==4, onBoard=station==Make && lastFish==f;
        if (f<3) selectSlice(f);
        else if (!onBoard) selectRaw(f,true);
        if (frame==end) return;
        if (f<3) {
            stageRice();
            if (!press(Confirm)) return;
            fillets[tray]=-1;
            --available[f]; ++space;
            log(Take,f);
        }
        int first=onBoard?frame:frame-1;
        if (!onBoard && !ticks(13+2*extra(frame-1,12))) return;
        if (!waitFor(rice) || (wrapped && !waitFor(nori)) || !awaitInput(first)) return;
        ticks(1);
        if (f>=3) consume(f);
        consume(rice,wrapped);
        log(Form,f);
        int start=frame;
        while (plate!=p) {
            if (!press(plate<p?Right:Left)) return;
            plate+=plate<p?1:-1;
        }
        if (wrapped) {
            if (!ticks(std::max(0,start+72-frame))) return;
            consume(nori);
            log(Wrap,f);
        }
        if (!ticks(std::max(0,start+(wrapped?111:77)-frame)) || !awaitInput(frame)) return;
        ticks(1);
        int back=4+extra(frame-1,3), credit=frame+back+41;
        add(credit,Points,70);
        if (!count(need[p],f)) std::abort(); // Invalid delivery
        need[p]-=piece(f);
        if (--left[p]==0) {
            add(credit+15,Points,100);
            add(credit,Close,p);
            add(credit+180,Replace,p);
        }
        ++served;
        log(Serve,f,p);
        ticks(back);
        station=f<3 ? Tray : wrapped && stock[f] ? Make : Case;
        lastFish=station==Make?f:-1;
    }
    void leave() {
        int f=board, p=visits ? target : -1;
        firstCut=0;
        int back=frame;
        if (cutAt) advance(std::max(frame,cutAt));
        board=target=lastFish=-1;
        station=Case;
        if (!stock[f]) {
            if (!ticks(emptyTicks(f))) return;
        } else {
            int t=std::max(frame,boardReady);
            advance(t+((t-back)&1));
            if (!press(Back,12)) return;
        }
        if (p>=0) serve(f,p);
    }
    int work(int f) const {return f!=2?32:stock[f]==1?1:21;}
    void enter(int f,int p) {
        if (!selectRaw(f,false)) return;
        int confirm=frame-1;
        bool fresh=f<2 && !trimmed[f];
        if (!ticks((fresh?50:13)+extra(confirm,12))) return;
        board=f; target=p; visits=0; boardReady=frame;
        if (!awaitInput()) return;
        int duration=work(f)+((frame-confirm)&1);
        if (f<2) {
            trimmed[f]=true;
            firstCut=duration;
        } else if (ticks(duration)) {
            visits=1;
            cut(f);
            if (!stock[f] || !space) leave();
        }
    }
    void another() {
        int f=board;
        if (firstCut) {
            ticks(firstCut);
            firstCut=0;
            if (frame<end) {
                cut(f);
                visits=1;
                if (!stock[f] || !space) leave();
            }
            return;
        }
        if (!cutAt) {
            int first=boardReady-recovery+(f==2);
            while (frame<end) {
                int issue=tap(std::max(frame,boardReady),first);
                if (frame<due[rice] && due[rice]<=issue) {advance(due[rice]);return;}
                if (issue==frame) break;
                advance(issue);
            }
            if (frame==end) return;
            cutAt=frame+work(f);
            add(cutAt,Slice,f);
        }
        if (frame<due[rice] && due[rice]<cutAt) {advance(due[rice]);return;}
        advance(cutAt);
        if (frame<end && (!stock[f] || !space)) leave();
    }
    bool legal(int a) const {
        if (frame>=end || a<0 || a>33) return false;
        if (board>=0) return a==32 || (a==33 && stock[board] && space);
        if (a>=32) return false;
        if (a==31) return true;
        if (a>=28) return space && stock[a-28];
        int f=a/4;
        return count(need[a%4],f) && (f<3 ? available[f] || (stock[f] && space) : stock[f]);
    }
    void step(int a) {
        if (recorded>=0 && a<32) {
            log(NewTurn);
            if (a<31) {
                int f=a<28?a/4:a-28;
                if (f<2 && !trimmed[f] && (a>=28 || !available[f])) log(Prep,f);
            }
        }
        if (a==31) advance(tables.wait[frame]);
        else if (a==32) leave();
        else if (a==33) another();
        else if (a>=28) enter(a-28,-1);
        else if (a<12 && !available[a/4]) enter(a/4,a%4);
        else serve(a/4,a%4);
    }
};
}
