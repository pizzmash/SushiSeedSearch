import {loadEngine} from './engine.js'

const ready=loadEngine()
self.onmessage=async({data})=>{
  try {
    const engine=await ready
    self.postMessage({value:engine.solve(...data)})
  } catch (error) { self.postMessage({error:error.message}) }
}
