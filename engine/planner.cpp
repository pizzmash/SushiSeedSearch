#include "kitchen.h"
#include <vector>

using namespace sushi;

namespace {
struct Move {
    uint8_t first=31, cuts=0;
    bool leave=false;
    void play(std::vector<int>& actions) const {
        actions.push_back(first);
        for (int i=0;i<cuts;++i) actions.push_back(33);
        if (leave) actions.push_back(32);
    }
};
struct Arc {int parent; Move action;};
struct Node {Kitchen state; int parent;};
struct Rank {int score, index; uint64_t signature;};
struct Entry {Kitchen state; Arc edge;};
using Beam=std::vector<Node>;

// Deduplicate by strategically relevant inventory, active tickets and
// displacement in the inferred stream. Similar arrangements of cursors
// or nearly equivalent event times compete for the same place.
uint64_t signature(const Kitchen& k,int mode) {
    uint64_t h=k.draws;
    if (mode==0) {
        for (int p=0;p<4;++p) {
            h=h*1000003u+k.tickets[p];
            h=h*1000003u+k.need[p];
        }
    } else if (mode==1) {
        for (int p=0;p<4;++p) {
            uint64_t pair=k.tickets[p]+uint64_t(k.need[p])*1000003u;
            h+=pair*(pair+378551u);
        }
    } else {
        h=h*1000003u+k.need[0]+k.need[1]+k.need[2]+k.need[3];
        if (mode==2) h=h*1000003u+k.tickets[0]+k.tickets[1]+k.tickets[2]+k.tickets[3];
    }
    for (int f=0;f<3;++f) h=h*13+k.available[f];
    if (mode!=4) for (int f=0;f<7;++f) h=h*13+k.stock[f];
    return h*4+2*k.trimmed[0]+k.trimmed[1];
}

// Positions in the ordered coefficient vector of web/model.json.
enum Coefficient {
    VisibleSlice, PredictedSlice, ExtraSlice, Trimmed, VisibleDirect, PrepShortage,
    StockShortage, Wrapped, Incomplete, Horizon, Fade, Noise, SignatureMode, Salt,
    PredictedDirect, PrepFill, AdvanceMask, StreamGroups
};

struct Search {
    int width;
    const int* p;
    std::vector<Arc> history;
    std::vector<Entry> choices;
    std::vector<Rank> ranks;
    std::vector<uint64_t> seen;
    int bestScore=-1, bestFrame=end+1;
    Arc best{};
    uint64_t nodes=0;
    Search(int w,const int* params) : width(w), p(params) {
        history.reserve(110*w);
        choices.reserve(24*w);
        ranks.reserve(24*w);
        size_t slots=16;
        while (slots<size_t(w)*64) slots*=2;
        seen.resize(slots);
    }
    // p contains positional weights in frames. Evaluate resources left for
    // the current rice batch. The full search uses exact, branch-dependent
    // draws; this ordering heuristic only estimates demand until the refill.
    int value(const Kitchen& state, int until=0) const {
        int when=until ? state.ready[rice] : state.frame+184;
        if ((p[AdvanceMask]&1) && until && when>state.frame) {
            // No new delivery can occur while the rice is unavailable.
            // Include the pending openings and fourteen orientation draws.
            Kitchen future=state;
            future.advance(when);
            return estimate(future,until)+when-std::max(state.frame,until);
        }
        if ((p[AdvanceMask]&2) && !until && state.stock[rice]>=3 && when<end) {
            Kitchen future=state;
            future.advance(when);
            return estimate(future,0)+when-state.frame;
        }
        return estimate(state,until);
    }
    int estimate(const Kitchen& k, int until) const {
        int time=std::max(k.frame,until);
        int remaining=std::min(until ? 14 : int(k.stock[rice]), (end-time+30)/104);
        int partial=0;
        for (int n:k.left) if (n) partial+=3-n;
        int merit=-time-partial*(time>end-550 ? 32:p[Incomplete])/3;
        if (p[Noise]) {
            uint32_t x=k.rng.d*2654435761u+uint32_t(k.frame*5839+p[Salt]);
            x=(x^(x>>16))*0x85ebca6bU;
            merit+=int(x%unsigned(p[Noise]));
        }
        if (!remaining) return merit;
        unsigned demand=k.need[0]+k.need[1]+k.need[2]+k.need[3];
        int extra[7]{};
        if (p[Horizon]) {
            Stream forecast=k.rng;
            int n=std::min(remaining,p[Horizon]);
            for (int j=0;j<n;++j) ++extra[forecast.fish()];
        }
        int quick=0, value=0, debt=0;
        for (int f=0;f<3;++f) {
            int d=count(demand,f), s=k.available[f];
            int here=std::min(s,d), later=std::min(s,d+extra[f]);
            int saved=here*p[VisibleSlice]+(later-here)*p[PredictedSlice]+(s-later)*p[ExtraSlice];
            value+=f==2 ? saved*3/4 : saved;
            if (f<2 && k.trimmed[f]) value+=p[Trimmed];
            quick+=later;
            debt+=std::max(0,d-s-k.stock[f]);
        }
        for (int f=5;f<=6;++f) {
            int d=count(demand,f), stock=k.stock[f];
            int accessible=std::min(d+extra[f],stock);
            quick+=accessible;
            debt+=std::max(0,d-stock);
            value+=p[VisibleDirect]*std::min(d,stock)+p[PredictedDirect]*std::max(0,accessible-d);
        }
        int wrapped=count(demand,3)+count(demand,4);
        value-=p[Wrapped]*(wrapped+(extra[3]+extra[4])/2);
        value-=p[StockShortage]*debt;
        value-=p[PrepShortage]*std::max(0,remaining-quick);
        if (until) value+=p[PrepFill]*(10-k.space);
        int fade=std::min(14,remaining+p[Fade]);
        return merit+value*fade/14;
    }
    void consider(const Kitchen& k, Arc edge, int until=0) {
        ++nodes;
        if (k.frame>=end-1000) {
            int score=k.secured();
            if (score>bestScore || (score==bestScore && k.frame<bestFrame)) {
                bestScore=score; bestFrame=k.frame; best=edge;
            }
        }
        if (k.frame>=end-117) return;
        ranks.push_back({value(k,until),int(choices.size()),signature(k,p[SignatureMode])});
        choices.push_back({k,edge});
    }
    void prune(Beam& out) {
        out.clear();
        std::sort(ranks.begin(),ranks.end(),[](Rank a,Rank b) {
            return a.score!=b.score ? a.score>b.score : a.index<b.index;
        });
        std::fill(seen.begin(),seen.end(),uint64_t(0));
        std::array<int,512> slots{};
        int quota=p[StreamGroups] ? std::max(2,width/p[StreamGroups]) : width;
        std::vector<int> other;
        auto keep=[&](int index) {
            const Entry& v=choices[index];
            out.push_back({v.state,int(history.size())});
            history.push_back(v.edge);
        };
        int scanned=0;
        for (const auto& r:ranks) {
            if (++scanned>width*6 && int(out.size()+other.size())>=width) break;
            uint64_t key=r.signature | 1ull<<63;
            size_t i=(key*0x9e3779b97f4a7c15ull>>24)&(seen.size()-1);
            while (seen[i] && seen[i]!=key) i=(i+1)&(seen.size()-1);
            if (seen[i]) continue;
            seen[i]=key;
            if (p[StreamGroups]) {
                const auto& k=choices[r.index].state;
                int draws=k.draws;
                for (int n:k.left) if (!n) draws+=3;
                if (++slots[draws%512]>quota) {
                    if (int(other.size())<width) other.push_back(r.index);
                    continue;
                }
            }
            keep(r.index);
            if (int(out.size())>=width) break;
        }
        for (int i:other) {
            if (int(out.size())>=width) break;
            keep(i);
        }
        choices.clear();
        ranks.clear();
    }
    // Expand a board visit incrementally. Each exit has its own legal sequence.
    void cuts(const Node& start,int a,int maxCuts,int until) {
        Kitchen k=start.state;
        k.step(a);
        Move m{uint8_t(a)};
        while (k.frame<end) {
            if (k.board<0) {
                consider(k,{start.parent,m},until);
                return;
            }
            if (k.visits>0 || (until && k.firstCut && k.frame>=until-60)) {
                Kitchen exit=k;
                exit.leave();
                Move choice=m;
                choice.leave=true;
                consider(exit,{start.parent,choice},until);
            }
            if (k.visits>=maxCuts || (until && k.frame>=until) || !k.legal(33)) return;
            k.another(); ++m.cuts;
        }
    }

