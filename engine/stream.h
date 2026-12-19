#pragma once
#include <cstdint>



namespace sushi {
struct Stream {
    uint32_t a, b, c, d;
    explicit Stream(uint32_t seed) {
        a = seed;
        b = a * 1812433253u + 1u;
        c = b * 1812433253u + 1u;
        d = c * 1812433253u + 1u;

        for (int i = 0; i < 15; ++i) draw();
    }
    uint32_t draw() {
        uint32_t t = a ^ (a << 11);
        uint32_t v = d ^ (d >> 19) ^ t ^ (t >> 8);
        a = b; b = c; c = d; d = v;
        return v;
    }
    unsigned fish() {
        unsigned r = draw() % 135;
        return (r < 21) + (r < 41) + (r < 51) + (r < 61) + (r < 86) + (r < 111);
    }
};

// Three bits per ingredient. A plate has at most two copies, all open plates
// together have at most five. Total already includes any partial ticket.
inline unsigned count(unsigned items, int fish) { return (items >> (3 * fish)) & 7u; }
inline unsigned piece(int fish) { return 1u << (3 * fish); }
inline bool forbidden(unsigned all, unsigned plate, int fish) {
    return count(all, fish) >= 5 || count(plate, fish) >= 2;
}
}
