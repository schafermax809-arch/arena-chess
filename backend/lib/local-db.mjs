import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
export function testDatabase(){
  const sqlite=new DatabaseSync(':memory:');
  for(const name of fs.readdirSync(new URL('../drizzle/',import.meta.url)).filter(n=>n.endsWith('.sql')).sort())sqlite.exec(fs.readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8').replaceAll('--> statement-breakpoint',''));
  return {prepare(sql){let values=[];return {bind(...v){values=v;return this},async first(){return sqlite.prepare(sql).get(...values)||null},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...values).changes)}}}}},async batch(statements){const results=[];for(const s of statements)results.push(await s.run());return results},close(){sqlite.close()}};
}
