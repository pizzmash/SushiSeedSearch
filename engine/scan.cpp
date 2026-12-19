// Each group advances four independent boot sequences in parallel. Conditional
// tip rejection is handled lane by lane before generating the first ticket.
#include "stream.h"
using Quad = uint32_t __attribute__((vector_size(16)));
struct Batch {
    Quad a,b,c,d;
    explicit Batch(uint32_t base) {
        a=Quad{base,base+1,base+2,base+3};
        b=a*1812433253u+1u;
        c=b*1812433253u+1u;
        d=c*1812433253u+1u;
    }
    void advance() {
        auto t=a^(a<<11);
        auto v=d^(d>>19)^t^(t>>8);
        a=b; b=c; c=d; d=v;
    }
    sushi::Stream lane(int j) const {
        sushi::Stream r(0);
        r.a=a[j]; r.b=b[j]; r.c=c[j]; r.d=d[j];
        return r;
    }
};
static uint32_t cells[12+256];
extern "C" uint32_t* scratch() { return cells; }

static bool check(sushi::Stream rng) {
    unsigned total=0,plate=0;
    for (int i=0;i<12;) {
        int fish=rng.fish();
        if (sushi::forbidden(total,plate,fish)) continue;
        if (unsigned(fish)!=cells[i]) return false;
        total+=sushi::piece(fish);
        plate+=sushi::piece(fish);
        if (++i%3==0) plate=0;
    }
    return true;
}

// Returns -1 on overflow so that the caller can split and repeat this range.
extern "C" int scan(uint32_t first,uint32_t count) {
    int hits=0;
    for (uint32_t i=0;i<count;i+=4) {
        Batch rng(first+i);
        #pragma clang loop unroll_count(4)
        for (int j=0;j<103;j++) rng.advance();
        const auto firstTip=rng.d;
        for (int j=0;j<51;j++) rng.advance();
        const Batch second=rng;
        for (int j=0;j<64;j++) rng.advance();
        for (int j=0;j<4 && i+j<count;j++) {
            auto tips=second.lane(j), stream=rng.lane(j);
            while (tips.d%6==firstTip[j]%6) {
                tips.draw();
                stream.draw();
            }
            if (check(stream)) {
                if (hits==256) return -1;
                cells[12+hits++]=first+i+j;
            }
        }
    }
    return hits;
}
