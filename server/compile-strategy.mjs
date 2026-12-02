import ts from 'typescript';
import path from 'node:path';
/** Type-check only against trusted API/standard libraries; never read a fork's config or imports. */
export function compileStrategy(source,contract){
 if(typeof source!=='string'||Buffer.byteLength(source)>60000)throw new Error('strategy.ts must be at most 60 KB');
 const file='/strategy.ts',api='/battle-code.d.ts',options={strict:true,noEmit:true,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022,moduleResolution:ts.ModuleResolutionKind.Node10,lib:['lib.es2022.d.ts'],types:[],skipLibCheck:true};
 const parsed=ts.createSourceFile(file,source,ts.ScriptTarget.ES2022,true);
 function inspect(node){
  if(ts.isCallExpression(node)&&node.expression.kind===ts.SyntaxKind.ImportKeyword)throw new Error('Dynamic imports are not supported');
  if(ts.isImportDeclaration(node)&&(!node.importClause?.isTypeOnly||!['./battle-code','./battle-code.d.ts'].includes(node.moduleSpecifier.text)))throw new Error('Only import type from ./battle-code is supported');
  if(ts.isExportAssignment(node)||node.modifiers?.some(m=>m.kind===ts.SyntaxKind.DefaultKeyword))throw new Error('Define a named strategy function, not a default export');
  if(ts.isExportDeclaration(node)&&node.moduleSpecifier)throw new Error('External exports are not supported');
  if(ts.isImportEqualsDeclaration(node)||ts.isImportTypeNode(node)&&!['./battle-code','./battle-code.d.ts'].includes(node.argument.literal?.text))throw new Error('External imports are not supported');
  ts.forEachChild(node,inspect);
 }
 if(parsed.referencedFiles.length||parsed.typeReferenceDirectives.length||parsed.libReferenceDirectives.length)throw new Error('Reference directives are not supported');
 inspect(parsed);
 const original=ts.createCompilerHost(options),library=path.dirname(ts.getDefaultLibFilePath(options)),virtual=new Map([[file,source+'\nconst __battleCodeStrategyCheck: import("./battle-code").Strategy = strategy;'],[api,contract]]);
 const isLibrary=name=>path.dirname(name)===library&&/^lib\.[a-z0-9.]+\.d\.ts$/i.test(path.basename(name));
 const host={...original,readFile:name=>virtual.get(name)??(isLibrary(name)?original.readFile(name):undefined),fileExists:name=>virtual.has(name)||isLibrary(name)&&original.fileExists(name),getSourceFile(name,version){const text=this.readFile(name);return text===undefined?undefined:ts.createSourceFile(name,text,version,true);},resolveModuleNames:names=>names.map(name=>['./battle-code','./battle-code.d.ts'].includes(name)?{resolvedFileName:api,extension:ts.Extension.Dts}:undefined)};
 const program=ts.createProgram([file,api],options,host),errors=ts.getPreEmitDiagnostics(program).filter(d=>d.category===ts.DiagnosticCategory.Error);
 if(errors.length){throw new Error(errors.slice(0,4).map(d=>{const loc=d.file?.getLineAndCharacterOfPosition(d.start||0);return (loc?'strategy.ts:'+ (loc.line+1)+':'+(loc.character+1)+' ':'')+ts.flattenDiagnosticMessageText(d.messageText,' ');}).join('\n'));}
 // Print without module-only declarations, then erase types into a standalone VM function.
 const statements=parsed.statements.filter(n=>!ts.isImportDeclaration(n)&&!ts.isExportDeclaration(n)).map(n=>{
  if(n.modifiers)return ts.factory.replaceModifiers(n,n.modifiers.filter(m=>m.kind!==ts.SyntaxKind.ExportKeyword));return n;
 });
 const script=ts.createPrinter().printFile(ts.factory.updateSourceFile(parsed,statements));
 const result=ts.transpileModule(script,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None,removeComments:true},reportDiagnostics:true});
 if(result.diagnostics?.some(d=>d.category===ts.DiagnosticCategory.Error))throw new Error('TypeScript emit failed');
 if(Buffer.byteLength(result.outputText)>60000)throw new Error('Compiled strategy exceeds 60 KB');return result.outputText;
}
async function main(){let input='';for await(const chunk of process.stdin){input+=chunk;if(Buffer.byteLength(input)>200000)throw new Error('Compiler input too large');}try{const {source,contract}=JSON.parse(input);process.stdout.write(JSON.stringify({ok:true,source:compileStrategy(source,contract)}));}catch(e){process.stdout.write(JSON.stringify({ok:false,error:e.message}));}}
if(process.argv[2]==='--stdin')main().catch(()=>{process.stdout.write(JSON.stringify({ok:false,error:'Compiler failed'}));});