    // During a rice refill, compare batches of slicing within the idle time.
    // An extra piece that delays service past the refill must pay that cost.
    void prepare(Beam& beam) {
        Beam work=beam, exits;
        for (int pass=0;pass<4 && !work.empty();++pass) {
            for (const Node& pos:work) {
                const Kitchen& k=pos.state;
                exits.push_back(pos);
                if (pass==3 || k.stock[rice] || !k.space || k.frame+44>=k.ready[rice]) continue;
                for (int f=0;f<3;++f) if (k.stock[f]) cuts(pos,28+f,10,k.ready[rice]-16);
            }
            prune(work);
        }
        // Entry with no extra action is legal too (e.g. full tray).
        for (const Node& node:exits) {
            int until=node.state.ready[rice]-16;
            ranks.push_back({value(node.state,until),int(choices.size()),signature(node.state,p[SignatureMode])});
            choices.push_back({node.state,{node.parent,Move{255}}});
        }
        prune(beam);
    }

    void services(const Node& pos) {
        const Kitchen& k=pos.state;
        unsigned demand=k.need[0]+k.need[1]+k.need[2]+k.need[3];
        bool any=false;
        for (int f=0;f<7;++f) {
            if (!count(demand,f)) continue;
            if (f<3 ? (!k.available[f] && (!k.stock[f] || !k.space)) : !k.stock[f]) continue;
            for (int p=0;p<4;++p) if (count(k.need[p],f)) {
                int a=4*f+p;
                any=true;
                if (f<3 && !k.available[f]) {
                    cuts(pos,a,std::min(4,int(count(demand,f))+1),0);
                } else {
                    Kitchen next=k;
                    next.serve(f,p);
                    consider(next,{pos.parent,Move{uint8_t(a)}});
                }
            }
        }
        if (!any) {
            Kitchen next=k;
            next.step(31);
            consider(next,{pos.parent,Move{31}});
        }
    }
    std::vector<int> plan(const Kitchen& start) {
        Beam beam{{start,-1}};
        // Identification can finish during a board visit. Enumerate every
        // legal exit from the partial visit before expanding whole deliveries.
        if (start.board>=0) {
            Kitchen exit=start;
            exit.step(32);
            consider(exit,{-1,Move{32}});
            if (start.legal(33)) cuts(beam.front(),33,10,0);
            prune(beam);
        }
        for (int layer=0;layer<140 && !beam.empty();++layer) {
            if (std::any_of(beam.begin(),beam.end(),[](const Node& n){return !n.state.stock[rice];}))
                prepare(beam);
            for (const auto& p:beam) services(p);
            prune(beam);
        }
        if (bestScore<0) return {};
        std::vector<Move> reverse;
        for (Arc edge=best;;edge=history[edge.parent]) {
            if (edge.action.first!=255) reverse.push_back(edge.action);
            if (edge.parent<0) break;
        }
        std::vector<int> moves;
        for (auto p=reverse.rbegin();p!=reverse.rend();++p) p->play(moves);
        return moves;
    }
};
}

