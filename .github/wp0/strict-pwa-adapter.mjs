import { backup } from './strict-pwa/rt-storage.mjs';
import { flows } from './strict-pwa/flows.mjs';
import { update, offline } from './strict-pwa/rt-screens.mjs';
import { start } from './strict-pwa/environment.mjs';
const cases = new Map([
 ['RT-07.update', [true,(server,page)=>update(server,page)]],
 ['RT-08.cold',[true,(_,page)=>offline(page)]],
 ['AUX-12',[true,(_,page)=>flows['AUX-12'](page)]],
 ['AUX-13',[true,(_,page)=>flows['AUX-13'](page)]],
 ['RT-05.quota',[false,(_,page)=>backup(page,'quota')]],
]);
let env;
export async function pwaTest(id,original) {
  if (!cases.has(id)) return original();
  env??=await start();
  const [worker,run]=cases.get(id);
  return env.withPage(page=>run(env,page),{worker});
}
export async function closePwa(){await env?.close()}
