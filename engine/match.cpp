// Fast mirror of the visible-order policy for large batches. Only the kitchen uses
// the order stream. The policy reads the same visible counts, tray and stock.
#include "kitchen.h"
#include <tuple>

namespace {
using namespace sushi;

int choose(const Kitchen& k, int previous, int& batch) {
    const unsigned needs = k.need[0] + k.need[1] + k.need[2] + k.need[3];
    int selected = -1;
    std::tuple<bool, bool, int> best;
    if (k.stock[rice]) {
        for (int f=0; f<7; ++f) {
            const int wanted = count(needs, f);
            if (!wanted || (f<3 ? !k.available[f] : !k.stock[f])) continue;
            if ((f==3 || f==4) && !k.stock[nori]) continue;
            int slot = -1;
            for (int p=0; p<4; ++p) {
                if (count(k.need[p], f) && (slot<0 || k.left[p]<k.left[slot])) slot=p;
            }
            const auto priority = std::make_tuple(f==previous, k.left[slot]==1, wanted);
            if (selected<0 || priority>best) {
                selected = f*4 + slot;
                best = priority;
            }
        }
    }
    if (selected>=0) return selected;
    int missing = 0;
    selected = 31;
    for (int f=0; f<3 && k.space; ++f) {
        const int n = int(count(needs, f)) - k.available[f];
        if (k.stock[f] && n>missing) {
            selected = 28+f;
            missing = n;
            batch = std::min({missing, int(k.stock[f]), int(k.space)});
        }
    }
    return selected;
}

// The shared kitchen represents each order as a multiset. For preparation
// we also need its actual order of arrival, to replay the shown directions.
using Recipe = std::array<int,3>;
Recipe recipe(Stream cursor, const Kitchen& k, int slot) {
    const unsigned other = k.tickets[0]+k.tickets[1]+k.tickets[2]+k.tickets[3]-k.tickets[slot];
    Recipe r{};
    unsigned plate=0;
    for (int i=0; i<3;) {
        const int f=cursor.fish();
        if (forbidden(other+plate,plate,f)) continue;
        r[i++]=f;
        plate+=piece(f);
    }
    return r;
}

Kitchen opening(uint32_t seed, int clock, Stream cursor, Recipe* recipes=nullptr) {
    Kitchen k(seed,clock);
    k.rng=cursor;
    k.draws=15;
    std::fill_n(k.tickets,4,0u);
    for (int p=0; p<4; ++p) {
        if (recipes) recipes[p]=recipe(k.rng,k,p);
        k.open(p);
    }
    return k;
}

// Same serial adjustment as prep.prepare: a single cut at a time, waiting for
// the replacement before starting another plate. The chosen path is also
// replayed from the original observations before the user sees the instructions.
int prepare(uint32_t seed, int clock, Stream cursor, const char* slots, int delta) {
    Recipe recipes[4];
    Kitchen k=opening(seed,clock,cursor,recipes);
    const int before=k.draws;
    for (int i=0; slots[i]; ++i) {
        int p=slots[i]-'1';
        if (p<0 || p>3 || i>=10) return -1;
        for (int f:recipes[p]) {
            int n=k.served;
            while (k.served==n) {
                if (k.frame>=end) return -1;
                int a=k.board<0 ? f*4+p : k.firstCut ? 33 : 32;
                k.step(k.legal(a) ? a : 31);
            }
        }
        // Refills after pieces 14 and 28 occur before finishing their plate.
        const auto replacement=recipe(k.rng,k,p);
        while (!k.left[p]) {
            if (k.frame>=end) return -1;
            k.step(31);
        }
        recipes[p]=replacement;
    }
    return k.draws-before==delta ? k.frame : -1;
}

void play(Kitchen k, int delay, int* out) {
    int previous=-1, batch=0, opening[4]{}, ordered[3]{};
    bool first=true;
    while (k.frame<end) {
        int action;
        if (k.board>=0) action=k.visits<batch ? 33 : 32;
        else {
            action=choose(k,previous,batch);
            if (action!=31) {
                k.advance(k.frame+delay);
                if (k.frame>=end) break;
                if (action<28) previous=action/4;
                else first=false;
            }
        }
        if (!k.legal(action)) std::abort();
        const int before=k.served;
        k.step(action);
        if (k.served>before) {
            if (action<12) ++ordered[action/4];
            if (first && k.served<=cap[rice]) ++opening[action%4];
        }
    }
    int total = k.served, served = 0, initial = 0;
    for (int p=0; p<4; ++p) {
        served += opening[p];
        initial += std::min(3,opening[p]);
        total += k.left[p];
        for (int f=0; f<3; ++f) ordered[f] += count(k.need[p],f);
    }
    out[0]=k.points;
    out[1]=served;
    out[2]=initial;
    out[3]=total;
    for (int f=0; f<3; ++f) out[4+f]=ordered[f];
}
}


using namespace sushi;
// Exclusive to this worker. The JS bridge copies out each result immediately.
static int workspace[65536];
extern "C" int* scratch() { return workspace; }
extern "C" void begin_trace() { recorded=0; }
extern "C" Record* trace_data() { return records; }
extern "C" int end_trace() {
    const int n=recorded;
    recorded=-1;
    return n;
}
extern "C" int preparation(const Stream* cursor, const char* slots, int delta) {
    return prepare(0,6000,*cursor,slots,delta);
}
extern "C" void visible(const Stream* cursor, int delay, int* out) {
    play(opening(0,6000,*cursor),delay,out);
}
extern "C" int playback(const Stream* cursor, const int* moves, int n,
                        int clock, int* frame) {
    auto k=opening(0,clock,*cursor);
    for (int i=0;i<n;++i) {
        if (!k.legal(moves[i])) return -1;
        k.step(moves[i]);
    }
    *frame=k.frame;
    k.advance(end);
    return k.points;
}
