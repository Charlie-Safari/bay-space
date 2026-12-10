import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url); const ts=require('typescript'); const cache=new Map();
function load(file) {
  file=path.resolve(file); if(cache.has(file)) return cache.get(file);
  const exports={}; cache.set(file,exports);
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,
    {exports,Date,Intl,console,require:name=>load(path.resolve(path.dirname(file),`${name}.ts`))});
  return exports;
}
const featured=load('lib/today-featured.ts'); const years=load('lib/activity-year.ts'); const era=load('lib/post-era.ts');
const now=new Date('2027-03-10T12:00:00-08:00');
const post=(id,createdAt,category='theory',meta={})=>({id,createdAt,category,meta,title:id});
const old=post('old','2027-03-01T12:00:00-08:00'); const weekly=post('weekly','2027-03-08T12:00:00-08:00'); const fresh=post('fresh','2027-03-10T10:00:00-08:00');
let result=featured.selectFeaturedStories([old,weekly],now,{old:999,weekly:3});
assert.equal(result.map(story=>story.category.channel).join(','),'Current Events,Conspiracy');
assert.equal(result[0].post,null); assert.equal(result[1].post.id,'weekly'); assert.equal(result[1].selection,'week');
result=featured.selectFeaturedStories([old,weekly,fresh],now,{old:999,weekly:30},{old:100});
assert.equal(result[1].post.id,'old','Older story with likes today wins over weekly lifetime score'); assert.equal(result[1].selection,'today');
assert.equal(featured.selectFeaturedStories([old,weekly],now,{old:999,weekly:1},{},{old:1000})[1].post.id,'old','Earlier-week engagement makes an older story eligible for weekly fallback');
assert.equal(featured.selectFeaturedStories([weekly,fresh],now,{weekly:999})[1].post.id,'fresh','New story wins daily slot without engagement');
assert.equal(featured.selectFeaturedStories([{...fresh,incognito:true},post('crypti',fresh.createdAt,'theory',{cryptiPost:'true'})],now)[1].post,null);
assert.equal(featured.selectFeaturedStories([post('news',fresh.createdAt,'top-story')],now)[0].post.id,'news','News belongs to Current Events card');
assert.equal(featured.getFeaturedWeekStart(new Date('2027-03-14T23:59:30-07:00')),'2027-03-08','Sunday stays in calendar week through midnight');
assert.equal(featured.getFeaturedWeekStart(new Date('2027-03-15T00:00:00-07:00')),'2027-03-15');
const poll={id:'poll',createdAt:weekly.createdAt,opensAt:weekly.createdAt,status:'settled',totalVotes:10,todayVotes:0,weekVotes:10};
assert.equal(featured.selectFeaturedPoll([poll],now).id,'poll','Weekly fallback can show truthful settled results');
assert.equal(featured.selectFeaturedPoll([poll,{...poll,id:'today',createdAt:old.createdAt,todayVotes:1,totalVotes:1}],now).id,'today');
assert.equal(featured.selectFeaturedPoll([{...poll,status:'cancelled'}],now),null);
assert.equal(years.getActivityYear(new Date('2027-01-01T07:59:59Z')),2026); assert.equal(years.getActivityYear(new Date('2027-01-01T08:00:00Z')),2027);
assert.equal(years.parseActivityYear('2026',now),2026); assert.equal(years.parseActivityYear('2099',now),null);
assert.equal(era.isArchivedBayPost(weekly,new Date('2028-01-01T08:00:00Z')),true); assert.equal(era.isArchivedBayPost({...weekly,meta:{cryptiPost:'true'}},new Date('2028-01-01T08:00:00Z')),false);
console.log('Today featured passed: three sections, daily activity vs weekly score, old stories getting new likes, empty states, privacy, Pacific week/year boundaries.');