namespace {
Kitchen open_at(uint32_t seed, int scene, int prior) {
    if (prior < 0) std::abort();
    Kitchen k(seed,scene);
    if (!prior) return k;
    // Recreate only the four initial tickets after advancing from the
    // inferred boot. Beam signatures count draws relative to the match.
    k.rng=Stream(seed);
    for (int j=0;j<prior;++j) k.rng.draw();
    k.draws=15;
    std::fill_n(k.tickets,4,0u);
    for (int p=0;p<4;++p) k.open(p);
    return k;
}
}

extern "C" int solve_at(uint32_t seed, int clock, int prior, int width,
                        int* moves, int capacity, int* stats, const int* params) {
    if (width<1 || width>16384) return -2;
    Search search(width,params);
    auto actions=search.plan(open_at(seed,clock,prior));
    if (int(actions.size())>capacity) return -3;
    std::copy(actions.begin(),actions.end(),moves);
    stats[0]=search.bestScore; stats[1]=search.bestFrame; stats[2]=search.nodes;
    return int(actions.size());
}

// Rerun the same actions under different load clocks. An illegal tape
// is never credited with the points it scored before losing sync.
extern "C" int sample_clocks(uint32_t seed, int prior, const int* moves, int n,
                            const int* clocks, int m, int* points) {
    if (prior<0 || m<1) return -1;
    const auto start=open_at(seed,clocks[0],prior);
    for (int j=0;j<m;++j) {
        Kitchen k=start;
        k.origin=clocks[j];
        bool ok=true;
        for (int i=0;i<n && k.frame<end;++i) {
            if (!k.legal(moves[i])) {ok=false;break;}
            k.step(moves[i]);
        }
        k.advance(end);
        points[j]=ok ? k.points : -1;

    }
    return m;
}
