// Trim bends within their occupied cell and join their tangents with a curve.
function bend(points,index){
 const before=points[index-1],point=points[index],after=points[index+1];
 const incoming={x:point.x-before.x,y:point.y-before.y};
 const outgoing={x:after.x-point.x,y:after.y-point.y};
 const a=Math.hypot(incoming.x,incoming.y),b=Math.hypot(outgoing.x,outgoing.y);
 if(a<.01||b<.01||Math.abs(incoming.x*outgoing.y-incoming.y*outgoing.x)<.01)return null;
 const radius=Math.min(20,a*.45,b*.45);
 return {
  entry:{x:point.x-incoming.x/a*radius,y:point.y-incoming.y/a*radius},
  exit:{x:point.x+outgoing.x/b*radius,y:point.y+outgoing.y/b*radius}
 };
}
export function traceSnakeCurve(c,points){
 c.beginPath();
 if(!points.length)return;
 c.moveTo(points[0].x,points[0].y);
 for(let i=1;i<points.length-1;i++){
  const curve=bend(points,i),point=points[i];
  if(curve){
   c.lineTo(curve.entry.x,curve.entry.y);
   c.quadraticCurveTo(point.x,point.y,curve.exit.x,curve.exit.y);
  }else c.lineTo(point.x,point.y);
 }
 if(points.length>1)c.lineTo(points.at(-1).x,points.at(-1).y);
}
export function curvedSegments(points){
 return points.map((point,i)=>{
  if(i===0||i===points.length-1)return point;
  const curve=bend(points,i);
  return curve?{x:(curve.entry.x+2*point.x+curve.exit.x)/4,y:(curve.entry.y+2*point.y+curve.exit.y)/4}:point;
 });
}
