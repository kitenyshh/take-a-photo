const assert = require('node:assert/strict');
const {bayesian, hot, fits, score} = require('../lib/ranking.ts');
const now = new Date('2026-12-08T12:00:00Z');
const at = h => new Date(+now+h*3600000);
const base = {average:4.8,count:30,prior:4.2,styleMatch:true,price:2000,budget:5000,next:at(24),now};
const tests = [
 ['newcomer gets prior',()=>assert.equal(bayesian(null,0,4.2),4.2)],
 ['one perfect review below established rating',()=>assert.ok(bayesian(5,1,4.2)<bayesian(4.8,30,4.2))],
 ['hot positive',()=>assert.equal(hot(at(47),now),true)],
 ['48 hours excluded',()=>assert.equal(hot(at(48),now),false)],
 ['now excluded',()=>assert.equal(hot(now,now),false)],
 ['past excluded',()=>assert.equal(hot(at(-1),now),false)],
 ['exact duration fits',()=>assert.equal(fits({start:now,end:at(1)},60),true)],
 ['short slot rejected',()=>assert.equal(fits({start:now,end:at(1)},61),false)],
 ['score bounded',()=>assert.ok(score(base)>=0 && score(base)<=1)],
 ['lower price improves score',()=>assert.ok(score({...base,price:1000})>score(base))],
 ['nearer slot improves score',()=>assert.ok(score({...base,next:at(1)})>score(base))],
 ['missing slot lowers score',()=>assert.ok(score({...base,next:null})<score(base))],
 ['style mismatch lowers score',()=>assert.ok(score({...base,styleMatch:false})<score(base))]
];
for(const [name,fn] of tests){fn();console.log('PASS',name)}
console.log(`${tests.length}/${tests.length} passed`);
