export const clone=x=>JSON.parse(JSON.stringify(x));
export function rng(seed){return()=>{seed+=0x6D2B79F5;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};}
const names=['Max','Robin','Alex','Sam','Charlie','Taylor','Morgan','Jordan','Casey','Riley'];
export const playerName=i=>names[i%names.length]+(i<names.length?'':' '+(Math.floor(i/names.length)+1));
export function color(i){const h=(158+i*137.508)%360,s=.65,l=.7;const a=s*Math.min(l,1-l),f=n=>{const k=(n+h/30)%12;return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0');};return '#'+f(0)+f(8)+f(4);}
export const playerColor=(kind,id)=>kind==='fight'?['#73f6d1','#ff9b67'][id]:color(id);
export const palette=new Proxy([], {get:(a,k)=>/^\d+$/.test(String(k))?color(+k):a[k]});
export function namesFor(seed,count){return Array.from({length:count},(_,i)=>playerName(i));}
export function gridSlots(count,{snake=false}={}){if(!Number.isSafeInteger(count)||count<2)throw new Error('A match needs at least two players');const cols=Math.ceil(Math.sqrt(count)),rows=Math.ceil(count/cols),stride=snake?12:10,size=Math.max(21,Math.max(cols,rows)*stride+(snake?3:1));return {size,slots:Array.from({length:count},(_,i)=>snake?[3+(i%cols)*stride,7+Math.floor(i/cols)*stride,0]:[5+(i%cols)*stride,8+Math.floor(i/cols)*stride,2]),forts:Array.from({length:count},(_,i)=>[5+(i%cols)*stride,5+Math.floor(i/cols)*stride])};}
// A bounded logical viewport keeps a selected player readable on large arenas.
export function cameraView(game,focus=null,{cell=48,spanCells=15,phase=1}={}){
 const extent=game.map.length*cell,player=Number.isInteger(focus)?game.players[focus]:null;
 if(!player)return {x:0,y:0,width:extent,height:extent};
 const anchor=player.body?player.body[0]:player,effect=game.effects.find(e=>e.type==='move'&&e.id===player.id),from=effect?(Array.isArray(effect.from)?effect.from[0]:effect.from):anchor,t=phase*phase*(3-2*phase),span=Math.min(extent,spanCells*cell);
 const x=(from.x+(anchor.x-from.x)*t+.5)*cell,y=(from.y+(anchor.y-from.y)*t+.5)*cell,clamp=v=>Math.max(0,Math.min(extent-span,v-span/2));
 return {x:clamp(x),y:clamp(y),width:span,height:span};
}
