// A single invocation tests one boot seed. The host submits bounded batches,
// reads back a small hit list and verifies the matches in the JS simulator.
struct Inputs {
  first: u32,
  size: u32,
  order: array<u32, 12>
}
struct Hits {
  size: atomic<u32>,
  seeds: array<u32, 256>
}
@group(0) @binding(0) var<storage,read> request: Inputs;
@group(0) @binding(1) var<storage,read_write> results: Hits;

fn advance(s: vec4u) -> vec4u {
  let t = s.x ^ (s.x << 11u);
  return vec4u(s.yzw, s.w ^ (s.w >> 19u) ^ t ^ (t >> 8u));
}

fn fish(r: u32) -> u32 {
  if (r < 21u) { return 6u; }
  if (r < 41u) { return 5u; }
  if (r < 51u) { return 4u; }
  if (r < 61u) { return 3u; }
  if (r < 86u) { return 2u; }
  if (r < 111u) { return 1u; }
  return 0u;
}

@compute @workgroup_size(128)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x + id.y * 1048576u;
  if (index >= request.size) { return; }
  let a = request.first + index;
  let b = a*1812433253u+1u;
  let c = b*1812433253u+1u;
  let d = c*1812433253u+1u;
  var s = vec4u(a,b,c,d);
  for (var j=0u; j<103u; j++) { s=advance(s); }
  let tip=s.w%6u;
  for (var j=0u; j<51u; j++) { s=advance(s); }
  while (s.w%6u==tip) { s=advance(s); }
  for (var j=0u; j<64u; j++) { s=advance(s); }
  var total=0u;
  var plate=0u;
  var i=0u;
  while (i<12u) {
    s=advance(s);
    let f=fish(s.w%135u);
    let shift=f*3u;
    if (((total>>shift)&7u)>=5u || ((plate>>shift)&7u)>=2u) { continue; }
    if (f!=request.order[i]) { return; }
    total+=1u<<shift;
    plate+=1u<<shift;
    i++;
    if (i%3u==0u) { plate=0u; }
  }
  let slot=atomicAdd(&results.size,1u);
  if (slot<256u) { results.seeds[slot]=a; }
}
