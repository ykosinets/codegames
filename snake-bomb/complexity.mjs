import {parse} from './vendor/acorn.mjs';
export const COMPLEXITY_RULES={maxSource:60000,baseCrit:.35,minCrit:.05,penalty:.008};
export function analyzeStrategy(source){
 if(typeof source!=='string'||source.length>COMPLEXITY_RULES.maxSource)throw new Error('Strategy must be at most 60,000 characters');
 const ast=parse(source,{ecmaVersion:'latest',sourceType:'script'});
 let nodes=0,branches=0,loops=0,calls=0,functions=0,maxNesting=0,hasStrategy=false;
 const decisions=new Set(['IfStatement','ConditionalExpression','LogicalExpression','SwitchCase','CatchClause']),iterations=new Set(['ForStatement','ForInStatement','ForOfStatement','WhileStatement','DoWhileStatement']);
 function walk(node,depth=0){
  if(!node||typeof node!=='object'||typeof node.type!=='string')return;
  nodes++;if(nodes>12000)throw new Error('Strategy exceeds 12,000 syntax nodes');
  if(node.type==='Identifier'&&node.name==='strategy')hasStrategy=true;
  if(node.type==='ImportExpression'||node.type==='WithStatement')throw new Error('Dynamic imports and with are not supported');
  if(['CallExpression','NewExpression'].includes(node.type)){
   calls++;
   if(node.callee?.type==='Identifier'&&['eval','Function','AsyncFunction'].includes(node.callee.name))throw new Error('Dynamic code generation is not supported');
  }
  if(['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(node.type))functions++;
  const decision=decisions.has(node.type)&&!(node.type==='SwitchCase'&&node.test===null),loop=iterations.has(node.type);
  if(decision)branches++;if(loop)loops++;
  const nesting=depth+(decision||loop?1:0);maxNesting=Math.max(maxNesting,nesting);
  for(const [key,value] of Object.entries(node))if(!['start','end','loc','range','raw'].includes(key)){
   if(Array.isArray(value))for(const child of value)walk(child,nesting);else if(value&&typeof value==='object')walk(value,nesting);
  }
 }
 walk(ast);if(!hasStrategy)throw new Error('Define function strategy(state)');
 const score=Math.round((nodes*.12+branches*4+loops*10+Math.max(0,maxNesting-1)*3+calls+Math.max(0,functions-1)*2)*100)/100;
 const critChance=Math.max(COMPLEXITY_RULES.minCrit,COMPLEXITY_RULES.baseCrit-score*COMPLEXITY_RULES.penalty);
 return {version:1,nodes,branches,loops,calls,functions,maxNesting,score,speed:Math.round(100000/(100+score))/1000};
}
