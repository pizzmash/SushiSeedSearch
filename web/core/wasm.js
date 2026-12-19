// WASI reactors have no filesystem access. libc needs entropy to initialize
// its own stack guard. The game's sequence depends only on the supplied seed.
export async function reactor(source) {
  let wasm
  const badFD=()=>8
  const module=source instanceof WebAssembly.Module ? source : await WebAssembly.compile(source)
  const instance=await WebAssembly.instantiate(module,{wasi_snapshot_preview1:{
    fd_close:badFD, fd_seek:badFD, fd_write:badFD,
    random_get(ptr,n) {
      crypto.getRandomValues(new Uint8Array(wasm.memory.buffer,ptr,n))
      return 0
    },
  }})
  wasm=instance.exports
  wasm._initialize()
  return wasm
}

export async function asset(file,type='arrayBuffer') {
  const res=await fetch(new URL(file,import.meta.url))
  if (!res.ok) throw Error('計算ファイルを読み込めません。ページを再読み込みしてください。')
  return res[type]()
}
