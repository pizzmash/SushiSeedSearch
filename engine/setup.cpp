// Explore completed-plate sequences in a single game. Merge states only if
// the stream position and the multiset of open tickets agree. Slot names
// are immaterial to future rejection sampling; keep one actual path to replay.
#include "stream.h"
#include <algorithm>
#include <array>
#include <map>
#include <vector>

namespace {
using Counts = std::array<unsigned,4>;
using Key = std::array<unsigned,5>;
struct Path {
    Counts plates;
    unsigned pos = 0, code = 0, switches = 0;
    Key key() const {
        // Last slot is distinguished to preserve the best switch count.
        auto sorted = plates;
        std::swap(sorted[0],sorted[code&3]);
        std::sort(sorted.begin()+1,sorted.end());
        return {pos, sorted[0], sorted[1], sorted[2], sorted[3]};
    }
    bool better(const Path& p) const {
        return switches<p.switches || (switches==p.switches && code<p.code);
    }
};
}

// Return (number of plates, additional draws, two bits per chosen slot).
// There may be multiple draw counts for a given number of completed plates.
extern "C" int completions(const sushi::Stream* cursor, const int* fish, int limit,
                           unsigned* rows, int capacity) {
    if (limit<0 || limit>10) return -1;
    sushi::Stream stream=*cursor;
    std::vector<int> future;
    Path root{};
    for(int i=0;i<12;++i){
        if (fish[i]<0 || fish[i]>6) return -1;
        root.plates[i/3]+=sushi::piece(fish[i]);
    }
    std::vector<Path> layer{root};
    int n=0;
    for(int paid=1;paid<=limit;++paid) {
        std::map<Key,Path> next;
        std::map<unsigned,Path> out;
        for(const auto& parent:layer) {
            unsigned total=0;
            for(auto plate:parent.plates) total+=plate;
            for(unsigned slot=0;slot<4;++slot) {
                auto p=parent;
                if(paid>1 && (p.code&3)!=slot) ++p.switches;
                p.code=p.code*4+slot;
                if(paid==5 || paid==10) p.pos+=14;
                unsigned other=total-p.plates[slot], order=0;
                for(int done=0;done<3;) {
                    while(p.pos>=future.size()) future.push_back(stream.fish());
                    int f=future[p.pos++];
                    if (sushi::forbidden(other+order,order,f)) continue;
                    order+=sushi::piece(f);
                    ++done;
                }
                p.plates[slot]=order;
                auto entry=out.emplace(p.pos,p);
                if (!entry.second && p.better(entry.first->second)) entry.first->second=p;
                if (paid<limit) {
                    auto inserted=next.emplace(p.key(),p);
                    if (!inserted.second && p.better(inserted.first->second)) inserted.first->second=p;
                }
            }
        }
        for(const auto& item:out){
            if(n>=capacity) return -2;
            *rows++=paid; *rows++=item.first; *rows++=item.second.code;
            ++n;
        }
        layer.clear();
        for(const auto& item:next) layer.push_back(item.second);
    }
    return n;
}
